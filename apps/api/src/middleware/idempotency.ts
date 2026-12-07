import type { NextFunction, Request, RequestHandler, Response } from "express";
import { query } from "../db/pool";

/** A repeat of the same request inside this window gets the first answer back (NFR-09). */
const WINDOW_SECONDS = 5;

interface Reply {
  status: number;
  body: unknown;
}

/**
 * Wrap a handler so a duplicate request (same learner, same Idempotency-Key header)
 * within 5 seconds returns the first response and does not run the handler again.
 * Requests without the header run normally.
 */
export function idempotent(handler: (req: Request, res: Response) => Promise<Reply>): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawKey = req.header("Idempotency-Key");
      const claims = req.claims;
      const key = rawKey && claims ? `${claims.sub}:${req.method}:${req.baseUrl}${req.path}:${rawKey}` : null;

      if (key) {
        const rows = await query<{ response: Reply }>(
          `SELECT response FROM idempotency_records
           WHERE idempotency_key = $1 AND created_at > now() - make_interval(secs => $2)`,
          [key, WINDOW_SECONDS],
        );
        if (rows.length > 0) {
          res.status(rows[0].response.status).json(rows[0].response.body);
          return;
        }
      }

      const reply = await handler(req, res);

      if (key && claims) {
        await query(
          `INSERT INTO idempotency_records (idempotency_key, student_id, response)
           VALUES ($1, $2, $3)
           ON CONFLICT (idempotency_key) DO UPDATE SET response = EXCLUDED.response, created_at = now()`,
          [key, claims.sub, JSON.stringify(reply)],
        );
      }
      res.status(reply.status).json(reply.body);
    } catch (error) {
      next(error);
    }
  };
}
