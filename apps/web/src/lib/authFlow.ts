import type { AuthResponse } from "../api/auth";

export function resolvePostAuthPath(response: AuthResponse, fromPath?: string): string {
  if (!response.user.hasProfile) {
    return "/onboarding";
  }
  if (fromPath && fromPath !== "/login" && fromPath !== "/register") {
    return fromPath;
  }
  return "/roles";
}

export function validateStrongPassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters long.";
  if (!/[A-Z]/.test(password)) return "Password must contain at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must contain at least one lowercase letter.";
  if (!/[0-9]/.test(password)) return "Password must contain at least one number.";
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return "Password must contain at least one special character.";
  }
  return null;
}
