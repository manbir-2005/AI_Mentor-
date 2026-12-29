import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app";
import { unauthorized } from "../errors";
import { resetLoginLimits } from "../middleware/loginLimit";
import type { AuthService } from "../modules/auth/auth.service";

const RIGHT = "Right-Pass1!";

/** Only the login outcome matters here: the right password works for every email. */
const fakeAuth: AuthService = {
  register: async () => {
    throw new Error("not used");
  },
  googleLogin: async () => {
    throw new Error("not used");
  },
  changePassword: async () => undefined,
  login: async ({ email, password }) => {
    if (password !== RIGHT) throw unauthorized("Invalid email or password");
    return { token: "t", user: { email } } as never;
  },
};

const app = createApp({ authService: fakeAuth });
const login = (email: string, password: string) =>
  request(app).post("/api/v1/auth/login").send({ email, password });

describe("login throttle (security finding 16 Dec)", () => {
  beforeEach(() => resetLoginLimits());
  afterEach(() => vi.useRealTimers());

  it("10 wrong passwords get 401; the 11th gets 429 even with the right password", async () => {
    for (let i = 0; i < 10; i += 1) {
      expect((await login("a@example.com", "wrong")).status).toBe(401);
    }
    const blocked = await login("a@example.com", RIGHT);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    // The message must not say whether the account exists.
    expect(JSON.stringify(blocked.body)).not.toMatch(/exist|unknown|no such/i);
  });

  it("counts the email lower-cased", async () => {
    for (let i = 0; i < 10; i += 1) await login(i % 2 ? "B@Example.com" : "b@example.com", "wrong");
    expect((await login("b@example.com", RIGHT)).status).toBe(429);
  });

  it("a correct login clears that email's failures", async () => {
    for (let i = 0; i < 3; i += 1) await login("c@example.com", "wrong");
    expect((await login("c@example.com", RIGHT)).status).toBe(200);
    for (let i = 0; i < 9; i += 1) {
      expect((await login("c@example.com", "wrong")).status).toBe(401);
    }
    expect((await login("c@example.com", RIGHT)).status).toBe(200);
  });

  it("50 failures from one IP across 50 emails block the 51st login from that IP", async () => {
    for (let i = 0; i < 50; i += 1) {
      expect((await login(`user${i}@example.com`, "wrong")).status).toBe(401);
    }
    expect((await login("fresh@example.com", RIGHT)).status).toBe(429);
  });

  it("works again after 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 10; i += 1) await login("d@example.com", "wrong");
    expect((await login("d@example.com", RIGHT)).status).toBe(429);
    vi.setSystemTime(Date.now() + 15 * 60 * 1000 + 1000);
    expect((await login("d@example.com", RIGHT)).status).toBe(200);
  });
});
