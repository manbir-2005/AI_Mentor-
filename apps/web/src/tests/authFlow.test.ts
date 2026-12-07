import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { googleLoginRequest, loginRequest, registerRequest } from "../api/auth";
import { ApiClientError, formatApiError, getToken, setToken } from "../api/client";
import { resolvePostAuthPath, validateStrongPassword } from "../lib/authFlow";

describe("Frontend auth validation and routing helpers", () => {
  it("enforces password strength rules matching the backend", () => {
    expect(validateStrongPassword("short")).toMatch(/8 characters/i);
    expect(validateStrongPassword("lowercase1!")).toMatch(/uppercase/i);
    expect(validateStrongPassword("UPPERCASE1!")).toMatch(/lowercase/i);
    expect(validateStrongPassword("NoNumbers!")).toMatch(/number/i);
    expect(validateStrongPassword("NoSpecial123")).toMatch(/special character/i);
    expect(validateStrongPassword("StrongPass123!")).toBeNull();
  });

  it("redirects learners without profiles to onboarding and others to target or roles", () => {
    const newUserResponse = {
      token: "jwt-1",
      user: {
        userId: "u-1",
        email: "new@example.com",
        loginProvider: "email" as const,
        role: "learner" as const,
        hasProfile: false,
      },
    };
    const returningResponse = {
      token: "jwt-2",
      user: {
        userId: "u-2",
        email: "returning@example.com",
        loginProvider: "google" as const,
        role: "learner" as const,
        hasProfile: true,
      },
    };

    expect(resolvePostAuthPath(newUserResponse, "/roles")).toBe("/onboarding");
    expect(resolvePostAuthPath(returningResponse, "/path/demo")).toBe("/path/demo");
    expect(resolvePostAuthPath(returningResponse, "/login")).toBe("/roles");
    expect(resolvePostAuthPath(returningResponse)).toBe("/roles");
  });

  it("extracts readable validation messages from ApiClientError", () => {
    const validationErr = new ApiClientError(400, "VALIDATION_ERROR", "Request validation failed", [
      { message: "Invalid email format" },
    ]);
    expect(formatApiError(validationErr)).toBe("Invalid email format");

    const conflictErr = new ApiClientError(
      409,
      "CONFLICT",
      "An account with this email already exists",
    );
    expect(formatApiError(conflictErr)).toBe("An account with this email already exists");
  });
});

describe("Frontend auth API client requests", () => {
  const store = new Map<string, string>();
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => store.set(key, val),
        removeItem: (key: string) => store.delete(key),
      },
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("calls /auth/register, /auth/login, and /auth/google with expected payloads", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          token: "mock-jwt",
          user: {
            userId: "u-1",
            email: "learner@example.com",
            loginProvider: "email",
            role: "learner",
            hasProfile: false,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    await registerRequest({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "learner@example.com",
      password: "Password123!",
    });
    await loginRequest({ email: "learner@example.com", password: "Password123!" });
    await googleLoginRequest("firebase-id-token");

    expect(calls[0].url).toMatch(/\/auth\/register$/);
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body))).toMatchObject({
      email: "learner@example.com",
      firstName: "Ada",
    });

    expect(calls[1].url).toMatch(/\/auth\/login$/);
    expect(calls[2].url).toMatch(/\/auth\/google$/);
    expect(JSON.parse(String(calls[2].init?.body))).toEqual({ idToken: "firebase-id-token" });

    setToken("mock-jwt");
    expect(getToken()).toBe("mock-jwt");
    setToken(null);
    expect(getToken()).toBeNull();
  });

  it("throws ApiClientError with server code and details on HTTP error", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Invalid email or password",
            details: [],
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    await expect(
      loginRequest({ email: "learner@example.com", password: "WrongPassword1!" }),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Invalid email or password",
    });
  });
});
