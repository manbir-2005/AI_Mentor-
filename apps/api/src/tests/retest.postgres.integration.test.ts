import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Only the AI service is faked: scoring, re-tests, the path and the dashboard are the real app on PostgreSQL.
vi.mock("../ai/client", () => ({ generate: vi.fn() }));

import { generate } from "../ai/client";
import { createApp } from "../app";
import { env } from "../config/env";
import { closePool, query } from "../db/pool";

/**
 * T4-1: after a quiz or a re-test, the verified level, the gaps and percent complete follow.
 * SRS FR-A09 to FR-A12 (quiz and re-test rules) and FR-B17 to FR-B20 (dashboard).
 * Backend Development needs Python at Intermediate (2); its targets add up to 15, so
 * Python at 2 is 13%, at 1 is 6% and at 0 is 0%.
 * Run with RUN_PG_TESTS=1 after npm run migrate && npm run seed.
 */
const runPgTests = process.env.RUN_PG_TESTS === "1";
// A remote database (for example Neon) can take longer than the 5 s default per test.
vi.setConfig({ testTimeout: 60_000 });
const app = createApp();
const created: string[] = [];

function questions(count: number) {
  return {
    success: true,
    data: {
      questions: Array.from({ length: count }, (_, i) => ({
        prompt: `Question ${i + 1}?`,
        options: ["a", "b", "c", "d"],
        correct_index: i % 4,
      })),
    },
  };
}

async function newLearner(pythonClaim: number): Promise<string> {
  const email = `retest-${Math.random().toString(36).slice(2)}@example.com`;
  const rows = await query<{ user_id: string }>(
    "INSERT INTO users (email, login_provider) VALUES ($1, 'email') RETURNING user_id",
    [email],
  );
  created.push(rows[0].user_id);
  const auth = `Bearer ${jwt.sign({ sub: rows[0].user_id, email, role: "learner" }, env.jwtSecret, { expiresIn: "1h" })}`;
  const form = await request(app).post("/api/v1/onboarding/form").set("Authorization", auth).send({
    qualification: "B.Tech CSE",
    yearOfStudy: 3,
    targetRole: "backend-development",
    skillClaims: [{ skillKey: "python", claimedLevel: pythonClaim }],
  });
  expect(form.status).toBe(201);
  await request(app).post("/api/v1/path/generate").set("Authorization", auth).send({});
  return auth;
}

async function takeQuiz(auth: string): Promise<string> {
  const res = await request(app).post("/api/v1/quiz/generate").set("Authorization", auth).send({ skillKey: "python" });
  expect(res.status).toBe(201);
  return res.body.data.quizId;
}

/** Answers `correct` questions right and the rest wrong, using the answer key stored on the server. */
async function submit(auth: string, quizId: string, correct: number) {
  const key = await query<{ question_id: string; correct_option: number }>(
    "SELECT question_id, correct_option FROM quiz_questions WHERE quiz_id = $1 ORDER BY question_id",
    [quizId],
  );
  const answers = key.map((row, i) => ({
    questionId: row.question_id,
    selectedOption: i < correct ? row.correct_option : (row.correct_option + 1) % 4,
  }));
  const res = await request(app).post(`/api/v1/quiz/${quizId}/submit`).set("Authorization", auth).send({ answers });
  expect(res.status).toBe(200);
  return res.body.data as {
    passed: boolean;
    verifiedLevel: number | null;
    retestLevel: number | null;
    retestQuizId: string | null;
  };
}

async function dashboard(auth: string) {
  const res = await request(app).get("/api/v1/learning/dashboard").set("Authorization", auth);
  expect(res.status).toBe(200);
  const python = res.body.skills.find((s: { skillKey: string }) => s.skillKey === "python");
  return { percent: res.body.percentComplete as number, python: python.verifiedLevel as number };
}

async function pythonOnPath(auth: string) {
  const res = await request(app).post("/api/v1/path/generate").set("Authorization", auth).send({});
  expect(res.status).toBe(200);
  return res.body.items.find((i: { skillKey: string }) => i.skillKey === "python") as { gap: number } | undefined;
}

describe.skipIf(!runPgTests)("re-tests update verified levels, gaps and percent complete - real PostgreSQL, AI faked", () => {
  beforeEach(() => {
    vi.mocked(generate).mockReset();
    vi.mocked(generate).mockImplementation((async (task: string) => questions(task === "quiz" ? 10 : 5)) as never);
  });
  afterAll(async () => {
    if (created.length) await query("DELETE FROM users WHERE user_id = ANY($1::uuid[])", [created]);
    await closePool();
  });

  it("6 of 10 keeps the claimed level, closes the gap and raises percent complete (FR-A10, FR-B18, FR-B20)", async () => {
    const auth = await newLearner(2);
    expect(await dashboard(auth)).toEqual({ percent: 0, python: 0 });

    const result = await submit(auth, await takeQuiz(auth), 6);

    expect(result).toMatchObject({ passed: true, verifiedLevel: 2, retestLevel: null, retestQuizId: null });
    expect(await dashboard(auth)).toEqual({ percent: 13, python: 2 });
    expect(await pythonOnPath(auth)).toBeUndefined();
  });

  it("5 of 10 starts a 5-question re-test one level lower and changes nothing yet (FR-A11)", async () => {
    const auth = await newLearner(2);

    const result = await submit(auth, await takeQuiz(auth), 5);

    expect(result).toMatchObject({ passed: false, verifiedLevel: null, retestLevel: 1 });
    expect(result.retestQuizId).toBeTruthy();
    const retest = await query<{ quiz_mode: string; quiz_level: number; n: string }>(
      `SELECT r.quiz_mode, r.quiz_level, count(q.question_id)::text AS n
         FROM quiz_results r JOIN quiz_questions q ON q.quiz_id = r.quiz_id
        WHERE r.quiz_id = $1 GROUP BY r.quiz_mode, r.quiz_level`,
      [result.retestQuizId],
    );
    expect(retest[0]).toMatchObject({ quiz_mode: "retest", quiz_level: 1, n: "5" });
    expect(await dashboard(auth)).toEqual({ percent: 0, python: 0 });
  });

  it("passing the re-test verifies the lower level; the gap shrinks to 1 (FR-A11, FR-B20)", async () => {
    const auth = await newLearner(2);
    const first = await submit(auth, await takeQuiz(auth), 5);

    const retest = await submit(auth, first.retestQuizId!, 3);

    expect(retest).toMatchObject({ passed: true, verifiedLevel: 1, retestLevel: null });
    expect(await dashboard(auth)).toEqual({ percent: 6, python: 1 });
    expect(await pythonOnPath(auth)).toMatchObject({ gap: 1 });
  });

  it("failing the re-test at level 1 ends at level 0 and the whole gap stays (FR-A11, FR-B02)", async () => {
    const auth = await newLearner(2);
    const first = await submit(auth, await takeQuiz(auth), 5);

    const retest = await submit(auth, first.retestQuizId!, 2);

    expect(retest).toMatchObject({ passed: false, verifiedLevel: 0, retestLevel: null, retestQuizId: null });
    expect(await dashboard(auth)).toEqual({ percent: 0, python: 0 });
    expect(await pythonOnPath(auth)).toMatchObject({ gap: 2 });
  });

  it("three failed rounds from Advanced end at level 0 and stop (FR-A11)", async () => {
    const auth = await newLearner(3);
    const first = await submit(auth, await takeQuiz(auth), 4);
    expect(first).toMatchObject({ verifiedLevel: null, retestLevel: 2 });
    const second = await submit(auth, first.retestQuizId!, 1);
    expect(second).toMatchObject({ verifiedLevel: null, retestLevel: 1 });
    const third = await submit(auth, second.retestQuizId!, 0);
    expect(third).toMatchObject({ passed: false, verifiedLevel: 0, retestLevel: null, retestQuizId: null });
    expect(await dashboard(auth)).toEqual({ percent: 0, python: 0 });
  });

  it("a retake that scores lower lowers the verified level, so the gap opens again and percent drops (FR-B20)", async () => {
    const auth = await newLearner(2);
    await submit(auth, await takeQuiz(auth), 8);
    expect(await dashboard(auth)).toEqual({ percent: 13, python: 2 });
    expect(await pythonOnPath(auth)).toBeUndefined();

    const retake = await submit(auth, await takeQuiz(auth), 5);
    const lower = await submit(auth, retake.retestQuizId!, 4);

    expect(lower).toMatchObject({ passed: true, verifiedLevel: 1 });
    expect(await dashboard(auth)).toEqual({ percent: 6, python: 1 });
    expect(await pythonOnPath(auth)).toMatchObject({ gap: 1 });
  });

  it("a quiz that was already submitted cannot be submitted again, so a level is never counted twice", async () => {
    const auth = await newLearner(2);
    const quizId = await takeQuiz(auth);
    await submit(auth, quizId, 6);
    const again = await request(app).post(`/api/v1/quiz/${quizId}/submit`).set("Authorization", auth).send({ answers: [] });
    expect(again.status).toBe(400);
    expect(await dashboard(auth)).toEqual({ percent: 13, python: 2 });
  });
});