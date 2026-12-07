import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { closePool, getPool } from "./pool";

/** Run reversible migrations from db/migrations. Each file has `-- +down` before its rollback. */
export async function migrate(direction: "up" | "down" = "up"): Promise<void> {
  const dir = path.join(env.repoRoot, "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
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
      await pool.query("ROLLBACK");
      throw error;
    }
  }
}

const requested = process.argv[2] as "up" | "down" | undefined;
if (requested === undefined || requested === "up" || requested === "down") {
  migrate(requested === "down" ? "down" : "up")
    .then(() => closePool())
    .then(() => console.log("[migrate] done"))
    .catch((error) => {
      console.error("[migrate] failed", error);
      process.exitCode = 1;
    });
}
