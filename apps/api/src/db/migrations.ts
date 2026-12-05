import { createHash } from "node:crypto";

/** One migration file split into its forward and rollback SQL. */
export interface ParsedMigration {
  filename: string;
  up: string;
  down: string;
  /** sha256 of the up section: an applied migration must never change (SRS 7.6 rule 1). */
  checksum: string;
}

export type Steps = number | "all";

export interface PlanOptions {
  direction: "up" | "down";
  /** How many applied migrations to roll back. Default 1; "all" empties the database. */
  steps?: Steps;
}

const DOWN_MARKER = /^--\s*\+down\s*$/m;

function hasSql(text: string): boolean {
  return text
    .split("\n")
    .map((line) => line.replace(/--.*$/, "").trim())
    .some((line) => line.length > 0);
}

/** Split a migration on its `-- +down` line. Every migration must have a rollback (SRS 7.6 rule 2). */
export function parseMigration(filename: string, sql: string): ParsedMigration {
  const parts = sql.split(DOWN_MARKER);
  if (parts.length === 1) {
    throw new Error(`${filename} has no "-- +down" section: every migration needs a rollback`);
  }
  if (parts.length > 2) {
    throw new Error(`${filename} has more than one "-- +down" line`);
  }
  const [up, down] = parts;
  if (!hasSql(up)) throw new Error(`${filename} has an empty up section`);
  if (!hasSql(down)) throw new Error(`${filename} has an empty rollback`);
  return {
    filename,
    up,
    down,
    checksum: createHash("sha256").update(up.trim()).digest("hex"),
  };
}

function assertSteps(steps: Steps): void {
  if (steps === "all") return;
  if (!Number.isInteger(steps) || steps < 1) {
    throw new Error(`Steps must be a positive whole number or "all", got ${String(steps)}`);
  }
}

/**
 * Decide which files to run. Up runs only files not applied yet; down rolls back the
 * newest applied files, one by default, so a rollback never wipes the whole database
 * by accident.
 */
export function planMigrations(
  files: string[],
  applied: string[],
  { direction, steps = 1 }: PlanOptions,
): string[] {
  const onDisk = new Set(files);
  const missing = applied.filter((file) => !onDisk.has(file));
  if (missing.length > 0) {
    throw new Error(`Applied migration ${missing.join(", ")} is missing from db/migrations`);
  }

  const done = new Set(applied);
  const sortedApplied = [...applied].sort();

  if (direction === "up") {
    const pending = [...files].sort().filter((file) => !done.has(file));
    const newestApplied = sortedApplied.at(-1);
    const stale = newestApplied ? pending.filter((file) => file < newestApplied) : [];
    if (stale.length > 0) {
      throw new Error(
        `${stale.join(", ")} is older than the applied ${newestApplied}: rename it with the next number`,
      );
    }
    return pending;
  }

  assertSteps(steps);
  const newestFirst = sortedApplied.reverse();
  return steps === "all" ? newestFirst : newestFirst.slice(0, steps);
}
