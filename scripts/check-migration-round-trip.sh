#!/usr/bin/env bash
# R10: every migration must undo cleanly. Up, dump, down all, check empty, up again, dump, diff.
# DESTRUCTIVE: it drops every table. Run it only on a throwaway database (CI, or a scratch container).
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL to a throwaway database}"
steps=$(ls db/migrations/*.sql | wc -l | tr -d ' ')
pg() { docker run --rm --network host postgres:16-alpine "$@"; }
dump() {
  pg pg_dump --schema-only --no-owner --no-privileges --exclude-table=schema_migrations "$DATABASE_URL" \
    | grep -v -E '^(--|SET |SELECT pg_catalog|\\restrict|\\unrestrict)' | sed '/^$/d'
}
work=$(mktemp -d)

echo "== 1/6 migrate up (all $steps files)"
npm run migrate --silent
echo "== 2/6 dump the schema"
dump > "$work/schema-up.sql"
echo "== 3/6 migrate down --steps=$steps"
npm run migrate --silent -- down --steps="$steps"
echo "== 4/6 only schema_migrations may be left in schema public"
left=$(pg psql "$DATABASE_URL" -Atc "SELECT string_agg(tablename, ', ') FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'")
if [ -n "$left" ]; then
  echo "FAIL: tables left after down: $left"
  exit 1
fi
echo "== 5/6 migrate up again"
npm run migrate --silent
echo "== 6/6 dump again and compare"
dump > "$work/schema-again.sql"
if ! diff -u "$work/schema-up.sql" "$work/schema-again.sql"; then
  echo "FAIL: the schema after down + up differs from the first up"
  exit 1
fi
echo "round trip OK"
