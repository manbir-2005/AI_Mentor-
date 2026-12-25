# Course Seeds (`db/seeds/courses/`)

This directory holds curated course JSON files loaded by `apps/api/src/db/seedDb.ts` (invoked by `npm run seed`).

## File naming

- One JSON file per course, ending in `.json` (for example, `intro-to-linux-cli.json`).
- Files are loaded in sorted filename order.
- If this directory does not exist, `npm run seed` continues normally with zero courses loaded.

## Course JSON structure

```json
{
  "slug": "intro-to-linux-cli",
  "title": "Introduction to Linux CLI",
  "domain": "systems",
  "source_sha256": "fe73b516616de2222f2aeef976d4b2b76ffe0e32bc2a3d19b08bfbc4cabf2b60",
  "licence": "CC-BY-4.0",
  "status": "approved",
  "topics": [
    {
      "topic_key": "linux_filesystem_navigation",
      "title": "Filesystem Navigation",
      "skill_key": "linux_cli",
      "level": 1,
      "position": 1,
      "summary": "Navigate directories and inspect files using core shell commands.",
      "pages": [
        {
          "title": "Working Directories and Paths",
          "body": "Use pwd, ls, and cd to move through the filesystem."
        }
      ]
    }
  ]
}
```

## Course fields

| Field | Type | Constraints / Meaning |
| --- | --- | --- |
| `slug` | `string` | Required, unique across all courses. Lowercase alphanumeric words separated by single hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`). |
| `title` | `string` | Required non-empty course title. |
| `domain` | `string` | Required non-empty subject domain (for example, `systems`, `backend`, `data`). |
| `source_sha256` | `string` | Required, unique across all courses. 64-character lowercase hexadecimal SHA-256 hash (`^[a-f0-9]{64}$`) identifying the source material revision. |
| `licence` | `string` | Required non-empty licence identifier (for example, `CC-BY-4.0`, `MIT`). |
| `status` | `string` | Must be `"approved"` or `"draft"`. Any other value causes seeding to fail. |
| `topics` | `array` | Required non-empty array of topic entries for approved courses. |

## Allowed statuses

- **`approved`**: Validated strictly and inserted into `courses`, `topics`, and `course_topics`.
- **`draft`**: Skipped completely during seeding. No rows are written to `courses`, `topics`, or `course_topics`. Draft files allow work-in-progress content to live in the repository without entering the live catalog.

## Topic fields

| Field | Type | Constraints / Meaning |
| --- | --- | --- |
| `topic_key` | `string` | Required primary key in `topics`. Lowercase snake_case (`^[a-z][a-z0-9_]*$`). Unique within a course. |
| `title` | `string` | Required non-empty master topic title. |
| `skill_key` | `string` | Required foreign key referencing `skills(skill_key)`. Must match a skill defined in `db/seeds/foundation_skills.json` or `db/seeds/roles/*.json`. |
| `level` | `integer` | Required integer in `1..3` (enforced by validator and DB CHECK constraint). |
| `position` | `integer` | Required positive integer (`>= 1`). Unique within a course (`UNIQUE (course_id, position)`). |
| `summary` | `string` | Optional course-specific summary stored in `course_topics.summary` (defaults to `""`). |
| `pages` | `array` | Optional JSON array stored in `course_topics.pages` (defaults to `[]`). |

### `pages` JSON format

`course_topics.pages` is stored as `jsonb` (array). Each element is a structured page object, typically containing `title` and `body`:

```json
[
  {
    "title": "Working Directories and Paths",
    "body": "Use pwd to print your current directory, ls to list entries, and cd to change directories."
  }
]
```

## Shared topics across courses

- `topics` stores the master definition of each topic once (`topic_key`, `title`, `skill_key`, `level`).
- `course_topics` stores the course-specific association (`course_id`, `topic_key`, `position`, `summary`, `pages`).
- Multiple approved courses can reference the same `topic_key`, each with its own `position`, `summary`, and `pages`.
- When two courses share a `topic_key` (across files or against an already-seeded database), `title`, `skill_key`, and `level` **must match**. Conflicting master metadata fails the seed transaction rather than silently overwriting an existing topic.

## Loading and idempotency

`npm run seed` runs `apps/api/src/db/seedDb.ts`, which:

1. Seeds `skills`, `roles`, and `role_skills` first inside a single PostgreSQL transaction.
2. Reads and validates `db/seeds/courses/*.json` (skipping `draft` files).
3. Inserts approved courses, topics, and course-topic links inside that **same transaction** — any validation error, FK violation, or consistency mismatch rolls back the entire seed batch.

Re-running `npm run seed` is idempotent:

- Existing courses with matching `slug` and `source_sha256` are reused unchanged (no updates or duplicates).
- A `slug`/`source_sha256` mismatch against an existing course fails loudly instead of associating the wrong course.
- Existing `topics` with matching `(title, skill_key, level)` are reused unchanged.
- Existing `(course_id, topic_key)` rows in `course_topics` are left untouched via `ON CONFLICT DO NOTHING`.
