import type { ApiErrorBody } from "@ai-mentor/shared";

const baseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
const TOKEN_KEY = "ai-mentor.token";
export const AUTH_EVENT = "ai-mentor:auth";
/** Fired with the part that is down ("ai", "db", "offline") or null once a request succeeds again. */
export const SERVICE_EVENT = "ai-mentor:service";
export type ServiceState = "ai" | "db" | "offline" | null;

let lastServiceState: ServiceState = null;
/** What the last request said, for a banner that mounts after the failure. */
export const currentServiceState = (): ServiceState => lastServiceState;
function reportService(state: ServiceState): void {
  if (state === lastServiceState || typeof window === "undefined") return;
  lastServiceState = state;
  window.dispatchEvent(new CustomEvent(SERVICE_EVENT, { detail: state }));
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Also notifies the auth context so the header and route guards update immediately. */
export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage can be disabled (private mode); in-memory auth still works for this tab.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown[] = [],
    /** From the API error contract: true for 503/504 (try again), with the failed part. */
    public readonly retryable = false,
    public readonly service?: "ai" | "db",
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/** Format user-facing message, surfacing first Zod issue detail when available. */
export function formatApiError(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof ApiClientError) {
    if (error.code === "VALIDATION_ERROR" && error.details.length > 0) {
      const first = error.details[0] as { message?: unknown } | undefined;
      if (typeof first?.message === "string" && first.message.trim()) {
        return first.message;
      }
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

function requestHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  if (!headers.has("content-type") && init?.body) headers.set("content-type", "application/json");
  const token = getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return headers;
}

function friendlyMessage(status: number, body: ApiErrorBody | null, statusText: string): string {
  const detail = (body?.error?.details?.[0] as { message?: string } | undefined)?.message;
  const message = body?.error?.message;
  if (message && message !== "Validation failed" && !/^Request failed\b/i.test(message)) return message;
  if (detail) return detail;
  if (status === 401) return "Please sign in again to continue.";
  if (status === 403) return "You don't have access to that action.";
  if (status === 404) return "We couldn't find what you asked for.";
  if (status >= 500) return "The server hit a problem. Please try again in a moment.";
  return statusText || "Something went wrong. Please try again.";
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path.startsWith("/") ? path : `/${path}`}`, {
      ...init,
      headers: requestHeaders(init),
    });
  } catch {
    reportService("offline");
    throw new ApiClientError(0, "NETWORK_ERROR", "We couldn't reach the server. Check your connection and try again.", [], true);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try { payload = JSON.parse(text) as unknown; } catch { payload = text; }
  }

  if (!response.ok) {
    const body = (payload && typeof payload === "object" ? (payload as ApiErrorBody) : null);
    const retryable = body?.error?.retryable ?? (response.status === 503 || response.status === 504);
    const service = body?.error?.service;
    if (retryable && service) reportService(service);
    throw new ApiClientError(
      response.status,
      body?.error?.code ?? "HTTP_ERROR",
      friendlyMessage(response.status, body, response.statusText),
      body?.error?.details ?? [],
      retryable,
      service,
    );
  }
  reportService(null);

  if (payload && typeof payload === "object" && "data" in (payload as Record<string, unknown>)) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}
