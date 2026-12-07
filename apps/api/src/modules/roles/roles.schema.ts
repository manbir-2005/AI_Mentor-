import { z } from "zod";

export const selectRoleSchema = z.object({
  targetRole: z.string().min(1),
});

export type SelectRoleInput = z.infer<typeof selectRoleSchema>;