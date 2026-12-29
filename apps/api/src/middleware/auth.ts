import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { AuthClaims } from "@ai-mentor/shared";
import { env } from "../config/env";
import { forbidden, unauthorized, unavailable } from "../errors";

/** JWT auth with 401 for missing/invalid/expired tokens (IF-08, NFR-12). */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (
    env.nodeEnv === "production" &&
    (!process.env.JWT_SECRET || env.jwtSecret === "dev-only-secret-change-me")
  ) {
    next(unavailable("Authentication is not configured"));
    return;
  }
  const header = req.header("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    next(unauthorized());
    return;
  }
  try {
    req.claims = jwt.verify(token, env.jwtSecret) as AuthClaims;
    next();
  } catch {
    next(unauthorized("Invalid or expired token"));
  }
}

/** Role check after requireAuth: admin routes answer 403 to learners (IF-08). */
export function requireRole(role: AuthClaims["role"]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.claims) {
      next(unauthorized());
      return;
    }
    if (req.claims.role !== role) {
      next(forbidden("Admins only"));
      return;
    }
    next();
  };
}

/** Ownership check: a learner may only touch their own resources (IF-08, NFR-13). */
export function requireOwnership(paramKey: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.claims) {
      next(unauthorized());
      return;
    }
    if (req.params[paramKey] !== req.claims.sub && req.claims.role !== "admin") {
      next(forbidden());
      return;
    }
    next();
  };
}
