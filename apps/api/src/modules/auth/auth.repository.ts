import type { PoolClient } from "pg";
import { query, withTransaction } from "../../db/pool";
import type {
  AuthRepository,
  CreateEmailUserParams,
  CreateGoogleUserParams,
  UpdateGoogleProfileParams,
  UserRecord,
} from "./auth.types";

const USER_SELECT_COLUMNS = `
  user_id AS "userId",
  email,
  login_provider AS "loginProvider",
  password_hash AS "passwordHash",
  google_uid AS "googleUid",
  name,
  first_name AS "firstName",
  last_name AS "lastName",
  avatar_url AS "avatarUrl",
  role,
  status,
  created_at::text AS "createdAt",
  updated_at::text AS "updatedAt"
`;

export function createPgAuthRepository(): AuthRepository {
  return {
    withTransaction<T>(fn: (tx?: PoolClient) => Promise<T>): Promise<T> {
      return withTransaction((client) => fn(client));
    },

    async findByEmail(email: string, tx?: PoolClient): Promise<UserRecord | null> {
      const rows = await query<UserRecord>(
        `SELECT ${USER_SELECT_COLUMNS}
         FROM users
         WHERE email = $1
         LIMIT 1`,
        [email],
        tx,
      );
      return rows[0] ?? null;
    },

    async findByGoogleUid(googleUid: string, tx?: PoolClient): Promise<UserRecord | null> {
      const rows = await query<UserRecord>(
        `SELECT ${USER_SELECT_COLUMNS}
         FROM users
         WHERE google_uid = $1
         LIMIT 1`,
        [googleUid],
        tx,
      );
      return rows[0] ?? null;
    },

    async createEmailUser(params: CreateEmailUserParams, tx?: PoolClient): Promise<UserRecord> {
      const rows = await query<UserRecord>(
        `INSERT INTO users (email, login_provider, password_hash, name, first_name, last_name, role, status)
         VALUES ($1, 'email', $2, $3, $4, $5, 'learner', 'active')
         RETURNING ${USER_SELECT_COLUMNS}`,
        [params.email, params.passwordHash, params.name, params.firstName, params.lastName],
        tx,
      );
      return rows[0];
    },

    async createGoogleUser(params: CreateGoogleUserParams, tx?: PoolClient): Promise<UserRecord> {
      const rows = await query<UserRecord>(
        `INSERT INTO users (email, login_provider, google_uid, name, first_name, last_name, avatar_url, role, status)
         VALUES ($1, 'google', $2, $3, $4, $5, $6, 'learner', 'active')
         RETURNING ${USER_SELECT_COLUMNS}`,
        [
          params.email,
          params.googleUid,
          params.name,
          params.firstName,
          params.lastName,
          params.avatarUrl,
        ],
        tx,
      );
      return rows[0];
    },

    async linkGoogleToUser(
      userId: string,
      googleUid: string,
      profile: UpdateGoogleProfileParams,
      tx?: PoolClient,
    ): Promise<UserRecord> {
      const rows = await query<UserRecord>(
        `UPDATE users
         SET google_uid = $2,
             name = COALESCE(NULLIF(name, ''), $3),
             first_name = COALESCE(NULLIF(first_name, ''), $4),
             last_name = COALESCE(NULLIF(last_name, ''), $5),
             avatar_url = COALESCE(NULLIF(avatar_url, ''), $6),
             updated_at = now()
         WHERE user_id = $1
         RETURNING ${USER_SELECT_COLUMNS}`,
        [userId, googleUid, profile.name, profile.firstName, profile.lastName, profile.avatarUrl],
        tx,
      );
      return rows[0];
    },

    async fillMissingGoogleProfile(
      userId: string,
      profile: UpdateGoogleProfileParams,
      tx?: PoolClient,
    ): Promise<UserRecord> {
      const rows = await query<UserRecord>(
        `UPDATE users
         SET name = COALESCE(NULLIF(name, ''), $2),
             first_name = COALESCE(NULLIF(first_name, ''), $3),
             last_name = COALESCE(NULLIF(last_name, ''), $4),
             avatar_url = COALESCE(NULLIF(avatar_url, ''), $5),
             updated_at = now()
         WHERE user_id = $1
         RETURNING ${USER_SELECT_COLUMNS}`,
        [userId, profile.name, profile.firstName, profile.lastName, profile.avatarUrl],
        tx,
      );
      return rows[0];
    },

    async hasStudentProfile(userId: string, tx?: PoolClient): Promise<boolean> {
      const rows = await query<{ exists: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM student_profile WHERE user_id = $1) AS exists`,
        [userId],
        tx,
      );
      return Boolean(rows[0]?.exists);
    },

    async findById(userId: string, tx?: PoolClient): Promise<UserRecord | null> {
      const rows = await query<UserRecord>(
        `SELECT ${USER_SELECT_COLUMNS} FROM users WHERE user_id = $1 LIMIT 1`,
        [userId],
        tx,
      );
      return rows[0] ?? null;
    },

    async updatePasswordHash(userId: string, passwordHash: string, tx?: PoolClient): Promise<void> {
      await query("UPDATE users SET password_hash = $2, updated_at = now() WHERE user_id = $1", [userId, passwordHash], tx);
    },
  };
}

export const defaultAuthRepository = createPgAuthRepository();
