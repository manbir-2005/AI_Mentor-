import { Router, type NextFunction, type Request, type Response } from "express";
import { siteReviews, siteStats } from "./public.service";

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

/** Public read-only endpoints used by the landing page. No personal data is returned. */
export const publicRouter = Router();

publicRouter.get("/stats", handle(async (_req, res) => {
  res.json(await siteStats());
}));

publicRouter.get("/reviews", handle(async (_req, res) => {
  res.json({ reviews: await siteReviews() });
}));
