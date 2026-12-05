import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../../db/migrate";
import { ApiError } from "../../errors";
import {
  createQuiz,
  getQuizForDelivery,
  getQuizResult,
  submitQuiz,
} from "../../modules/quiz/quiz.repository";
import type { NewQuiz } from "../../modules/quiz/quiz.rules";
import { createTestDatabase, databaseAvailable, type TestDatabase } from "../helpers/testDb";

let db: TestDatabase | null = null;
let learnerA = "";
let learnerB = "";
let skillId = "";

beforeAll(async () => {
  if (!(await databaseAvailable())) return;
  db = await createTestDatabase();
  await migrate(db.pool);
  const users = await db.pool.query<{ user_id: string }>(
    `INSERT INTO users (email, login_provider)
     VALUES ('a@test.dev', 'email'), ('b@test.dev', 'google') RETURNING user_id`,
  );
  [learnerA, learnerB] = users.rows.map((r) => r.user_id);
  const skills = await db.pool.query<{ skill_id: string }>(
    "INSERT INTO skills (skill_key, skill_name) VALUES ('git', 'Git') RETURNING skill_id",
  );
  skillId = skills.rows[0].skill_id;
});

afterAll(async () => {
  await db?.drop();
});

function itDb(name: string, fn: (db: TestDatabase) => Promise<void>) {
  it(name, async (ctx) => {
    if (!db) return ctx.skip();
    await fn(db);
  });
}

function newQuiz(studentId = learnerA): NewQuiz {
  return {
    studentId,
    skillId,
    quizType: "initial",
    testedLevel: 2,
    questions: Array.from({ length: 10 }, (_, i) => ({
      prompt: `Git question ${i + 1}?`,
      options: [`right ${i}`, `wrong a ${i}`, `wrong b ${i}`, `wrong c ${i}`],
      correctOption: 0,
      explanation: `Option 0 is right for question ${i + 1}`,
    })),
  };
}

async function expectApiError(promise: Promise<unknown>, status: number) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error, `expected HTTP ${status}`).toBeInstanceOf(ApiError);
  expect((error as ApiError).status).toBe(status);
}

const ANSWER_FIELDS = /correct|answer|explanation|selected/i;

/** Wait until `count` sessions in this database are blocked on a row lock. */
async function waitForLockWaiters(db: TestDatabase, count: number, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const { rows } = await db.pool.query<{ waiting: number }>(
      `SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    if (rows[0].waiting >= count) return;
    if (Date.now() > deadline) throw new Error(`only ${rows[0].waiting} of ${count} racers reached the lock`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe("quiz tables in PostgreSQL (SRS 7.1, DT-09)", () => {
  itDb("refuses a quiz result for a learner who does not exist (TC-72)", async (db) => {
    await expect(
      db.pool.query("INSERT INTO quiz_results (student_id, skill_id) VALUES (gen_random_uuid(), $1)", [
        skillId,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
  });

  itDb("refuses a quiz result for a skill that does not exist", async (db) => {
    await expect(
      db.pool.query("INSERT INTO quiz_results (student_id, skill_id) VALUES ($1, gen_random_uuid())", [
        learnerA,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
  });

  itDb("refuses a question that belongs to no quiz", async (db) => {
    await expect(
      db.pool.query(
        `INSERT INTO quiz_questions (quiz_id, kind, prompt, options, correct_option)
         VALUES (gen_random_uuid(), 'skill_quiz', 'Q?', '["a","b","c","d"]', 0)`,
      ),
    ).rejects.toMatchObject({ code: "23503" });
  });

  itDb("starts a quiz with score 0 and no submission time", async (db) => {
    const { rows } = await db.pool.query(
      `INSERT INTO quiz_results (student_id, skill_id, quiz_type, tested_level, question_count)
       VALUES ($1, $2, 'retest', 1, 5) RETURNING score, submitted_at`,
      [learnerA, skillId],
    );
    expect(rows[0]).toEqual({ score: 0, submitted_at: null });
  });

  it.for([
    ["a score on a quiz not yet submitted", "score, question_count) VALUES ($1, $2, 3, 10)"],
    ["a score above the question count", "score, question_count, submitted_at) VALUES ($1, $2, 6, 5, now())"],
    ["a skill quiz with 5 questions", "quiz_type, question_count) VALUES ($1, $2, 'initial', 5)"],
    ["a re-test with 10 questions", "quiz_type, question_count) VALUES ($1, $2, 'retest', 10)"],
    ["an unknown quiz type", "quiz_type) VALUES ($1, $2, 'final_exam')"],
    ["a tested level of 0", "tested_level) VALUES ($1, $2, 0)"],
  ])("refuses %s", async ([, tail], ctx) => {
    if (!db) return ctx.skip();
    await expect(
      db.pool.query(`INSERT INTO quiz_results (student_id, skill_id, ${tail}`, [learnerA, skillId]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it.for([
    ["three options", `'["a","b","c"]', 0, 1`],
    ["options that are not a list", `'{"a":1}', 0, 1`],
    ["a correct option of 4", `'["a","b","c","d"]', 4, 1`],
    ["a position of 11", `'["a","b","c","d"]', 0, 11`],
  ])("refuses a question with %s", async ([, values], ctx) => {
    if (!db) return ctx.skip();
    const quiz = await createQuiz(db.pool, newQuiz());
    await expect(
      db.pool.query(
        `INSERT INTO quiz_questions (quiz_id, kind, prompt, options, correct_option, position)
         VALUES ($1, 'skill_quiz', 'Q?', ${values})`,
        [quiz.quizId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  itDb("refuses two questions at the same position in one quiz", async (db) => {
    const quiz = await createQuiz(db.pool, newQuiz());
    await expect(
      db.pool.query(
        `INSERT INTO quiz_questions (quiz_id, kind, prompt, options, correct_option, position)
         VALUES ($1, 'skill_quiz', 'Q?', '["a","b","c","d"]', 0, 1)`,
        [quiz.quizId],
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });

  itDb("gives the delivery view no answer columns at all (DT-08)", async (db) => {
    const { rows } = await db.pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'quiz_questions_public' ORDER BY ordinal_position`,
    );
    expect(rows.map((r) => r.column_name)).toEqual([
      "question_id",
      "quiz_id",
      "position",
      "kind",
      "prompt",
      "options",
    ]);
  });

  itDb("deletes a learner's quizzes and questions with the learner (own data only)", async (db) => {
    const { rows } = await db.pool.query<{ user_id: string }>(
      "INSERT INTO users (email, login_provider) VALUES ('gone@test.dev', 'email') RETURNING user_id",
    );
    const quiz = await createQuiz(db.pool, newQuiz(rows[0].user_id));
    await db.pool.query("DELETE FROM users WHERE user_id = $1", [rows[0].user_id]);
    const left = await db.pool.query("SELECT 1 FROM quiz_questions WHERE quiz_id = $1", [quiz.quizId]);
    expect(left.rowCount).toBe(0);
  });
});

describe("quiz repository keeps the answer key on the server (DT-08, FR-A09, FR-B29)", () => {
  itDb("saves the key but returns the new quiz without it", async (db) => {
    const quiz = await createQuiz(db.pool, newQuiz());
    expect(quiz.questions).toHaveLength(10);
    expect(JSON.stringify(quiz)).not.toMatch(ANSWER_FIELDS);

    const stored = await db.pool.query(
      "SELECT correct_option FROM quiz_questions WHERE quiz_id = $1",
      [quiz.quizId],
    );
    expect(stored.rows.every((r) => r.correct_option === 0)).toBe(true);
  });

  itDb("delivers the quiz to its owner in question order with no answers (TC-71)", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    const delivered = await getQuizForDelivery(db.pool, {
      quizId: created.quizId,
      studentId: learnerA,
    });
    expect(delivered.questions.map((q) => q.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(delivered.questions[0].prompt).toBe("Git question 1?");
    expect(JSON.stringify(delivered)).not.toMatch(ANSWER_FIELDS);
  });

  itDb("refuses another learner's quiz with 403 (NFR-13)", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    await expectApiError(
      getQuizForDelivery(db.pool, { quizId: created.quizId, studentId: learnerB }),
      403,
    );
  });

  it.for(["9b2f3c1d-0000-4000-8000-000000000000", "not-a-uuid", "'; DROP TABLE users; --"])(
    "answers 404 for quiz id %s",
    async (quizId, ctx) => {
      if (!db) return ctx.skip();
      await expectApiError(getQuizForDelivery(db.pool, { quizId, studentId: learnerA }), 404);
    },
  );

  itDb("refuses the result before the quiz is submitted with 409", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    await expectApiError(getQuizResult(db.pool, { quizId: created.quizId, studentId: learnerA }), 409);
  });

  itDb("scores on the server and saves every selected option (FR-A10)", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    const answers = created.questions.map((q, i) => ({
      questionId: q.questionId,
      selectedOption: i < 6 ? 0 : 1,
      score: 10,
    }));
    const outcome = await submitQuiz(db.pool, {
      quizId: created.quizId,
      studentId: learnerA,
      answers,
    });
    expect(outcome).toMatchObject({ quizId: created.quizId, score: 6, questionCount: 10 });

    const saved = await db.pool.query(
      "SELECT selected_option FROM quiz_questions WHERE quiz_id = $1 ORDER BY position",
      [created.quizId],
    );
    expect(saved.rows.map((r) => r.selected_option)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  });

  itDb("returns answers and explanations only after submission", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    await submitQuiz(db.pool, {
      quizId: created.quizId,
      studentId: learnerA,
      answers: created.questions.map((q) => ({ questionId: q.questionId, selectedOption: 0 })),
    });
    const result = await getQuizResult(db.pool, { quizId: created.quizId, studentId: learnerA });
    expect(result.score).toBe(10);
    expect(result.submittedAt).toBeInstanceOf(Date);
    expect(result.questions[0]).toMatchObject({
      position: 1,
      selectedOption: 0,
      correctOption: 0,
      explanation: "Option 0 is right for question 1",
    });
  });

  itDb("refuses a second submission with 409, so answers cannot change after the result", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    const answers = created.questions.map((q) => ({ questionId: q.questionId, selectedOption: 1 }));
    await submitQuiz(db.pool, { quizId: created.quizId, studentId: learnerA, answers });
    const better = answers.map((a) => ({ ...a, selectedOption: 0 }));
    await expectApiError(
      submitQuiz(db.pool, { quizId: created.quizId, studentId: learnerA, answers: better }),
      409,
    );
    const result = await getQuizResult(db.pool, { quizId: created.quizId, studentId: learnerA });
    expect(result.score).toBe(0);
  });

  itDb("accepts exactly one of eight submissions in flight at the same moment", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    const RACERS = 8;

    // A gate transaction holds the quiz row, so every racer is in flight before any
    // can finish. Without it the first racer commits before the others even connect.
    const gate = await db.pool.connect();
    await gate.query("BEGIN");
    await gate.query("SELECT 1 FROM quiz_results WHERE quiz_id = $1 FOR UPDATE", [created.quizId]);

    // Each racer picks different answers, so a lost update would change the saved score.
    const racing = Promise.allSettled(
      Array.from({ length: RACERS }, (_, racer) =>
        submitQuiz(db.pool, {
          quizId: created.quizId,
          studentId: learnerA,
          answers: created.questions.map((q, i) => ({
            questionId: q.questionId,
            selectedOption: i < racer ? 0 : 1,
          })),
        }),
      ),
    );
    await waitForLockWaiters(db, RACERS);
    await gate.query("ROLLBACK");
    gate.release();

    const outcomes = await racing;
    const won = outcomes.filter(
      (o): o is PromiseFulfilledResult<Awaited<ReturnType<typeof submitQuiz>>> =>
        o.status === "fulfilled",
    );
    expect(won).toHaveLength(1);
    for (const lost of outcomes.filter((o) => o.status === "rejected")) {
      expect(((lost as PromiseRejectedResult).reason as ApiError).status).toBe(409);
    }
    const result = await getQuizResult(db.pool, { quizId: created.quizId, studentId: learnerA });
    expect(result.score).toBe(won[0].value.score);
    expect(result.questions.filter((q) => q.selectedOption === 0)).toHaveLength(won[0].value.score);
  });

  itDb("refuses answers that belong to another quiz", async (db) => {
    const mine = await createQuiz(db.pool, newQuiz());
    const other = await createQuiz(db.pool, newQuiz());
    const answers = mine.questions.map((q) => ({ questionId: q.questionId, selectedOption: 0 }));
    answers[9] = { questionId: other.questions[0].questionId, selectedOption: 0 };
    await expectApiError(
      submitQuiz(db.pool, { quizId: mine.quizId, studentId: learnerA, answers }),
      400,
    );
  });

  itDb("refuses another learner submitting or reading your quiz (403)", async (db) => {
    const created = await createQuiz(db.pool, newQuiz());
    const answers = created.questions.map((q) => ({ questionId: q.questionId, selectedOption: 0 }));
    await expectApiError(
      submitQuiz(db.pool, { quizId: created.quizId, studentId: learnerB, answers }),
      403,
    );
    await submitQuiz(db.pool, { quizId: created.quizId, studentId: learnerA, answers });
    await expectApiError(getQuizResult(db.pool, { quizId: created.quizId, studentId: learnerB }), 403);
  });

  itDb("refuses a quiz for a learner who does not exist with 404, not a crash", async (db) => {
    await expectApiError(createQuiz(db.pool, newQuiz("9b2f3c1d-0000-4000-8000-000000000001")), 404);
  });
});
