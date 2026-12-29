import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../errors";

const mocks = vi.hoisted(() => ({
  getApps: vi.fn(),
  initializeApp: vi.fn(),
  cert: vi.fn((config) => config),
  verifyIdToken: vi.fn(),
}));

vi.mock("firebase-admin/app", () => ({
  getApps: mocks.getApps,
  initializeApp: mocks.initializeApp,
  cert: mocks.cert,
}));

vi.mock("firebase-admin/auth", () => ({
  getAuth: () => ({
    verifyIdToken: mocks.verifyIdToken,
  }),
}));

import { env } from "../config/env";
import { createFirebaseTokenVerifier } from "../modules/auth/firebase.service";

describe("Firebase Admin token verifier", () => {
  const originalFirebase = {
    projectId: env.firebaseProjectId,
    clientEmail: env.firebaseClientEmail,
    privateKey: env.firebasePrivateKey,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    env.firebaseProjectId = "test-firebase-project";
    env.firebaseClientEmail = "firebase@test-firebase-project.iam.gserviceaccount.com";
    env.firebasePrivateKey = "-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n";
    mocks.getApps.mockReturnValue([{ name: "[DEFAULT]" }]);
  });

  it("throws 503 SERVICE_UNAVAILABLE when Firebase credentials are missing", async () => {
    mocks.getApps.mockReturnValue([]);
    env.firebaseProjectId = "";
    env.firebaseClientEmail = "";
    env.firebasePrivateKey = "";

    const verifier = createFirebaseTokenVerifier();
    await expect(verifier.verifyIdToken("token")).rejects.toMatchObject({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    env.firebaseProjectId = originalFirebase.projectId;
    env.firebaseClientEmail = originalFirebase.clientEmail;
    env.firebasePrivateKey = originalFirebase.privateKey;
  });

  it("verifies and normalizes decoded Firebase claims", async () => {
    mocks.verifyIdToken.mockResolvedValue({
      uid: "uid-123",
      email: "Learner@Example.COM",
      email_verified: true,
      name: "Ada Lovelace",
      given_name: "Ada",
      family_name: "Lovelace",
      picture: "https://images.example.com/ada.png",
      aud: "test-firebase-project",
      iss: "https://securetoken.google.com/test-firebase-project",
    });

    const verifier = createFirebaseTokenVerifier();
    const verified = await verifier.verifyIdToken("good-token");

    expect(mocks.verifyIdToken).toHaveBeenCalledWith("good-token");
    expect(verified).toEqual({
      uid: "uid-123",
      email: "learner@example.com",
      emailVerified: true,
      name: "Ada Lovelace",
      firstName: "Ada",
      lastName: "Lovelace",
      picture: "https://images.example.com/ada.png",
    });
  });

  it("rejects expired tokens and unverified emails with 401 UNAUTHORIZED", async () => {
    mocks.verifyIdToken.mockRejectedValue(
      Object.assign(new Error("Firebase ID token has expired"), { code: "auth/id-token-expired" }),
    );
    const verifier = createFirebaseTokenVerifier();

    await expect(verifier.verifyIdToken("expired-token")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Google token expired",
    });

    mocks.verifyIdToken.mockResolvedValue({
      uid: "uid-123",
      email: "unverified@example.com",
      email_verified: false,
      aud: "test-firebase-project",
      iss: "https://securetoken.google.com/test-firebase-project",
    });

    await expect(verifier.verifyIdToken("unverified-token")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Google email not verified",
    });
  });

  it("rejects mismatched audience or issuer claims", async () => {
    mocks.verifyIdToken.mockResolvedValue({
      uid: "uid-123",
      email: "user@example.com",
      email_verified: true,
      aud: "wrong-project",
      iss: "https://securetoken.google.com/wrong-project",
    });

    const verifier = createFirebaseTokenVerifier();
    await expect(verifier.verifyIdToken("wrong-aud")).rejects.toBeInstanceOf(ApiError);
    await expect(verifier.verifyIdToken("wrong-aud")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("Google down (network error) gives 503 retryable that points to email login, not 401", async () => {
    mocks.verifyIdToken.mockRejectedValue(
      Object.assign(new Error("Error fetching public keys for Google certs"), { code: "app/network-error" }),
    );
    const error = await createFirebaseTokenVerifier().verifyIdToken("token").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(503);
    expect((error as ApiError).toBody().error.retryable).toBe(true);
    expect((error as ApiError).message).toMatch(/email/i);
  });
});

