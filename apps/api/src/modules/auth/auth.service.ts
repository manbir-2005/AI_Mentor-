import type { AuthClaims } from "@ai-mentor/shared";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";
import { badRequest, conflict, forbidden, unauthorized, unavailable } from "../../errors";
import { defaultAuthRepository } from "./auth.repository";
import type {
  AuthRepository,
  AuthResponse,
  AuthUserResponse,
  ChangePasswordInput,
  FirebaseTokenVerifier,
  GoogleLoginInput,
  LoginInput,
  PasswordHasher,
  RegisterInput,
  UserRecord,
} from "./auth.types";
import { defaultFirebaseVerifier } from "./firebase.service";
import { defaultPasswordHasher } from "./password.service";

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResponse>;
  login(input: LoginInput): Promise<AuthResponse>;
  googleLogin(input: GoogleLoginInput): Promise<AuthResponse>;
  changePassword(userId: string, input: ChangePasswordInput): Promise<void>;
}

export interface AuthServiceDeps {
  repository?: AuthRepository;
  firebaseVerifier?: FirebaseTokenVerifier;
  passwordHasher?: PasswordHasher;
}

function getSigningSecret(): string {
  if (
    env.nodeEnv === "production" &&
    (!process.env.JWT_SECRET || env.jwtSecret === "dev-only-secret-change-me")
  ) {
    throw unavailable("Authentication is not configured");
  }
  return env.jwtSecret;
}

function signAuthToken(user: UserRecord): string {
  const claims: AuthClaims = {
    sub: user.userId,
    email: user.email,
    role: user.role,
  };
  return jwt.sign(claims, getSigningSecret(), {
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
  });
}

function resolveNames(
  input: { firstName?: string | null; lastName?: string | null; name?: string | null },
  email: string,
): { firstName: string | null; lastName: string | null; name: string } {
  const firstName = input.firstName?.trim() || null;
  const lastName = input.lastName?.trim() || null;
  const combined = [firstName, lastName].filter(Boolean).join(" ").trim();
  const name = input.name?.trim() || combined || email.split("@")[0] || "Learner";
  return { firstName, lastName, name };
}

function assertAccountActive(user: UserRecord): void {
  if (user.status === "blocked") {
    throw forbidden("Account suspended");
  }
  if (user.status === "disabled") {
    throw forbidden("Account is disabled");
  }
}

function isPgUniqueViolation(error: unknown): { isUnique: boolean; constraint: string } {
  if (typeof error === "object" && error !== null && "code" in error) {
    const pgError = error as { code?: unknown; constraint?: unknown };
    return {
      isUnique: pgError.code === "23505",
      constraint: typeof pgError.constraint === "string" ? pgError.constraint : "",
    };
  }
  return { isUnique: false, constraint: "" };
}

function toAuthUserResponse(
  user: UserRecord,
  hasProfile: boolean,
  isNewUser: boolean,
): AuthUserResponse {
  return {
    userId: user.userId,
    email: user.email,
    loginProvider: user.loginProvider,
    role: user.role,
    status: user.status,
    name: user.name,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    hasPassword: Boolean(user.passwordHash),
    hasProfile,
    isNewUser,
  };
}

export function createAuthService(deps: AuthServiceDeps = {}): AuthService {
  const repository = deps.repository ?? defaultAuthRepository;
  const firebaseVerifier = deps.firebaseVerifier ?? defaultFirebaseVerifier;
  const passwordHasher = deps.passwordHasher ?? defaultPasswordHasher;

  return {
    async register(input: RegisterInput): Promise<AuthResponse> {
      const email = input.email.trim().toLowerCase();
      const existing = await repository.findByEmail(email);
      if (existing) {
        throw conflict("An account with this email already exists");
      }

      const passwordHash = await passwordHasher.hash(input.password);
      const { firstName, lastName, name } = resolveNames(input, email);

      let created: UserRecord;
      try {
        created = await repository.createEmailUser({
          email,
          passwordHash,
          name,
          firstName,
          lastName,
        });
      } catch (error) {
        const uniqueCheck = isPgUniqueViolation(error);
        if (uniqueCheck.isUnique) {
          throw conflict("An account with this email already exists");
        }
        throw error;
      }

      return {
        token: signAuthToken(created),
        user: toAuthUserResponse(created, false, true),
      };
    },

    async login(input: LoginInput): Promise<AuthResponse> {
      const email = input.email.trim().toLowerCase();
      const user = await repository.findByEmail(email);

      const isMatch = await passwordHasher.verify(input.password, user?.passwordHash ?? null);
      if (!user || !isMatch) {
        throw unauthorized("Invalid email or password");
      }

      assertAccountActive(user);

      const hasProfile = await repository.hasStudentProfile(user.userId);
      return {
        token: signAuthToken(user),
        user: toAuthUserResponse(user, hasProfile, false),
      };
    },

    async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
      const user = await repository.findById(userId);
      if (!user) throw unauthorized("This account no longer exists");
      assertAccountActive(user);
      if (!user.passwordHash) throw badRequest("This account signs in with Google and has no password to change");
      // 400, not 401: a 401 would make the web app sign the learner out.
      if (!(await passwordHasher.verify(input.currentPassword, user.passwordHash))) {
        throw badRequest("Current password is incorrect", [{ field: "currentPassword" }]);
      }
      await repository.updatePasswordHash(userId, await passwordHasher.hash(input.newPassword));
    },

    async googleLogin(input: GoogleLoginInput): Promise<AuthResponse> {
      const verified = await firebaseVerifier.verifyIdToken(input.idToken);
      const profile = {
        ...resolveNames(
          {
            name: verified.name,
            firstName: verified.firstName,
            lastName: verified.lastName,
          },
          verified.email,
        ),
        avatarUrl: verified.picture,
      };

      const { user, isNewUser, hasProfile } = await repository
        .withTransaction(async (tx) => {
          const [userByUid, userByEmail] = await Promise.all([
            repository.findByGoogleUid(verified.uid, tx),
            repository.findByEmail(verified.email, tx),
          ]);

          if (userByUid && userByEmail && userByUid.userId !== userByEmail.userId) {
            throw conflict("Google account and email belong to different users");
          }

          let resolvedUser: UserRecord;
          let createdNew = false;

          if (userByUid) {
            if (userByUid.email !== verified.email) {
              throw conflict("Google account email does not match the linked account");
            }
            assertAccountActive(userByUid);
            resolvedUser = await repository.fillMissingGoogleProfile(userByUid.userId, profile, tx);
          } else if (userByEmail) {
            if (userByEmail.googleUid && userByEmail.googleUid !== verified.uid) {
              throw conflict("This account is already linked to a different Google account");
            }
            assertAccountActive(userByEmail);
            resolvedUser = await repository.linkGoogleToUser(
              userByEmail.userId,
              verified.uid,
              profile,
              tx,
            );
          } else {
            createdNew = true;
            resolvedUser = await repository.createGoogleUser(
              {
                email: verified.email,
                googleUid: verified.uid,
                ...profile,
              },
              tx,
            );
          }

          const profileExists = await repository.hasStudentProfile(resolvedUser.userId, tx);
          return { user: resolvedUser, isNewUser: createdNew, hasProfile: profileExists };
        })
        .catch((error) => {
          const uniqueCheck = isPgUniqueViolation(error);
          if (uniqueCheck.isUnique) {
            if (uniqueCheck.constraint.includes("google_uid")) {
              throw conflict("This Google account is already linked to another user");
            }
            throw conflict("An account with this email already exists");
          }
          throw error;
        });

      return {
        token: signAuthToken(user),
        user: toAuthUserResponse(user, hasProfile, isNewUser),
      };
    },
  };
}

export const defaultAuthService = createAuthService();
