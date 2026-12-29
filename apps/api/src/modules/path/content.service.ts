import type { Level } from "@ai-mentor/shared";
import type { QueryResultRow } from "pg";
import { query } from "../../db/pool";
import { badRequest, forbidden, notFound } from "../../errors";
import { resolveSkillKey, upsertTopicDone } from "./topicDone";

interface PathRow extends QueryResultRow { student_id: string }
interface VerifiedRow extends QueryResultRow { verified_level: Level | null }

async function assertPathOwner(userId: string, pathId: string): Promise<void> {
  const rows = await query<PathRow>("SELECT student_id FROM learning_path WHERE path_id = $1", [pathId]);
  if (!rows.length) throw notFound("Path not found");
  if (rows[0].student_id !== userId) throw forbidden();
}
export async function levelOf(userId: string, skillKey: string): Promise<Level> {
  const rows = await query<VerifiedRow>("SELECT ss.verified_level FROM student_skills ss JOIN skills s ON s.skill_id = ss.skill_id WHERE ss.student_id = $1 AND s.skill_key = $2", [userId, skillKey]);
  return (rows[0]?.verified_level ?? 0) as Level;
}
/** A passed check marks a topic done only; it never raises a verified level (OD-9). */
export async function completeTopic(userId: string, pathId: string, topic: string, skillKey?: string) {
  await assertPathOwner(userId, pathId);
  if (!topic) throw badRequest("A topic is required");
  const skill = skillKey ?? (await resolveSkillKey(pathId, topic));
  const progressId = await upsertTopicDone(pathId, skill, topic);
  return { progressId, topic, done: true };
}
