import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { env } from "../../config/env";
import { unauthorized, unavailable } from "../../errors";
import type { FirebaseTokenVerifier, VerifiedGoogleToken } from "./auth.types";

function getFirebaseApp(): App {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0];
  }

  if (!env.firebaseProjectId || !env.firebaseClientEmail || !env.firebasePrivateKey) {
    throw unavailable("Google authentication is not configured");
  }

  return initializeApp({
    credential: cert({
      projectId: env.firebaseProjectId,
      clientEmail: env.firebaseClientEmail,
      privateKey: env.firebasePrivateKey,
    }),
  });
}

function getFirebaseErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : "";
  }
  return "";
}

function splitName(fullName: string | null): { firstName: string | null; lastName: string | null } {
  if (!fullName) return { firstName: null, lastName: null };
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: null, lastName: null };
  return {
    firstName: parts[0] ?? null,
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : null,
  };
}

function validateDecodedClaims(decoded: DecodedIdToken, expectedProjectId: string): VerifiedGoogleToken {
  if (expectedProjectId) {
    const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
    if (decoded.aud !== expectedProjectId || decoded.iss !== expectedIssuer) {
      throw unauthorized("Invalid Google token");
    }
  }

  if (!decoded.uid || typeof decoded.email !== "string" || !decoded.email.trim()) {
    throw unauthorized("Invalid Google token");
  }

  if (decoded.email_verified !== true) {
    throw unauthorized("Google email not verified");
  }

  const email = decoded.email.trim().toLowerCase();
  const rawName = typeof decoded.name === "string" && decoded.name.trim() ? decoded.name.trim() : null;
  const derived = splitName(rawName);
  const givenName =
    typeof decoded.given_name === "string" && decoded.given_name.trim()
      ? decoded.given_name.trim()
      : derived.firstName;
  const familyName =
    typeof decoded.family_name === "string" && decoded.family_name.trim()
      ? decoded.family_name.trim()
      : derived.lastName;
  const name =
    rawName ??
    ([givenName, familyName].filter(Boolean).join(" ").trim() || email.split("@")[0] || null);
  const picture =
    typeof decoded.picture === "string" && decoded.picture.trim() ? decoded.picture.trim() : null;

  return {
    uid: decoded.uid,
    email,
    emailVerified: true,
    name,
    firstName: givenName,
    lastName: familyName,
    picture,
  };
}

export function createFirebaseTokenVerifier(): FirebaseTokenVerifier {
  return {
    async verifyIdToken(idToken: string): Promise<VerifiedGoogleToken> {
      const app = getFirebaseApp();
      let decoded: DecodedIdToken;
      try {
        decoded = await getAuth(app).verifyIdToken(idToken);
      } catch (error) {
        const code = getFirebaseErrorCode(error);
        if (env.nodeEnv !== "test") {
          console.warn("[auth] Firebase ID token verification failed", {
            code: code || "unknown",
          });
        }
        if (code === "auth/id-token-expired") {
          throw unauthorized("Google token expired");
        }
        // Google itself is down or unreachable: say so, so the learner uses email login instead.
        if (code === "app/network-error" || code === "auth/internal-error" || /ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN/.test(String(error))) {
          throw unavailable("Google sign-in is not answering. Sign in with your email and password.");
        }
        throw unauthorized("Invalid Google token");
      }

      return validateDecodedClaims(decoded, env.firebaseProjectId);
    },
  };
}

export const defaultFirebaseVerifier = createFirebaseTokenVerifier();
