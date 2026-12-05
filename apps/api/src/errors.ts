import type { ApiErrorBody } from "@ai-mentor/shared";

/** Standard error contract from SRS section 6.6. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }

  toBody(): ApiErrorBody {
    return {
      success: false,
      error: { code: this.code, message: this.message, details: this.details },
    };
  }
}

export const badRequest = (message: string, details: unknown[] = []) =>
  new ApiError(400, "VALIDATION_ERROR", message, details);
export const unauthorized = (message = "Authentication required") =>
  new ApiError(401, "UNAUTHORIZED", message);
export const forbidden = (message = "You may only access your own data") =>
  new ApiError(403, "FORBIDDEN", message);
export const notFound = (message = "Resource not found") =>
  new ApiError(404, "NOT_FOUND", message);
/** The request clashes with the resource's state, e.g. a quiz that is already submitted. */
export const conflict = (message: string) => new ApiError(409, "CONFLICT", message);
export const unprocessable = (message: string) =>
  new ApiError(422, "AI_VALIDATION_ERROR", message);
export const tooManyRequests = (message: string, details: unknown[] = []) =>
  new ApiError(429, "AI_RATE_LIMITED", message, details);
export const unavailable = (message = "AI service unavailable") =>
  new ApiError(503, "SERVICE_UNAVAILABLE", message);

/** Placeholder for routes whose SRS requirements are not implemented yet. */
export const notImplemented = (feature: string) =>
  new ApiError(
    501,
    "NOT_IMPLEMENTED",
    `${feature} is scaffolded but not implemented yet.`,
  );
