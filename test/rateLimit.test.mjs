import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryRateLimiter } from "../dist/utils/rateLimit.js";

test("allows requests up to the configured limit", () => {
  const limiter = new InMemoryRateLimiter();
  for (let i = 0; i < 8; i += 1) {
    assert.deepEqual(limiter.consume("user-1", 8, 60_000, 1_000), { allowed: true });
  }
  const blocked = limiter.consume("user-1", 8, 60_000, 1_000);
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) assert.equal(blocked.retryAfterMs, 60_000);
});

test("resets a user's window after it expires", () => {
  const limiter = new InMemoryRateLimiter();
  assert.deepEqual(limiter.consume("user-1", 1, 1_000, 1_000), { allowed: true });
  assert.equal(limiter.consume("user-1", 1, 1_000, 1_500).allowed, false);
  assert.deepEqual(limiter.consume("user-1", 1, 1_000, 2_000), { allowed: true });
});

test("keeps rate limits isolated between verified users", () => {
  const limiter = new InMemoryRateLimiter();
  assert.deepEqual(limiter.consume("user-1", 1, 60_000, 1_000), { allowed: true });
  assert.deepEqual(limiter.consume("user-2", 1, 60_000, 1_000), { allowed: true });
});
