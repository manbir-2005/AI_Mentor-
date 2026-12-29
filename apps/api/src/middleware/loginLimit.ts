import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_EMAIL = 10;
const MAX_FAILURES_PER_IP = 50;

// shortcut: in-memory counters reset on restart and are per API process; move to Redis/PG before running more than one API instance.
const failures = new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  const kept = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (kept.length) failures.set(key, kept);
  else failures.delete(key);
  return kept;
}

/**
 * Sliding-window failure counter for POST /auth/login: 10 failed logins per email and 50 per
 * client IP in 15 minutes, then 429 even with the right password. Only 401s count; a
 * successful login clears that email's failures.
 */
export function loginLimit(req: Request, res: Response, next: NextFunction): void {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const emailKey = `email:${email}`;
  const ipKey = `ip:${req.ip ?? "unknown"}`;
  const now = Date.now();
  const byEmail = recent(emailKey, now);
  const byIp = recent(ipKey, now);

  const blockedBy =
    byEmail.length >= MAX_FAILURES_PER_EMAIL ? byEmail : byIp.length >= MAX_FAILURES_PER_IP ? byIp : null;
  if (blockedBy) {
    const retryAfter = Math.max(1, Math.ceil((blockedBy[0] + WINDOW_MS - now) / 1000));
    res.setHeader("Retry-After", String(retryAfter));
    // Same message whether or not the account exists.
    next(new ApiError(429, "RATE_LIMITED", "Too many sign-in attempts. Try again later.", [{ retryAfterSeconds: retryAfter }]));
    return;
  }

  res.on("finish", () => {
    if (res.statusCode === 401) {
      const at = Date.now();
      failures.set(emailKey, [...recent(emailKey, at), at]);
      failures.set(ipKey, [...recent(ipKey, at), at]);
    } else if (res.statusCode < 400) {
      failures.delete(emailKey);
    }
  });
  next();
}

export function resetLoginLimits(): void {
  failures.clear();
}
