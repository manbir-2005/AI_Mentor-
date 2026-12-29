import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "../config/env";
import { closePool, getPool, query, withTransaction } from "../db/pool";
import { createPgTopicProgressRepository } from "../modules/learning/topicProgress.repository";
import { createPgQuizRepository } from "../modules/quiz/quiz.repository";
import { classifyQuizResult } from "../modules/quiz/quiz.schema";

const runPgTests = process.env.RUN_PG_TESTS === "1";

function loadMigration008Parts(): { up: string; down: string } {
  const filePath = path.join(env.repoRoot, "db", "migrations", "008_phase1_schema_fixes.sql");
  const sql = fs.readFileSync(filePath, "utf8");
  const [up = "", down = ""] = sql.split(/^--\s*\+down\s*$/m);
  return { up, down };
}

describe.runIf(runPgTests)("Migration 008 — Real PostgreSQL schema & repository integration", () => {
  const runId = randomUUID().slice(0, 8);
  const testEmail = `schema008.${runId}@pg-test.local`;
  const skillKeyA = `skill_a_${runId}`;
  const skillKeyB = `skill_b_${runId}`;
  const roleName = `Role_${runId}`;

  const quizRepo = createPgQuizRepository();
  const topicRepo = createPgTopicProgressRepository();
  const { up: migration008Up, down: migration008Down } = loadMigration008Parts();

  let userId: string;
  let skillId: string;
  let roleId: string;
  let pathId: string;

  beforeAll(async () => {
    const scoreCol = await query<{ is_nullable: string }>(
      `SELECT is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'quiz_results' AND column_name = 'score'`,
    );
    expect(scoreCol[0]?.is_nullable).toBe("YES");

    const topicCols = await query<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'topic_progress'`,
    );
    const colSet = new Set(topicCols.map((c) => c.column_name));
    expect(colSet.has("skill_key")).toBe(true);
    expect(colSet.has("topic_order")).toBe(true);

    const [user] = await query<{ user_id: string }>(
      `INSERT INTO users (email, login_provider)
       VALUES ($1, 'email')
       RETURNING user_id`,
      [testEmail],
    );
    userId = user.user_id;

    const [skill] = await query<{ skill_id: string }>(
      `INSERT INTO skills (skill_key, skill_name)
       VALUES ($1, 'Schema Fix Skill')
       RETURNING skill_id`,
      [skillKeyA],
    );
    skillId = skill.skill_id;

    const [role] = await query<{ role_id: string }>(
      `INSERT INTO roles (role_name, description)
       VALUES ($1, 'Test role')
       RETURNING role_id`,
      [roleName],
    );
    roleId = role.role_id;

    const [lp] = await query<{ path_id: string }>(
      `INSERT INTO learning_path (student_id, role_id, progress)
       VALUES ($1, $2, 0)
       RETURNING path_id`,
      [userId, roleId],
    );
    pathId = lp.path_id;
  });

  afterAll(async () => {
    await query(`DELETE FROM learning_path WHERE path_id = $1`, [pathId]);
    await query(`DELETE FROM roles WHERE role_id = $1`, [roleId]);
    await query(`DELETE FROM quiz_results WHERE student_id = $1`, [userId]);
    await query(`DELETE FROM skills WHERE skill_id = $1`, [skillId]);
    await query(`DELETE FROM users WHERE user_id = $1`, [userId]);
    await closePool();
  });

  it("creates a quiz_results row with NULL score and later records a numeric score", async () => {
    const pending = await quizRepo.createPendingQuiz({ studentId: userId, skillId });
    expect(pending.score).toBeNull();
    expect(pending.verifiedLevel).toBeNull();
    expect(classifyQuizResult(pending)).toEqual({
      status: "pending",
      score: null,
      verifiedLevel: null,
    });

    const completed = await quizRepo.completeQuiz({
      quizId: pending.quizId,
      score: 7,
      verifiedLevel: 2,
    });
    expect(completed?.score).toBe(7);
    expect(completed?.verifiedLevel).toBe(2);
    expect(classifyQuizResult(completed!)).toEqual({
      status: "completed",
      score: 7,
      verifiedLevel: 2,
    });

    await query(`DELETE FROM quiz_results WHERE quiz_id = $1`, [pending.quizId]);
  });

  it("allows same topic across different skills, rejects duplicate (path_id, skill_key, topic), and orders by topic_order", async () => {
    const t1 = await topicRepo.createTopic({
      pathId,
      skillKey: skillKeyA,
      topic: "Introduction",
      topicOrder: 2,
    });
    const t2 = await topicRepo.createTopic({
      pathId,
      skillKey: skillKeyA,
      topic: "Core Concepts",
      topicOrder: 1,
    });
    const t3 = await topicRepo.createTopic({
      pathId,
      skillKey: skillKeyB,
      topic: "Introduction",
      topicOrder: 1,
    });

    expect(t1.topicOrder).toBe(2);
    expect(t3.topic).toBe("Introduction");
    expect(t3.skillKey).toBe(skillKeyB);

    await expect(
      topicRepo.createTopic({
        pathId,
        skillKey: skillKeyA,
        topic: "Introduction",
        topicOrder: 3,
      }),
    ).rejects.toMatchObject({ code: "23505" });

    await expect(
      query(
        `INSERT INTO topic_progress (path_id, skill_key, topic, topic_order)
         VALUES ($1, $2, 'Invalid Order', 0)`,
        [pathId, skillKeyA],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    const orderedSkillA = await topicRepo.listByPathAndSkill(pathId, skillKeyA);
    expect(orderedSkillA.map((row) => [row.topicOrder, row.topic])).toEqual([
      [1, "Core Concepts"],
      [2, "Introduction"],
    ]);

    const updated = await topicRepo.markTopicDone({
      pathId,
      skillKey: skillKeyA,
      topic: "Core Concepts",
      done: true,
    });
    expect(updated?.done).toBe(true);

    const stillOpenSkillB = await topicRepo.listByPathAndSkill(pathId, skillKeyB);
    expect(stillOpenSkillB[0].done).toBe(false);

    await query(`DELETE FROM topic_progress WHERE path_id = $1`, [pathId]);
  });

  it("fails rollback safely when NULL quiz_results scores exist, preserves numeric scores, and rolls back + reapplies cleanly", async () => {
    const completedBefore = await query<{ quiz_id: string; score: number }>(
      `INSERT INTO quiz_results (student_id, skill_id, score, verified_level)
       VALUES ($1, $2, 8, 2)
       RETURNING quiz_id, score`,
      [userId, skillId],
    );
    const pending = await quizRepo.createPendingQuiz({ studentId: userId, skillId });

    // 1) Rollback must refuse to proceed while a NULL score exists and leave the row untouched.
    await expect(
      withTransaction(async (client) => {
        await client.query(migration008Down);
      }),
    ).rejects.toThrow(/NULL score/i);

    const preserved = await quizRepo.findById(pending.quizId);
    expect(preserved).not.toBeNull();
    expect(preserved?.score).toBeNull();

    // Remove only the pending NULL-score test row; keep completedBefore to verify rollback preservation.
    await query(`DELETE FROM quiz_results WHERE quiz_id = $1`, [pending.quizId]);

    // 2) Clean rollback and re-application of migration 008 on a single connection.
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      // A used database (any learner who marked a topic done or left a quiz open) would block 008
      // down/up. Clear those rows inside this transaction only: the ROLLBACK below puts them back.
      await client.query("DELETE FROM topic_progress");
      await client.query("DELETE FROM quiz_results WHERE score IS NULL");
      await client.query(migration008Down);

      const scoreDown = await client.query<{ is_nullable: string }>(
        `SELECT is_nullable FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'quiz_results' AND column_name = 'score'`,
      );
      expect(scoreDown.rows[0]?.is_nullable).toBe("NO");

      const colsDown = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'topic_progress'`,
      );
      const downSet = new Set(colsDown.rows.map((r) => r.column_name));
      expect(downSet.has("skill_key")).toBe(false);
      expect(downSet.has("topic_order")).toBe(false);

      // Existing numeric score row survives rollback and re-application intact.
      const survivedScore = await client.query<{ score: number }>(
        `SELECT score FROM quiz_results WHERE quiz_id = $1`,
        [completedBefore[0].quiz_id],
      );
      expect(survivedScore.rows[0]?.score).toBe(8);

      // Pre-008 topic_progress rows lacking skill_key must cause migration 008 up to abort safely.
      await client.query(`SAVEPOINT before_legacy_topic_check`);
      await client.query(
        `INSERT INTO topic_progress (path_id, topic, done) VALUES ($1, 'Legacy Row', false)`,
        [pathId],
      );
      await expect(client.query(migration008Up)).rejects.toThrow(/existing row/i);
      await client.query(`ROLLBACK TO SAVEPOINT before_legacy_topic_check`);

      await client.query(migration008Up);

      const scoreUp = await client.query<{ is_nullable: string }>(
        `SELECT is_nullable FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'quiz_results' AND column_name = 'score'`,
      );
      expect(scoreUp.rows[0]?.is_nullable).toBe("YES");

      const colsUp = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'topic_progress'`,
      );
      const upSet = new Set(colsUp.rows.map((r) => r.column_name));
      expect(upSet.has("skill_key")).toBe(true);
      expect(upSet.has("topic_order")).toBe(true);
      // Never commit: the test proves down + up inside one transaction and leaves the shared database as it was.
      await client.query("ROLLBACK");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
      await query(`DELETE FROM quiz_results WHERE quiz_id = $1`, [completedBefore[0].quiz_id]);
    }
  });
});
