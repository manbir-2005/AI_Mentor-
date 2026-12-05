import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../config/env";

export interface TestDatabase {
  name: string;
  pool: Pool;
  drop(): Promise<void>;
}

/**
 * Integration tests need PostgreSQL at DATABASE_URL. CI always has it, so a missing
 * server fails there; on a laptop without Docker running the tests are skipped.
 */
export async function databaseAvailable(): Promise<boolean> {
  const probe = new Pool({
    connectionString: env.databaseUrl,
    connectionTimeoutMillis: 2000,
    max: 1,
  });
  try {
    await probe.query("SELECT 1");
    return true;
  } catch (error) {
    if (process.env.CI) {
      throw new Error(`CI needs PostgreSQL at DATABASE_URL: ${(error as Error).message}`);
    }
    console.warn(
      "[integration] PostgreSQL is not reachable at DATABASE_URL, so database tests are skipped. Run `docker compose up -d` to include them.",
    );
    return false;
  } finally {
    await probe.end();
  }
}

/** A fresh, empty database on the same server: the "copy of the database" SRS 7.6 asks for. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `ai_mentor_test_${randomBytes(6).toString("hex")}`;
  const admin = new Pool({ connectionString: env.databaseUrl, max: 1 });
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const url = new URL(env.databaseUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), max: 10 });

  return {
    name,
    pool,
    async drop() {
      await pool.end();
      const cleanup = new Pool({ connectionString: env.databaseUrl, max: 1 });
      await cleanup.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}
