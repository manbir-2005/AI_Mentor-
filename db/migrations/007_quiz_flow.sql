-- Quiz flow on Quiz_Results and Quiz_Questions (SRS 7.1; FR-A09 to FR-A11, FR-B29 to FR-B31;
-- DT-08, DT-09). Additive and reversible: it adds columns, checks, an index and a view, and
-- changes or deletes no existing data.
--
-- A Quiz_Results row is created when a quiz is generated and becomes its result when the
-- learner submits. Until then score stays 0 and submitted_at stays empty, and code may not
-- send correct_option or explanation to the browser (DT-08).

ALTER TABLE quiz_results
  ADD COLUMN quiz_type text NOT NULL DEFAULT 'initial'
    CHECK (quiz_type IN ('initial', 'retest', 'lesson_check')),
  ADD COLUMN tested_level integer CHECK (tested_level BETWEEN 1 AND 3),
  ADD COLUMN question_count integer NOT NULL DEFAULT 10 CHECK (question_count IN (5, 10)),
  ADD COLUMN submitted_at timestamptz,
  ALTER COLUMN score SET DEFAULT 0;

-- Rows saved before this migration were finished results, so they count as submitted.
UPDATE quiz_results SET submitted_at = created_at WHERE submitted_at IS NULL;

ALTER TABLE quiz_results
  ADD CONSTRAINT quiz_results_score_within_count CHECK (score <= question_count),
  ADD CONSTRAINT quiz_results_unsubmitted_score_zero CHECK (submitted_at IS NOT NULL OR score = 0),
  -- A skill quiz has 10 questions; a re-test and a lesson check have 5 (FR-A09, FR-A11, FR-B29).
  ADD CONSTRAINT quiz_results_type_question_count
    CHECK ((quiz_type = 'initial') = (question_count = 10));

ALTER TABLE quiz_questions
  ADD COLUMN position integer CHECK (position BETWEEN 1 AND 10),
  ADD COLUMN selected_option integer CHECK (selected_option BETWEEN 0 AND 3),
  -- Every question has exactly 4 options (AI-03, SRS Appendix question 9).
  ADD CONSTRAINT quiz_questions_four_options CHECK (
    CASE WHEN jsonb_typeof(options) = 'array' THEN jsonb_array_length(options) = 4 ELSE false END
  ),
  ADD CONSTRAINT quiz_questions_quiz_position_key UNIQUE (quiz_id, position);

-- The newest result per learner and skill, for gaps and re-test rules.
CREATE INDEX idx_quiz_results_student_skill
  ON quiz_results (student_id, skill_id, created_at DESC);

-- The only way to read questions for delivery. It has no answer columns, so a
-- "SELECT *" here cannot leak the key (DT-08, NFR-14).
CREATE VIEW quiz_questions_public AS
  SELECT question_id, quiz_id, position, kind, prompt, options
  FROM quiz_questions;

COMMENT ON VIEW quiz_questions_public IS
  'Question delivery before submission: no correct_option, explanation or selected_option (DT-08).';
COMMENT ON COLUMN quiz_questions.correct_option IS
  'Answer key. Server-side only until quiz_results.submitted_at is set (DT-08).';
COMMENT ON COLUMN quiz_results.submitted_at IS
  'Empty until the learner submits. Score, answers and explanations are readable only after this is set.';

-- +down
DROP VIEW IF EXISTS quiz_questions_public;
DROP INDEX IF EXISTS idx_quiz_results_student_skill;

COMMENT ON COLUMN quiz_questions.correct_option IS NULL;

ALTER TABLE quiz_questions
  DROP CONSTRAINT IF EXISTS quiz_questions_quiz_position_key,
  DROP CONSTRAINT IF EXISTS quiz_questions_four_options,
  DROP COLUMN IF EXISTS selected_option,
  DROP COLUMN IF EXISTS position;

ALTER TABLE quiz_results
  DROP CONSTRAINT IF EXISTS quiz_results_type_question_count,
  DROP CONSTRAINT IF EXISTS quiz_results_unsubmitted_score_zero,
  DROP CONSTRAINT IF EXISTS quiz_results_score_within_count,
  ALTER COLUMN score DROP DEFAULT,
  DROP COLUMN IF EXISTS submitted_at,
  DROP COLUMN IF EXISTS question_count,
  DROP COLUMN IF EXISTS tested_level,
  DROP COLUMN IF EXISTS quiz_type;
