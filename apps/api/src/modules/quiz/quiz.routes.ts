import { Router, type NextFunction, type Request, type Response } from "express";
import type { Level } from "@ai-mentor/shared";
import { z } from "zod";
import { notImplemented } from "../../errors";
import { requireAuth } from "../../middleware/auth";
import { aiLimit } from "../../middleware/aiLimit";

export const quizRouter = Router();
quizRouter.use(requireAuth);

quizRouter.post("/generate", aiLimit, (_req, _res, next) => {
  next(notImplemented("Generate skill quiz"));
});
quizRouter.post("/:quizId/submit", (_req, _res, next) => {
  next(notImplemented("Score quiz on the server"));
});
quizRouter.get("/:quizId/result", (_req, _res, next) => {
  next(notImplemented("Read quiz result"));
});
