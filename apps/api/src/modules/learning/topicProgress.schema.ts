import { z } from "zod";

export const createTopicProgressSchema = z.object({
  pathId: z.string().uuid(),
  skillKey: z.string().trim().min(1, "skillKey is required"),
  topic: z.string().trim().min(1, "topic is required"),
  topicOrder: z.number().int().min(1, "topicOrder must be at least 1").default(1),
  done: z.boolean().default(false),
});

export const markTopicDoneSchema = z.object({
  pathId: z.string().uuid(),
  skillKey: z.string().trim().min(1, "skillKey is required"),
  topic: z.string().trim().min(1, "topic is required"),
  done: z.boolean().default(true),
});

export type CreateTopicProgressInput = z.input<typeof createTopicProgressSchema>;
export type MarkTopicDoneInput = z.input<typeof markTopicDoneSchema>;
