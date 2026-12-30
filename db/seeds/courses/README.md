# Course files (`db/seeds/courses/`)

One JSON file per course. The Course Builder writes the draft, a person approves it, and `npm run seed`
(also run by `docker compose up`) loads approved courses into the database.

## Make a course from a PDF

**Linux / macOS:**

```bash
cd services/ai_service
python -m app.course_builder add path/to/course.pdf --domain "Data Analyst" --licence "Own work"
```

**Windows PowerShell:**

```powershell
cd services/ai_service
python -m app.course_builder add "C:\Users\YourName\Downloads\My Course PDF.pdf" --domain "Data Analyst" --licence "Own work"
```

- `--ai manual` is the default: no AI call, the boxes stay empty for a person. `mock` tries the steps out
  with made-up text; `gemini` and `groq` need a key in the environment.
- `--title "..."` sets the course title when the PDF's own title is missing, wrong or already used.
- The same PDF twice prints `already exists: <slug>`.
- If a `gemini` or `groq` AI request fails, run the same command again: saved progress is resumed from the last completed chapter. In `manual` mode, no AI request is made.
- PDFs never go into the repository.

## Approve a draft

1. Read every topic against the PDF. Delete topics that are not lessons; put them in teaching order.
2. Fill every empty topic-level `skillKey` and `level`, and the course-level `licence`. Review and fix any `warnings`.
3. Set `status` to `approved` and run `npm test`: it checks every approved file. Then open a PR.

## Format

```json
{
  "slug": "introduction-to-sql",
  "title": "Introduction to SQL",
  "domain": "Data Analyst",
  "sourceFile": "intro-sql.pdf",
  "sourceSha256": "64 lower-case hex characters",
  "licence": "Own work, AI Mentor team",
  "status": "draft",
  "aiMode": "manual",
  "topics": [
    { "topicKey": "sql.select-basics", "title": "SELECT basics", "skillKey": "sql", "level": 1,
      "pages": "3-9", "summary": "", "isNew": true }
  ]
}
```

| Field | Rule for an approved course |
|---|---|
| `slug` | Unique. Lower-case words joined by `-` |
| `title`, `domain`, `licence` | Not empty |
| `sourceSha256` | The PDF's SHA-256. Unique |
| `status` | `approved` or `draft`. Drafts are skipped |
| `topics` | At least one. The order in the file is the order in the course |
| `topicKey` | Lower-case letters and digits, with `.`, `_` or `-` between. Unique in the course |
| `skillKey` | One of our 36 skills (`db/seeds/roles/`, `foundation_skills.json`) |
| `level` | 1, 2 or 3 |
| `pages` | PDF pages as text, such as `"3-9"`. May be empty |
| `summary` | May be empty |
| `sourceFile`, `aiMode`, `isNew`, `questions`, `warnings` | For the reviewer. Not loaded into the database yet |

## Topics shared by several courses

`topics` is the master topic bank: one row per `topicKey`. Two courses may use the same key; then
`title`, `skillKey` and `level` must be the same in both files, or loading stops with an error.

## Changing an approved course

The files are the source of truth. Correct the file and seed again: title, level, order, summaries and
removed topics are all updated in databases that already hold the course. A course set back to `draft`
is not removed from databases that already loaded it.
