-- Course catalog and reusable topic bank (T2-1). Additive and reversible.
CREATE TABLE courses (
  course_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  domain text NOT NULL,
  source_sha256 text NOT NULL UNIQUE CHECK (source_sha256 ~ '^[a-f0-9]{64}$'),
  licence text NOT NULL,
  status text NOT NULL CHECK (status IN ('approved', 'draft'))
);

CREATE TABLE topics (
  topic_key text PRIMARY KEY,
  title text NOT NULL,
  skill_key text NOT NULL REFERENCES skills(skill_key) ON DELETE RESTRICT,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 3)
);

CREATE TABLE course_topics (
  course_id uuid NOT NULL REFERENCES courses(course_id) ON DELETE CASCADE,
  topic_key text NOT NULL REFERENCES topics(topic_key) ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position >= 1),
  summary text NOT NULL DEFAULT '',
  pages jsonb NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (course_id, topic_key),
  UNIQUE (course_id, position)
);

CREATE INDEX idx_topics_skill_key ON topics(skill_key);
CREATE INDEX idx_course_topics_topic_key ON course_topics(topic_key);

-- +down
DROP INDEX IF EXISTS idx_course_topics_topic_key;
DROP INDEX IF EXISTS idx_topics_skill_key;
DROP TABLE IF EXISTS course_topics;
DROP TABLE IF EXISTS topics;
DROP TABLE IF EXISTS courses;
