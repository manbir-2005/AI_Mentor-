import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth";
import { aiLimit } from "../../middleware/aiLimit";
import { idempotent } from "../../middleware/idempotency";
import { validateBody } from "../../middleware/validate";
import { generateForClaim, getDelivery, getResult, submitQuiz } from "./quiz.service";

export const quizRouter = Router();
quizRouter.use(requireAuth);

// The level comes from the learner's claim in the database, never from the browser.
const generateBody = z.object({ skillKey: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, "Unknown skill") }).strict();

// 10 questions at the claimed level; answers stay on the server (FR-A09, FR-A12, DT-08).
quizRouter.post(
  "/generate",
  aiLimit,
  validateBody(generateBody),
  idempotent(async (req, res) => ({
    status: 201,
    body: {
      success: true,
      data: await generateForClaim(
        req.claims!.sub,
        (res.locals.body as z.infer<typeof generateBody>).skillKey,
      ),
    },
  })),
);

quizRouter.post(
  "/:quizId/submit",
  idempotent(async (req) => ({
    status: 200,
    body: {
      success: true,
      data: await submitQuiz(req.claims!.sub, String(req.params.quizId), req.body?.answers),
    },
  })),
);

// Re-open a quiz by id (page refresh, re-test link). Questions only: answers stay on the server (DT-08).
quizRouter.get("/:quizId", async (req, res, next) => {
  try {
    res.json({ success: true, data: await getDelivery(req.claims!.sub, String(req.params.quizId)) });
  } catch (error) {
    next(error);
  }
});

quizRouter.get("/:quizId/result", async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await getResult(req.claims!.sub, String(req.params.quizId)),
    });
  } catch (error) {
    next(error);
  }
});