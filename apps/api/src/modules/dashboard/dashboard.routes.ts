import type { NextFunction, Request, RequestHandler, Response } from "express";
import { getPool } from "../../db/pool";
import { unauthorized } from "../../errors";
import { getDashboard, getPathDashboard, listPaths } from "./dashboard.service";

/**
 * Handlers for the dashboard routes. They are mounted where the scaffold stubs were:
 * GET /learning/dashboard in learning.routes.ts, GET /path and GET /path/:pathId in
 * path.routes.ts. Each router already runs requireAuth, so req.claims.sub is the learner.
 */

function handle(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

function learnerId(req: Request): string {
  if (!req.claims?.sub) throw unauthorized();
  return req.claims.sub;
}

export const dashboardHandler = handle(async (req, res) => {
  res.json(await getDashboard(getPool(), learnerId(req)));
});

export const listPathsHandler = handle(async (req, res) => {
  res.json({ paths: await listPaths(getPool(), learnerId(req)) });
});

export const pathDashboardHandler = handle(async (req, res) => {
  res.json(await getPathDashboard(getPool(), learnerId(req), req.params.pathId));
});
