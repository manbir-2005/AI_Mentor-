import fs from "node:fs";
import path from "node:path";
import type { QueryResultRow } from "pg";
import { env } from "../config/env";
import { closePool, getPool } from "./pool";

export type MigrateCliCommand = "up" | "down" | "status" | "seed-only";

export interface MigrationStatusReport {
  trackingTableExists: boolean;
  trackingColumn: "migration_name" | "filename" | null;
  migrationFiles: string[];
  applied: string[];
  pending: string[];
  existingTables: string[];
}

export interface MigrateCliDeps {
  migrate?: (direction: "up" | "down") => Promise<void>;
  getStatus?: () => Promise<MigrationStatusReport>;
  closePool?: () => Promise<void>;
  log?: (message: string) => void;
}

const VALID_CLI_COMMANDS = new Set<MigrateCliCommand>(["up", "down", "status", "seed-only"]);

export function getDefaultMigrationsDir(): string {
  return path.join(env.repoRoot, "db", "migrations");
}

function readMigrationFiles(dir: string = getDefaultMigrationsDir()): string[] {
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
}

export function parseMigrateCliArgs(argv: string[]): MigrateCliCommand {
  if (argv.length === 0) {
    return "up";
  }

  if (argv.length > 1) {
    throw new Error(
      `Unexpected arguments: "${argv.join(" ")}". Expected zero arguments or one command: up, down, status, seed-only.`,
    );
  }

  const requested = argv[0];
  if (!VALID_CLI_COMMANDS.has(requested as MigrateCliCommand)) {
    throw new Error(
      `Unknown migration command "${requested}". Expected one of: up, down, status, seed-only.`,
    );
  }

  return requested as MigrateCliCommand;
}

/** Run reversible migrations from db/migrations. Each file has `-- +down` before its rollback. */
export async function migrate(direction: "up" | "down" = "up"): Promise<void> {
  if (direction !== "up" && direction !== "down") {
    throw new Error(`Invalid migration direction "${String(direction)}". Expected "up" or "down".`);
  }

  const dir = getDefaultMigrationsDir();
  const files = readMigrationFiles(dir);
  const ordered = direction === "down" ? [...files].reverse() : files;
  const pool = getPool();

  for (const file of ordered) {
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    const [up = "", down = ""] = sql.split(/^--\s*\+down\s*$/m);
    const statement = direction === "up" ? up : down;
    console.log(`[migrate] ${direction}: ${file}`);
    await pool.query("BEGIN");
    try {
      await pool.query(statement);
      await pool.query("COMMIT");
    } catch (error) {
      await pool.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  }
}

export type ReadOnlyQueryFn = <T extends QueryResultRow>(
  sql: string,
  params?: unknown[],
) => Promise<{ rows: T[] }>;

/**
 * Inspect database migration state using read-only SELECT queries only.
 * Never executes migration SQL or modifies schema_migrations.
 */
export async function getMigrationStatus(
  migrationsDir: string = getDefaultMigrationsDir(),
  queryFn?: ReadOnlyQueryFn,
): Promise<MigrationStatusReport> {
  const migrationFiles = readMigrationFiles(migrationsDir);
  const runQuery: ReadOnlyQueryFn =
    queryFn ?? ((sql, params) => getPool().query(sql, params));

  const regRes = await runQuery<{ tracking_table: string | null }>(
    `SELECT to_regclass('public.schema_migrations')::text AS tracking_table`,
  );
  const trackingTableExists = Boolean(regRes.rows[0]?.tracking_table);

  const tablesRes = await runQuery<{ table_name: string }>(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name ASC`,
  );
  const existingTables = tablesRes.rows.map((row) => row.table_name);

  if (!trackingTableExists) {
    return {
      trackingTableExists: false,
      trackingColumn: null,
      migrationFiles,
      applied: [],
      pending: migrationFiles,
      existingTables,
    };
  }

  const colRes = await runQuery<{ column_name: string }>(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'schema_migrations'`,
  );
  const trackingCols = new Set(colRes.rows.map((row) => row.column_name));
  const trackingColumn = trackingCols.has("migration_name")
    ? "migration_name"
    : trackingCols.has("filename")
      ? "filename"
      : null;

  if (!trackingColumn) {
    return {
      trackingTableExists: true,
      trackingColumn: null,
      migrationFiles,
      applied: [],
      pending: migrationFiles,
      existingTables,
    };
  }

  const appliedRes = await runQuery<{ name: string }>(
    trackingColumn === "migration_name"
      ? `SELECT migration_name AS name FROM schema_migrations ORDER BY migration_name ASC`
      : `SELECT filename AS name FROM schema_migrations ORDER BY filename ASC`,
  );
  const applied = appliedRes.rows.map((row) => row.name);
  const appliedSet = new Set(applied);

  return {
    trackingTableExists: true,
    trackingColumn,
    migrationFiles,
    applied,
    pending: migrationFiles.filter((file) => !appliedSet.has(file)),
    existingTables,
  };
}

export async function runMigrateCli(
  argv: string[],
  deps: MigrateCliDeps = {},
): Promise<MigrateCliCommand> {
  const command = parseMigrateCliArgs(argv);
  const log = deps.log ?? console.log;

  if (command === "seed-only") {
    return command;
  }

  const runClosePool = deps.closePool ?? closePool;

  if (command === "status") {
    try {
      const status = await (deps.getStatus ?? (() => getMigrationStatus()))();
      if (status.trackingTableExists && status.trackingColumn) {
        log(`[migrate] status: schema_migrations present (column: ${status.trackingColumn})`);
        log(`[migrate] applied (${status.applied.length}): ${status.applied.join(", ") || "none"}`);
        log(`[migrate] pending (${status.pending.length}): ${status.pending.join(", ") || "none"}`);
      } else if (status.trackingTableExists) {
        log(
          `[migrate] status: schema_migrations exists without a recognized name column (read-only check; no migrations executed)`,
        );
        log(
          `[migrate] existing public tables (${status.existingTables.length}): ${status.existingTables.join(", ") || "none"}`,
        );
        log(
          `[migrate] migration files (${status.migrationFiles.length}): ${status.migrationFiles.join(", ")}`,
        );
      } else {
        log(
          `[migrate] status: schema_migrations table not present (read-only check; no migrations executed)`,
        );
        log(
          `[migrate] existing public tables (${status.existingTables.length}): ${status.existingTables.join(", ") || "none"}`,
        );
        log(
          `[migrate] migration files (${status.migrationFiles.length}): ${status.migrationFiles.join(", ")}`,
        );
      }
      return command;
    } finally {
      await runClosePool();
    }
  }

  try {
    await (deps.migrate ?? migrate)(command);
    log("[migrate] done");
    return command;
  } finally {
    await runClosePool();
  }
}

export function isCliEntrypoint(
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

if (isCliEntrypoint()) {
  runMigrateCli(process.argv.slice(2)).catch((error) => {
    console.error("[migrate] failed", error);
    process.exitCode = 1;
  });
}
