import { randomUUID } from "node:crypto";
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

describe.skipIf(!runPgTests)("admin routes - real PostgreSQL", () => {
  afterAll(async () => {
    await query("DELETE FROM audit_logs WHERE action = 'test.admin-audit'");
    await closePool();
  });

  it("a learner gets 403 on every admin route", async () => {
    const learner = token("learner");
    for (const path of ["/flags", "/roles", "/audit"]) {
      expect((await request(app).get(`/api/v1/admin${path}`).set("Authorization", learner)).status).toBe(403);
    }
    expect((await request(app).put("/api/v1/admin/prompts").set("Authorization", learner).send({})).status).toBe(403);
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
      ["get", "/admin/flags"], ["get", "/admin/roles"], ["get", "/admin/audit"], ["put", "/admin/prompts"],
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
