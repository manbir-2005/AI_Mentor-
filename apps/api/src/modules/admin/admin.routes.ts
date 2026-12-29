import { Router } from "express";
import { getFlags } from "../../config/flags";
import { query } from "../../db/pool";
import { notFound } from "../../errors";
import { requireAuth, requireRole } from "../../middleware/auth";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("admin"));

adminRouter.get("/flags", (_req, res) => {
  res.json({ flags: getFlags() });
});

/** Seeded roles and how many skills each has (role seed check, SRS 7.2). */
adminRouter.get("/roles", async (_req, res, next) => {
  try {
    const roles = await query<{ roleId: string; roleName: string; skillCount: number }>(
      `SELECT r.role_id AS "roleId", r.role_name AS "roleName", count(rs.skill_id)::int AS "skillCount"
         FROM roles r LEFT JOIN role_skills rs ON rs.role_id = r.role_id
        GROUP BY r.role_id, r.role_name
        ORDER BY r.role_name`,
    );
    res.json({ success: true, data: { roles } });
  } catch (error) {
    next(error);
  }
});

/** Newest audit entries first. shortcut: fixed page of 100, add paging when the log grows. */
adminRouter.get("/audit", async (_req, res, next) => {
  try {
    const entries = await query<Record<string, unknown>>(
      `SELECT audit_id AS "auditId", actor_id AS "actorId", action, resource, metadata, created_at AS "createdAt"
         FROM audit_logs ORDER BY created_at DESC LIMIT 100`,
    );
    res.json({ success: true, data: { entries } });
  } catch (error) {
    next(error);
  }
});

// Prompt versions are Phase 2 (the AI service reads PROMPT_VERSION from its settings): unreachable until then.
adminRouter.put("/prompts", (_req, _res, next) => next(notFound("Feature is not available")));
