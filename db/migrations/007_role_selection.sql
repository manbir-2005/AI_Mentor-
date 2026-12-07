
-- Store the learner's selected career role.
ALTER TABLE student_profile
ADD COLUMN target_role text NOT NULL DEFAULT 'not_sure';

-- +down
ALTER TABLE student_profile
DROP COLUMN IF EXISTS target_role;
