import fs from "node:fs";
import path from "node:path";
import type { Pool, PoolClient } from "pg";
import { env } from "../config/env";
import { parseMigration, planMigrations, type ParsedMigration, type Steps } from "./migrations";

export interface MigrateOptions {
  direction?: "up" | "down";
  /** Applied migrations to roll back with direction "down". Default 1. */
  steps?: Steps;
  /** Folder of NNN_name.sql files. Default db/migrations. */
  dir?: string;
  log?: (line: string) => void;
}

const defaultDir = path.join(env.repoRoot, "db", "migrations");

/** Any constant works; it only has to be the same for every migrator of this database. */
const MIGRATION_LOCK_KEY = 7_206_001;

const HISTORY_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    filename text PRIMARY KEY,
    checksum text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`;

function readMigrations(dir: string): ParsedMigration[] {
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => parseMigration(file, fs.readFileSync(path.join(dir, file), "utf8")));
}

async function readHistory(client: PoolClient): Promise<Map<string, string>> {
  const { rows } = await client.query<{ filename: string; checksum: string }>(
    "SELECT filename, checksum FROM schema_migrations ORDER BY filename",
  );
  return new Map(rows.map((row) => [row.filename, row.checksum]));
}

async function hasLegacySchema(client: PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ exists: boolean }>(
    "SELECT to_regclass('public.users') IS NOT NULL AS exists",
  );
  return rows[0].exists;
}

/**
 * Holds a session advisory lock on one pinned connection, so two deploys or two
 * developers cannot run migrations against the same database at once.
 */
async function withMigrationLock<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
    try {
      await client.query(HISTORY_TABLE);
      return await fn(client);
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

/** Filenames recorded in schema_migrations, oldest first. */
export async function appliedMigrations(pool: Pool): Promise<string[]> {
  const { rows } = await pool.query<{ ready: boolean }>(
    "SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ready",
  );
  if (!rows[0].ready) return [];
  const history = await pool.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations ORDER BY filename",
  );
  return history.rows.map((row) => row.filename);
}

/**
 * Run pending migrations (up) or roll back the newest ones (down). Each file runs in
 * its own transaction on one pinned connection, together with its history row, so a
 * failing file leaves no half-built tables and no false record. Returns the files run.
 */
export async function migrate(pool: Pool, options: MigrateOptions = {}): Promise<string[]> {
  const { direction = "up", steps = 1, dir = defaultDir, log = () => undefined } = options;
  const migrations = readMigrations(dir);
  const byName = new Map(migrations.map((m) => [m.filename, m]));

  return withMigrationLock(pool, async (client) => {
    const history = await readHistory(client);

    if (history.size === 0 && (await hasLegacySchema(client))) {
      throw new Error(
        "This database has tables but no migration history. Record what is already there with " +
          "`npm run migrate -- baseline <last applied file>`, then migrate again.",
      );
    }

    for (const [filename, checksum] of history) {
      const migration = byName.get(filename);
      if (migration && migration.checksum !== checksum) {
        throw new Error(
          `${filename} changed after it was applied. Put the change in a new migration instead.`,
        );
      }
    }

    const plan = planMigrations(
      migrations.map((m) => m.filename),
      [...history.keys()],
      { direction, steps },
    );

    for (const filename of plan) {
      const migration = byName.get(filename)!;
      log(`[migrate] ${direction}: ${filename}`);
      await client.query("BEGIN");
      try {
        if (direction === "up") {
          await client.query(migration.up);
          await client.query("INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)", [
            filename,
            migration.checksum,
          ]);
        } else {
          await client.query(migration.down);
          await client.query("DELETE FROM schema_migrations WHERE filename = $1", [filename]);
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`${filename} failed (${direction}): ${(error as Error).message}`, {
          cause: error,
        });
      }
    }
    return plan;
  });
}

/**
 * Record migrations up to `upTo` as applied without running them, for a database built
 * by the old runner, which kept no history.
 */
export async function baseline(pool: Pool, upTo: string, dir: string = defaultDir): Promise<string[]> {
  const migrations = readMigrations(dir);
  if (!migrations.some((m) => m.filename === upTo)) {
    throw new Error(`${upTo} is not a file in ${dir}`);
  }
  return withMigrationLock(pool, async (client) => {
    if ((await readHistory(client)).size > 0) {
      throw new Error("This database already has migration history; baseline is only for a database without it");
    }
    const recorded = migrations.filter((m) => m.filename <= upTo);
    await client.query("BEGIN");
    try {
      for (const m of recorded) {
        await client.query("INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)", [
          m.filename,
          m.checksum,
        ]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    return recorded.map((m) => m.filename);
  });
}
