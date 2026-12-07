-- Phase 1 auth extension: columns required for email/password and Firebase Google authentication.
-- Preserves 001_identity.sql (user_id, email, login_provider IN ('email', 'google'), created_at).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS google_uid text,
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'admin')),
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'blocked')),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_uid
  ON users (google_uid)
  WHERE google_uid IS NOT NULL;

-- +down
DROP INDEX IF EXISTS idx_users_google_uid;

ALTER TABLE users
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS avatar_url,
  DROP COLUMN IF EXISTS last_name,
  DROP COLUMN IF EXISTS first_name,
  DROP COLUMN IF EXISTS name,
  DROP COLUMN IF EXISTS google_uid,
  DROP COLUMN IF EXISTS password_hash;
