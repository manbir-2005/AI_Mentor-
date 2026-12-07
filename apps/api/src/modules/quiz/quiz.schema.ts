import type { Level } from "@ai-mentor/shared";
import { z } from "zod";

export const quizScoreSchema = z.number().int().min(0).max(10);

export const verifiedLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const createPendingQuizSchema = z.object({
  studentId: z.string().uuid(),
  skillId: z.string().uuid(),
});

export const submitQuizScoreSchema = z.object({
  quizId: z.string().uuid(),
  score: quizScoreSchema,
  verifiedLevel: verifiedLevelSchema,
});

export const quizResultStateSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("pending"),
    score: z.null(),
    verifiedLevel: z.null(),
  }),
  z.object({
    status: z.literal("completed"),
    score: quizScoreSchema,
    verifiedLevel: verifiedLevelSchema,
  }),
]);

export type QuizResultState = z.infer<typeof quizResultStateSchema>;

export function classifyQuizResult(row: {
  score: number | null;
  verifiedLevel: Level | null;
}): QuizResultState {
  if (row.score === null) {
    if (row.verifiedLevel !== null) {
      throw new Error("Unsubmitted quiz cannot have a verifiedLevel without a score");
    }
    return { status: "pending", score: null, verifiedLevel: null };
  }

  return quizResultStateSchema.parse({
    status: "completed",
    score: row.score,
    verifiedLevel: row.verifiedLevel,
  });
}
