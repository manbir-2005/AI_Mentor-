import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { closePool, getPool } from "./pool";
import { loadRoleSeeds } from "./seed";

const titleCase = (key: string): string =>
  key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Load skills, roles and role_skills from db/seeds into the database. Safe to run again. */
async function main(): Promise<void> {
  const roleSeeds = loadRoleSeeds();
  const foundation = JSON.parse(
    fs.readFileSync(path.join(env.repoRoot, "db", "seeds", "foundation_skills.json"), "utf8"),
  ) as { skillKey: string; skillName: string }[];

  const names = new Map<string, string>(foundation.map((s) => [s.skillKey, s.skillName]));
  const keys = new Set<string>(names.keys());
  roleSeeds.forEach((seed) => seed.skills.forEach((s) => keys.add(s.skillKey)));

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    for (const key of keys) {
      await client.query(
        `INSERT INTO skills (skill_key, skill_name) VALUES ($1, $2)
         ON CONFLICT (skill_key) DO UPDATE SET skill_name = EXCLUDED.skill_name`,
        [key, names.get(key) ?? titleCase(key)],
      );
    }
    for (const seed of roleSeeds) {
      const role = await client.query<{ role_id: string }>(
        `INSERT INTO roles (role_name, description) VALUES ($1, $2)
         ON CONFLICT (role_name) DO UPDATE SET description = EXCLUDED.description
         RETURNING role_id`,
        [seed.role, `${seed.skills.length} skills`],
      );
      for (const skill of seed.skills) {
        await client.query(
          `INSERT INTO role_skills (role_id, skill_id, target_level, importance, stage, prerequisites)
           SELECT $1, skill_id, $3, $4, $5, $6 FROM skills WHERE skill_key = $2
           ON CONFLICT (role_id, skill_id) DO UPDATE SET
             target_level = EXCLUDED.target_level, importance = EXCLUDED.importance,
             stage = EXCLUDED.stage, prerequisites = EXCLUDED.prerequisites`,
          [role.rows[0].role_id, skill.skillKey, skill.targetLevel, skill.importance, skill.stage, skill.prerequisites],
        );
      }
    }
    await client.query("COMMIT");
    console.log(`[seed] ${keys.size} skills and ${roleSeeds.length} roles loaded`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await closePool();
  }
}

main().catch((error) => {
  console.error("[seed] failed", error);
  process.exit(1);
});
