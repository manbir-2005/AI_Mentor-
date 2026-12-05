import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { env } from "../config/env";
import { parseMigration, planMigrations } from "../db/migrations";

const files = ["001_a.sql", "002_b.sql", "003_c.sql"];

describe("parseMigration (SRS 7.6 rule 2: every migration has a rollback)", () => {
  it("splits a file into its up and down parts", () => {
    const parsed = parseMigration(
      "001_a.sql",
      "CREATE TABLE a (id int);\n-- +down\nDROP TABLE a;\n",
    );
    expect(parsed.up).toContain("CREATE TABLE a");
    expect(parsed.down).toContain("DROP TABLE a");
    expect(parsed.up).not.toContain("DROP TABLE a");
  });

  it("rejects a file with no -- +down section", () => {
    expect(() => parseMigration("001_a.sql", "CREATE TABLE a (id int);")).toThrow(
      /001_a\.sql.*-- \+down/,
    );
  });

  it("rejects a file whose rollback is empty or only comments", () => {
    expect(() =>
      parseMigration("001_a.sql", "CREATE TABLE a (id int);\n-- +down\n-- nothing\n"),
    ).toThrow(/empty rollback/i);
  });

  it("rejects a file with two -- +down markers", () => {
    expect(() =>
      parseMigration("001_a.sql", "SELECT 1;\n-- +down\nSELECT 2;\n-- +down\nSELECT 3;"),
    ).toThrow(/more than one/i);
  });

  it("gives the same checksum for the same up section and a different one after an edit", () => {
    const a = parseMigration("001_a.sql", "SELECT 1;\n-- +down\nSELECT 2;");
    const b = parseMigration("001_a.sql", "SELECT 1;\n-- +down\nSELECT 2;");
    const c = parseMigration("001_a.sql", "SELECT 10;\n-- +down\nSELECT 2;");
    expect(a.checksum).toBe(b.checksum);
    expect(a.checksum).not.toBe(c.checksum);
  });
});

describe("planMigrations (SRS 7.6 rule 1: additive, only new files run)", () => {
  it("runs only the files not applied yet, in order", () => {
    expect(planMigrations(files, ["001_a.sql"], { direction: "up" })).toEqual([
      "002_b.sql",
      "003_c.sql",
    ]);
  });

  it("runs nothing when every file is applied", () => {
    expect(planMigrations(files, files, { direction: "up" })).toEqual([]);
  });

  it("rolls back only the last applied migration by default", () => {
    expect(planMigrations(files, files, { direction: "down" })).toEqual(["003_c.sql"]);
  });

  it("rolls back the last N applied migrations, newest first", () => {
    expect(planMigrations(files, files, { direction: "down", steps: 2 })).toEqual([
      "003_c.sql",
      "002_b.sql",
    ]);
  });

  it("rolls back everything only when asked for all", () => {
    expect(planMigrations(files, files, { direction: "down", steps: "all" })).toEqual([
      "003_c.sql",
      "002_b.sql",
      "001_a.sql",
    ]);
  });

  it("refuses when an applied migration file is missing from disk", () => {
    expect(() =>
      planMigrations(["001_a.sql"], ["001_a.sql", "002_b.sql"], { direction: "up" }),
    ).toThrow(/002_b\.sql.*missing/i);
  });

  it("refuses to apply a new file older than an applied one (history would fork)", () => {
    expect(() =>
      planMigrations(files, ["001_a.sql", "003_c.sql"], { direction: "up" }),
    ).toThrow(/002_b\.sql.*older/i);
  });

  it("rejects a step count that is not a positive whole number", () => {
    expect(() => planMigrations(files, files, { direction: "down", steps: 0 })).toThrow();
    expect(() => planMigrations(files, files, { direction: "down", steps: 1.5 })).toThrow();
  });
});

describe("repository migration files", () => {
  const dir = path.join(env.repoRoot, "db", "migrations");
  const sqlFiles = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

  it.each(sqlFiles)("%s has a non-empty rollback", (file) => {
    expect(() => parseMigration(file, fs.readFileSync(path.join(dir, file), "utf8"))).not.toThrow();
  });

  it("names files NNN_name.sql with no gaps or duplicates in the numbers", () => {
    const numbers = sqlFiles.map((f) => {
      const match = /^(\d{3})_[a-z0-9_]+\.sql$/.exec(f);
      expect(match, `${f} must look like 007_quiz_flow.sql`).not.toBeNull();
      return Number(match![1]);
    });
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });
});
