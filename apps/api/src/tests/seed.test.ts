import { describe, expect, it } from "vitest";
import { loadRoleSeeds, validateSeed } from "../db/seed";

describe("role seed files (DT-02)", () => {
  it("loads all seven Phase 1 roles", () => {
    const roles = loadRoleSeeds();
    expect(roles).toHaveLength(7);
    expect(roles.some((r) => r.role === "DevOps Engineer")).toBe(true);
  });

  it("rejects prerequisite loops", () => {
    expect(() =>
      validateSeed({
        role: "Broken",
        skills: [
          { skillKey: "a", targetLevel: 1, importance: 1, stage: 1, prerequisites: ["b"] },
          { skillKey: "b", targetLevel: 1, importance: 1, stage: 1, prerequisites: ["a"] },
        ],
      }),
    ).toThrow(/loop/i);
  });
  it("rejects a non-string role name", () => {
    expect(() =>
      validateSeed({
        role: 123,
        skills: [],
      }),
    ).toThrow(/non-empty 'role' string/i);
  });

  it("rejects a whitespace-only role name", () => {
    expect(() =>
      validateSeed({
        role: "   ",
        skills: [],
      }),
    ).toThrow(/non-empty 'role' string/i);
  });
});
