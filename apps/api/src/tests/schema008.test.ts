import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { env } from "../config/env";
import { createTopicProgressSchema, markTopicDoneSchema } from "../modules/learning/topicProgress.schema";
import { classifyQuizResult, submitQuizScoreSchema } from "../modules/quiz/quiz.schema";

describe("Migration 008 SQL structure and TypeScript schemas", () => {
  it("distinguishes pending (NULL score) quizzes from completed quizzes in quiz.schema.ts", () => {
    expect(classifyQuizResult({ score: null, verifiedLevel: null })).toEqual({
      status: "pending",
      score: null,
      verifiedLevel: null,
    });

    expect(() => classifyQuizResult({ score: null, verifiedLevel: 2 })).toThrow();

    expect(classifyQuizResult({ score: 8, verifiedLevel: 2 })).toEqual({
      status: "completed",
      score: 8,
      verifiedLevel: 2,
    });

    expect(
      submitQuizScoreSchema.safeParse({
        quizId: randomUUID(),
        score: 0,
        verifiedLevel: 0,
      }).success,
    ).toBe(true);

    expect(
      submitQuizScoreSchema.safeParse({
        quizId: randomUUID(),
        score: -1,
        verifiedLevel: 1,
      }).success,
    ).toBe(false);

    expect(
      submitQuizScoreSchema.safeParse({
        quizId: randomUUID(),
        score: 11,
        verifiedLevel: 1,
      }).success,
    ).toBe(false);
  });

  it("validates skillKey and topicOrder >= 1 in topicProgress.schema.ts", () => {
    const valid = createTopicProgressSchema.parse({
      pathId: randomUUID(),
      skillKey: " docker ",
      topic: " Containers ",
      topicOrder: 2,
    });
    expect(valid.skillKey).toBe("docker");
    expect(valid.topic).toBe("Containers");
    expect(valid.topicOrder).toBe(2);
    expect(valid.done).toBe(false);

    expect(
      createTopicProgressSchema.safeParse({
        pathId: randomUUID(),
        skillKey: "",
        topic: "Intro",
        topicOrder: 1,
      }).success,
    ).toBe(false);

    expect(
      createTopicProgressSchema.safeParse({
        pathId: randomUUID(),
        skillKey: "python",
        topic: "Intro",
        topicOrder: 0,
      }).success,
    ).toBe(false);

    expect(
      markTopicDoneSchema.parse({
        pathId: randomUUID(),
        skillKey: "python",
        topic: "Intro",
      }),
    ).toMatchObject({ skillKey: "python", topic: "Intro", done: true });
  });

  it("contains reversible -- +up and -- +down sections in 008_phase1_schema_fixes.sql", () => {
    const sqlPath = path.join(env.repoRoot, "db", "migrations", "008_phase1_schema_fixes.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");
    const parts = sql.split(/^--\s*\+down\s*$/m);

    expect(parts).toHaveLength(2);
    const [upSql, downSql] = parts;

    expect(upSql).toMatch(/ALTER TABLE quiz_results[\s\S]*ALTER COLUMN score DROP NOT NULL/i);
    expect(upSql).toMatch(/ADD COLUMN IF NOT EXISTS skill_key text NOT NULL/i);
    expect(upSql).toMatch(/ADD COLUMN IF NOT EXISTS topic_order integer NOT NULL DEFAULT 1/i);
    expect(upSql).toMatch(/UNIQUE \(path_id, skill_key, topic\)/i);

    expect(downSql).toMatch(/WHERE score IS NULL/i);
    expect(downSql).toMatch(/RAISE EXCEPTION/i);
    expect(downSql).toMatch(/DROP COLUMN IF EXISTS topic_order/i);
    expect(downSql).toMatch(/DROP COLUMN IF EXISTS skill_key/i);
    expect(downSql).toMatch(/UNIQUE \(path_id, topic\)/i);
    expect(downSql).toMatch(/ALTER TABLE quiz_results[\s\S]*ALTER COLUMN score SET NOT NULL/i);
  });
});
