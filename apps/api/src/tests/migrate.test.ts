import { describe, expect, it, vi } from "vitest";
import {
  getMigrationStatus,
  isCliEntrypoint,
  parseMigrateCliArgs,
  runMigrateCli,
} from "../db/migrate";

describe("Migration CLI parsing and dispatch", () => {
  it("defaults to up when no command is provided and recognizes valid commands", () => {
    expect(parseMigrateCliArgs([])).toBe("up");
    expect(parseMigrateCliArgs(["up"])).toBe("up");
    expect(parseMigrateCliArgs(["down"])).toBe("down");
    expect(parseMigrateCliArgs(["status"])).toBe("status");
    expect(parseMigrateCliArgs(["seed-only"])).toBe("seed-only");
  });

  it("rejects unknown commands and unexpected arguments cleanly", () => {
    expect(() => parseMigrateCliArgs(["invalid"])).toThrow(/Unknown migration command/i);
    expect(() => parseMigrateCliArgs(["--unknown"])).toThrow(/Unknown migration command/i);
    expect(() => parseMigrateCliArgs(["status", "extra"])).toThrow(/Unexpected arguments/i);
  });

  it("dispatches status to read-only getStatus without calling migrate", async () => {
    const migrateMock = vi.fn(async () => undefined);
    const getStatusMock = vi.fn(async () => ({
      trackingTableExists: false,
      trackingColumn: null,
      migrationFiles: ["001_identity.sql", "008_phase1_schema_fixes.sql"],
      applied: [],
      pending: ["001_identity.sql", "008_phase1_schema_fixes.sql"],
      existingTables: ["users"],
    }));
    const closePoolMock = vi.fn(async () => undefined);
    const logs: string[] = [];

    const cmd = await runMigrateCli(["status"], {
      migrate: migrateMock,
      getStatus: getStatusMock,
      closePool: closePoolMock,
      log: (msg) => logs.push(msg),
    });

    expect(cmd).toBe("status");
    expect(getStatusMock).toHaveBeenCalledTimes(1);
    expect(migrateMock).not.toHaveBeenCalled();
    expect(closePoolMock).toHaveBeenCalledTimes(1);
    expect(logs.join("\n")).toContain("schema_migrations table not present");
  });

  it("fails on unknown CLI command without calling migrate or getStatus", async () => {
    const migrateMock = vi.fn(async () => undefined);
    const getStatusMock = vi.fn();
    const closePoolMock = vi.fn(async () => undefined);

    await expect(
      runMigrateCli(["bogus"], {
        migrate: migrateMock,
        getStatus: getStatusMock,
        closePool: closePoolMock,
      }),
    ).rejects.toThrow(/Unknown migration command/i);

    expect(migrateMock).not.toHaveBeenCalled();
    expect(getStatusMock).not.toHaveBeenCalled();
    expect(closePoolMock).not.toHaveBeenCalled();
  });

  it("preserves up, down, default up, and seed-only CLI dispatch", async () => {
    const migrateMock = vi.fn(async () => undefined);
    const closePoolMock = vi.fn(async () => undefined);
    const logMock = vi.fn();

    await runMigrateCli([], { migrate: migrateMock, closePool: closePoolMock, log: logMock });
    await runMigrateCli(["up"], { migrate: migrateMock, closePool: closePoolMock, log: logMock });
    await runMigrateCli(["down"], { migrate: migrateMock, closePool: closePoolMock, log: logMock });
    await runMigrateCli(["seed-only"], {
      migrate: migrateMock,
      closePool: closePoolMock,
      log: logMock,
    });

    expect(migrateMock).toHaveBeenNthCalledWith(1, "up");
    expect(migrateMock).toHaveBeenNthCalledWith(2, "up");
    expect(migrateMock).toHaveBeenNthCalledWith(3, "down");
    expect(migrateMock).toHaveBeenCalledTimes(3);
    expect(closePoolMock).toHaveBeenCalledTimes(3);
  });

  it("runs only read-only SELECT queries inside getMigrationStatus", async () => {
    const executedSql: string[] = [];
    const mockQueryFn = vi.fn(async (sql: string) => {
      executedSql.push(sql);
      if (sql.includes("to_regclass('public.schema_migrations')")) {
        return { rows: [{ tracking_table: null }] };
      }
      if (sql.includes("information_schema.tables")) {
        return { rows: [{ table_name: "users" }, { table_name: "topic_progress" }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }) as unknown as Parameters<typeof getMigrationStatus>[1];

    const status = await getMigrationStatus(undefined, mockQueryFn);

    expect(status.trackingTableExists).toBe(false);
    expect(status.trackingColumn).toBeNull();
    expect(status.existingTables).toEqual(["users", "topic_progress"]);
    expect(status.migrationFiles).toContain("001_identity.sql");
    expect(status.migrationFiles).toContain("008_phase1_schema_fixes.sql");
    expect(executedSql).toHaveLength(2);
    for (const sql of executedSql) {
      expect(sql.trim().toUpperCase().startsWith("SELECT")).toBe(true);
      expect(sql).not.toMatch(/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|BEGIN|COMMIT)\b/i);
    }
  });

  it("verifies schema_migrations columns before querying applied names (supports filename, migration_name, or unknown schema)", async () => {
    const filenameQueryFn = vi.fn(async (sql: string) => {
      if (sql.includes("to_regclass('public.schema_migrations')")) {
        return { rows: [{ tracking_table: "schema_migrations" }] };
      }
      if (sql.includes("information_schema.tables")) {
        return { rows: [{ table_name: "schema_migrations" }, { table_name: "users" }] };
      }
      if (sql.includes("information_schema.columns")) {
        return { rows: [{ column_name: "filename" }, { column_name: "checksum" }] };
      }
      if (sql.includes("SELECT filename AS name FROM schema_migrations")) {
        return { rows: [{ name: "001_identity.sql" }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }) as unknown as Parameters<typeof getMigrationStatus>[1];

    const byFilename = await getMigrationStatus(undefined, filenameQueryFn);
    expect(byFilename.trackingTableExists).toBe(true);
    expect(byFilename.trackingColumn).toBe("filename");
    expect(byFilename.applied).toEqual(["001_identity.sql"]);
    expect(byFilename.pending).not.toContain("001_identity.sql");

    const unknownColQueryFn = vi.fn(async (sql: string) => {
      if (sql.includes("to_regclass('public.schema_migrations')")) {
        return { rows: [{ tracking_table: "schema_migrations" }] };
      }
      if (sql.includes("information_schema.tables")) {
        return { rows: [{ table_name: "schema_migrations" }] };
      }
      if (sql.includes("information_schema.columns")) {
        return { rows: [{ column_name: "id" }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }) as unknown as Parameters<typeof getMigrationStatus>[1];

    const unknownSchema = await getMigrationStatus(undefined, unknownColQueryFn);
    expect(unknownSchema.trackingTableExists).toBe(true);
    expect(unknownSchema.trackingColumn).toBeNull();
    expect(unknownSchema.applied).toEqual([]);
  });

  it("does not run CLI when imported in tests", () => {
    expect(isCliEntrypoint()).toBe(false);
    expect(isCliEntrypoint(["node"], undefined, undefined, undefined)).toBe(false);
  });
});
