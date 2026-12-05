import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "../../config/env";
import { appliedMigrations, baseline, migrate } from "../../db/migrate";
import { parseMigration } from "../../db/migrations";
import { createTestDatabase, databaseAvailable, type TestDatabase } from "../helpers/testDb";

const migrationsDir = path.join(env.repoRoot, "db", "migrations");
const allFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
const newest = allFiles.at(-1)!;

let available = false;
const opened: TestDatabase[] = [];

beforeAll(async () => {
  available = await databaseAvailable();
});

afterAll(async () => {
  await Promise.all(opened.map((db) => db.drop()));
});

/** Each test gets its own empty database so they can run in any order. */
function itDb(name: string, fn: (db: TestDatabase) => Promise<void>) {
  it(name, async (ctx) => {
    if (!available) return ctx.skip();
    const db = await createTestDatabase();
    opened.push(db);
    await fn(db);
  });
}

async function columns(db: TestDatabase, table: string): Promise<string[]> {
  const { rows } = await db.pool.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position",
    [table],
  );
  return rows.map((r) => r.column_name);
}

describe("migration runner on a database copy (DT-06, SRS 7.6, TC-69)", () => {
  itDb("applies every migration to an empty database and records each one", async (db) => {
    const ran = await migrate(db.pool);
    expect(ran).toEqual(allFiles);
    expect(await appliedMigrations(db.pool)).toEqual(allFiles);
  });

  itDb("does nothing when run a second time", async (db) => {
    await migrate(db.pool);
    expect(await migrate(db.pool)).toEqual([]);
  });

  itDb("rolls back only the newest migration and keeps learner data", async (db) => {
    await migrate(db.pool);
    await db.pool.query(
      "INSERT INTO users (email, login_provider) VALUES ('keep@test.dev', 'email')",
    );

    expect(await migrate(db.pool, { direction: "down" })).toEqual([newest]);
    expect(await appliedMigrations(db.pool)).toEqual(allFiles.slice(0, -1));
    const users = await db.pool.query("SELECT email FROM users");
    expect(users.rows).toEqual([{ email: "keep@test.dev" }]);

    expect(await migrate(db.pool)).toEqual([newest]);
    expect((await db.pool.query("SELECT count(*)::int AS n FROM users")).rows[0].n).toBe(1);
  });

  itDb("rolls everything back only when asked for all, then rebuilds", async (db) => {
    await migrate(db.pool);
    const rolledBack = await migrate(db.pool, { direction: "down", steps: "all" });
    expect(rolledBack).toEqual([...allFiles].reverse());
    expect(await columns(db, "users")).toEqual([]);
    expect(await migrate(db.pool)).toEqual(allFiles);
  });

  itDb("refuses to run when an applied migration file was edited afterwards", async (db) => {
    await migrate(db.pool);
    await db.pool.query(
      "UPDATE schema_migrations SET checksum = 'edited' WHERE filename = $1",
      [allFiles[0]],
    );
    await expect(migrate(db.pool)).rejects.toThrow(/changed after it was applied/);
  });

  itDb("rolls back a failing migration whole and records nothing for it", async (db) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-mentor-migrations-"));
    try {
      fs.writeFileSync(
        path.join(dir, "001_ok.sql"),
        "CREATE TABLE ok_table (id int);\n-- +down\nDROP TABLE ok_table;\n",
      );
      fs.writeFileSync(
        path.join(dir, "002_broken.sql"),
        "CREATE TABLE half_done (id int);\nSELECT * FROM no_such_table;\n-- +down\nDROP TABLE half_done;\n",
      );
      await expect(migrate(db.pool, { dir })).rejects.toThrow(/002_broken\.sql/);
      expect(await appliedMigrations(db.pool)).toEqual(["001_ok.sql"]);
      expect(await columns(db, "ok_table")).toEqual(["id"]);
      expect(await columns(db, "half_done")).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  itDb("lets only one migrator run at a time", async (db) => {
    const [first, second] = await Promise.all([migrate(db.pool), migrate(db.pool)]);
    expect([...first, ...second].sort()).toEqual(allFiles);
    expect(await appliedMigrations(db.pool)).toEqual(allFiles);
  });

  itDb("asks for a baseline when tables exist but no history does", async (db) => {
    // A database built by the old runner, which kept no history table.
    for (const file of allFiles.slice(0, 6)) {
      const { up } = parseMigration(file, fs.readFileSync(path.join(migrationsDir, file), "utf8"));
      await db.pool.query(up);
    }
    await expect(migrate(db.pool)).rejects.toThrow(/no migration history.*baseline/i);

    expect(await baseline(db.pool, allFiles[5])).toEqual(allFiles.slice(0, 6));
    expect(await migrate(db.pool)).toEqual(allFiles.slice(6));
  });

  itDb("refuses a baseline on a database that already has history", async (db) => {
    await migrate(db.pool);
    await expect(baseline(db.pool, allFiles[5])).rejects.toThrow(/already has migration history/);
  });
});

describe("007 quiz flow migration keeps existing quiz data (DT-06, SRS 7.6 rule 3)", () => {
  itDb("an old quiz result survives 007 up and down unchanged", async (db) => {
    await migrate(db.pool);
    await migrate(db.pool, { direction: "down" });

    const { rows: users } = await db.pool.query<{ user_id: string }>(
      "INSERT INTO users (email, login_provider) VALUES ('old@test.dev', 'email') RETURNING user_id",
    );
    const { rows: skills } = await db.pool.query<{ skill_id: string }>(
      "INSERT INTO skills (skill_key, skill_name) VALUES ('git', 'Git') RETURNING skill_id",
    );
    const { rows: quizzes } = await db.pool.query<{ quiz_id: string }>(
      "INSERT INTO quiz_results (student_id, skill_id, score, verified_level) VALUES ($1, $2, 7, 2) RETURNING quiz_id",
      [users[0].user_id, skills[0].skill_id],
    );
    await db.pool.query(
      `INSERT INTO quiz_questions (quiz_id, kind, prompt, options, correct_option, explanation)
       VALUES ($1, 'skill_quiz', 'What does git add do?', '["Stages","Commits","Pushes","Merges"]', 0, 'It stages')`,
      [quizzes[0].quiz_id],
    );
    const snapshot = async () => ({
      results: (await db.pool.query("SELECT * FROM quiz_results ORDER BY quiz_id")).rows,
      questions: (await db.pool.query("SELECT * FROM quiz_questions ORDER BY question_id")).rows,
    });
    const before = await snapshot();

    expect(await migrate(db.pool)).toEqual([newest]);
    const migrated = await db.pool.query(
      "SELECT score, submitted_at IS NOT NULL AS submitted, question_count FROM quiz_results",
    );
    expect(migrated.rows).toEqual([{ score: 7, submitted: true, question_count: 10 }]);

    await migrate(db.pool, { direction: "down" });
    expect(await snapshot()).toEqual(before);
  });
});
