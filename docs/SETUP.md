# Local setup (no Docker)

How to run the AI Mentor (STL) repo on your own machine with your own free Neon
PostgreSQL database. No Docker and no Redis are needed.

All commands run from the **repo root** unless stated otherwise.

## Status of this guide (read first)

| Item | Status |
|------|--------|
| Every `npm run ...` name below | **Checked against the `package.json` files** on branch `new-branch` at commit `0986093`. |
| Steps 1-9 and 12-13 (install, `.env`, migrate, API, web, health `curl`, test, lint) | **Checked by reading the code. Not yet run on a clean folder.** |
| `npm run seed` and `npm run dev:token` | **Do not exist on this branch.** They come from the TL's onboarding PR, which is not merged yet. Steps 10 and 11 are marked *waiting*. |
| Neon console screens | Written from the Neon docs flow. Button names may differ slightly. |
| Clean-folder run on a real Neon database | **Not done yet.** See [Verification log](#verification-log). |

Once the onboarding PR is merged, pull it, run the whole guide on a fresh folder, and
fill in the verification log and the troubleshooting table before treating this as
tested.

## What you need

| Needed | Why |
|--------|-----|
| Node.js 20 or later (`package.json` says `"node": ">=20"`) | Runs API, web app, tests |
| Git | Clone your fork |
| A free Neon account | Your own PostgreSQL database |
| A GitHub account | Fork the repo |

**Not needed:** Docker (ignore `docker-compose.yml`), Redis, Python, any AI API key.

- `REDIS_URL` appears in `.env.example`, but the API does not connect to Redis. Rate
  limiting uses an in-memory fallback (`apps/api/src/middleware/rateLimit.ts`). Leave
  the value as it is.
- Python and the AI service in `services/ai_service` are only needed for AI features
  (quiz and lesson generation). Setup of the AI service is out of scope here; with
  `AI_PROVIDER_MODE=mock` it needs no keys.

## 1. Install Node.js 20+ and Git

1. Install Node.js 20 or later from <https://nodejs.org> (the LTS download is fine).
2. Install Git from <https://git-scm.com/downloads>.
3. Check both:

```bash
node -v    # v20.x.x or higher
npm -v
git --version
```

## 2. Fork and clone

1. Open <https://github.com/manbir-2005/AI_Mentor-> and click **Fork**. Work in your fork.
2. Clone **your** fork (replace `YOUR_USERNAME`):

```bash
git clone https://github.com/YOUR_USERNAME/AI_Mentor-.git
cd AI_Mentor-
```

3. Create your own branch for your task. Never push to `main`:

```bash
git checkout -b feat/my-task
```

## 3. Create a free Neon database

Each person makes their own database. Do not share a connection string.

1. Go to <https://neon.tech> and sign up (GitHub or email). The free plan needs no card.
2. Click **Create project**. Give it a name such as `ai-mentor`, pick the region
   closest to you and keep the default Postgres version.
3. When the project opens, find the **Connection string** (the **Connect** button on the
   project dashboard). Choose your database and role, then copy the URL. It looks like:

```text
postgresql://USER:PASSWORD@ep-xxxx-xxxx.REGION.aws.neon.tech/neondb?sslmode=require
```

Keep `?sslmode=require` at the end. Neon only accepts encrypted connections, so removing
it makes the connection fail or be rejected. Copy the whole string exactly as Neon shows it.

## 4. Create your `.env`

```bash
cp .env.example .env
```

On Windows PowerShell use `Copy-Item .env.example .env`.

`.env` is listed in `.gitignore`. **Never commit it and never paste its contents in chat
or a PR.** The API reads it from the repo root (`apps/api/src/config/env.ts`).

Edit `.env` and set these two values:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxx-xxxx.REGION.aws.neon.tech/neondb?sslmode=require
JWT_SECRET=<your generated secret, see below>
```

Generate a strong secret (run it, copy the output into `JWT_SECRET`):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

If `JWT_SECRET` is missing, the API silently falls back to a built-in development secret.
Always set your own.

### Which variables matter

| Variable | Needed? | Notes |
|----------|---------|-------|
| `DATABASE_URL` | **Yes** | Your Neon string, with `?sslmode=require` |
| `JWT_SECRET` | **Yes** | Long random value; also signs the dev token |
| `PORT` | No | API port, default `4000` |
| `VITE_API_URL` | No | Web app API base, default `http://localhost:4000/api/v1` |
| `AI_PROVIDER_MODE` | No | Keep `mock`. Never put real keys in code or commits |
| `REDIS_URL`, `POSTGRES_PORT` | No | Not used for this setup |
| `AI_SERVICE_URL`, `GEMINI_*`, `GROQ_*`, `PROMPT_VERSION`, `AI_*` | No | AI service only |

## 5. Install dependencies

```bash
npm install
```

This installs all workspaces (`apps/api`, `apps/web`, `packages/shared`).

## 6. Run migrations

```bash
npm run migrate
```

This applies `db/migrations/*.sql` in order to the database in `DATABASE_URL`. Each file
runs in its own transaction. Expected output is one `[migrate] up: 00X_...sql` line per
file and then `[migrate] done`.

## 7. Seed the database *(waiting on the onboarding PR)*

```bash
npm run seed
```

**This script does not exist on `new-branch` at `0986093`.** The task plan says it arrives
with the TL's onboarding PR. Until that PR is merged, running it gives
`Missing script: "seed"`. After you pull the merged PR, run it here and update this section
with the real output.

## 8. Start the API

```bash
npm run dev:api
```

The API listens on <http://localhost:4000>. Leave this terminal open.

## 9. Start the web app

Open a **second terminal** in the repo root:

```bash
npm run dev:web
```

Open <http://localhost:5173>. The dev server proxies `/api` to port 4000
(`apps/web/vite.config.ts`).

## 10. Create a development token *(waiting on the onboarding PR)*

```bash
npm run dev:token
```

**Also not on this branch yet** (same onboarding PR). When it exists it prints a login
token for a test learner. Use it as a header: `Authorization: Bearer <token>`. In the
browser the web app reads the token from `localStorage` under the key `ai-mentor.token`.

## 11. Prove the API answers

The health route needs no token. With the API running:

```bash
curl http://localhost:4000/health
```

Expected, from `apps/api/src/app.ts`:

```json
{"status":"ok","service":"user-api","version":"0.1.0"}
```

A protected route without a token should return `401` with `error.code` `UNAUTHORIZED`:

```bash
curl -i http://localhost:4000/api/v1/roles
```

After `dev:token` exists, repeat it with the token:

```bash
curl -H "Authorization: Bearer <token>" http://localhost:4000/api/v1/roles
```

## 12. Run tests and lint

```bash
npm test
npm run lint
```

- `npm test` runs the `shared`, `api` and `web` test scripts. The API tests use
  `supertest` against the app and `vitest`. Tests must run with `AI_PROVIDER_MODE=mock`.
- `npm run lint` runs `tsc --noEmit` for `api` and `web` (type-check only).
- Before a PR, also run `npm run build`.
- Whether the tests need a live database has **not been checked** by running them. Record it in the verification log.

## If it fails

Only errors that were **actually hit** while running this guide belong here.

| Error text | Cause | Fix | Resolved? |
|------------|-------|-----|-----------|
| *No failures observed yet. The clean-folder run has not been done.* | | | |

Known facts from reading the code (not observed errors):

- Running `npm run seed` or `npm run dev:token` on this branch fails with npm's
  "Missing script" message because the scripts are not defined yet.

## Verification log

Fill this in after running the guide on a fresh clone with a real Neon database.

| Step | Command | Result | Date / who |
|------|---------|--------|------------|
| Fresh clone | `git clone ...` | not run | |
| Install | `npm install` | not run | |
| DB connection + migrate | `npm run migrate` | not run | |
| Seed | `npm run seed` | blocked: script missing | |
| API | `npm run dev:api` | not run | |
| Web | `npm run dev:web` | not run | |
| Dev token | `npm run dev:token` | blocked: script missing | |
| Health | `curl http://localhost:4000/health` | not run | |
| Tests | `npm test` | not run | |
| Lint | `npm run lint` | not run | |

## Rules to keep

- Never commit `.env` or any secret. CI runs a secret scan (gitleaks).
- Never edit migrations `001` to `006`. New ones start at `007`, are additive, and have a
  `-- +down` section.
- One small PR per task, from your fork and your own branch.
