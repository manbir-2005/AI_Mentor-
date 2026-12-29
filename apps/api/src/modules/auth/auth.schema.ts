import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password must not exceed 128 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9\s]/, "Password must contain at least one special character");

const normalizedEmailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .email("Invalid email format")
  .transform((value) => value.toLowerCase());

export const registerSchema = z.object({
  email: normalizedEmailSchema,
  password: passwordSchema,
  firstName: z
    .string()
    .trim()
    .min(1, "First name cannot be empty")
    .max(50, "First name too long")
    .optional(),
  lastName: z
    .string()
    .trim()
    .min(1, "Last name cannot be empty")
    .max(50, "Last name too long")
    .optional(),
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(120, "Name too long")
    .optional(),
});

export const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(1, "Password is required"),
});

/** POST /auth/password: the new password follows the registration rules. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(128),
    newPassword: passwordSchema,
  })
  .strict();

export const googleLoginSchema = z.object({
  idToken: z.string().trim().min(1, "ID token is required"),
});
