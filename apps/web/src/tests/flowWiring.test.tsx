/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiFetch } from "../api/client";
import { ServiceBanner } from "../components/ServiceBanner";
import { roleIdForSlug } from "../lib/roles";
import { QuizPage } from "../pages/QuizPage";
import { RolesPage } from "../pages/RolesPage";

type Handler = (url: string, init?: RequestInit) => { status?: number; body: unknown } | undefined;

function stubApi(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const reply = handler(String(input), init) ?? { status: 404, body: { success: false, error: { code: "NOT_FOUND", message: "x" } } };
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function renderAt(path: string, routes: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>{routes}</Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("roles page -> path", () => {
  it("'Not sure yet' goes to the dashboard (Foundation view), never to /path/null", async () => {
    stubApi((url) => {
      if (url.endsWith("/roles/suggest")) return { body: { suggestions: [{ roleId: "r1", title: "Data Analyst", fitPercent: 50, bestFit: true }] } };
      if (url.endsWith("/roles/select")) return { body: { roleId: null } };
      if (url.endsWith("/path/generate")) return { body: { pathId: null, role: null, items: [], foundation: [] } };
      return undefined;
    });
    renderAt("/roles", <Route path="/roles" element={<RolesPage />} />);
    fireEvent.click(await screen.findByRole("button", { name: /start with the basics/i }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/dashboard"));
  });

  it("choosing a role sends that roleId to path generate and opens the new path", async () => {
    const fetchMock = stubApi((url) => {
      if (url.endsWith("/roles/suggest")) return { body: { suggestions: [{ roleId: "11111111-1111-4111-8111-111111111111", title: "Data Analyst", fitPercent: 80, bestFit: true }] } };
      if (url.endsWith("/roles/select")) return { body: {} };
      if (url.endsWith("/path/generate")) return { body: { pathId: "p-1", role: "Data Analyst", items: [], foundation: [] } };
      return undefined;
    });
    renderAt("/roles", <Route path="/roles" element={<RolesPage />} />);
    fireEvent.click(await screen.findByRole("button", { name: /choose this path/i }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/path/p-1"));
    const generate = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/path/generate"));
    expect(JSON.parse(String(generate?.[1]?.body))).toEqual({ roleId: "11111111-1111-4111-8111-111111111111" });
  });
});

describe("quiz page", () => {
  const delivery = {
    quizId: "q1", skillKey: "python", mode: "initial", level: 2, questionCount: 1,
    questions: [{ questionId: "a", prompt: "Pick one", options: ["w", "x", "y", "z"] }],
  };

  it("opens the quiz by id and its failed result offers the re-test the server already prepared", async () => {
    const fetchMock = stubApi((url, init) => {
      if (url.endsWith("/quiz/q1") && !init?.method) return { body: { success: true, data: delivery } };
      if (url.endsWith("/quiz/q1/submit")) {
        return { body: { success: true, data: { score: 3, questionCount: 10, passed: false, verifiedLevel: null, retestLevel: 1, retestQuizId: "q2" } } };
      }
      if (url.endsWith("/quiz/q2")) return { body: { success: true, data: { ...delivery, quizId: "q2", mode: "retest", level: 1 } } };
      return undefined;
    });
    renderAt("/quiz/q1", <Route path="/quiz/:quizId" element={<QuizPage />} />);
    fireEvent.click(await screen.findByRole("radio", { name: /w/ }).catch(() => screen.findByText("w")));
    const submit = await screen.findByRole("button", { name: /submit|finish|see result/i });
    fireEvent.click(submit);
    fireEvent.click(await screen.findByRole("button", { name: /re-test/i }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/quiz/q2"));
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/quiz/generate"))).toBe(false);
  });
});

describe("shared error handling", () => {
  it("ApiClientError carries 'retryable' and 'service' from the API's error body", async () => {
    stubApi(() => ({ status: 503, body: { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "AI service unavailable", details: [], retryable: true, service: "ai" } } }));
    const error = await apiFetch("/ai/status").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ status: 503, retryable: true, service: "ai" });
  });

  it("the banner says which part is down and clears after the next successful request", async () => {
    stubApi(() => ({ body: { success: true, data: {} } }));
    await apiFetch("/learning/summary"); // start from "everything up"
    render(<ServiceBanner />);
    expect(screen.queryByRole("status")).toBeNull();
    stubApi(() => ({ status: 503, body: { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "x", details: [], retryable: true, service: "ai" } } }));
    await act(async () => { await apiFetch("/learning/summary").catch(() => undefined); });
    expect(screen.getByRole("status").textContent).toMatch(/AI tutor/i);
    stubApi(() => ({ body: { success: true, data: {} } }));
    await act(async () => { await apiFetch("/learning/summary"); });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("a network failure shows the offline message", async () => {
    render(<ServiceBanner />);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await act(async () => { await apiFetch("/learning/summary").catch(() => undefined); });
    expect(screen.getByRole("status").textContent).toMatch(/offline|connection/i);
  });
});

describe("onboarding role mapping", () => {
  it("maps the saved role slug back to the role id the form selects", () => {
    const roles = [{ roleId: "r1", roleName: "Backend Development" }, { roleId: "r2", roleName: "Data Analyst" }];
    expect(roleIdForSlug(roles, "backend-development")).toBe("r1");
    expect(roleIdForSlug(roles, "Data Analyst")).toBe("r2");
    expect(roleIdForSlug(roles, "unknown")).toBeUndefined();
  });
});
