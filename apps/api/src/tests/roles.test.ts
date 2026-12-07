
import request from "supertest";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
}));

vi.mock("../db/pool", () => ({
  getPool: () => ({
    query: mockQuery,
  }),
}));

import { createApp } from "../app";
import { env } from "../config/env";

const app = createApp();

function createToken(role: "learner" | "admin") {
  return jwt.sign(
    {
      sub: "test-user-id",
      email: "test@example.com",
      role,
    },
    env.jwtSecret,
  );
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("Roles API authentication", () => {
  it("rejects unauthenticated role suggestions", async () => {
    const response = await request(app).post("/api/v1/roles/suggest");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects unauthenticated role selection", async () => {
    const response = await request(app)
      .post("/api/v1/roles/select")
      .send({ targetRole: "data-analyst" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects admin role suggestions", async () => {
    const response = await request(app)
      .post("/api/v1/roles/suggest")
      .set("Authorization", `Bearer ${createToken("admin")}`);

    expect(response.status).toBe(403);
  });

  it("rejects admin role selection", async () => {
    const response = await request(app)
      .post("/api/v1/roles/select")
      .set("Authorization", `Bearer ${createToken("admin")}`)
      .send({ targetRole: "data-analyst" });

    expect(response.status).toBe(403);
  });

  it("rejects an unknown role ID", async () => {
    const response = await request(app)
      .post("/api/v1/roles/select")
      .set("Authorization", `Bearer ${createToken("learner")}`)
      .send({ targetRole: "unknown-role" });

    expect(response.status).toBe(400);
  });

  it("returns role suggestions for an authenticated learner", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [],
    });

    const response = await request(app)
      .post("/api/v1/roles/suggest")
      .set("Authorization", `Bearer ${createToken("learner")}`);

    expect(response.status).toBe(200);
    expect(response.body.suggestions).toHaveLength(7);
    expect(response.body.suggestions[0]).toHaveProperty("roleId");
    expect(response.body.suggestions[0]).toHaveProperty("title");
    expect(response.body.suggestions[0]).toHaveProperty("fitPercent");
  });

  it("saves a valid selected role", async () => {
    mockQuery.mockResolvedValueOnce({
      rowCount: 1,
      rows: [{ target_role: "data-analyst" }],
    });

    const response = await request(app)
      .post("/api/v1/roles/select")
      .set("Authorization", `Bearer ${createToken("learner")}`)
      .send({ targetRole: "data-analyst" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      targetRole: "data-analyst",
    });
  });
});
