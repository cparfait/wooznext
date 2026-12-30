interface Failures {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 15 * 60 * 1000;

// Only failures count, so a whole town hall behind one address can log in freely.
const MAX_PER_ACCOUNT_AND_IP = 8;
// Higher than the pair limit, so one machine cannot easily lock someone else out,
// but still low enough to stop guessing from many addresses.
const MAX_PER_ACCOUNT = 30;
const MAX_PER_IP = 50;

const failures = new Map<string, Failures>();

const interval = setInterval(() => {
  const now = Date.now();
  failures.forEach((entry, key) => {
    if (entry.resetAt <= now) failures.delete(key);
  });
}, 5 * 60 * 1000);
if (interval.unref) interval.unref();

function keysFor(email: string, ip: string): [string, number][] {
  const account = email.trim().toLowerCase();
  return [
    [`pair:${account}|${ip}`, MAX_PER_ACCOUNT_AND_IP],
    [`account:${account}`, MAX_PER_ACCOUNT],
    [`ip:${ip}`, MAX_PER_IP],
  ];
}

/** True when this account or this address has failed too often recently. */
export function isLoginBlocked(email: string, ip: string): boolean {
  const now = Date.now();
  return keysFor(email, ip).some(([key, max]) => {
    const entry = failures.get(key);
    return !!entry && entry.resetAt > now && entry.count >= max;
  });
}

export function recordLoginFailure(email: string, ip: string): void {
  const now = Date.now();
  for (const [key] of keysFor(email, ip)) {
    const entry = failures.get(key);
    if (!entry || entry.resetAt <= now) {
      failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count++;
    }
  }
}

/** Forgets the failures of this account from this address (not the wider counters). */
export function recordLoginSuccess(email: string, ip: string): void {
  failures.delete(keysFor(email, ip)[0][0]);
}
