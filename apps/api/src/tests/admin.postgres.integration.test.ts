import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { env } from "../config/env";
import { closePool, query } from "../db/pool";

/** Admin routes and the Gate 1 "no route returns 501" sweep. Run with RUN_PG_TESTS=1. */
const runPgTests = process.env.RUN_PG_TESTS === "1";
const app = createApp();
const token = (role: "learner" | "admin") =>
  `Bearer ${jwt.sign({ sub: randomUUID(), email: `${role}@example.com`, role }, env.jwtSecret, { expiresIn: "1h" })}`;
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

interface AdminCourseTopic {
  topicKey: string;
  title: string;
  skillKey: string;
  level: number;
  position: number;
  roles: string[];
}

interface AdminCourse {
  slug: string;
  title: string;
  domain: string;
  licence: string;
  topics: AdminCourseTopic[];
}

describe.skipIf(!runPgTests)("admin routes - real PostgreSQL", () => {
  const runId = randomUUID().slice(0, 8);
  const createdCourseSlugs: string[] = [];
  const createdTopicKeys: string[] = [];
  const createdSkillKeys: string[] = [];
  const createdRoleNames: string[] = [];

  afterAll(async () => {
    if (createdCourseSlugs.length > 0) {
      await query("DELETE FROM courses WHERE slug = ANY($1::text[])", [createdCourseSlugs]);
    }
    if (createdTopicKeys.length > 0) {
      await query("DELETE FROM topics WHERE topic_key = ANY($1::text[])", [createdTopicKeys]);
    }
    if (createdRoleNames.length > 0) {
      await query("DELETE FROM roles WHERE role_name = ANY($1::text[])", [createdRoleNames]);
    }
    if (createdSkillKeys.length > 0) {
      await query("DELETE FROM skills WHERE skill_key = ANY($1::text[])", [createdSkillKeys]);
    }
    await query("DELETE FROM audit_logs WHERE action = 'test.admin-audit'");
    await closePool();
  });

  it("a learner gets 403 on every admin route", async () => {
    const learner = token("learner");
    for (const path of ["/flags", "/roles", "/audit", "/courses"]) {
      expect((await request(app).get(`/api/v1/admin${path}`).set("Authorization", learner)).status).toBe(403);
    }
    expect((await request(app).put("/api/v1/admin/prompts").set("Authorization", learner).send({})).status).toBe(403);
  });

  it("GET /admin/courses lists approved courses with position-ordered topics and role mappings", async () => {
    const skillKey = `t26_skill_${runId}`;
    const roleA = `T26 Role Alpha ${runId}`;
    const roleB = `T26 Role Beta ${runId}`;
    const topicOne = `t26_topic_one_${runId}`;
    const topicTwo = `t26_topic_two_${runId}`;
    const approvedSlug = `t26-approved-${runId}`;
    const emptySlug = `t26-empty-${runId}`;
    const draftSlug = `t26-draft-${runId}`;

    createdSkillKeys.push(skillKey);
    createdRoleNames.push(roleA, roleB);
    createdTopicKeys.push(topicOne, topicTwo);
    createdCourseSlugs.push(approvedSlug, emptySlug, draftSlug);

    const [skill] = await query<{ skill_id: string }>(
      "INSERT INTO skills (skill_key, skill_name) VALUES ($1, $2) RETURNING skill_id",
      [skillKey, "T2-6 Test Skill"],
    );
    const [rA] = await query<{ role_id: string }>(
      "INSERT INTO roles (role_name, description) VALUES ($1, 'Test role A') RETURNING role_id",
      [roleA],
    );
    const [rB] = await query<{ role_id: string }>(
      "INSERT INTO roles (role_name, description) VALUES ($1, 'Test role B') RETURNING role_id",
      [roleB],
    );
    await query(
      `INSERT INTO role_skills (role_id, skill_id, target_level, importance, stage, prerequisites)
       VALUES ($1, $3, 2, 2, 1, '{}'), ($2, $3, 1, 1, 1, '{}')`,
      [rA.role_id, rB.role_id, skill.skill_id],
    );

    const [approvedCourse] = await query<{ course_id: string }>(
      `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
       VALUES ($1, 'T2-6 Approved Course', 'Testing', $2, 'MIT', 'approved')
       RETURNING course_id`,
      [approvedSlug, sha256(approvedSlug)],
    );
    await query(
      `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
       VALUES ($1, 'T2-6 Empty Course', 'Testing', $2, 'CC-BY-4.0', 'approved')`,
      [emptySlug, sha256(emptySlug)],
    );
    await query(
      `INSERT INTO courses (slug, title, domain, source_sha256, licence, status)
       VALUES ($1, 'T2-6 Draft Course', 'Testing', $2, 'MIT', 'draft')`,
      [draftSlug, sha256(draftSlug)],
    );

    await query(
      `INSERT INTO topics (topic_key, title, skill_key, level)
       VALUES ($1, 'Second Topic', $3, 2), ($2, 'First Topic', $3, 1)`,
      [topicTwo, topicOne, skillKey],
    );
    // Insert position 2 before position 1 to confirm explicit ordering by position.
    await query(
      `INSERT INTO course_topics (course_id, topic_key, position, summary, pages)
       VALUES ($1, $2, 2, 'Second summary', '4-6'), ($1, $3, 1, 'First summary', '1-3')`,
      [approvedCourse.course_id, topicTwo, topicOne],
    );

    const res = await request(app).get("/api/v1/admin/courses").set("Authorization", token("admin"));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.courses)).toBe(true);

    const courses = res.body.courses as AdminCourse[];
    expect(courses.find((c) => c.slug === draftSlug)).toBeUndefined();

    const approved = courses.find((c) => c.slug === approvedSlug);
    expect(approved).toEqual({
      slug: approvedSlug,
      title: "T2-6 Approved Course",
      domain: "Testing",
      licence: "MIT",
      topics: [
        {
          topicKey: topicOne,
          title: "First Topic",
          skillKey,
          level: 1,
          position: 1,
          roles: [roleA, roleB],
        },
        {
          topicKey: topicTwo,
          title: "Second Topic",
          skillKey,
          level: 2,
          position: 2,
          roles: [roleA, roleB],
        },
      ],
    });
    expect(typeof approved!.topics[0].level).toBe("number");
    expect(typeof approved!.topics[0].position).toBe("number");

    const empty = courses.find((c) => c.slug === emptySlug);
    expect(empty).toEqual({
      slug: emptySlug,
      title: "T2-6 Empty Course",
      domain: "Testing",
      licence: "CC-BY-4.0",
      topics: [],
    });

    const samplePresent = await query("SELECT 1 FROM courses WHERE slug = 'intro-to-linux-cli' AND status = 'approved'");
    if (samplePresent.length > 0) {
      const sample = courses.find((c) => c.slug === "intro-to-linux-cli");
      expect(sample).toMatchObject({
        slug: "intro-to-linux-cli",
        title: expect.any(String),
        domain: expect.any(String),
        licence: expect.any(String),
        topics: expect.any(Array),
      });
      expect(sample!.topics.length).toBeGreaterThanOrEqual(1);
      for (const topic of sample!.topics) {
        expect(topic).toMatchObject({
          topicKey: expect.any(String),
          title: expect.any(String),
          skillKey: expect.any(String),
          level: expect.any(Number),
          position: expect.any(Number),
          roles: expect.any(Array),
        });
      }
      const positions = sample!.topics.map((t) => t.position);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
  });

  it("GET /admin/courses returns 403 for a learner", async () => {
    const res = await request(app).get("/api/v1/admin/courses").set("Authorization", token("learner"));
    expect(res.status).toBe(403);
  });

  it("GET /admin/roles lists the seeded roles with their skill counts", async () => {
    const res = await request(app).get("/api/v1/admin/roles").set("Authorization", token("admin"));
    expect(res.status).toBe(200);
    const backend = res.body.data.roles.find((r: { roleName: string }) => r.roleName === "Backend Development");
    expect(backend).toMatchObject({ roleId: expect.any(String), skillCount: expect.any(Number) });
    expect(backend.skillCount).toBeGreaterThan(0);
  });

  it("GET /admin/audit returns the newest audit entries, at most 100", async () => {
    await query("INSERT INTO audit_logs (action, resource, metadata) VALUES ('test.admin-audit', 'roles', '{\"n\":1}')");
    const res = await request(app).get("/api/v1/admin/audit").set("Authorization", token("admin"));
    expect(res.status).toBe(200);
    expect(res.body.data.entries[0]).toMatchObject({ action: "test.admin-audit", resource: "roles", metadata: { n: 1 } });
    expect(res.body.data.entries.length).toBeLessThanOrEqual(100);
  });

  it("PUT /admin/prompts is switched off in Phase 1: 404, not 501", async () => {
    const res = await request(app).put("/api/v1/admin/prompts").set("Authorization", token("admin")).send({});
    expect(res.status).toBe(404);
  });

  it("sweep: no route in docs/api-contract.md answers 501 (Gate 1)", async () => {
    const id = randomUUID();
    const routes: Array<[string, string]> = [
      ["get", "/auth/me"], ["post", "/auth/password"],
      ["get", "/onboarding/form"], ["post", "/onboarding/form"], ["put", "/onboarding/form"],
      ["get", "/roles"], ["post", "/roles/suggest"], ["post", "/roles/select"],
      ["post", "/quiz/generate"], ["post", `/quiz/${id}/submit`], ["get", `/quiz/${id}/result`], ["get", `/quiz/${id}`],
      ["post", "/path/generate"], ["get", "/path"], ["get", `/path/${id}`],
      ["get", `/path/${id}/items/python/outline`], ["get", `/path/${id}/lessons/x`],
      ["get", `/path/${id}/lessons/x/check`], ["post", `/path/${id}/lessons/x/check`],
      ["get", "/learning/dashboard"], ["get", "/learning/summary"], ["get", "/learning/history"], ["get", "/learning/resources"],
      ["post", "/learning/topics/complete"], ["post", `/learning/topics/${id}/complete`],
      ["get", "/ai/status"],
      ["get", "/admin/flags"], ["get", "/admin/roles"], ["get", "/admin/audit"], ["get", "/admin/courses"], ["put", "/admin/prompts"],
      ["get", "/site/stats"], ["get", "/site/reviews"],
    ];
    const admin = token("admin");
    for (const [method, path] of routes) {
      const res = await (request(app) as unknown as Record<string, (p: string) => request.Test>)[method](`/api/v1${path}`)
        .set("Authorization", admin)
        .send({});
      expect(res.status, `${method.toUpperCase()} ${path}`).not.toBe(501);
    }
  });
});
