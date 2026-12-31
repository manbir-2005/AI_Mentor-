# API contract (Phase 1)

All routes are under `/api/v1` and require `Authorization: Bearer <JWT>` unless public.
Transport is HTTPS with `application/json`. Optional `Idempotency-Key` deduplicates a
repeat request within 5 seconds (NFR-09). Lesson responses may use SSE (`text/event-stream`).

## Routes

| Group | Method and path |
|-------|-----------------|
| Auth (reused) | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Onboarding | `POST /onboarding/form`, `GET /onboarding/form`, `PUT /onboarding/form` |
| Roles | `GET /roles`, `POST /roles/suggest`, `POST /roles/select` |
| Quiz | `POST /quiz/generate` (body `{ skillKey }` only: the level is the learner's saved claim), `GET /quiz/:quizId` (questions, never answers), `POST /quiz/:quizId/submit`, `GET /quiz/:quizId/result` |
| Path | `POST /path/generate` (no `roleId`: the role saved in onboarding or on the roles page), `GET /path`, `GET /path/:pathId` |
| Content | `GET /path/:pathId/items/:itemId/outline`, `GET /path/:pathId/lessons/:lessonId`, `GET|POST /path/:pathId/lessons/:lessonId/check` (skill must be on the learner's path; lesson and check topics must come from that skill's outline) |
| Learning | `GET /learning/dashboard`, `GET /learning/summary`, `GET /learning/history`, `GET /learning/resources`, `POST /learning/topics/complete`, `POST /learning/topics/:progressId/complete` |
| AI tutor | `POST /ai/tutor` (question, optional skillKey/level/language), `GET /ai/status` |
| Account | `POST /auth/password` (authenticated password change; `POST /auth/login` allows 10 failed tries per email and 50 per IP in 15 minutes, then 429) |
| Admin (admin role only, learners get 403) | `GET /admin/flags`, `GET /admin/roles`, `GET /admin/audit`, `GET /admin/courses`; `PUT /admin/prompts` answers 404 until prompt versions arrive in Phase 2 |
| Public site data | `GET /site/stats`, `GET /site/reviews` (public, counted from PostgreSQL) |
| Health | `GET /health` (public) |

## Error contract

Every failed request uses one shape so the front end needs no route-specific logic:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "yearOfStudy must be a positive integer.",
    "details": []
  }
}
```

| Status | Category | Typical trigger |
|--------|----------|-----------------|
| 400 | Bad request | Missing fields, malformed JSON, wrong types |
| 401 | Unauthorized | Missing, expired or invalid JWT |
| 403 | Forbidden | Resource belongs to another learner |
| 404 | Not found | Unknown ID, or a Phase 2 feature switched off |
| 422 | Unprocessable | AI returned invalid content after all retries |
| 429 | Too many requests | AI request limit reached (30 per rolling hour) |
| 503 | Service unavailable | AI service or provider unreachable |

Routes that are scaffolded but not yet implemented return `501 NOT_IMPLEMENTED`.

## `GET /admin/courses`

Lists approved courses (`courses.status = 'approved'`) for the Course Library. Draft courses are excluded.

- **Auth:** Requires `Authorization: Bearer <JWT>` with `role: "admin"` (`401` if unauthenticated, `403` for non-admin/learner users).
- **Response (`200 OK`):**

```json
{
  "courses": [
    {
      "slug": "intro-to-linux-cli",
      "title": "Introduction to Linux CLI",
      "domain": "DevOps",
      "licence": "CC-BY-4.0",
      "topics": [
        {
          "topicKey": "linux_cli.filesystem-navigation",
          "title": "Filesystem Navigation",
          "skillKey": "linux_cli",
          "level": 1,
          "position": 1,
          "roles": []
        }
      ]
    }
  ]
}
```

- **Course fields:** `slug` (string), `title` (string), `domain` (string), `licence` (string), `topics` (array ordered by `position` ascending; `[]` when an approved course has no topics).
- **Topic fields:** `topicKey` (string), `title` (string), `skillKey` (string), `level` (integer `1`–`3`), `position` (positive integer), `roles` (array of unique role names sorted alphabetically whose `role_skills` include the topic's `skill_key`; `[]` when no role maps to that skill).
- **Empty results:** Returns `{ "courses": [] }` when no approved courses exist.
