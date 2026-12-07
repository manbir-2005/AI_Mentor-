import type { ReactNode } from "react";
import { ApiClientError } from "../api/client";

interface AsyncStateProps {
  loading: boolean;
  error: unknown;
  empty?: boolean;
  children: ReactNode;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyText?: string;
}

function friendlyMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 501) return "This part of the journey is still being built.";
    if (error.status === 401) return "Your session has ended. Sign in again to continue.";
    if (error.status === 429) return "You've reached the AI request limit. Try again in a moment — your work is safe.";
    if (error.status === 503) return "The learning service is taking a moment. Please try again.";
    return error.message;
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

/** Every screen supports Loading, Empty, Error (with retry) and Success (IF-01). */
export function AsyncState({
  loading,
  error,
  empty,
  children,
  onRetry,
  emptyTitle = "Nothing here yet",
  emptyText = "Once you take the first step, you'll see it here.",
}: AsyncStateProps) {
  if (loading) {
    return (
      <div className="state state--loading" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p>Getting everything ready…</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="state state--error" role="alert">
        <span className="state__icon" aria-hidden="true">!</span>
        <h3>We couldn't load this</h3>
        <p>{friendlyMessage(error)}</p>
        {onRetry && <button type="button" className="button button--small" onClick={onRetry}>Try again</button>}
      </div>
    );
  }
  if (empty) {
    return (
      <div className="state state--empty" role="status">
        <span className="state__icon" aria-hidden="true">◇</span>
        <h3>{emptyTitle}</h3>
        <p>{emptyText}</p>
      </div>
    );
  }
  return <>{children}</>;
}
