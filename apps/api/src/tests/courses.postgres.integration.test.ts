import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { env } from "../config/env";
import { migrate } from "../db/migrate";
import { closePool, getPool } from "../db/pool";
import {
  getDefaultCoursesDir,
  isSeedCliEntrypoint,
  loadCourseSeeds,
  seedCourses,
  validateCourseSeed,
} from "../db/seedDb";

const runPgTests = process.env.RUN_PG_TESTS === "1";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const HASH_C = "c".repeat(64);
const HASH_DRAFT = "d".repeat(64);

function buildDbUrl(baseUrl: string, dbName: string): string {
  const url = new URL(baseUrl);
  url.pathname = `/${dbName}`;
  return url.toString();
}

function makeCourseFixture(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: "linux-basics",
    title: "Linux Basics",
    domain: "systems",
    source_sha256: HASH_A,
    licence: "CC-BY-4.0",
    status: "approved",
    topics: [
      {
        topic_key: "linux_navigation",
        title: "Filesystem Navigation",
        skill_key: "linux_cli",
        level: 1,
        position: 1,
        summary: "Navigate directories using pwd, ls, and cd.",
        pages: [{ title: "Paths", body: "Absolute and relative paths." }],
      },
      {
        topic_key: "linux_permissions",
        title: "File Permissions",
        skill_key: "linux_cli",
        level: 2,
        position: 2,
        summary: "Read and update POSIX permission bits.",
        pages: [{ title: "chmod basics", body: "Understand r, w, and x flags." }],
      },
    ],
    ...overrides,
  };
}

function writeJson(dir: string, filename: string, value: unknown): string {
  const fullPath = path.join(dir, filename);
  fs.writeFileSync(fullPath, JSON.stringify(value, null, 2), "utf8");
  return fullPath;
}

function withTempDir(fn: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-mentor-courses-"));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe("Course seed validation (T2-1)", () => {
  it("does not run seedDb CLI automatically when imported in tests", () => {
    expect(isSeedCliEntrypoint()).toBe(false);
    expect(isSeedCliEntrypoint(["node"], undefined, undefined, undefined)).toBe(false);
  });

  it("returns empty array when courses directory does not exist", () => {
    const missingDir = path.join(os.tmpdir(), `ai-mentor-missing-${randomUUID()}`);
    expect(loadCourseSeeds(missingDir)).toEqual([]);
  });

  it("skips draft courses and rejects unsupported status values", () => {
    expect(validateCourseSeed(makeCourseFixture({ status: "draft", source_sha256: HASH_DRAFT }))).toBeNull();
    expect(() => validateCourseSeed(makeCourseFixture({ status: "pending" }))).toThrow(/status/i);
    expect(() => validateCourseSeed(makeCourseFixture({ status: undefined }))).toThrow(/status/i);
  });

  it("validates the repository sample approved course file", () => {
    const courses = loadCourseSeeds(getDefaultCoursesDir());
    expect(courses.length).toBeGreaterThanOrEqual(1);
    const sample = courses.find((course) => course.slug === "intro-to-linux-cli");
    expect(sample).toBeDefined();
    expect(sample!.status).toBe("approved");
    expect(sample!.topics.length).toBeGreaterThanOrEqual(2);
    expect(sample!.source_sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects missing required fields, bad SHA-256 hashes, invalid keys, levels, and positions", () => {
    expect(() => validateCourseSeed(makeCourseFixture({ slug: "" }))).toThrow(/slug/i);
    expect(() => validateCourseSeed(makeCourseFixture({ slug: "Invalid Slug!" }))).toThrow(/slug/i);
    expect(() => validateCourseSeed(makeCourseFixture({ title: "   " }))).toThrow(/title/i);
    expect(() => validateCourseSeed(makeCourseFixture({ domain: "" }))).toThrow(/domain/i);
    expect(() => validateCourseSeed(makeCourseFixture({ licence: "" }))).toThrow(/licence/i);
    expect(() => validateCourseSeed(makeCourseFixture({ source_sha256: "abc123" }))).toThrow(/source_sha256/i);
    expect(() => validateCourseSeed(makeCourseFixture({ source_sha256: "A".repeat(64) }))).toThrow(/source_sha256/i);
    expect(() => validateCourseSeed(makeCourseFixture({ topics: [] }))).toThrow(/topics/i);

    const baseTopics = (makeCourseFixture().topics as Record<string, unknown>[]);
    expect(() =>
      validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], topic_key: "Bad-Key" }] })),
    ).toThrow(/topic_key/i);
    expect(() =>
      validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], skill_key: "Bad Skill" }] })),
    ).toThrow(/skill_key/i);

    for (const badLevel of [0, 4, 1.5, "1"]) {
      expect(() =>
        validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], level: badLevel }] })),
      ).toThrow(/level/i);
    }
    for (const badPos of [0, -1, 1.5, "1"]) {
      expect(() =>
        validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], position: badPos }] })),
      ).toThrow(/position/i);
    }
  });

  it("rejects duplicate positions and duplicate topic keys within a course", () => {
    const baseTopics = makeCourseFixture().topics as Record<string, unknown>[];
    expect(() =>
      validateCourseSeed(
        makeCourseFixture({
          topics: [
            baseTopics[0],
            { ...baseTopics[1], position: 1 },
          ],
        }),
      ),
    ).toThrow(/duplicate position/i);

    expect(() =>
      validateCourseSeed(
        makeCourseFixture({
          topics: [
            baseTopics[0],
            { ...baseTopics[1], topic_key: baseTopics[0].topic_key },
          ],
        }),
      ),
    ).toThrow(/duplicate topic_key/i);
  });

  it("rejects duplicate slugs, duplicate hashes, and conflicting shared topic metadata across files", () => {
    withTempDir((dir) => {
      writeJson(dir, "a.json", makeCourseFixture({ slug: "course-a", source_sha256: HASH_A }));
      writeJson(dir, "b.json", makeCourseFixture({ slug: "course-a", source_sha256: HASH_B }));
      expect(() => loadCourseSeeds(dir)).toThrow(/duplicate.*slug/i);
    });

    withTempDir((dir) => {
      writeJson(dir, "a.json", makeCourseFixture({ slug: "course-a", source_sha256: HASH_A }));
      writeJson(dir, "b.json", makeCourseFixture({ slug: "course-b", source_sha256: HASH_A }));
      expect(() => loadCourseSeeds(dir)).toThrow(/duplicate.*source_sha256/i);
    });

    withTempDir((dir) => {
      writeJson(dir, "a.json", makeCourseFixture({ slug: "course-a", source_sha256: HASH_A }));
      const conflictingTopic = {
        ...(makeCourseFixture().topics as Record<string, unknown>[])[0],
        level: 3,
      };
      writeJson(
        dir,
        "b.json",
        makeCourseFixture({ slug: "course-b", source_sha256: HASH_B, topics: [conflictingTopic] }),
      );
      expect(() => loadCourseSeeds(dir)).toThrow(/conflict.*topic_key/i);
    });
  });
});

describe.runIf(runPgTests)("Course tables and seeding (T2-1) — Dedicated PostgreSQL", () => {
  const originalDatabaseUrl = env.databaseUrl;
  const adminUrl = buildDbUrl(originalDatabaseUrl, "postgres");
  const testDbName = `ai_mentor_courses_${randomUUID().slice(0, 8)}`;
  const testDbUrl = buildDbUrl(originalDatabaseUrl, testDbName);

  let adminPool: Pool;
  let tempCoursesDir: string;

  async function resetAndMigrate(): Promise<void> {
    await closePool();
    const pool = getPool();
    await pool.query(`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`);
    await migrate("up");
    await pool.query(
      `INSERT INTO skills (skill_key, skill_name)
       VALUES ('linux_cli', 'Linux CLI'), ('networking', 'Networking')
       ON CONFLICT (skill_key) DO NOTHING`,
    );
  }

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: adminUrl, max: 2 });
    await adminPool.query(`CREATE DATABASE ${testDbName}`);
    env.databaseUrl = testDbUrl;
  });

  beforeEach(async () => {
    tempCoursesDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-mentor-courses-pg-"));
    await resetAndMigrate();
  });

  afterEach(() => {
    if (tempCoursesDir && fs.existsSync(tempCoursesDir)) {
      fs.rmSync(tempCoursesDir, { recursive: true, force: true });
    }
  });

  afterAll(async () => {
    await closePool();
    env.databaseUrl = originalDatabaseUrl;
    await adminPool.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [testDbName],
    );
    await adminPool.query(`DROP DATABASE IF EXISTS ${testDbName}`);
    await adminPool.end();
  });

  it("loads the approved sample course into courses, topics, and course_topics idempotently", async () => {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const first = await seedCourses(client, getDefaultCoursesDir());
      await client.query("COMMIT");

      expect(first.coursesInserted).toBeGreaterThanOrEqual(1);
      expect(first.topicsInserted).toBeGreaterThanOrEqual(2);
      expect(first.courseTopicsInserted).toBeGreaterThanOrEqual(2);

      const snapshotBefore = {
        courses: (await client.query(`SELECT * FROM courses ORDER BY slug`)).rows,
        topics: (await client.query(`SELECT * FROM topics ORDER BY topic_key`)).rows,
        courseTopics: (
          await client.query(`SELECT * FROM course_topics ORDER BY course_id, position`)
        ).rows,
      };

      await client.query("BEGIN");
      const second = await seedCourses(client, getDefaultCoursesDir());
      await client.query("COMMIT");

      expect(second.coursesInserted).toBe(0);
      expect(second.topicsInserted).toBe(0);
      expect(second.courseTopicsInserted).toBe(0);

      const snapshotAfter = {
        courses: (await client.query(`SELECT * FROM courses ORDER BY slug`)).rows,
        topics: (await client.query(`SELECT * FROM topics ORDER BY topic_key`)).rows,
        courseTopics: (
          await client.query(`SELECT * FROM course_topics ORDER BY course_id, position`)
        ).rows,
      };

      expect(snapshotAfter).toEqual(snapshotBefore);
    } finally {
      client.release();
    }
  });

  it("skips draft courses without inserting any rows", async () => {
    writeJson(
      tempCoursesDir,
      "draft-course.json",
      makeCourseFixture({ slug: "draft-only", source_sha256: HASH_DRAFT, status: "draft" }),
    );
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const summary = await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");

      expect(summary.coursesProcessed).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM courses`)).rows[0].n).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM topics`)).rows[0].n).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM course_topics`)).rows[0].n).toBe(0);
    } finally {
      client.release();
    }
  });

  it("shares a master topic across multiple courses with distinct course_topics data", async () => {
    const sharedTopic = {
      topic_key: "linux_navigation",
      title: "Filesystem Navigation",
      skill_key: "linux_cli",
      level: 1,
      position: 1,
      summary: "Course A summary",
      pages: [{ title: "A page", body: "Alpha" }],
    };
    writeJson(
      tempCoursesDir,
      "course-a.json",
      makeCourseFixture({ slug: "course-a", source_sha256: HASH_A, topics: [sharedTopic] }),
    );
    writeJson(
      tempCoursesDir,
      "course-b.json",
      makeCourseFixture({
        slug: "course-b",
        title: "Ops Shell Lab",
        source_sha256: HASH_B,
        topics: [
          {
            ...sharedTopic,
            position: 2,
            summary: "Course B summary",
            pages: [{ title: "B page", body: "Beta" }],
          },
          {
            topic_key: "net_basics",
            title: "Network Diagnostics",
            skill_key: "networking",
            level: 1,
            position: 1,
            summary: "Ping and trace basics.",
            pages: [{ title: "Connectivity", body: "Check routes and DNS." }],
          },
        ],
      }),
    );

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");

      const topics = await client.query<{ topic_key: string }>(
        `SELECT topic_key FROM topics WHERE topic_key = 'linux_navigation'`,
      );
      expect(topics.rows).toHaveLength(1);

      const links = await client.query<{ slug: string; position: number; summary: string }>(
        `SELECT c.slug, ct.position, ct.summary
         FROM course_topics ct
         JOIN courses c ON c.course_id = ct.course_id
         WHERE ct.topic_key = 'linux_navigation'
         ORDER BY c.slug`,
      );
      expect(links.rows).toEqual([
        { slug: "course-a", position: 1, summary: "Course A summary" },
        { slug: "course-b", position: 2, summary: "Course B summary" },
      ]);
    } finally {
      client.release();
    }
  });

  it("rejects slug/hash mismatches and conflicting shared topic metadata without modifying existing rows", async () => {
    writeJson(tempCoursesDir, "course-a.json", makeCourseFixture({ slug: "course-a", source_sha256: HASH_A }));
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");

      // Same slug, different source_sha256
      const mismatchDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-mentor-mismatch-"));
      try {
        writeJson(mismatchDir, "course-a.json", makeCourseFixture({ slug: "course-a", source_sha256: HASH_C }));
        await client.query("BEGIN");
        await expect(seedCourses(client, mismatchDir)).rejects.toThrow(/source_sha256|mismatch/i);
        await client.query("ROLLBACK");
      } finally {
        fs.rmSync(mismatchDir, { recursive: true, force: true });
      }

      // Same topic_key in a new course, conflicting level
      const conflictDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-mentor-conflict-"));
      try {
        const badTopic = {
          ...(makeCourseFixture().topics as Record<string, unknown>[])[0],
          level: 3,
        };
        writeJson(
          conflictDir,
          "course-b.json",
          makeCourseFixture({ slug: "course-b", source_sha256: HASH_B, topics: [badTopic] }),
        );
        await client.query("BEGIN");
        await expect(seedCourses(client, conflictDir)).rejects.toThrow(/conflict.*topic_key/i);
        await client.query("ROLLBACK");
      } finally {
        fs.rmSync(conflictDir, { recursive: true, force: true });
      }

      // Verify existing data untouched
      const courses = await client.query<{ slug: string; source_sha256: string }>(
        `SELECT slug, source_sha256 FROM courses`,
      );
      expect(courses.rows).toEqual([{ slug: "course-a", source_sha256: HASH_A }]);
      const topic = await client.query<{ level: number }>(
        `SELECT level FROM topics WHERE topic_key = 'linux_navigation'`,
      );
      expect(topic.rows[0].level).toBe(1);
    } finally {
      client.release();
    }
  });

  it("rolls back the entire seed batch when a later course references an unknown skill", async () => {
    writeJson(tempCoursesDir, "01-valid.json", makeCourseFixture({ slug: "valid-first", source_sha256: HASH_A }));
    writeJson(
      tempCoursesDir,
      "02-bad-skill.json",
      makeCourseFixture({
        slug: "bad-skill-second",
        source_sha256: HASH_B,
        topics: [
          {
            topic_key: "missing_skill_topic",
            title: "Unknown Skill Topic",
            skill_key: "does_not_exist",
            level: 1,
            position: 1,
            summary: "Should fail FK.",
            pages: [],
          },
        ],
      }),
    );

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await expect(seedCourses(client, tempCoursesDir)).rejects.toMatchObject({ code: "23503" });
      await client.query("ROLLBACK");

      expect((await client.query(`SELECT count(*)::int AS n FROM courses`)).rows[0].n).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM topics`)).rows[0].n).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM course_topics`)).rows[0].n).toBe(0);
    } finally {
      client.release();
    }
  });

  it("enforces database constraints and delete behaviors across courses, topics, course_topics, and skills", async () => {
    const pool = getPool();
    const [course] = (
      await pool.query<{ course_id: string }>(
        `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
         VALUES ('constraint-course', 'Constraint Course', 'systems', $1, 'CC-BY-4.0', 'approved')
         RETURNING course_id`,
        [HASH_A],
      )
    ).rows;

    // Duplicate slug
    await expect(
      pool.query(
        `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
         VALUES ('constraint-course', 'Dup', 'systems', $1, 'CC-BY-4.0', 'approved')`,
        [HASH_B],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    // Duplicate source_sha256
    await expect(
      pool.query(
        `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
         VALUES ('other-slug', 'Dup', 'systems', $1, 'CC-BY-4.0', 'approved')`,
        [HASH_A],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    // Invalid status
    await expect(
      pool.query(
        `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
         VALUES ('bad-status', 'Bad', 'systems', $1, 'CC-BY-4.0', 'archived')`,
        [HASH_C],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    // Invalid skill FK
    await expect(
      pool.query(
        `INSERT INTO topics (topic_key, title, skill_key, level)
         VALUES ('bad_fk', 'Bad FK', 'missing_skill', 1)`,
      ),
    ).rejects.toMatchObject({ code: "23503" });

    // Invalid levels (0 and 4)
    for (const badLevel of [0, 4]) {
      await expect(
        pool.query(
          `INSERT INTO topics (topic_key, title, skill_key, level)
           VALUES ('bad_level', 'Bad Level', 'linux_cli', $1)`,
          [badLevel],
        ),
      ).rejects.toMatchObject({ code: "23514" });
    }

    await pool.query(
      `INSERT INTO topics (topic_key, title, skill_key, level)
       VALUES ('topic_one', 'Topic One', 'linux_cli', 1),
              ('topic_two', 'Topic Two', 'linux_cli', 2)`,
    );
    await pool.query(
      `INSERT INTO course_topics (course_id, topic_key, position)
       VALUES ($1, 'topic_one', 1)`,
      [course.course_id],
    );

    // Duplicate (course_id, topic_key)
    await expect(
      pool.query(
        `INSERT INTO course_topics (course_id, topic_key, position)
         VALUES ($1, 'topic_one', 2)`,
        [course.course_id],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    // Duplicate (course_id, position)
    await expect(
      pool.query(
        `INSERT INTO course_topics (course_id, topic_key, position)
         VALUES ($1, 'topic_two', 1)`,
        [course.course_id],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    // ON DELETE RESTRICT on skills -> topics and topics -> course_topics
    await expect(pool.query(`DELETE FROM skills WHERE skill_key = 'linux_cli'`)).rejects.toMatchObject({
      code: "23503",
    });
    await expect(pool.query(`DELETE FROM topics WHERE topic_key = 'topic_one'`)).rejects.toMatchObject({
      code: "23503",
    });

    // ON DELETE CASCADE on courses -> course_topics, preserving topics
    await pool.query(`DELETE FROM courses WHERE course_id = $1`, [course.course_id]);
    expect((await pool.query(`SELECT count(*)::int AS n FROM course_topics`)).rows[0].n).toBe(0);
    expect((await pool.query(`SELECT count(*)::int AS n FROM topics WHERE topic_key = 'topic_one'`)).rows[0].n).toBe(1);
  });

  it("drops course_topics, topics, and courses cleanly on migration 013 down and reapplies cleanly", async () => {
    const pool = getPool();
    const down = await migrate("down", { steps: 1 });
    expect(down).toEqual(["013_courses.sql"]);

    const remaining = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename IN ('courses', 'topics', 'course_topics')`,
    );
    expect(remaining.rows).toEqual([]);

    // skills table remains intact
    const skills = await pool.query(`SELECT 1 FROM skills WHERE skill_key = 'linux_cli'`);
    expect(skills.rowCount).toBe(1);

    const up = await migrate("up");
    expect(up).toEqual(["013_courses.sql"]);

    const restored = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename IN ('courses', 'topics', 'course_topics')
       ORDER BY tablename`,
    );
    expect(restored.rows.map((r) => r.tablename)).toEqual([
      "course_topics",
      "courses",
      "topics",
    ]);
  });
});
