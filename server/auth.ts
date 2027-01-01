// Login for Nora. Sessions are kept in memory, so a restart logs everybody out.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const MAX_TRIES = 5;
const WAIT_MS = 60_000;
const SESSION_MS = 12 * 60 * 60 * 1000;

// HttpOnly: no script can read it. SameSite: other websites cannot use it.
const COOKIE = 'HttpOnly; SameSite=Strict; Path=/api';

export function sessionCookie(token: string): string {
  return `session=${token}; Max-Age=${SESSION_MS / 1000}; ${COOKIE}`;
}

export const clearedCookie = `session=; Max-Age=0; ${COOKIE}`;

function tokenIn(cookies = ''): string {
  return /(?:^|;\s*)session=([^;]+)/.exec(cookies)?.[1] ?? '';
}

const hash = (text: string) => createHash('sha256').update(text).digest();

export type LoginResult = { token: string } | { waitSeconds: number } | 'wrong';

export function createAuth(password: string, now: () => Date) {
  if (!password.trim()) throw new Error('The password must not be empty.');
  const expected = hash(password);
  const sessions = new Map<string, number>(); // token, and when it ends
  const failures = new Map<string, { wrong: number; lockedUntil: number }>(); // by address

  return {
    login(address: string, typed: unknown): LoginResult {
      const time = now().getTime();
      const failure = failures.get(address) ?? { wrong: 0, lockedUntil: 0 };
      const wait = () => ({ waitSeconds: Math.ceil((failure.lockedUntil - time) / 1000) });
      // While locked, even the right password is refused.
      if (failure.lockedUntil > time) return wait();

      if (typeof typed === 'string' && timingSafeEqual(hash(typed), expected)) {
        failures.delete(address);
        const token = randomBytes(32).toString('hex');
        sessions.set(token, time + SESSION_MS);
        return { token };
      }

      failure.wrong += 1;
      failures.set(address, failure);
      if (failure.wrong < MAX_TRIES) return 'wrong';
      failure.wrong = 0;
      failure.lockedUntil = time + WAIT_MS;
      return wait();
    },

    isLoggedIn(cookies?: string): boolean {
      return (sessions.get(tokenIn(cookies)) ?? 0) > now().getTime();
    },

    logout(cookies?: string): void {
      sessions.delete(tokenIn(cookies));
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;
