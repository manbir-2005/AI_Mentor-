-- Email/password accounts for the reused login (FR-A01, IF-01). Additive and reversible.
-- Nullable so existing Google/migrated accounts stay valid.
ALTER TABLE users ADD COLUMN password_hash text;

-- +down
ALTER TABLE users DROP COLUMN IF EXISTS password_hash;
