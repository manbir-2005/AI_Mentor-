import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth";
import { aiLimit } from "../../middleware/aiLimit";
import { idempotent } from "../../middleware/idempotency";
import { validateBody } from "../../middleware/validate";
import { generateForClaim, getResult, submitQuiz } from "./quiz.service";

export const quizRouter = Router();
quizRouter.use(requireAuth);

const generateBody = z.object({ skillKey: z.string().min(1).max(100) });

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