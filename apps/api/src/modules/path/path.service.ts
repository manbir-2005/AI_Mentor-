import type { Level, PathItem } from "@ai-mentor/shared";
import type { QueryResultRow } from "pg";
import { ensureCatalog, roleSkills } from "../../db/catalog";
import { query } from "../../db/pool";
import { badRequest } from "../../errors";
import { orderPathItems } from "./ordering";

interface ProfileRow extends QueryResultRow { target_role: string }
interface RoleRow extends QueryResultRow { role_id: string; role_name: string }
interface VerifiedRow extends QueryResultRow { skill_key: string; verified_level: Level | null }

/** Gap = target − verified, then prerequisites → importance → gap → key (FR-B01, FR-B07). */
export async function generatePath(userId: string): Promise<{ pathId: string; role: string; items: PathItem[] }> {
  await ensureCatalog();
  const profiles = await query<ProfileRow>(
    "SELECT target_role FROM student_profile WHERE user_id = $1", [userId],
  );
  const targetRole = profiles[0]?.target_role;
  if (!targetRole || targetRole === "not_sure") {
    throw badRequest("Choose a role before building a path", [{ field: "targetRole" }]);
  }

  const roles = await query<RoleRow>(
    "SELECT role_id, role_name FROM roles WHERE role_name = $1", [targetRole],
  );
  const role = roles[0];
  if (!role) throw badRequest("That role is no longer available", [{ field: "targetRole" }]);

  const [skills, verifiedRows] = await Promise.all([
    roleSkills(role.role_id),
    query<VerifiedRow>(
      `SELECT s.skill_key, ss.verified_level
         FROM student_skills ss JOIN skills s ON s.skill_id = ss.skill_id
        WHERE ss.student_id = $1`,
      [userId],
    ),
  ]);
  const verified = Object.fromEntries(verifiedRows.map((row) => [row.skill_key, row.verified_level]));
  const items = orderPathItems(skills, verified).filter((item) => item.gap > 0);

  const inserted = await query<{ path_id: string }>(
    "INSERT INTO learning_path (student_id, role_id, progress) VALUES ($1, $2, 0) RETURNING path_id",
    [userId, role.role_id],
  );
  return { pathId: inserted[0].path_id, role: role.role_name, items };
}
