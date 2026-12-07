
import { Router } from "express";
import type { Level, Role } from "@ai-mentor/shared";
import type { QueryResultRow } from "pg";
import { loadRoleSeeds } from "../../db/seed";
import { getPool } from "../../db/pool";
import { forbidden, notFound, badRequest } from "../../errors";
import { requireAuth } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { rankRoles } from "./fit";
import { selectRoleSchema, type SelectRoleInput } from "./roles.schema";

export const rolesRouter = Router();

rolesRouter.use(requireAuth);

function toRoleId(role: string): string {
  return role.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function getRoleCatalog() {
  return loadRoleSeeds().map(({ role, skills }) => ({
    role: {
      roleId: toRoleId(role),
      roleName: role,
      description: `${skills.length} skills`,
    } satisfies Role,
    skills,
  }));
}

/** List all available roles. */
rolesRouter.get("/", (_req, res) => {
  const roles = getRoleCatalog().map(({ role, skills }) => ({
    ...role,
    skills,
  }));

  res.json({ roles });
});

/** Rank roles using server-verified skill levels. No AI call. */
rolesRouter.post("/suggest", async (req, res, next) => {
  try {
    if (req.claims?.role !== "learner") {
      next(forbidden("Only learners can request role suggestions"));
      return;
    }

    type VerifiedSkillRow = QueryResultRow & {
      skill_key: string;
      verified_level: Level | null;
    };

    const result = await getPool().query<VerifiedSkillRow>(
      `SELECT s.skill_key, ss.verified_level
       FROM student_skills ss
       JOIN skills s ON s.skill_id = ss.skill_id
       WHERE ss.student_id = $1
         AND ss.verified_level IS NOT NULL`,
      [req.claims.sub],
    );

    const verified: Record<string, Level | null> = {};

    for (const row of result.rows) {
      verified[row.skill_key] = row.verified_level;
    }

    const suggestions = rankRoles(verified, getRoleCatalog());

    res.json({ suggestions });
  } catch (error) {
    next(error);
  }
});

/** Save or change the learner's selected role. */
rolesRouter.post(
  "/select",
  validateBody(selectRoleSchema),
  async (req, res, next) => {
    try {
      if (req.claims?.role !== "learner") {
        next(forbidden("Only learners can select a role"));
        return;
      }

      const { targetRole } = res.locals.body as SelectRoleInput;

      const validRoles = getRoleCatalog();
      const isNotSure = targetRole === "not_sure";
      const isValidRole = validRoles.some(
        ({ role }) => role.roleId === targetRole,
      );

      if (!isNotSure && !isValidRole) {
        next(badRequest("Invalid role ID"));
        return;
      }

      const result = await getPool().query<{ target_role: string }>(
        `UPDATE student_profile
         SET target_role = $1
         WHERE user_id = $2
         RETURNING target_role`,
        [targetRole, req.claims.sub],
      );

      if (result.rowCount === 0) {
        next(notFound("Student profile not found"));
        return;
      }

      res.json({
        success: true,
        targetRole: result.rows[0].target_role,
      });
    } catch (error) {
      next(error);
    }
  },
);
