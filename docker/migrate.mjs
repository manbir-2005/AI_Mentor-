/**
 * Idempotent one-shot migration job used by docker-compose.yml.
 *
 * The main branch's `npm run migrate` applies every file on every run, so it cannot be
 * used as a container startup job. This script records applied files in
 * `schema_migrations` and skips them on later starts. The table and the checksum
 * (sha256 of the trimmed "-- +up" section) match the migration runner on the
 * `sanket/quiz-tables` branch, so the two mechanisms can share one database.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Pool } = pg;

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

const dir = process.env.MIGRATIONS_DIR ?? "/app/db/migrations";
const LOCK_KEY = 7_206_001;

const migrations = fs
  .readdirSync(dir)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((filename) => {
    const raw = fs.readFileSync(path.join(dir, filename), "utf8");
    const [up = "", down = ""] = raw.split(/^--\s*\+down\s*$/m);
    if (!down.trim()) throw new Error(`${filename} has no -- +down section`);
    return {
      filename,
      up,
      checksum: crypto.createHash("sha256").update(up.trim()).digest("hex"),
    };
  });

const pool = new Pool({ connectionString: url, max: 1 });
const client = await pool.connect();
let locked = false;

try {
  // One pinned connection + advisory lock: concurrent `up` calls cannot race.
  await client.query("SELECT pg_advisory_lock($1)", [LOCK_KEY]);
  locked = true;

  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    filename text PRIMARY KEY,
    checksum text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);

  const result = await client.query("SELECT filename, checksum FROM schema_migrations");
  const history = new Map(result.rows.map((row) => [row.filename, row.checksum]));

  if (history.size === 0) {
    const legacy = await client.query(
      "SELECT to_regclass('public.users') IS NOT NULL AS exists",
    );
    if (legacy.rows[0].exists) {
      console.log("[migrate] existing schema detected; recording current files as applied");
      await client.query("BEGIN");
      try {
        for (const migration of migrations) {
          await client.query(
            "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
            [migration.filename, migration.checksum],
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      for (const migration of migrations) history.set(migration.filename, migration.checksum);
    }
  }

  for (const [filename, checksum] of history) {
    const applied = migrations.find((migration) => migration.filename === filename);
    if (applied && applied.checksum !== checksum) {
      throw new Error(
        `${filename} changed after it was applied. Put the change in a new migration instead.`,
      );
    }
  }

  const pending = migrations.filter((migration) => !history.has(migration.filename));
  if (pending.length === 0) {
    console.log("[migrate] already up to date");
  }

  for (const migration of pending) {
    console.log(`[migrate] up: ${migration.filename}`);
    await client.query("BEGIN");
    try {
      await client.query(migration.up);
      await client.query(
        "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
        [migration.filename, migration.checksum],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`${migration.filename} failed: ${error.message}`, { cause: error });
    }
  }

  console.log(`[migrate] done (${pending.length} applied)`);
} finally {
  if (locked) await client.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]);
  client.release();
  await pool.end();
}
