import type { RateLimitResult, RateLimitService } from "../core";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Really dumb (hopefully temporary) solution to prevent a long-running memory leak
// but shit could get critical without it
setInterval(() => store.clear(), 24 * 60 * 60 * 1000);

function getNextEntry(payload: {
  existingEntry?: RateLimitEntry;
  now: number;
  windowMs: number;
}): RateLimitEntry {
  const { existingEntry, now, windowMs } = payload;

  if (!existingEntry || existingEntry.resetAt <= now) {
    return {
      count: 0,
      resetAt: now + windowMs,
    };
  }

  return existingEntry;
}

function buildResult(payload: {
  allowed: boolean;
  count: number;
  limit: number;
  resetAt: number;
  now: number;
}): RateLimitResult {
  const { allowed, count, limit, resetAt, now } = payload;

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt,
    retryAfterSeconds: Math.max(0, Math.ceil((resetAt - now) / 1000)),
  };
}

export const rateLimitService: RateLimitService = {
  async consume(payload) {
    const { key, limit, windowMs } = payload;
    const now = Date.now();
    const currentEntry = getNextEntry({
      existingEntry: store.get(key),
      now,
      windowMs,
    });

    currentEntry.count += 1;
    store.set(key, currentEntry);

    const allowed = currentEntry.count <= limit;

    return buildResult({
      allowed,
      count: currentEntry.count,
      limit,
      resetAt: currentEntry.resetAt,
      now,
    });
  },
};
