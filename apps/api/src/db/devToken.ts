import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { closePool, query } from "./pool";

/**
 * Local development only: login is not ported yet, so this makes a test learner
 * and prints a token. Paste it in the browser console:
 *   localStorage.setItem("ai-mentor.token", "<token>")
 */
async function main(): Promise<void> {
  const email = process.argv[2] ?? "dev-learner@example.com";
  const rows = await query<{ user_id: string }>(
    `INSERT INTO users (email, login_provider) VALUES ($1, 'email')
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING user_id`,
    [email],
  );
  const token = jwt.sign({ sub: rows[0].user_id, email, role: "learner" }, env.jwtSecret, { expiresIn: "7d" });
  console.log(token);
  await closePool();
}

main().catch((error) => {
  console.error("[dev-token] failed", error);
  process.exit(1);
});
