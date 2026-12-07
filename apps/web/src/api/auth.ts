import type { AuthClaims, User } from "@ai-mentor/shared";
import { apiFetch } from "./client";

export interface AuthUser extends User {
  role: AuthClaims["role"];
  status?: "active" | "disabled" | "blocked";
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  hasPassword?: boolean;
  hasProfile?: boolean;
  isNewUser?: boolean;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface RegisterPayload {
  firstName?: string;
  lastName?: string;
  name?: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export function registerRequest(payload: RegisterPayload): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginRequest(payload: LoginPayload): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function googleLoginRequest(idToken: string): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/google", {
    method: "POST",
    body: JSON.stringify({ idToken }),
  });
}

export function fetchMeRequest(): Promise<{ user: AuthClaims }> {
  return apiFetch<{ user: AuthClaims }>("/auth/me");
}
