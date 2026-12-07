import type { Level } from "@ai-mentor/shared";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { generate } from "../../ai/client";
import { env } from "../../config/env";
import { requireAuth } from "../../middleware/auth";
import { aiRateLimit } from "../../middleware/rateLimit";
import { validateBody } from "../../middleware/validate";

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch(next);
  };

const askSchema = z.object({
  question: z.string().trim().min(2).max(1000),
  skillKey: z.string().min(1).optional(),
  level: z.number().int().min(0).max(3).optional(),
  language: z.enum(["en", "hi", "hinglish"]).optional(),
});

const ttsSchema = z.object({
  text: z.string().trim().min(1).max(1200),
  language: z.enum(["en", "hi", "hinglish"]).optional(),
});

/** AI-17: scrub direct identifiers before anything leaves the API. */
function scrub(question: string): string {
  return question
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[number]");
}

export const aiRouter = Router();
aiRouter.use(requireAuth);

aiRouter.post(
  "/tutor",
  aiRateLimit,
  validateBody(askSchema),
  handle(async (req, res) => {
    const body = res.locals.body as z.infer<typeof askSchema>;
    const result = await generate<{ data: { answer: string }; provider: string; prompt_version: string }>(
      "tutor",
      {
        task: "tutor",
        skillKey: body.skillKey ?? "general",
        level: (body.level ?? 1) as Level,
        question: scrub(body.question),
        language: body.language ?? "en",
        promptVersion: env.promptVersion,
      },
    );
    res.json({ answer: result.data.answer, provider: result.provider, promptVersion: result.prompt_version });
  }),
);

aiRouter.get(
  "/status",
  handle(async (_req, res) => {
    try {
      const response = await fetch(`${env.aiServiceUrl}/health`, { signal: AbortSignal.timeout(3000) });
      res.json({ available: response.ok, tts: Boolean(env.openAiApiKey) });
    } catch {
      res.json({ available: false, tts: Boolean(env.openAiApiKey) });
    }
  }),
);

aiRouter.post(
  "/tts",
  aiRateLimit,
  validateBody(ttsSchema),
  handle(async (req, res) => {
    if (!env.openAiApiKey) {
      res.json({ ok: false, fallback: true });
      return;
    }
    const body = res.locals.body as z.infer<typeof ttsSchema>;
    const instructions = `Voice: original mature Indian male educator (55-65), warm deep-mid register, rich chest resonance, subtle natural texture, confident friendly mentor. Accent: authentic Indian English/Hindi, natural Hinglish code-switching. Style: medium pace, deliberate pauses before key points, expressive but not theatrical, clear articulation. No imitation of any real person. Language context: ${body.language ?? "en"}.`;
    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.openAiApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.openAiTtsModel,
        voice: env.openAiTtsVoice,
        input: body.text,
        instructions,
        response_format: "mp3",
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("[tts] OpenAI TTS failed", response.status, detail.slice(0, 200));
      res.json({ ok: false, fallback: true });
      return;
    }
    const audio = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.send(audio);
  }),
);
