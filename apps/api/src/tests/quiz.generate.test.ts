import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../ai/client", () => ({ generate: vi.fn() }));

import { generate } from "../ai/client";
import { createApp } from "../app";
import { env } from "../config/env";
import { closePool, query } from "../db/pool";

/**
 * Real-database tests for POST /api/v1/quiz/generate (FR-A09, FR-A12, AI-03, DT-08, NFR-09).
 * The AI call is mocked. Needs: npm run migrate && npm run seed. Skipped if the database is not ready.
 */
async function databaseReady(): Promise<boolean> {
  try {
    const rows = await query<{ n: string }>("SELECT count(*)::text AS n FROM skills");
    return Number(rows[0].n) > 0;
  } catch {
    return false;
  }
}

let ready = false;
const app = createApp();
const created: string[] = [];

/** A new learner whose claimed levels are saved through the onboarding form. */
async function learnerWith(claims: Array<{ skillKey: string; claimedLevel: number }>) {
  const email = `quizgen-test-${Math.random().toString(36).slice(2)}@example.com`;
  const rows = await query<{ user_id: string }>(
    "INSERT INTO users (email, login_provider) VALUES ($1, 'email') RETURNING user_id",
    [email],
  );
  const id = rows[0].user_id;
  created.push(id);
  const auth = `Bearer ${jwt.sign({ sub: id, email, role: "learner" }, env.jwtSecret, { expiresIn: "1h" })}`;
  const form = {
    qualification: "B.Tech CSE",
    yearOfStudy: 3,
    targetRole: "backend-development",
    languagesAndTools: ["Python"],
    syllabusSubjects: [],
    skillClaims: claims,
  };
  const saved = await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(form);
  expect(saved.status).toBe(201);
  return { id, auth };
}

function mockQuiz(count = 10) {
  return {
    success: true,
    data: {
      questions: Array.from({ length: count }, (_, i) => ({
        prompt: `Question ${i + 1}?`,
        options: ["A", "B", "C", "D"],
        correct_index: i % 4,
      })),
    },
  };
}

beforeAll(async () => {
  ready = await databaseReady();
  if (!ready) console.warn("[quiz generate tests] database not migrated and seeded: skipping");
});

beforeEach(() => {
  vi.mocked(generate).mockReset();
  vi.mocked(generate).mockResolvedValue(mockQuiz() as never);
});

afterAll(async () => {
  if (ready && created.length > 0) await query("DELETE FROM users WHERE user_id = ANY($1::uuid[])", [created]);
  await closePool();
});

function itDb(name: string, fn: () => Promise<void>) {
  it(
    name,
    async (ctx) => {
      if (!ready) return ctx.skip();
      await fn();
    },
    30_000,
  );
}

describe("POST /quiz/generate", () => {
  itDb("rejects a request without a token", async () => {
    const res = await request(app).post("/api/v1/quiz/generate").send({ skillKey: "python" });
    expect(res.status).toBe(401);
  });

  itDb("gives 10 questions at the level the learner claimed", async () => {
    const { auth } = await learnerWith([{ skillKey: "python", claimedLevel: 2 }]);
    const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });

    expect(res.status).toBe(201);
    expect(res.body.data.questions).toHaveLength(10);
    expect(res.body.data).toMatchObject({ skillKey: "python", level: 2, mode: "initial" });
    expect(vi.mocked(generate)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(generate).mock.calls[0][1]).toMatchObject({ skillKey: "python", level: 2 });
  });

  itDb("refuses a level sent by the browser (strict body); the level always comes from the claim", async () => {
    const { auth } = await learnerWith([{ skillKey: "python", claimedLevel: 1 }]);
    const forged = await request(app)
      .post("/api/v1/quiz/generate")
      .set("Authorization", auth)
      .send({ skillKey: "python", level: 3 });
    expect(forged.status).toBe(400);
    expect(vi.mocked(generate)).not.toHaveBeenCalled();
    const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });
    expect(res.status).toBe(201);
    expect(res.body.data.level).toBe(1);
  });

  itDb("gives 400 and makes no AI call for a skill rated None", async () => {
    const { auth } = await learnerWith([{ skillKey: "python", claimedLevel: 0 }]);
    const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });
    expect(res.status).toBe(400);
    expect(vi.mocked(generate)).not.toHaveBeenCalled();
  });

  itDb("rejects a 9-question AI reply and saves nothing", async () => {
    const { id, auth } = await learnerWith([{ skillKey: "python", claimedLevel: 2 }]);
    vi.mocked(generate).mockResolvedValueOnce(mockQuiz(9) as never);
    const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const saved = await query<{ n: string }>("SELECT count(*)::text AS n FROM quiz_results WHERE student_id = $1", [id]);
    expect(saved[0].n).toBe("0");
  });

  itDb("keeps the answers on the server and out of the response", async () => {
    const { auth } = await learnerWith([{ skillKey: "python", claimedLevel: 2 }]);
    const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });
    const text = JSON.stringify(res.body);
    for (const forbidden of ["correct_index", "correct_option", "correctOption", "explanation", "answer"]) {
      expect(text).not.toContain(forbidden);
    }
    const keys = await query<{ n: string }>(
      "SELECT count(*)::text AS n FROM quiz_questions WHERE quiz_id = $1 AND correct_option IS NOT NULL",
      [res.body.data.quizId],
    );
    expect(keys[0].n).toBe("10");
  });

  itDb("a double click with the same Idempotency-Key makes one AI call", async () => {
    const { auth } = await learnerWith([{ skillKey: "python", claimedLevel: 2 }]);
    const send = () =>
      request(app)
        .post("/api/v1/quiz/generate")
        .set("Authorization", auth)
        .set("Idempotency-Key", "double-click")
        .send({ skillKey: "python" });
    const first = await send();
    const second = await send();
    expect(second.status).toBe(first.status);
    expect(second.body.data.quizId).toBe(first.body.data.quizId);
    expect(vi.mocked(generate)).toHaveBeenCalledTimes(1);
  });
});