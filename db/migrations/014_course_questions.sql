-- Add approved lesson-check questions to course topics (T2-5). Additive and reversible.
ALTER TABLE course_topics
  ADD COLUMN questions jsonb NOT NULL DEFAULT '[]'::jsonb;

-- +down
ALTER TABLE course_topics
  DROP COLUMN IF EXISTS questions;
