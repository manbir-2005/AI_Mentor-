-- Workflow persistence for onboarding, quizzes and topic checks. Additive and reversible.
-- Column names avoid the 007_quiz_flow.sql branch so the two sets can coexist.
ALTER TABLE student_profile ADD COLUMN target_role text NOT NULL DEFAULT 'not_sure';

ALTER TABLE quiz_results
  ADD COLUMN quiz_mode text NOT NULL DEFAULT 'initial'
    CHECK (quiz_mode IN ('initial', 'retest', 'lesson_check')),
  ADD COLUMN quiz_level integer CHECK (quiz_level BETWEEN 0 AND 3),
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN path_id uuid REFERENCES learning_path(path_id) ON DELETE CASCADE,
  ADD COLUMN topic text;

CREATE INDEX idx_quiz_results_mode ON quiz_results(student_id, quiz_mode, created_at DESC);

-- +down
DROP INDEX IF EXISTS idx_quiz_results_mode;
ALTER TABLE quiz_results
  DROP COLUMN IF EXISTS topic,
  DROP COLUMN IF EXISTS path_id,
  DROP COLUMN IF EXISTS submitted_at,
  DROP COLUMN IF EXISTS quiz_level,
  DROP COLUMN IF EXISTS quiz_mode;
ALTER TABLE student_profile DROP COLUMN IF EXISTS target_role;
