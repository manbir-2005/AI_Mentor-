import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { closePool, query } from "../db/pool";
import { unauthorized } from "../errors";
import { createAuthService } from "../modules/auth/auth.service";
import type { FirebaseTokenVerifier, VerifiedGoogleToken } from "../modules/auth/auth.types";

const runPgTests = process.env.RUN_PG_TESTS === "1";

describe.runIf(runPgTests)("Authentication API — Real PostgreSQL integration", () => {
  const runId = randomUUID().slice(0, 8);
  const testEmailDomain = `${runId}.pg-auth.local`;
  let nextVerifiedToken: VerifiedGoogleToken | null = null;
  let nextVerifyError: Error | null = null;

  const mockFirebaseVerifier: FirebaseTokenVerifier = {
    async verifyIdToken(): Promise<VerifiedGoogleToken> {
      if (nextVerifyError) throw nextVerifyError;
      if (!nextVerifiedToken) throw unauthorized("Invalid Google token");
      return nextVerifiedToken;
    },
  };

  const app = createApp({
    authService: createAuthService({
      firebaseVerifier: mockFirebaseVerifier,
    }),
  });

  beforeAll(async () => {
    const tables = await query<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users'`,
    );
    const cols = new Set(tables.map((row) => row.column_name));
    expect(cols.has("user_id")).toBe(true);
    expect(cols.has("email")).toBe(true);
    expect(cols.has("login_provider")).toBe(true);
    expect(cols.has("password_hash")).toBe(true);
    expect(cols.has("google_uid")).toBe(true);
    expect(cols.has("role")).toBe(true);
    expect(cols.has("status")).toBe(true);
  });

  afterAll(async () => {
    await query(`DELETE FROM users WHERE email LIKE $1`, [`%@${testEmailDomain}`]);
    await closePool();
  });

  it("persists registered users in PostgreSQL with hashed password and login_provider='email', and logs in", async () => {
    const email = `User.One@${testEmailDomain}`;
    const normalizedEmail = email.toLowerCase();
    const password = "RealPgPassword123!";

    const registerRes = await request(app).post("/api/v1/auth/register").send({
      firstName: "Real",
      lastName: "Learner",
      email,
      password,
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user.email).toBe(normalizedEmail);
    expect(registerRes.body.user.loginProvider).toBe("email");

    const rows = await query<{
      user_id: string;
      email: string;
      login_provider: string;
      password_hash: string | null;
      role: string;
      status: string;
    }>(
      `SELECT user_id, email, login_provider, password_hash, role, status
       FROM users
       WHERE email = $1`,
      [normalizedEmail],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].login_provider).toBe("email");
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
    expect(rows[0].password_hash).not.toBe(password);
    expect(await bcrypt.compare(password, rows[0].password_hash ?? "")).toBe(true);
    expect(rows[0].role).toBe("learner");
    expect(rows[0].status).toBe("active");

    const dupRes = await request(app).post("/api/v1/auth/register").send({
      email: normalizedEmail,
      password,
    });
    expect(dupRes.status).toBe(409);

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: normalizedEmail,
      password,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toEqual(expect.any(String));

    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${loginRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.sub).toBe(rows[0].user_id);

    const wrongPassRes = await request(app).post("/api/v1/auth/login").send({
      email: normalizedEmail,
      password: "WrongPassword123!",
    });
    expect(wrongPassRes.status).toBe(401);

    await query(`UPDATE users SET status = 'blocked' WHERE user_id = $1`, [rows[0].user_id]);
    const blockedRes = await request(app).post("/api/v1/auth/login").send({
      email: normalizedEmail,
      password,
    });
    expect(blockedRes.status).toBe(403);
  });

  it("handles new Google user creation, email linking, and Google UID conflicts in PostgreSQL", async () => {
    const googleEmail = `google.user@${testEmailDomain}`;
    const googleUid = `pg-google-uid-${runId}-1`;

    nextVerifyError = null;
    nextVerifiedToken = {
      uid: googleUid,
      email: googleEmail,
      emailVerified: true,
      name: "Google PG User",
      firstName: "Google",
      lastName: "PG User",
      picture: "https://example.com/avatar.png",
    };

    const firstGoogle = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "pg-google-token-1" });
    expect(firstGoogle.status).toBe(200);
    expect(firstGoogle.body.user.loginProvider).toBe("google");
    expect(firstGoogle.body.user.isNewUser).toBe(true);

    const googleRows = await query<{
      login_provider: string;
      google_uid: string | null;
      password_hash: string | null;
    }>(`SELECT login_provider, google_uid, password_hash FROM users WHERE email = $1`, [
      googleEmail,
    ]);
    expect(googleRows).toHaveLength(1);
    expect(googleRows[0].login_provider).toBe("google");
    expect(googleRows[0].google_uid).toBe(googleUid);
    expect(googleRows[0].password_hash).toBeNull();

    // Subsequent login with the same Google UID reuses the account
    const secondGoogle = await request(app)
      .post("/api/v1/auth/google-login")
      .send({ idToken: "pg-google-token-2" });
    expect(secondGoogle.status).toBe(200);
    expect(secondGoogle.body.user.isNewUser).toBe(false);

    // Different Google UID attempting to use the same email must trigger 409 CONFLICT
    nextVerifiedToken = {
      ...nextVerifiedToken,
      uid: `pg-google-uid-${runId}-other`,
    };
    const uidConflict = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "pg-google-token-conflict" });
    expect(uidConflict.status).toBe(409);

    // Existing email account links safely to a new Google UID while keeping login_provider='email'
    const linkEmail = `link.user@${testEmailDomain}`;
    const linkUid = `pg-google-uid-${runId}-link`;
    await request(app).post("/api/v1/auth/register").send({
      name: "Link Candidate",
      email: linkEmail,
      password: "StrongPassword123!",
    });

    nextVerifiedToken = {
      uid: linkUid,
      email: linkEmail,
      emailVerified: true,
      name: "Google Name",
      firstName: "Google",
      lastName: "Name",
      picture: null,
    };
    const linkedRes = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "pg-google-token-link" });
    expect(linkedRes.status).toBe(200);
    expect(linkedRes.body.user.loginProvider).toBe("email");
    expect(linkedRes.body.user.isNewUser).toBe(false);

    const linkedRows = await query<{ login_provider: string; google_uid: string | null }>(
      `SELECT login_provider, google_uid FROM users WHERE email = $1`,
      [linkEmail],
    );
    expect(linkedRows[0]).toEqual({ login_provider: "email", google_uid: linkUid });
  });
});
