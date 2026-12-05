import { appliedMigrations, baseline, migrate } from "./migrate";
import type { Steps } from "./migrations";
import { closePool, getPool } from "./pool";

const USAGE = `Usage: npm run migrate [-- <command>]
  up                 apply every pending migration (default)
  down [n|all]       roll back the newest n applied migrations (default 1)
  status             list applied migrations
  baseline <file>    record files up to <file> as applied, for a database made before migration history existed`;

function parseSteps(value: string | undefined): Steps {
  if (value === undefined) return 1;
  if (value === "all") return "all";
  const steps = Number(value);
  if (!Number.isInteger(steps) || steps < 1) throw new Error(`Invalid step count "${value}"\n${USAGE}`);
  return steps;
}

async function main(args: string[]): Promise<void> {
  const [command = "up", arg] = args;
  const pool = getPool();
  const log = (line: string) => console.log(line);

  switch (command) {
    case "up": {
      const ran = await migrate(pool, { direction: "up", log });
      console.log(ran.length ? `[migrate] applied ${ran.length}` : "[migrate] already up to date");
      return;
    }
    case "down": {
      const ran = await migrate(pool, { direction: "down", steps: parseSteps(arg), log });
      console.log(`[migrate] rolled back ${ran.length}`);
      return;
    }
    case "status": {
      const applied = await appliedMigrations(pool);
      console.log(applied.length ? applied.join("\n") : "[migrate] nothing applied yet");
      return;
    }
    case "baseline": {
      if (!arg) throw new Error(`baseline needs the last file already in the database\n${USAGE}`);
      const recorded = await baseline(pool, arg);
      console.log(`[migrate] recorded ${recorded.length} as applied: ${recorded.join(", ")}`);
      return;
    }
    default:
      throw new Error(`Unknown command "${command}"\n${USAGE}`);
  }
}

main(process.argv.slice(2))
  .catch((error: unknown) => {
    console.error(`[migrate] failed: ${(error as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => closePool());
