-- Phase 1 schema fixes (approved by Dithsa):
-- 1) Allow quiz_results.score to be NULL for newly generated, unsubmitted quizzes.
-- 2) Add skill_key and topic_order to topic_progress and scope uniqueness to (path_id, skill_key, topic).
-- Additive and reversible; fails safely on unsafe existing data rather than deleting or fabricating values.

DO $$
DECLARE
  has_skill_key boolean;
  existing_topic_rows bigint;
  old_unique_constraint text;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'topic_progress'
      AND column_name = 'skill_key'
  ) INTO has_skill_key;

  IF NOT has_skill_key THEN
    SELECT COUNT(*) INTO existing_topic_rows FROM topic_progress;
    IF existing_topic_rows > 0 THEN
      RAISE EXCEPTION
        'Cannot safely apply 008_phase1_schema_fixes.sql: topic_progress contains % existing row(s) without skill_key or topic_order. Backfill or clear pre-008 rows before migrating.',
        existing_topic_rows;
    END IF;
  END IF;

  -- Drop the legacy UNIQUE (path_id, topic) constraint safely regardless of auto-generated name.
  SELECT con.conname INTO old_unique_constraint
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'topic_progress'
    AND con.contype = 'u'
    AND array_length(con.conkey, 1) = 2
    AND (
      SELECT array_agg(att.attname::text ORDER BY u.ord)
      FROM unnest(con.conkey) WITH ORDINALITY AS u(attnum, ord)
      JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = u.attnum
    ) = ARRAY['path_id', 'topic'];

  IF old_unique_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE topic_progress DROP CONSTRAINT %I', old_unique_constraint);
  END IF;
END $$;

ALTER TABLE quiz_results
  ALTER COLUMN score DROP NOT NULL;

ALTER TABLE topic_progress
  ADD COLUMN IF NOT EXISTS skill_key text NOT NULL,
  ADD COLUMN IF NOT EXISTS topic_order integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'topic_progress'
      AND con.conname = 'topic_progress_topic_order_chk'
  ) THEN
    ALTER TABLE topic_progress
      ADD CONSTRAINT topic_progress_topic_order_chk CHECK (topic_order >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'topic_progress'
      AND con.conname = 'topic_progress_path_skill_topic_key'
  ) THEN
    ALTER TABLE topic_progress
      ADD CONSTRAINT topic_progress_path_skill_topic_key UNIQUE (path_id, skill_key, topic);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_topic_progress_path_order
  ON topic_progress(path_id, skill_key, topic_order);

-- +down
DO $$
DECLARE
  null_score_count bigint;
  duplicate_topic_count bigint;
BEGIN
  SELECT COUNT(*) INTO null_score_count
  FROM quiz_results
  WHERE score IS NULL;

  IF null_score_count > 0 THEN
    RAISE EXCEPTION
      'Cannot roll back 008_phase1_schema_fixes.sql: quiz_results contains % row(s) with NULL score.',
      null_score_count;
  END IF;

  SELECT COUNT(*) INTO duplicate_topic_count
  FROM (
    SELECT path_id, topic
    FROM topic_progress
    GROUP BY path_id, topic
    HAVING COUNT(*) > 1
  ) duplicates;

  IF duplicate_topic_count > 0 THEN
    RAISE EXCEPTION
      'Cannot roll back 008_phase1_schema_fixes.sql: topic_progress contains % (path_id, topic) group(s) with multiple skills that would violate UNIQUE (path_id, topic).',
      duplicate_topic_count;
  END IF;
END $$;

DROP INDEX IF EXISTS idx_topic_progress_path_order;

ALTER TABLE topic_progress
  DROP CONSTRAINT IF EXISTS topic_progress_path_skill_topic_key,
  DROP CONSTRAINT IF EXISTS topic_progress_topic_order_chk,
  DROP COLUMN IF EXISTS topic_order,
  DROP COLUMN IF EXISTS skill_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'topic_progress'
      AND con.contype = 'u'
      AND array_length(con.conkey, 1) = 2
      AND (
        SELECT array_agg(att.attname::text ORDER BY u.ord)
        FROM unnest(con.conkey) WITH ORDINALITY AS u(attnum, ord)
        JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = u.attnum
      ) = ARRAY['path_id', 'topic']
  ) THEN
    ALTER TABLE topic_progress
      ADD CONSTRAINT topic_progress_path_id_topic_key UNIQUE (path_id, topic);
  END IF;
END $$;

ALTER TABLE quiz_results
  ALTER COLUMN score SET NOT NULL;
