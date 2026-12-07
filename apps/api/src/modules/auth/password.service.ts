import bcrypt from "bcryptjs";
import { env } from "../../config/env";
import type { PasswordHasher } from "./auth.types";

let dummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash("dummy-timing-guard-password", env.bcryptRounds);
  }
  return dummyHashPromise;
}

export function createPasswordHasher(rounds: number = env.bcryptRounds): PasswordHasher {
  return {
    async hash(password: string): Promise<string> {
      return bcrypt.hash(password, rounds);
    },
    async verify(password: string, passwordHash: string | null): Promise<boolean> {
      if (!passwordHash) {
        const dummy = await getDummyHash();
        await bcrypt.compare(password, dummy);
        return false;
      }
      return bcrypt.compare(password, passwordHash);
    },
  };
}

export const defaultPasswordHasher = createPasswordHasher();
