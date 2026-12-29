import type { AuthClaims, User } from "@ai-mentor/shared";
import type { PoolClient } from "pg";

export type UserRole = AuthClaims["role"];
export type LoginProvider = User["loginProvider"];
export type AccountStatus = "active" | "disabled" | "blocked";

export interface UserRecord {
  userId: string;
  email: string;
  loginProvider: LoginProvider;
  passwordHash: string | null;
  googleUid: string | null;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUserResponse extends User {
  role: UserRole;
  status: AccountStatus;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  hasPassword: boolean;
  hasProfile: boolean;
  isNewUser: boolean;
}

export interface AuthResponse {
  token: string;
  user: AuthUserResponse;
}

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
  firstName?: string;
  lastName?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface GoogleLoginInput {
  idToken: string;
}

export interface VerifiedGoogleToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  picture: string | null;
}

export interface FirebaseTokenVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedGoogleToken>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, passwordHash: string | null): Promise<boolean>;
}

export interface CreateEmailUserParams {
  email: string;
  passwordHash: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
}

export interface CreateGoogleUserParams {
  email: string;
  googleUid: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

export interface UpdateGoogleProfileParams {
  name: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

export interface AuthRepository {
  withTransaction<T>(fn: (tx?: PoolClient) => Promise<T>): Promise<T>;
  findByEmail(email: string, tx?: PoolClient): Promise<UserRecord | null>;
  findByGoogleUid(googleUid: string, tx?: PoolClient): Promise<UserRecord | null>;
  createEmailUser(params: CreateEmailUserParams, tx?: PoolClient): Promise<UserRecord>;
  createGoogleUser(params: CreateGoogleUserParams, tx?: PoolClient): Promise<UserRecord>;
  linkGoogleToUser(
    userId: string,
    googleUid: string,
    profile: UpdateGoogleProfileParams,
    tx?: PoolClient,
  ): Promise<UserRecord>;
  fillMissingGoogleProfile(
    userId: string,
    profile: UpdateGoogleProfileParams,
    tx?: PoolClient,
  ): Promise<UserRecord>;
  hasStudentProfile(userId: string, tx?: PoolClient): Promise<boolean>;
  findById(userId: string, tx?: PoolClient): Promise<UserRecord | null>;
  updatePasswordHash(userId: string, passwordHash: string, tx?: PoolClient): Promise<void>;
}
