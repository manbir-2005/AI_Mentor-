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
    sourceSha256: HASH_A,
    licence: "CC-BY-4.0",
    status: "approved",
    topics: [
      {
        topicKey: "linux_navigation",
        title: "Filesystem Navigation",
        skillKey: "linux_cli",
        level: 1,
        summary: "Navigate directories using pwd, ls, and cd.",
        pages: "1-2",
      },
      {
        topicKey: "linux_permissions",
        title: "File Permissions",
        skillKey: "linux_cli",
        level: 2,
        summary: "Read and update POSIX permission bits.",
        pages: "1-2",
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
    expect(validateCourseSeed(makeCourseFixture({ status: "draft", sourceSha256: HASH_DRAFT }))).toBeNull();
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

  it("rejects missing required fields, bad SHA-256 hashes, invalid keys, levels and pages", () => {
    expect(() => validateCourseSeed(makeCourseFixture({ slug: "" }))).toThrow(/slug/i);
    expect(() => validateCourseSeed(makeCourseFixture({ slug: "Invalid Slug!" }))).toThrow(/slug/i);
    expect(() => validateCourseSeed(makeCourseFixture({ title: "   " }))).toThrow(/title/i);
    expect(() => validateCourseSeed(makeCourseFixture({ domain: "" }))).toThrow(/domain/i);
    expect(() => validateCourseSeed(makeCourseFixture({ licence: "" }))).toThrow(/licence/i);
    expect(() => validateCourseSeed(makeCourseFixture({ sourceSha256: "abc123" }))).toThrow(/sourceSha256/);
    expect(() => validateCourseSeed(makeCourseFixture({ sourceSha256: "A".repeat(64) }))).toThrow(/sourceSha256/);
    expect(() => validateCourseSeed(makeCourseFixture({ topics: [] }))).toThrow(/topics/i);

    const baseTopics = (makeCourseFixture().topics as Record<string, unknown>[]);
    expect(() =>
      validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], topicKey: "Bad-Key" }] })),
    ).toThrow(/topicKey/);
    expect(() =>
      validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], skillKey: "Bad Skill" }] })),
    ).toThrow(/skillKey/);

    for (const badLevel of [0, 4, 1.5, "1"]) {
      expect(() =>
        validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], level: badLevel }] })),
      ).toThrow(/level/i);
    }
    // Page content instead of a page range (the old shape) must not load.
    expect(() =>
      validateCourseSeed(makeCourseFixture({ topics: [{ ...baseTopics[0], pages: [{ title: "x", body: "y" }] }] })),
    ).toThrow(/pages/);
  });

  it("loads a file written by the Course Builder (the format in db/seeds/courses/README.md)", () => {
    // Same keys as services/ai_service/app/course_builder/pipeline.py writes, after a person approved it.
    const course = validateCourseSeed({
      slug: "introduction-to-sql", title: "Introduction to SQL", domain: "Data Analyst", sourceFile: "intro-sql.pdf",
      sourceSha256: HASH_A, licence: "Own work", status: "approved", aiMode: "groq",
      topics: [
        { topicKey: "sql.select-basics", title: "SELECT basics", skillKey: "sql", level: 1, pages: "1-2",
          summary: "", isNew: true, questions: [], warnings: [] },
        { topicKey: "sql.joining-tables", title: "Joining tables", skillKey: "sql", level: 2, pages: "3-4",
          summary: "", isNew: true },
      ],
    });
    expect(course!.topics.map((t) => [t.topic_key, t.position, t.pages])).toEqual([
      ["sql.select-basics", 1, "1-2"],
      ["sql.joining-tables", 2, "3-4"],
    ]);
  });

  it("rejects an approved course whose empty boxes were not filled", () => {
    const topic = (makeCourseFixture().topics as Record<string, unknown>[])[0];
    expect(() => validateCourseSeed(makeCourseFixture({ licence: "" }))).toThrow(/licence/);
    expect(() => validateCourseSeed(makeCourseFixture({ topics: [{ ...topic, skillKey: "" }] }))).toThrow(/skillKey/);
    expect(() => validateCourseSeed(makeCourseFixture({ topics: [{ ...topic, level: null }] }))).toThrow(/level/);
  });

  it("rejects duplicate topic keys within a course", () => {
    const baseTopics = makeCourseFixture().topics as Record<string, unknown>[];
    expect(() =>
      validateCourseSeed(
        makeCourseFixture({
          topics: [
            baseTopics[0],
            { ...baseTopics[1], topicKey: baseTopics[0].topicKey },
          ],
        }),
      ),
    ).toThrow(/duplicate topicKey/);
  });

  it("rejects duplicate slugs, duplicate hashes, and conflicting shared topic metadata across files", () => {
    withTempDir((dir) => {
      writeJson(dir, "a.json", makeCourseFixture({ slug: "course-a", sourceSha256: HASH_A }));
      writeJson(dir, "b.json", makeCourseFixture({ slug: "course-a", sourceSha256: HASH_B }));
      expect(() => loadCourseSeeds(dir)).toThrow(/duplicate.*slug/i);
    });

    withTempDir((dir) => {
      writeJson(dir, "a.json", makeCourseFixture({ slug: "course-a", sourceSha256: HASH_A }));
      writeJson(dir, "b.json", makeCourseFixture({ slug: "course-b", sourceSha256: HASH_A }));
      expect(() => loadCourseSeeds(dir)).toThrow(/duplicate.*sourceSha256/i);
    });

    withTempDir((dir) => {
      writeJson(dir, "a.json", makeCourseFixture({ slug: "course-a", sourceSha256: HASH_A }));
      const conflictingTopic = {
        ...(makeCourseFixture().topics as Record<string, unknown>[])[0],
        level: 3,
      };
      writeJson(
        dir,
        "b.json",
        makeCourseFixture({ slug: "course-b", sourceSha256: HASH_B, topics: [conflictingTopic] }),
      );
      expect(() => loadCourseSeeds(dir)).toThrow(/conflict.*topicKey/i);
    });
  });

  it("validates approved course topic questions and rejects invalid entries", () => {
    const validQuestions = Array.from({ length: 5 }, (_, i) => ({
      prompt: `Question ${i + 1}?`,
      options: ["A", "B", "C", "D"],
      correct_index: i % 4,
    }));
    const topic = (makeCourseFixture().topics as Record<string, unknown>[])[0];

    const validCourse = validateCourseSeed(
      makeCourseFixture({ topics: [{ ...topic, questions: validQuestions }] }),
    );
    expect(validCourse!.topics[0].questions).toEqual(validQuestions);

    expect(() =>
      validateCourseSeed(makeCourseFixture({ topics: [{ ...topic, questions: "not-an-array" }] })),
    ).toThrow(/questions/i);
    expect(() =>
      validateCourseSeed(
        makeCourseFixture({
          topics: [{ ...topic, questions: [{ prompt: "   ", options: ["A", "B", "C", "D"], correct_index: 0 }] }],
        }),
      ),
    ).toThrow(/prompt/i);
    expect(() =>
      validateCourseSeed(
        makeCourseFixture({
          topics: [{ ...topic, questions: [{ prompt: "Q?", options: ["A", "B", "C"], correct_index: 0 }] }],
        }),
      ),
    ).toThrow(/options/i);
    expect(() =>
      validateCourseSeed(
        makeCourseFixture({
          topics: [{ ...topic, questions: [{ prompt: "Q?", options: ["A", "", "C", "D"], correct_index: 0 }] }],
        }),
      ),
    ).toThrow(/options/i);

    for (const badIndex of [-1, 4, 1.5, "0", undefined]) {
      expect(() =>
        validateCourseSeed(
          makeCourseFixture({
            topics: [{ ...topic, questions: [{ prompt: "Q?", options: ["A", "B", "C", "D"], correct_index: badIndex }] }],
          }),
        ),
      ).toThrow(/correct_index/i);
    }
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

      expect(first.courses).toBeGreaterThanOrEqual(1);
      expect(first.topics).toBeGreaterThanOrEqual(2);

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

      expect(second).toEqual(first);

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
      makeCourseFixture({ slug: "draft-only", sourceSha256: HASH_DRAFT, status: "draft" }),
    );
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const summary = await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");

      expect(summary.courses).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM courses`)).rows[0].n).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM topics`)).rows[0].n).toBe(0);
      expect((await client.query(`SELECT count(*)::int AS n FROM course_topics`)).rows[0].n).toBe(0);
    } finally {
      client.release();
    }
  });

  it("shares a master topic across multiple courses with distinct course_topics data", async () => {
    const sharedTopic = {
      topicKey: "linux_navigation",
      title: "Filesystem Navigation",
      skillKey: "linux_cli",
      level: 1,
      summary: "Course A summary",
      pages: "1-2",
    };
    writeJson(
      tempCoursesDir,
      "course-a.json",
      makeCourseFixture({ slug: "course-a", sourceSha256: HASH_A, topics: [sharedTopic] }),
    );
    writeJson(
      tempCoursesDir,
      "course-b.json",
      makeCourseFixture({
        slug: "course-b",
        title: "Ops Shell Lab",
        sourceSha256: HASH_B,
        topics: [
          {
            topicKey: "net_basics",
            title: "Network Diagnostics",
            skillKey: "networking",
            level: 1,
            summary: "Ping and trace basics.",
            pages: "1-2",
          },
          {
            ...sharedTopic,
            summary: "Course B summary",
            pages: "1-2",
          },
        ],
      }),
    );

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");

      const topics = await client.query<{ topicKey: string }>(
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

  it("brings a corrected or renamed course into a database that holds the old version", async () => {
    const topics = makeCourseFixture().topics as Record<string, unknown>[];
    const client = await getPool().connect();
    const seedWith = async (course: Record<string, unknown>) => {
      writeJson(tempCoursesDir, "course.json", course);
      await client.query("BEGIN");
      await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");
      return (
        await client.query(
          `SELECT c.slug, c.source_sha256, t.topic_key, t.level, ct.position, ct.summary
             FROM courses c JOIN course_topics ct USING (course_id) JOIN topics t USING (topic_key)
            ORDER BY ct.position`,
        )
      ).rows;
    };
    try {
      const first = await seedWith(makeCourseFixture());
      const { rows: before } = await client.query("SELECT course_id FROM courses");
      expect(first.map((r) => r.topic_key)).toEqual(["linux_navigation", "linux_permissions"]);

      // New level and summary, other order, new edition of the PDF.
      const corrected = await seedWith(
        makeCourseFixture({ sourceSha256: HASH_C, topics: [topics[1], { ...topics[0], level: 3, summary: "Fixed." }] }),
      );
      expect(corrected).toEqual([
        expect.objectContaining({ topic_key: "linux_permissions", position: 1, source_sha256: HASH_C }),
        expect.objectContaining({ topic_key: "linux_navigation", position: 2, level: 3, summary: "Fixed." }),
      ]);
      expect((await client.query("SELECT course_id FROM courses")).rows).toEqual(before);

      const shorter = await seedWith(makeCourseFixture({ slug: "linux-start", sourceSha256: HASH_C, topics: [topics[0]] }));
      expect(shorter).toEqual([expect.objectContaining({ slug: "linux-start", topic_key: "linux_navigation" })]);
    } finally {
      client.release();
    }
  });

  it("rolls back the entire seed batch when a later course references an unknown skill", async () => {
    writeJson(tempCoursesDir, "01-valid.json", makeCourseFixture({ slug: "valid-first", sourceSha256: HASH_A }));
    writeJson(
      tempCoursesDir,
      "02-bad-skill.json",
      makeCourseFixture({
        slug: "bad-skill-second",
        sourceSha256: HASH_B,
        topics: [
          {
            topicKey: "missing_skill_topic",
            title: "Unknown Skill Topic",
            skillKey: "does_not_exist",
            level: 1,
            summary: "Should fail FK.",
            pages: "1-2",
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

  it("persists approved course topic questions in course_topics.questions", async () => {
    const questions = Array.from({ length: 5 }, (_, i) => ({
      prompt: `Linux Q${i + 1}?`,
      options: ["Option A", "Option B", "Option C", "Option D"],
      correct_index: i % 4,
    }));
    const topics = makeCourseFixture().topics as Record<string, unknown>[];
    writeJson(
      tempCoursesDir,
      "course-with-questions.json",
      makeCourseFixture({
        slug: "linux-with-questions",
        sourceSha256: HASH_C,
        topics: [{ ...topics[0], questions }, topics[1]],
      }),
    );

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await seedCourses(client, tempCoursesDir);
      await client.query("COMMIT");

      const res = await client.query<{ topic_key: string; questions: unknown }>(
        `SELECT ct.topic_key, ct.questions
         FROM course_topics ct
         JOIN courses c ON c.course_id = ct.course_id
         WHERE c.slug = 'linux-with-questions'
         ORDER BY ct.position`,
      );
      expect(res.rows).toEqual([
        { topic_key: "linux_navigation", questions },
        { topic_key: "linux_permissions", questions: [] },
      ]);
    } finally {
      client.release();
    }
  });

  it("drops course_topics.questions on migration 014 down and drops course tables on 013 down", async () => {
    const pool = getPool();
    const down014 = await migrate("down", { steps: 1 });
    expect(down014).toEqual(["014_course_questions.sql"]);

    const questionColDown = await pool.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'course_topics' AND column_name = 'questions'`,
    );
    expect(questionColDown.rowCount).toBe(0);

    const down013 = await migrate("down", { steps: 1 });
    expect(down013).toEqual(["013_courses.sql"]);

    const remaining = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename IN ('courses', 'topics', 'course_topics')`,
    );
    expect(remaining.rows).toEqual([]);

    // skills table remains intact
    const skills = await pool.query(`SELECT 1 FROM skills WHERE skill_key = 'linux_cli'`);
    expect(skills.rowCount).toBe(1);

    const up = await migrate("up");
    expect(up).toEqual(["013_courses.sql", "014_course_questions.sql"]);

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

    const questionColUp = await pool.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'course_topics' AND column_name = 'questions'`,
    );
    expect(questionColUp.rowCount).toBe(1);
  });
});
