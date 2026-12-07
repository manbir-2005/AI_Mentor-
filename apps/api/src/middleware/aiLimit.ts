import type { NextFunction, Request, RequestHandler, Response } from "express";
import { query } from "../db/pool";
import { tooManyRequests, unauthorized } from "../errors";

const MAX_COUNTED_REQUESTS = 30;

interface QuotaEventRow {
  retry_after_seconds: number;
}

export interface AiLimitOptions {
  /** Optional predicate to skip quota counting when a cached response can be served (AI-13). */
  isCacheHit?: (req: Request, res: Response) => boolean | Promise<boolean>;
}

function formatRetryMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/**
 * Durable PostgreSQL-backed rolling 60-minute AI request limiter (NFR-07, AI-11, AI-12, AI-13).
 * Counts at most 30 non-cached AI requests per learner, leaving learner data untouched on 429.
 */
export function createAiLimit(options: AiLimitOptions = {}): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const studentId = req.claims?.sub;
      if (!studentId) {
        next(unauthorized());
        return;
      }

      if (res.locals.cacheHit === true || (await options.isCacheHit?.(req, res)) === true) {
        next();
        return;
      }

      const events = await query<QuotaEventRow>(
        `SELECT CEIL(EXTRACT(EPOCH FROM (occurred_at + interval '60 minutes' - now())))::int AS retry_after_seconds
         FROM ai_quota_events
         WHERE student_id = $1
           AND occurred_at > now() - interval '60 minutes'
         ORDER BY occurred_at ASC`,
        [studentId],
      );

      if (events.length >= MAX_COUNTED_REQUESTS) {
        const blockingEvent = events[events.length - MAX_COUNTED_REQUESTS];
        const retryAfterSeconds = Math.max(1, Number(blockingEvent?.retry_after_seconds ?? 1));
        res.setHeader("Retry-After", String(retryAfterSeconds));
        next(tooManyRequests(formatRetryMessage(retryAfterSeconds), [{ retryAfterSeconds }]));
        return;
      }

      await query("INSERT INTO ai_quota_events (student_id) VALUES ($1)", [studentId]);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const aiLimit: RequestHandler = createAiLimit();
