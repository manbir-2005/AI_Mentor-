import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { env } from "../config/env";
import { closePool, query } from "../db/pool";

/**
 * Real-database tests for /api/v1/onboarding/form. They need the tables and the seed:
 *   npm run migrate && npm run seed
 * and are skipped (with a note) when the database is not ready.
 */
async function databaseReady(): Promise<boolean> {
  try {
    const rows = await query<{ skills: string | null; roles: string | null }>(
      "SELECT to_regclass('skills')::text AS skills, to_regclass('roles')::text AS roles",
    );
    if (!rows[0].skills || !rows[0].roles) return false;
    const seeded = await query<{ n: string }>("SELECT count(*)::text AS n FROM roles");
    return Number(seeded[0].n) > 0;
  } catch {
    return false;
  }
}

let ready = false;

const app = createApp();
const created: string[] = [];

async function newLearner(): Promise<{ id: string; auth: string }> {
  const email = `onb-test-${Math.random().toString(36).slice(2)}@example.com`;
  const rows = await query<{ user_id: string }>(
    "INSERT INTO users (email, login_provider) VALUES ($1, 'email') RETURNING user_id",
    [email],
  );
  const id = rows[0].user_id;
  created.push(id);
  const token = jwt.sign({ sub: id, email, role: "learner" }, env.jwtSecret, { expiresIn: "1h" });
  return { id, auth: `Bearer ${token}` };
}

const valid = {
  qualification: "B.Tech CSE",
  yearOfStudy: 3,
  targetRole: "backend-development",
  languagesAndTools: ["Python", "Java", "Python"],
  syllabusSubjects: ["Computer Networks"],
  skillClaims: [
    { skillKey: "python", claimedLevel: 2 },
    { skillKey: "sql", claimedLevel: 1 },
  ],
};

beforeAll(async () => {
  ready = await databaseReady();
  if (!ready) console.warn("[onboarding tests] database not migrated and seeded: skipping");
});

afterAll(async () => {
  if (ready && created.length > 0) await query("DELETE FROM users WHERE user_id = ANY($1::uuid[])", [created]);
  await closePool();
});

function itDb(name: string, fn: () => Promise<void>) {
  it(name, async (ctx) => {
    if (!ready) return ctx.skip();
    await fn();
  });
}

describe("onboarding form API", () => {
  itDb("rejects requests without a token", async () => {
    const res = await request(app).get("/api/v1/onboarding/form");
    expect(res.status).toBe(401);
  });

  itDb("returns 404 before anything is saved", async () => {
    const { auth } = await newLearner();
    const res = await request(app).get("/api/v1/onboarding/form").set("Authorization", auth);
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  itDb("saves a valid form and reads it back", async () => {
    const { auth } = await newLearner();
    const post = await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(valid);
    expect(post.status).toBe(201);
    expect(post.body.data).toMatchObject({ status: "saved", nextStep: "quiz" });

    const get = await request(app).get("/api/v1/onboarding/form").set("Authorization", auth);
    expect(get.status).toBe(200);
    expect(get.body.data).toMatchObject({
      qualification: "B.Tech CSE",
      yearOfStudy: 3,
      targetRole: "backend-development",
      languagesAndTools: ["Python", "Java"],
      syllabusSubjects: ["Computer Networks"],
    });
    expect(get.body.data.skillClaims).toEqual([
      { skillKey: "python", claimedLevel: 2 },
      { skillKey: "sql", claimedLevel: 1 },
    ]);
  });

  itDb("accepts the role name the web form sends and reads back the slug", async () => {
    const { auth } = await newLearner();
    const post = await request(app)
      .post("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ ...valid, targetRole: "Backend Development" });
    expect(post.status).toBe(201);
    const get = await request(app).get("/api/v1/onboarding/form").set("Authorization", auth);
    expect(get.body.data.targetRole).toBe("backend-development");
  });

  itDb("saves formProgress on every PUT step (save after every step)", async () => {
    const { auth } = await newLearner();
    const first = await request(app)
      .put("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ qualification: "B.Tech CSE", yearOfStudy: 2, formProgress: 40 });
    expect(first.status).toBe(200);
    expect(first.body.data.formProgress).toBe(40);
    const last = await request(app)
      .put("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ targetRole: "Backend Development", formProgress: 100 });
    expect(last.status).toBe(200);
    expect(last.body.data).toMatchObject({ formProgress: 100, targetRole: "backend-development" });
  });

  itDb("rejects bad data with the standard error and saves nothing", async () => {
    const { auth } = await newLearner();
    const bad = { ...valid, qualification: "", yearOfStudy: 0, skillClaims: [{ skillKey: "sql", claimedLevel: 5 }] };
    const post = await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(bad);
    expect(post.status).toBe(400);
    expect(post.body.error.code).toBe("VALIDATION_ERROR");
    const get = await request(app).get("/api/v1/onboarding/form").set("Authorization", auth);
    expect(get.status).toBe(404);
  });

  itDb("rolls everything back when a skill key is unknown", async () => {
    const { auth } = await newLearner();
    const post = await request(app)
      .post("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ ...valid, skillClaims: [{ skillKey: "python", claimedLevel: 1 }, { skillKey: "no_such_skill", claimedLevel: 1 }] });
    expect(post.status).toBe(400);
    expect(post.body.error.details[0].skillKey).toBe("no_such_skill");
    const get = await request(app).get("/api/v1/onboarding/form").set("Authorization", auth);
    expect(get.status).toBe(404);
  });

  itDb("rejects an unknown role", async () => {
    const { auth } = await newLearner();
    const post = await request(app)
      .post("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ ...valid, targetRole: "astronaut" });
    expect(post.status).toBe(400);
  });

  itDb("accepts not_sure and stores no role", async () => {
    const { id, auth } = await newLearner();
    const post = await request(app)
      .post("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ ...valid, targetRole: "not_sure" });
    expect(post.status).toBe(201);
    const paths = await query("SELECT 1 FROM learning_path WHERE student_id = $1", [id]);
    expect(paths).toHaveLength(0);
    const get = await request(app).get("/api/v1/onboarding/form").set("Authorization", auth);
    expect(get.body.data.targetRole).toBeNull();
  });

  itDb("returns 409 when the profile already exists", async () => {
    const { auth } = await newLearner();
    await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(valid);
    const again = await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(valid);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("PROFILE_EXISTS");
  });

  itDb("PUT changes only the fields sent", async () => {
    const { auth } = await newLearner();
    await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(valid);
    const put = await request(app).put("/api/v1/onboarding/form").set("Authorization", auth).send({ yearOfStudy: 4 });
    expect(put.status).toBe(200);
    expect(put.body.data).toMatchObject({ yearOfStudy: 4, qualification: "B.Tech CSE", targetRole: "backend-development" });
    expect(put.body.data.skillClaims).toHaveLength(2);
  });

  itDb("PUT rejects an empty body", async () => {
    const { auth } = await newLearner();
    const put = await request(app).put("/api/v1/onboarding/form").set("Authorization", auth).send({});
    expect(put.status).toBe(400);
  });

  itDb("PUT can start a profile only with qualification and year", async () => {
    const { auth } = await newLearner();
    const missing = await request(app).put("/api/v1/onboarding/form").set("Authorization", auth).send({ targetRole: "not_sure" });
    expect(missing.status).toBe(400);
    const ok = await request(app)
      .put("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ qualification: "BCA", yearOfStudy: 1 });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ qualification: "BCA", yearOfStudy: 1 });
  });

  itDb("never overwrites a verified level", async () => {
    const { id, auth } = await newLearner();
    await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send(valid);
    await query(
      "UPDATE student_skills SET verified_level = 3 WHERE student_id = $1 AND skill_id = (SELECT skill_id FROM skills WHERE skill_key = 'python')",
      [id],
    );
    await request(app)
      .put("/api/v1/onboarding/form")
      .set("Authorization", auth)
      .send({ skillClaims: [{ skillKey: "python", claimedLevel: 1 }] });
    const rows = await query<{ declared_level: number; verified_level: number }>(
      "SELECT declared_level, verified_level FROM student_skills WHERE student_id = $1 AND skill_id = (SELECT skill_id FROM skills WHERE skill_key = 'python')",
      [id],
    );
    expect(rows[0]).toEqual({ declared_level: 1, verified_level: 3 });
  });

  itDb("keeps learners apart", async () => {
    const a = await newLearner();
    const b = await newLearner();
    await request(app).post("/api/v1/onboarding/form").set("Authorization", a.auth).send(valid);
    const get = await request(app).get("/api/v1/onboarding/form").set("Authorization", b.auth);
    expect(get.status).toBe(404);
  });

  itDb("saves once for a repeated Idempotency-Key within 5 seconds", async () => {
    const { id, auth } = await newLearner();
    const send = () =>
      request(app).post("/api/v1/onboarding/form").set("Authorization", auth).set("Idempotency-Key", "same-key").send(valid);
    const first = await send();
    const second = await send();
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    const rows = await query("SELECT 1 FROM student_profile WHERE user_id = $1", [id]);
    expect(rows).toHaveLength(1);
  });
});
