// Limite de tentativas de login em memória (por e-mail e por IP).
// Suficiente para uma instância; com várias, mover para Redis.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

type Entry = { count: number; resetAt: number };
const g = globalThis as unknown as { loginFails?: Map<string, Entry> };
const fails = (g.loginFails ??= new Map());

export function isBlocked(keys: string[]): number | null {
  const now = Date.now();
  for (const k of keys) {
    const e = fails.get(k);
    if (e && e.resetAt > now && e.count >= MAX_FAILS) return Math.ceil((e.resetAt - now) / 60000);
  }
  return null;
}

export function registerFail(keys: string[]) {
  const now = Date.now();
  for (const k of keys) {
    const e = fails.get(k);
    if (!e || e.resetAt <= now) fails.set(k, { count: 1, resetAt: now + WINDOW_MS });
    else e.count++;
  }
}

export function clearFails(keys: string[]) {
  for (const k of keys) fails.delete(k);
}
