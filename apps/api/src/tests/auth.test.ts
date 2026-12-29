import { randomUUID } from "node:crypto";
import type { AuthClaims } from "@ai-mentor/shared";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { env } from "../config/env";
import { unauthorized, unavailable } from "../errors";
import { createAuthService } from "../modules/auth/auth.service";
import type {
  AuthRepository,
  CreateEmailUserParams,
  CreateGoogleUserParams,
  FirebaseTokenVerifier,
  UpdateGoogleProfileParams,
  UserRecord,
  VerifiedGoogleToken,
} from "../modules/auth/auth.types";
import { createPasswordHasher } from "../modules/auth/password.service";

class InMemoryAuthRepository implements AuthRepository {
  public readonly users = new Map<string, UserRecord>();
  public readonly profiles = new Set<string>();

  async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
    return fn();
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) return { ...user };
    }
    return null;
  }

  async findByGoogleUid(googleUid: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.googleUid === googleUid) return { ...user };
    }
    return null;
  }

  async createEmailUser(params: CreateEmailUserParams): Promise<UserRecord> {
    const now = new Date().toISOString();
    const user: UserRecord = {
      userId: randomUUID(),
      email: params.email,
      loginProvider: "email",
      passwordHash: params.passwordHash,
      googleUid: null,
      name: params.name,
      firstName: params.firstName,
      lastName: params.lastName,
      avatarUrl: null,
      role: "learner",
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.userId, user);
    return { ...user };
  }

  async createGoogleUser(params: CreateGoogleUserParams): Promise<UserRecord> {
    const now = new Date().toISOString();
    const user: UserRecord = {
      userId: randomUUID(),
      email: params.email,
      loginProvider: "google",
      passwordHash: null,
      googleUid: params.googleUid,
      name: params.name,
      firstName: params.firstName,
      lastName: params.lastName,
      avatarUrl: params.avatarUrl,
      role: "learner",
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.userId, user);
    return { ...user };
  }

  async linkGoogleToUser(
    userId: string,
    googleUid: string,
    profile: UpdateGoogleProfileParams,
  ): Promise<UserRecord> {
    const existing = this.users.get(userId);
    if (!existing) throw new Error("User not found");
    const updated: UserRecord = {
      ...existing,
      googleUid,
      name: existing.name || profile.name,
      firstName: existing.firstName || profile.firstName,
      lastName: existing.lastName || profile.lastName,
      avatarUrl: existing.avatarUrl || profile.avatarUrl,
      updatedAt: new Date().toISOString(),
    };
    this.users.set(userId, updated);
    return { ...updated };
  }

  async fillMissingGoogleProfile(
    userId: string,
    profile: UpdateGoogleProfileParams,
  ): Promise<UserRecord> {
    const existing = this.users.get(userId);
    if (!existing) throw new Error("User not found");
    const updated: UserRecord = {
      ...existing,
      name: existing.name || profile.name,
      firstName: existing.firstName || profile.firstName,
      lastName: existing.lastName || profile.lastName,
      avatarUrl: existing.avatarUrl || profile.avatarUrl,
      updatedAt: new Date().toISOString(),
    };
    this.users.set(userId, updated);
    return { ...updated };
  }

  async hasStudentProfile(userId: string): Promise<boolean> {
    return this.profiles.has(userId);
  }

  async findById(userId: string): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    return user ? { ...user } : null;
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const user = this.users.get(userId);
    if (user) this.users.set(userId, { ...user, passwordHash });
  }
}

describe("Authentication API (/api/v1/auth)", () => {
  let repo: InMemoryAuthRepository;
  let verifyHandler: (idToken: string) => Promise<VerifiedGoogleToken>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repo = new InMemoryAuthRepository();
    verifyHandler = async () => {
      throw unauthorized("Invalid Google token");
    };
    const firebaseVerifier: FirebaseTokenVerifier = {
      verifyIdToken: (idToken) => verifyHandler(idToken),
    };
    const authService = createAuthService({
      repository: repo,
      firebaseVerifier,
      passwordHasher: createPasswordHasher(4),
    });
    app = createApp({ authService });
  });

  describe("Registration", () => {
    it("registers a new user, hashes password, persists loginProvider='email', and issues a valid JWT", async () => {
      const response = await request(app).post("/api/v1/auth/register").send({
        firstName: "Jane",
        lastName: "Doe",
        email: "  Jane.Doe@Example.COM ",
        password: "StrongPassword123!",
      });

      expect(response.status).toBe(201);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toMatchObject({
        email: "jane.doe@example.com",
        loginProvider: "email",
        role: "learner",
        status: "active",
        name: "Jane Doe",
        firstName: "Jane",
        lastName: "Doe",
        hasPassword: true,
        hasProfile: false,
        isNewUser: true,
      });
      expect(response.body.user.passwordHash).toBeUndefined();
      expect(response.body.user.password).toBeUndefined();

      const stored = await repo.findByEmail("jane.doe@example.com");
      expect(stored).not.toBeNull();
      expect(stored?.loginProvider).toBe("email");
      expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(stored?.passwordHash).not.toBe("StrongPassword123!");
      expect(await bcrypt.compare("StrongPassword123!", stored?.passwordHash ?? "")).toBe(true);

      const claims = jwt.verify(response.body.token, env.jwtSecret) as AuthClaims;
      expect(claims.sub).toBe(stored?.userId);
      expect(claims.email).toBe("jane.doe@example.com");
      expect(claims.role).toBe("learner");

      const meResponse = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${response.body.token}`);
      expect(meResponse.status).toBe(200);
      expect(meResponse.body.user).toMatchObject({
        sub: stored?.userId,
        email: "jane.doe@example.com",
        role: "learner",
      });
    });

    it("rejects duplicate email registration with 409 CONFLICT", async () => {
      await request(app).post("/api/v1/auth/register").send({
        email: "duplicate@example.com",
        password: "StrongPassword123!",
      });

      const dupResponse = await request(app).post("/api/v1/auth/register").send({
        email: "DUPLICATE@example.com",
        password: "StrongPassword123!",
      });

      expect(dupResponse.status).toBe(409);
      expect(dupResponse.body.success).toBe(false);
      expect(dupResponse.body.error.code).toBe("CONFLICT");
    });

    it("rejects invalid email and missing required fields with 400 VALIDATION_ERROR", async () => {
      const invalidEmail = await request(app).post("/api/v1/auth/register").send({
        email: "not-an-email",
        password: "StrongPassword123!",
      });
      expect(invalidEmail.status).toBe(400);
      expect(invalidEmail.body.error.code).toBe("VALIDATION_ERROR");

      const missingEmail = await request(app).post("/api/v1/auth/register").send({
        password: "StrongPassword123!",
      });
      expect(missingEmail.status).toBe(400);
      expect(missingEmail.body.error.code).toBe("VALIDATION_ERROR");

      const missingPassword = await request(app).post("/api/v1/auth/register").send({
        email: "user@example.com",
      });
      expect(missingPassword.status).toBe(400);
      expect(missingPassword.body.error.code).toBe("VALIDATION_ERROR");

      const weakPassword = await request(app).post("/api/v1/auth/register").send({
        email: "user@example.com",
        password: "weak",
      });
      expect(weakPassword.status).toBe(400);
      expect(weakPassword.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("Email/password login", () => {
    beforeEach(async () => {
      await request(app).post("/api/v1/auth/register").send({
        name: "Active Learner",
        email: "learner@example.com",
        password: "StrongPassword123!",
      });
    });

    it("logs in an active user with normalized email and returns a JWT", async () => {
      const response = await request(app).post("/api/v1/auth/login").send({
        email: "  LEARNER@example.com ",
        password: "StrongPassword123!",
      });

      expect(response.status).toBe(200);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toMatchObject({
        email: "learner@example.com",
        loginProvider: "email",
        role: "learner",
        hasPassword: true,
        isNewUser: false,
      });

      const claims = jwt.verify(response.body.token, env.jwtSecret) as AuthClaims;
      expect(claims.email).toBe("learner@example.com");
      expect(claims.role).toBe("learner");
    });

    it("rejects wrong password and nonexistent account with identical 401 messages", async () => {
      const wrongPassword = await request(app).post("/api/v1/auth/login").send({
        email: "learner@example.com",
        password: "WrongPassword123!",
      });
      const unknownUser = await request(app).post("/api/v1/auth/login").send({
        email: "missing@example.com",
        password: "WrongPassword123!",
      });

      expect(wrongPassword.status).toBe(401);
      expect(unknownUser.status).toBe(401);
      expect(wrongPassword.body).toEqual(unknownUser.body);
      expect(wrongPassword.body.error.code).toBe("UNAUTHORIZED");
      expect(wrongPassword.body.error.message).toBe("Invalid email or password");
    });

    it("rejects blocked and disabled accounts with 403 when credentials are valid", async () => {
      const user = await repo.findByEmail("learner@example.com");
      expect(user).not.toBeNull();

      repo.users.set(user!.userId, { ...user!, status: "blocked" });
      const blockedResponse = await request(app).post("/api/v1/auth/login").send({
        email: "learner@example.com",
        password: "StrongPassword123!",
      });
      expect(blockedResponse.status).toBe(403);
      expect(blockedResponse.body.error.code).toBe("FORBIDDEN");

      // Wrong password on a blocked account should still return 401 without leaking status
      const blockedWrongPass = await request(app).post("/api/v1/auth/login").send({
        email: "learner@example.com",
        password: "WrongPassword123!",
      });
      expect(blockedWrongPass.status).toBe(401);

      repo.users.set(user!.userId, { ...user!, status: "disabled" });
      const disabledResponse = await request(app).post("/api/v1/auth/login").send({
        email: "learner@example.com",
        password: "StrongPassword123!",
      });
      expect(disabledResponse.status).toBe(403);
      expect(disabledResponse.body.error.code).toBe("FORBIDDEN");
    });
  });

  describe("Firebase Google authentication", () => {
    it("registers a new Google user using verified claims only and ignores client-supplied identity fields", async () => {
      verifyHandler = async (token) => {
        expect(token).toBe("valid-google-token");
        return {
          uid: "firebase-uid-1",
          email: "google.user@example.com",
          emailVerified: true,
          name: "Google Learner",
          firstName: "Google",
          lastName: "Learner",
          picture: "https://cdn.example.com/avatar.png",
        };
      };

      const response = await request(app).post("/api/v1/auth/google").send({
        idToken: "valid-google-token",
        email: "spoofed@evil.example",
        uid: "spoofed-uid",
      });

      expect(response.status).toBe(200);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toMatchObject({
        email: "google.user@example.com",
        loginProvider: "google",
        hasPassword: false,
        isNewUser: true,
        avatarUrl: "https://cdn.example.com/avatar.png",
      });

      const stored = await repo.findByGoogleUid("firebase-uid-1");
      expect(stored?.email).toBe("google.user@example.com");
      expect(stored?.loginProvider).toBe("google");
      expect(stored?.passwordHash).toBeNull();
    });

    it("logs in an existing Google user via /google-login and does not duplicate the row", async () => {
      verifyHandler = async () => ({
        uid: "firebase-uid-1",
        email: "google.user@example.com",
        emailVerified: true,
        name: "Google Learner",
        firstName: "Google",
        lastName: "Learner",
        picture: null,
      });

      const first = await request(app).post("/api/v1/auth/google").send({ idToken: "tok-1" });
      const second = await request(app)
        .post("/api/v1/auth/google-login")
        .send({ idToken: "tok-2" });

      expect(first.status).toBe(200);
      expect(first.body.user.isNewUser).toBe(true);
      expect(second.status).toBe(200);
      expect(second.body.user.isNewUser).toBe(false);
      expect(second.body.user.userId).toBe(first.body.user.userId);
      expect(repo.users.size).toBe(1);
    });

    it("rejects invalid and expired Firebase tokens with 401", async () => {
      verifyHandler = async () => {
        throw unauthorized("Invalid Google token");
      };
      const invalidRes = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "bad-token" });
      expect(invalidRes.status).toBe(401);
      expect(invalidRes.body.error.code).toBe("UNAUTHORIZED");
      expect(invalidRes.body.error.message).toBe("Invalid Google token");

      verifyHandler = async () => {
        throw unauthorized("Google token expired");
      };
      const expiredRes = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "expired-token" });
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.error.code).toBe("UNAUTHORIZED");
      expect(expiredRes.body.error.message).toBe("Google token expired");
    });

    it("links a verified Google identity to an existing email account without overwriting provider or password", async () => {
      await request(app).post("/api/v1/auth/register").send({
        name: "Existing Email User",
        email: "linked@example.com",
        password: "StrongPassword123!",
      });

      verifyHandler = async () => ({
        uid: "firebase-uid-linked",
        email: "linked@example.com",
        emailVerified: true,
        name: "Changed Name Should Not Overwrite",
        firstName: "Changed",
        lastName: "Name",
        picture: "https://cdn.example.com/pic.png",
      });

      const response = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "link-token" });

      expect(response.status).toBe(200);
      expect(response.body.user).toMatchObject({
        email: "linked@example.com",
        loginProvider: "email",
        name: "Existing Email User",
        hasPassword: true,
        isNewUser: false,
        avatarUrl: "https://cdn.example.com/pic.png",
      });

      const stored = await repo.findByEmail("linked@example.com");
      expect(stored?.googleUid).toBe("firebase-uid-linked");
      expect(stored?.loginProvider).toBe("email");
    });

    it("rejects Google UID conflict when email is already linked to a different Google UID", async () => {
      await repo.createGoogleUser({
        email: "conflict@example.com",
        googleUid: "original-uid",
        name: "Original User",
        firstName: "Original",
        lastName: "User",
        avatarUrl: null,
      });

      verifyHandler = async () => ({
        uid: "different-uid",
        email: "conflict@example.com",
        emailVerified: true,
        name: "Imposter",
        firstName: "Imposter",
        lastName: null,
        picture: null,
      });

      const response = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "conflict-token" });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("CONFLICT");
    });

    it("rejects email conflict when a Google UID already belongs to another email account", async () => {
      await repo.createGoogleUser({
        email: "first@example.com",
        googleUid: "shared-google-uid",
        name: "First User",
        firstName: "First",
        lastName: "User",
        avatarUrl: null,
      });
      await repo.createEmailUser({
        email: "second@example.com",
        passwordHash: "hashed",
        name: "Second User",
        firstName: "Second",
        lastName: "User",
      });

      verifyHandler = async () => ({
        uid: "shared-google-uid",
        email: "second@example.com",
        emailVerified: true,
        name: "Second User",
        firstName: "Second",
        lastName: "User",
        picture: null,
      });

      const crossUserConflict = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "cross-user-token" });
      expect(crossUserConflict.status).toBe(409);
      expect(crossUserConflict.body.error.code).toBe("CONFLICT");

      verifyHandler = async () => ({
        uid: "shared-google-uid",
        email: "renamed@example.com",
        emailVerified: true,
        name: "First User",
        firstName: "First",
        lastName: "User",
        picture: null,
      });
      const emailMismatchConflict = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "renamed-email-token" });
      expect(emailMismatchConflict.status).toBe(409);
      expect(emailMismatchConflict.body.error.code).toBe("CONFLICT");
    });

    it("refuses Google login or linking for blocked/disabled accounts without modifying googleUid", async () => {
      const created = await repo.createEmailUser({
        email: "blocked@example.com",
        passwordHash: "hashed",
        name: "Blocked User",
        firstName: "Blocked",
        lastName: "User",
      });
      repo.users.set(created.userId, { ...created, status: "blocked" });

      verifyHandler = async () => ({
        uid: "uid-should-not-link",
        email: "blocked@example.com",
        emailVerified: true,
        name: "Blocked User",
        firstName: "Blocked",
        lastName: "User",
        picture: null,
      });

      const response = await request(app)
        .post("/api/v1/auth/google")
        .send({ idToken: "blocked-token" });

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");

      const stored = await repo.findByEmail("blocked@example.com");
      expect(stored?.googleUid).toBeNull();
    });
  });

  describe("Change password (POST /auth/password, used by the Settings page)", () => {
    const register = async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ email: "pw@example.com", password: "OldPassword1!", name: "Pat Example" });
      return res.body.token as string;
    };
    const change = (token: string | null, body: unknown) => {
      const req = request(app).post("/api/v1/auth/password");
      if (token) req.set("Authorization", `Bearer ${token}`);
      return req.send(body as object);
    };

    it("changes the password: the old one stops working, the new one logs in", async () => {
      const token = await register();
      const res = await change(token, { currentPassword: "OldPassword1!", newPassword: "NewPassword2@" });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { changed: true } });
      const oldLogin = await request(app).post("/api/v1/auth/login").send({ email: "pw@example.com", password: "OldPassword1!" });
      expect(oldLogin.status).toBe(401);
      const newLogin = await request(app).post("/api/v1/auth/login").send({ email: "pw@example.com", password: "NewPassword2@" });
      expect(newLogin.status).toBe(200);
    });

    it("rejects a wrong current password with 400, not 401 (the web app would sign the learner out)", async () => {
      const token = await register();
      const res = await change(token, { currentPassword: "Wrong-pass9!", newPassword: "NewPassword2@" });
      expect(res.status).toBe(400);
      const login = await request(app).post("/api/v1/auth/login").send({ email: "pw@example.com", password: "OldPassword1!" });
      expect(login.status).toBe(200);
    });

    it("applies the registration password rules to the new password and rejects extra fields", async () => {
      const token = await register();
      expect((await change(token, { currentPassword: "OldPassword1!", newPassword: "short" })).status).toBe(400);
      expect(
        (await change(token, { currentPassword: "OldPassword1!", newPassword: "NewPassword2@", userId: "x" })).status,
      ).toBe(400);
    });

    it("needs a token", async () => {
      expect((await change(null, { currentPassword: "OldPassword1!", newPassword: "NewPassword2@" })).status).toBe(401);
    });

    it("a Google-only account (no password yet) gets 400", async () => {
      const user = await repo.createGoogleUser({
        email: "g@example.com", googleUid: "g-1", name: "G User", firstName: null, lastName: null, avatarUrl: null,
      } as CreateGoogleUserParams);
      const token = jwt.sign({ sub: user.userId, email: user.email, role: "learner" }, env.jwtSecret);
      const res = await change(token, { currentPassword: "Anything1!", newPassword: "NewPassword2@" });
      expect(res.status).toBe(400);
    });
  });

  it("email login still works while Google sign-in is down", async () => {
    verifyHandler = async () => {
      throw unavailable("Google sign-in is not answering. Sign in with your email and password.");
    };
    await request(app).post("/api/v1/auth/register").send({ email: "fallback@example.com", password: "OldPassword1!" });
    const google = await request(app).post("/api/v1/auth/google").send({ idToken: "x" });
    expect(google.status).toBe(503);
    expect(google.body.error.retryable).toBe(true);
    const email = await request(app).post("/api/v1/auth/login").send({ email: "fallback@example.com", password: "OldPassword1!" });
    expect(email.status).toBe(200);
  });
});

