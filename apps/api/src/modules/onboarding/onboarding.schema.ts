import { z } from "zod";

const level = z.number().int().min(0).max(3);
const tag = z.string().trim().min(1).max(60);

const fields = {
  qualification: z.string().trim().min(1).max(120),
  yearOfStudy: z.number().int().min(1).max(8),
  /** A role slug from GET /roles, or "not_sure" (FR-A05). */
  targetRole: z.string().trim().min(1).max(60),
  languagesAndTools: z.array(tag).max(50),
  syllabusSubjects: z.array(tag).max(50),
  skillClaims: z
    .array(
      z.object({
        skillKey: z.string().trim().min(1).max(60),
        claimedLevel: level,
      }),
    )
    .max(100),
  /** How far through the five steps the learner is (saved after every step). */
  formProgress: z.number().int().min(0).max(100),
};

/** POST /onboarding/form request shape (SRS 6.5.1, FR-A02/A05/A06). */
export const onboardingSchema = z.object({
  ...fields,
  formProgress: fields.formProgress.optional(),
  languagesAndTools: fields.languagesAndTools.default([]),
  syllabusSubjects: fields.syllabusSubjects.default([]),
  skillClaims: fields.skillClaims.default([]),
});

/** PUT /onboarding/form: any subset of the fields, at least one. */
export const onboardingUpdateSchema = z
  .object(fields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "Send at least one field" });

export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type OnboardingUpdate = z.infer<typeof onboardingUpdateSchema>;
