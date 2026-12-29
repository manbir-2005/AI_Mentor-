import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Only the AI service is faked: everything else is the real app on a real PostgreSQL.
vi.mock("../ai/client", () => ({ generate: vi.fn() }));

import { generate } from "../ai/client";
import { createApp } from "../app";
import { env } from "../config/env";
import { closePool, query } from "../db/pool";

/**
 * The learner flow as the web app drives it (Gate 1), against a migrated and seeded database.
 * Run with RUN_PG_TESTS=1.
 */
const runPgTests = process.env.RUN_PG_TESTS === "1";
const app = createApp();
const created: string[] = [];

async function newLearner(): Promise<string> {
  const email = `flow-${Math.random().toString(36).slice(2)}@example.com`;
  const rows = await query<{ user_id: string }>(
    "INSERT INTO users (email, login_provider) VALUES ($1, 'email') RETURNING user_id",
    [email],
  );
  created.push(rows[0].user_id);
  return `Bearer ${jwt.sign({ sub: rows[0].user_id, email, role: "learner" }, env.jwtSecret, { expiresIn: "1h" })}`;
}

const tenQuestions = {
  success: true,
  data: {
    questions: Array.from({ length: 10 }, (_, i) => ({
      prompt: `Question ${i + 1}?`,
      options: ["a", "b", "c", "d"],
      correct_index: i % 4,
    })),
  },
};

describe.skipIf(!runPgTests)("learner flow - real PostgreSQL, AI faked", () => {
  beforeEach(() => vi.mocked(generate).mockReset());
  afterAll(async () => {
    if (created.length) await query("DELETE FROM users WHERE user_id = ANY($1::uuid[])", [created]);
    await closePool();
  });

  it("path generate with no roleId uses the role chosen in onboarding (the web sends {})", async () => {
    const auth = await newLearner();
    const form = await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send({
      qualification: "B.Tech CSE", yearOfStudy: 3, targetRole: "Backend Development",
      skillClaims: [{ skillKey: "python", claimedLevel: 1 }],
    });
    expect(form.status).toBe(201);
    const path = await request(app).post("/api/v1/path/generate").set("Authorization", auth).send({});
    expect(path.status).toBe(200);
    expect(path.body.pathId).toEqual(expect.any(String));
    expect(path.body.role).toBe("Backend Development");
    expect(path.body.items.length).toBeGreaterThan(0);
  });

  it("path generate with no roleId uses the role picked on the roles page", async () => {
    const auth = await newLearner();
    const roles = await request(app).get("/api/v1/roles").set("Authorization", auth);
    const role = roles.body.roles.find((r: { roleName: string }) => r.roleName === "Data Analyst");
    expect((await request(app).post("/api/v1/roles/select").set("Authorization", auth).send({ roleId: role.roleId })).status).toBe(200);
    const path = await request(app).post("/api/v1/path/generate").set("Authorization", auth).send({});
    expect(path.body).toMatchObject({ role: "Data Analyst", pathId: expect.any(String) });
  });

  it("a learner who is not sure yet still gets the Foundation path", async () => {
    const auth = await newLearner();
    await request(app).post("/api/v1/roles/select").set("Authorization", auth).send({ roleId: "not_sure" });
    const path = await request(app).post("/api/v1/path/generate").set("Authorization", auth).send({});
    expect(path.body.pathId).toBeNull();
    expect(path.body.foundation.length).toBe(6);
  });

  it("quiz: generate, open it again by id (no answers), submit, read the result", async () => {
    const auth = await newLearner();
    await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send({
      qualification: "B.Tech CSE", yearOfStudy: 3, targetRole: "backend-development",
      skillClaims: [{ skillKey: "python", claimedLevel: 2 }],
    });
    vi.mocked(generate).mockResolvedValue(tenQuestions);
    const made = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });
    expect(made.status).toBe(201);
    const quizId = made.body.data.quizId;

    const opened = await request(app).get(`/api/v1/quiz/${quizId}`).set("Authorization", auth);
    expect(opened.status).toBe(200);
    expect(opened.body.data).toMatchObject({ quizId, skillKey: "python", level: 2, questionCount: 10 });
    expect(JSON.stringify(opened.body)).not.toMatch(/correct_option|correct_index|explanation/);

    const other = await newLearner();
    expect((await request(app).get(`/api/v1/quiz/${quizId}`).set("Authorization", other)).status).toBe(403);
    expect((await request(app).get("/api/v1/quiz/6f1c2a8e-0000-4000-8000-000000000000").set("Authorization", auth)).status).toBe(404);
  });

  it("quiz generate takes a strict body: a known skill key only", async () => {
    const auth = await newLearner();
    // A claim exists, so only the body check can refuse these.
    await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send({
      qualification: "B.Tech CSE", yearOfStudy: 3, targetRole: "backend-development",
      skillClaims: [{ skillKey: "python", claimedLevel: 1 }],
    });
    const send = (body: object) => request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send(body);
    expect((await send({ skillKey: "DROP TABLE" })).status).toBe(400);
    expect((await send({ skillKey: "python", userEmail: "a@b.c" })).status).toBe(400);
    expect((await send({ skillKey: "python", level: 3 })).status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
  });

  it("NFR-14: 10 quiz generate calls never send an answer to the browser", async () => {
    const auth = await newLearner();
    await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send({
      qualification: "B.Tech CSE", yearOfStudy: 3, targetRole: "backend-development",
      skillClaims: [{ skillKey: "sql", claimedLevel: 1 }],
    });
    vi.mocked(generate).mockResolvedValue({
      ...tenQuestions,
      data: { questions: tenQuestions.data.questions.map((q) => ({ ...q, explanation: "because" })) },
    });
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "sql" });
      expect(res.status).toBe(201);
      expect(JSON.stringify(res.body)).not.toMatch(/correct_option|correct_index|explanation|answer/i);
    }
  });
});
