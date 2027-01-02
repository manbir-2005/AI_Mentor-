import fs from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";
import { env } from "../config/env";
import { closePool, getPool } from "./pool";
import { loadRoleSeeds } from "./seed";

export type CourseStatus = "approved" | "draft";

export interface CourseQuestionSeed {
  prompt: string;
  options: string[];
  correct_index: number;
}

export interface CourseTopicSeed {
  topic_key: string;
  title: string;
  skill_key: string;
  level: number;
  position: number;
  summary: string;
  pages: string;
  questions: CourseQuestionSeed[];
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
  courses: number;
  topics: number;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TOPIC_KEY_RE = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;
const SKILL_KEY_RE = /^[a-z][a-z0-9_]*$/;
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
  const sourceSha256 = requireNonEmptyString(input, "sourceSha256", sourceLabel);
  if (!SHA256_RE.test(sourceSha256)) {
    throw new Error(
      `${sourceLabel}: "sourceSha256" must be a 64-character lowercase hexadecimal SHA-256 string`,
    );
  }

  if (!Array.isArray(input.topics) || input.topics.length === 0) {
    throw new Error(`${sourceLabel}: "topics" must be a non-empty array`);
  }

  const seenTopicKeys = new Set<string>();
  const topics: CourseTopicSeed[] = input.topics.map((rawTopic, index) => {
    const topicContext = `${sourceLabel} topics[${index}]`;
    if (!isPlainObject(rawTopic)) {
      throw new Error(`${topicContext}: topic must be an object`);
    }

    const topicKey = requireNonEmptyString(rawTopic, "topicKey", topicContext);
    if (!TOPIC_KEY_RE.test(topicKey)) {
      throw new Error(`${topicContext}: invalid "topicKey" format "${topicKey}"`);
    }
    if (seenTopicKeys.has(topicKey)) {
      throw new Error(`${sourceLabel}: duplicate topicKey "${topicKey}" in course "${slug}"`);
    }
    seenTopicKeys.add(topicKey);

    const topicTitle = requireNonEmptyString(rawTopic, "title", topicContext);
    const skillKey = requireNonEmptyString(rawTopic, "skillKey", topicContext);
    if (!SKILL_KEY_RE.test(skillKey)) {
      throw new Error(`${topicContext}: invalid "skillKey" format "${skillKey}"`);
    }

    const level = rawTopic.level;
    if (typeof level !== "number" || !Number.isInteger(level) || level < 1 || level > 3) {
      throw new Error(`${topicContext}: "level" must be an integer between 1 and 3`);
    }

    const rawSummary = rawTopic.summary;
    if (rawSummary !== undefined && typeof rawSummary !== "string") {
      throw new Error(`${topicContext}: "summary" must be a string`);
    }
    const rawPages = rawTopic.pages;
    if (rawPages !== undefined && typeof rawPages !== "string") {
      throw new Error(`${topicContext}: "pages" must be text such as "3-9"`);
    }

    const rawQuestions = rawTopic.questions;
    if (rawQuestions !== undefined && !Array.isArray(rawQuestions)) {
      throw new Error(`${topicContext}: "questions" must be an array`);
    }
    const questions: CourseQuestionSeed[] = (rawQuestions ?? []).map((rawQuestion, qIndex) => {
      const qContext = `${topicContext} questions[${qIndex}]`;
      if (!isPlainObject(rawQuestion)) {
        throw new Error(`${qContext}: question must be an object`);
      }
      const prompt = requireNonEmptyString(rawQuestion, "prompt", qContext);
      const rawOptions = rawQuestion.options;
      if (
        !Array.isArray(rawOptions) ||
        rawOptions.length !== 4 ||
        rawOptions.some((opt) => typeof opt !== "string" || opt.trim().length === 0)
      ) {
        throw new Error(`${qContext}: "options" must contain exactly 4 non-empty strings`);
      }
      const correctIndex = rawQuestion.correct_index;
      if (
        typeof correctIndex !== "number" ||
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex > 3
      ) {
        throw new Error(`${qContext}: "correct_index" must be an integer between 0 and 3`);
      }
      return {
        prompt,
        options: rawOptions.map((opt) => (opt as string).trim()),
        correct_index: correctIndex,
      };
    });

    return {
      topic_key: topicKey,
      title: topicTitle,
      skill_key: skillKey,
      level,
      position: index + 1, // the order in the file is the order in the course
      summary: rawSummary ?? "",
      pages: rawPages ?? "",
      questions,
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
        `Duplicate course sourceSha256 "${course.source_sha256}" across approved seed files`,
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
            `Conflicting master metadata for shared topicKey "${topic.topic_key}" between "${existing.slug}" and "${course.slug}"`,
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
 * Make the database match the approved course files, inside the caller's transaction.
 * The files are the source of truth (like the role seeds), so a corrected course also reaches a
 * database that already holds the old version. loadCourseSeeds has rejected conflicts between files.
 * shortcut: a course set back to draft stays in databases that loaded it; add unpublish when we need it.
 */
export async function seedCourses(
  client: PoolClient,
  coursesDir: string = getDefaultCoursesDir(),
): Promise<SeedCoursesResult> {
  const courses = loadCourseSeeds(coursesDir);
  let topicCount = 0;

  for (const course of courses) {
    // The same PDF under a new slug is a renamed course, not a second one.
    await client.query("DELETE FROM courses WHERE source_sha256 = $1 AND slug <> $2", [course.source_sha256, course.slug]);
    const { rows } = await client.query<{ course_id: string }>(
      `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (slug) DO UPDATE
         SET title = EXCLUDED.title, domain = EXCLUDED.domain, source_sha256 = EXCLUDED.source_sha256,
             licence = EXCLUDED.licence, status = EXCLUDED.status
       RETURNING course_id`,
      [course.slug, course.title, course.domain, course.source_sha256, course.licence, course.status],
    );
    const courseId = rows[0].course_id;

    // Positions are unique per course, so a new order is written from an empty list.
    await client.query("DELETE FROM course_topics WHERE course_id = $1", [courseId]);
    for (const topic of course.topics) {
      await client.query(
        `INSERT INTO topics (topic_key, title, skill_key, level)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (topic_key) DO UPDATE
           SET title = EXCLUDED.title, skill_key = EXCLUDED.skill_key, level = EXCLUDED.level`,
        [topic.topic_key, topic.title, topic.skill_key, topic.level],
      );
      await client.query(
        `INSERT INTO course_topics (course_id, topic_key, position, summary, pages, questions)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
        [
          courseId,
          topic.topic_key,
          topic.position,
          topic.summary,
          topic.pages,
          JSON.stringify(topic.questions),
        ],
      );
      topicCount += 1;
    }
  }

  return { courses: courses.length, topics: topicCount };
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
      `[seed] ${keys.size} skills, ${roleSeeds.length} roles and ${courseResult.courses} approved courses (${courseResult.topics} topics) loaded`,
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
