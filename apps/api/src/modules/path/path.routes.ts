import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { notFound, notImplemented } from "../../errors";
import { requireAuth } from "../../middleware/auth";
import { aiLimit } from "../../middleware/aiLimit";
import { listPathsHandler, pathDashboardHandler } from "../dashboard/dashboard.routes";
import { getLesson, getOutline, levelOf, startLessonCheck } from "./content.service";
import { generatePath } from "./path.service";

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

export const pathRouter = Router();
pathRouter.use(requireAuth);

pathRouter.post(
  "/generate",
  handle(async (req, res) => {
    res.status(201).json(await generatePath(req.claims!.sub));
  }),
);
pathRouter.get("/", listPathsHandler);
pathRouter.get("/:pathId", pathDashboardHandler);

pathRouter.get("/:pathId/items/:itemId/outline", aiLimit, (_req, _res, next) => {
  next(notImplemented("Get or generate topic outline"));
});
pathRouter.get("/:pathId/lessons/:lessonId", aiLimit, (_req, _res, next) => {
  next(notImplemented("Get or generate lesson"));
});
pathRouter.get("/:pathId/lessons/:lessonId/check", aiLimit, (_req, _res, next) => {
  next(notImplemented("Generate lesson check"));
});
pathRouter.post("/:pathId/lessons/:lessonId/check", (_req, _res, next) => {
  next(notImplemented("Score lesson check"));
});
