import { z } from "zod";

/** Route parameter for GET /path/:pathId. A malformed id is answered like an unknown one (404). */
export const pathIdSchema = z.string().uuid();

/** The learner id from the token (req.claims.sub) must be a UUID before it reaches SQL. */
export const learnerIdSchema = z.string().uuid();

const titles = z.array(z.string().min(1)).min(1);
const titledObjects = z.array(z.object({ title: z.string().min(1) }).passthrough()).min(1);

/**
 * topic_outlines.topics is jsonb written by the outline task (FR-B21). Accept a list of
 * titles or a list of { title } objects; anything else counts as no outline yet.
 */
export function parseOutlineTopics(value: unknown): string[] | null {
  const plain = titles.safeParse(value);
  if (plain.success) return plain.data;
  const objects = titledObjects.safeParse(value);
  if (objects.success) return objects.data.map((topic) => topic.title);
  return null;
}
