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

interface AdminCourseTopic {
  topicKey: string;
  title: string;
  skillKey: string;
  level: number;
  position: number;
  roles: string[];
}

interface AdminCourse {
  slug: string;
  title: string;
  domain: string;
  licence: string;
  topics: AdminCourseTopic[];
}

/** Approved courses with their position-ordered topics and mapped roles in one query (T2-6). */
adminRouter.get("/courses", async (_req, res, next) => {
  try {
    const courses = await query<AdminCourse>(
      `SELECT
         c.slug,
         c.title,
         c.domain,
         c.licence,
         COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'topicKey', t.topic_key,
               'title', t.title,
               'skillKey', t.skill_key,
               'level', t.level,
               'position', ct.position,
               'roles', COALESCE(tr.roles, '[]'::jsonb)
             )
             ORDER BY ct.position ASC
           ) FILTER (WHERE ct.topic_key IS NOT NULL),
           '[]'::jsonb
         ) AS topics
       FROM courses c
       LEFT JOIN course_topics ct ON ct.course_id = c.course_id
       LEFT JOIN topics t ON t.topic_key = ct.topic_key
       LEFT JOIN (
         SELECT
           s.skill_key,
           jsonb_agg(DISTINCT r.role_name ORDER BY r.role_name) AS roles
         FROM skills s
         JOIN role_skills rs ON rs.skill_id = s.skill_id
         JOIN roles r ON r.role_id = rs.role_id
         GROUP BY s.skill_key
       ) tr ON tr.skill_key = t.skill_key
       WHERE c.status = 'approved'
       GROUP BY c.course_id, c.slug, c.title, c.domain, c.licence
       ORDER BY c.title ASC, c.slug ASC`,
    );
    res.json({ courses });
  } catch (error) {
    next(error);
  }
});

// Prompt versions are Phase 2 (the AI service reads PROMPT_VERSION from its settings): unreachable until then.
adminRouter.put("/prompts", (_req, _res, next) => next(notFound("Feature is not available")));
