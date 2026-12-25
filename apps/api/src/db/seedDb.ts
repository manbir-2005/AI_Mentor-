import fs from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";
import { env } from "../config/env";
import { closePool, getPool } from "./pool";
import { loadRoleSeeds } from "./seed";

export type CourseStatus = "approved" | "draft";

export interface CourseTopicSeed {
  topic_key: string;
  title: string;
  skill_key: string;
  level: number;
  position: number;
  summary: string;
  pages: unknown[];
}

export interface CourseSeed {
  slug: string;
  title: string;
  domain: string;
  source_sha256: string;
  licence: string;
  status: "approved";
  topics: CourseTopicSeed[];
}

export interface SeedCoursesResult {
  coursesProcessed: number;
  coursesInserted: number;
  topicsInserted: number;
  courseTopicsInserted: number;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY_RE = /^[a-z][a-z0-9_]*$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

const titleCase = (key: string): string =>
  key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function getDefaultCoursesDir(): string {
  return path.join(env.repoRoot, "db", "seeds", "courses");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNonEmptyString(
  obj: Record<string, unknown>,
  field: string,
  context: string,
): string {
  const value = obj[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${context}: "${field}" must be a non-empty string`);
  }
  return value.trim();
}

/** Validate a course seed object. Returns null for draft courses (skipped) and throws on invalid input. */
export function validateCourseSeed(input: unknown, sourceLabel = "course seed"): CourseSeed | null {
  if (!isPlainObject(input)) {
    throw new Error(`${sourceLabel}: course seed must be a JSON object`);
  }

  const status = input.status;
  if (status === "draft") {
    return null;
  }
  if (status !== "approved") {
    throw new Error(
      `${sourceLabel}: invalid "status" (${String(status)}). Expected "approved" or "draft"`,
    );
  }

  const slug = requireNonEmptyString(input, "slug", sourceLabel);
  if (!SLUG_RE.test(slug)) {
    throw new Error(`${sourceLabel}: invalid "slug" format "${slug}"`);
  }

  const title = requireNonEmptyString(input, "title", sourceLabel);
  const domain = requireNonEmptyString(input, "domain", sourceLabel);
  const licence = requireNonEmptyString(input, "licence", sourceLabel);
  const sourceSha256 = requireNonEmptyString(input, "source_sha256", sourceLabel);
  if (!SHA256_RE.test(sourceSha256)) {
    throw new Error(
      `${sourceLabel}: "source_sha256" must be a 64-character lowercase hexadecimal SHA-256 string`,
    );
  }

  if (!Array.isArray(input.topics) || input.topics.length === 0) {
    throw new Error(`${sourceLabel}: "topics" must be a non-empty array`);
  }

  const seenTopicKeys = new Set<string>();
  const seenPositions = new Set<number>();
  const topics: CourseTopicSeed[] = input.topics.map((rawTopic, index) => {
    const topicContext = `${sourceLabel} topics[${index}]`;
    if (!isPlainObject(rawTopic)) {
      throw new Error(`${topicContext}: topic must be an object`);
    }

    const topicKey = requireNonEmptyString(rawTopic, "topic_key", topicContext);
    if (!KEY_RE.test(topicKey)) {
      throw new Error(`${topicContext}: invalid "topic_key" format "${topicKey}"`);
    }
    if (seenTopicKeys.has(topicKey)) {
      throw new Error(`${sourceLabel}: duplicate topic_key "${topicKey}" in course "${slug}"`);
    }
    seenTopicKeys.add(topicKey);

    const topicTitle = requireNonEmptyString(rawTopic, "title", topicContext);
    const skillKey = requireNonEmptyString(rawTopic, "skill_key", topicContext);
    if (!KEY_RE.test(skillKey)) {
      throw new Error(`${topicContext}: invalid "skill_key" format "${skillKey}"`);
    }

    const level = rawTopic.level;
    if (typeof level !== "number" || !Number.isInteger(level) || level < 1 || level > 3) {
      throw new Error(`${topicContext}: "level" must be an integer between 1 and 3`);
    }

    const position = rawTopic.position;
    if (typeof position !== "number" || !Number.isInteger(position) || position < 1) {
      throw new Error(`${topicContext}: "position" must be a positive integer`);
    }
    if (seenPositions.has(position)) {
      throw new Error(`${sourceLabel}: duplicate position ${position} in course "${slug}"`);
    }
    seenPositions.add(position);

    const rawSummary = rawTopic.summary;
    if (rawSummary !== undefined && typeof rawSummary !== "string") {
      throw new Error(`${topicContext}: "summary" must be a string`);
    }
    const rawPages = rawTopic.pages;
    if (rawPages !== undefined && !Array.isArray(rawPages)) {
      throw new Error(`${topicContext}: "pages" must be an array`);
    }

    return {
      topic_key: topicKey,
      title: topicTitle,
      skill_key: skillKey,
      level,
      position,
      summary: rawSummary ?? "",
      pages: rawPages ?? [],
    };
  });

  return {
    slug,
    title,
    domain,
    source_sha256: sourceSha256,
    licence,
    status: "approved",
    topics,
  };
}

/** Load and validate approved course seed JSON files from db/seeds/courses. Drafts are skipped. */
export function loadCourseSeeds(dir: string = getDefaultCoursesDir()): CourseSeed[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort();

  const seenSlugs = new Set<string>();
  const seenHashes = new Set<string>();
  const sharedTopics = new Map<string, { title: string; skill_key: string; level: number; slug: string }>();
  const approved: CourseSeed[] = [];

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as unknown;
    const course = validateCourseSeed(raw, file);
    if (!course) {
      continue;
    }

    if (seenSlugs.has(course.slug)) {
      throw new Error(`Duplicate course slug "${course.slug}" across approved seed files`);
    }
    seenSlugs.add(course.slug);

    if (seenHashes.has(course.source_sha256)) {
      throw new Error(
        `Duplicate course source_sha256 "${course.source_sha256}" across approved seed files`,
      );
    }
    seenHashes.add(course.source_sha256);

    for (const topic of course.topics) {
      const existing = sharedTopics.get(topic.topic_key);
      if (existing) {
        if (
          existing.title !== topic.title ||
          existing.skill_key !== topic.skill_key ||
          existing.level !== topic.level
        ) {
          throw new Error(
            `Conflicting master metadata for shared topic_key "${topic.topic_key}" between "${existing.slug}" and "${course.slug}"`,
          );
        }
      } else {
        sharedTopics.set(topic.topic_key, {
          title: topic.title,
          skill_key: topic.skill_key,
          level: topic.level,
          slug: course.slug,
        });
      }
    }

    approved.push(course);
  }

  return approved;
}

/**
 * Insert approved course seed files idempotently using the caller's transaction client.
 * Existing matching rows are left unchanged; slug/hash or shared-topic metadata mismatches fail clearly.
 */
export async function seedCourses(
  client: PoolClient,
  coursesDir: string = getDefaultCoursesDir(),
): Promise<SeedCoursesResult> {
  const courses = loadCourseSeeds(coursesDir);
  let coursesInserted = 0;
  let topicsInserted = 0;
  let courseTopicsInserted = 0;

  for (const course of courses) {
    const existingBySlug = await client.query<{ course_id: string; source_sha256: string }>(
      `SELECT course_id, source_sha256 FROM courses WHERE slug = $1`,
      [course.slug],
    );

    let courseId: string;
    if (existingBySlug.rows.length > 0) {
      const existing = existingBySlug.rows[0];
      if (existing.source_sha256 !== course.source_sha256) {
        throw new Error(
          `Course slug/hash mismatch for "${course.slug}": existing source_sha256 differs from seed file`,
        );
      }
      courseId = existing.course_id;
    } else {
      const existingByHash = await client.query<{ slug: string }>(
        `SELECT slug FROM courses WHERE source_sha256 = $1`,
        [course.source_sha256],
      );
      if (existingByHash.rows.length > 0) {
        throw new Error(
          `Course source_sha256 mismatch: hash already belongs to slug "${existingByHash.rows[0].slug}", cannot insert "${course.slug}"`,
        );
      }

      const inserted = await client.query<{ course_id: string }>(
        `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO NOTHING
         RETURNING course_id`,
        [
          course.slug,
          course.title,
          course.domain,
          course.source_sha256,
          course.licence,
          course.status,
        ],
      );

      if (inserted.rows.length > 0) {
        courseId = inserted.rows[0].course_id;
        coursesInserted += 1;
      } else {
        const refetched = await client.query<{ course_id: string; source_sha256: string }>(
          `SELECT course_id, source_sha256 FROM courses WHERE slug = $1`,
          [course.slug],
        );
        if (refetched.rows.length === 0 || refetched.rows[0].source_sha256 !== course.source_sha256) {
          throw new Error(`Course slug/hash mismatch while inserting "${course.slug}"`);
        }
        courseId = refetched.rows[0].course_id;
      }
    }

    for (const topic of course.topics) {
      const existingTopic = await client.query<{ title: string; skill_key: string; level: number }>(
        `SELECT title, skill_key, level FROM topics WHERE topic_key = $1`,
        [topic.topic_key],
      );

      if (existingTopic.rows.length > 0) {
        const row = existingTopic.rows[0];
        if (
          row.title !== topic.title ||
          row.skill_key !== topic.skill_key ||
          row.level !== topic.level
        ) {
          throw new Error(
            `Conflicting master metadata for existing topic_key "${topic.topic_key}" (course "${course.slug}")`,
          );
        }
      } else {
        const insertedTopic = await client.query(
          `INSERT INTO topics (topic_key, title, skill_key, level)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (topic_key) DO NOTHING`,
          [topic.topic_key, topic.title, topic.skill_key, topic.level],
        );
        topicsInserted += insertedTopic.rowCount ?? 0;
      }

      const insertedLink = await client.query(
        `INSERT INTO course_topics (course_id, topic_key, position, summary, pages)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (course_id, topic_key) DO NOTHING`,
        [courseId, topic.topic_key, topic.position, topic.summary, JSON.stringify(topic.pages)],
      );
      courseTopicsInserted += insertedLink.rowCount ?? 0;
    }
  }

  return {
    coursesProcessed: courses.length,
    coursesInserted,
    topicsInserted,
    courseTopicsInserted,
  };
}

/** Load skills, roles, role_skills, and approved courses from db/seeds into the database. Safe to run again. */
async function main(): Promise<void> {
  const roleSeeds = loadRoleSeeds();
  const foundation = JSON.parse(
    fs.readFileSync(path.join(env.repoRoot, "db", "seeds", "foundation_skills.json"), "utf8"),
  ) as { skillKey: string; skillName: string }[];

  const names = new Map<string, string>(foundation.map((s) => [s.skillKey, s.skillName]));
  const keys = new Set<string>(names.keys());
  roleSeeds.forEach((seed) => seed.skills.forEach((s) => keys.add(s.skillKey)));

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    for (const key of keys) {
      await client.query(
        `INSERT INTO skills (skill_key, skill_name) VALUES ($1, $2)
         ON CONFLICT (skill_key) DO UPDATE SET skill_name = EXCLUDED.skill_name`,
        [key, names.get(key) ?? titleCase(key)],
      );
    }
    for (const seed of roleSeeds) {
      const role = await client.query<{ role_id: string }>(
        `INSERT INTO roles (role_name, description) VALUES ($1, $2)
         ON CONFLICT (role_name) DO UPDATE SET description = EXCLUDED.description
         RETURNING role_id`,
        [seed.role, `${seed.skills.length} skills`],
      );
      for (const skill of seed.skills) {
        await client.query(
          `INSERT INTO role_skills (role_id, skill_id, target_level, importance, stage, prerequisites)
           SELECT $1, skill_id, $3, $4, $5, $6 FROM skills WHERE skill_key = $2
           ON CONFLICT (role_id, skill_id) DO UPDATE SET
             target_level = EXCLUDED.target_level, importance = EXCLUDED.importance,
             stage = EXCLUDED.stage, prerequisites = EXCLUDED.prerequisites`,
          [role.rows[0].role_id, skill.skillKey, skill.targetLevel, skill.importance, skill.stage, skill.prerequisites],
        );
      }
    }
    const courseResult = await seedCourses(client);
    await client.query("COMMIT");
    console.log(
      `[seed] ${keys.size} skills, ${roleSeeds.length} roles, and ${courseResult.coursesProcessed} approved courses loaded (${courseResult.coursesInserted} new courses, ${courseResult.topicsInserted} new topics, ${courseResult.courseTopicsInserted} new course_topics)`,
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await closePool();
  }
}

export function isSeedCliEntrypoint(
  argv: string[] = process.argv,
  requireMain: unknown = typeof require !== "undefined" ? require.main : undefined,
  currentModule: unknown = typeof module !== "undefined" ? module : undefined,
  currentFilename: string | undefined = typeof __filename === "string" ? __filename : undefined,
): boolean {
  if (currentModule !== undefined && requireMain !== undefined && requireMain === currentModule) {
    return true;
  }

  if (typeof argv[1] !== "string" || argv[1].length === 0 || !currentFilename) {
    return false;
  }

  try {
    return fs.realpathSync(path.resolve(argv[1])) === fs.realpathSync(path.resolve(currentFilename));
  } catch {
    return path.resolve(argv[1]) === path.resolve(currentFilename);
  }
}

if (isSeedCliEntrypoint()) {
  main().catch((error) => {
    console.error("[seed] failed", error);
    process.exit(1);
  });
}
