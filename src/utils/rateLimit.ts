export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterMs: number };

type WindowEntry = { count: number; resetAt: number };

/**
 * Small process-local fixed-window limiter for identity-bound public routes.
 * Keys must be derived from a verified identity, not client-supplied headers.
 */
export class InMemoryRateLimiter {
  private readonly windows = new Map<string, WindowEntry>();

  consume(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
    let entry = this.windows.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, entry);
    }

    if (entry.count >= limit) {
      return { allowed: false, retryAfterMs: Math.max(1, entry.resetAt - now) };
    }

    entry.count += 1;

    if (this.windows.size > 10_000) {
      for (const [storedKey, storedEntry] of this.windows) {
        if (storedEntry.resetAt <= now) this.windows.delete(storedKey);
      }
      while (this.windows.size > 10_000) {
        const oldestKey = this.windows.keys().next().value;
        if (oldestKey === undefined) break;
        this.windows.delete(oldestKey);
      }
    }

    return { allowed: true };
  }
}
