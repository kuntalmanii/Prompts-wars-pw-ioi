export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 40;
const MAX_TRACKED_IPS = 1_000;
const SWEEP_INTERVAL_MS = 30_000;

const requestLogByIp = new Map<string, number[]>();
let lastSweepAtMs = 0;

function sliceFreshTimestamps(
  timestamps: number[],
  windowStart: number,
): number[] {
  if (timestamps.length === 0) return timestamps;
  // Fast path: timestamps are pushed in non-decreasing order; if oldest is still inside window, reuse array
  if (timestamps[0]! > windowStart) return timestamps;
  let firstValid = 1;
  while (firstValid < timestamps.length && timestamps[firstValid]! <= windowStart) {
    firstValid += 1;
  }
  return firstValid >= timestamps.length ? [] : timestamps.slice(firstValid);
}

function pruneExpiredEntries(windowStart: number): void {
  for (const [entryKey, timestamps] of requestLogByIp.entries()) {
    const fresh = sliceFreshTimestamps(timestamps, windowStart);
    if (fresh.length === 0) {
      requestLogByIp.delete(entryKey);
    } else if (fresh !== timestamps) {
      requestLogByIp.set(entryKey, fresh);
    }
  }
}

const VALID_IP_REGEX = /^[a-fA-F0-9:.]{2,64}$/;

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first && VALID_IP_REGEX.test(first)) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp && VALID_IP_REGEX.test(realIp)) return realIp;
  return 'local-client';
}

/**
 * Lightweight per-IP sliding-window rate limiter.
 * Evicts expired IP entries on sweep and enforces a hard map cap so memory stays bounded.
 */
export function checkSlidingWindowRateLimit(
  key: string,
  options?: {
    maxRequests?: number;
    windowMs?: number;
    nowMs?: number;
  },
): RateLimitResult {
  const maxRequests = options?.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const windowMs = options?.windowMs ?? DEFAULT_WINDOW_MS;
  const now = options?.nowMs ?? Date.now();
  const windowStart = now - windowMs;

  if (now - lastSweepAtMs >= SWEEP_INTERVAL_MS || requestLogByIp.size > 250) {
    pruneExpiredEntries(windowStart);
    lastSweepAtMs = now;
  }

  const existing = requestLogByIp.get(key) ?? [];
  const activeTimestamps = sliceFreshTimestamps(existing, windowStart);

  if (activeTimestamps.length >= maxRequests) {
    const oldestInWindow = activeTimestamps[0] ?? now;
    const retryAfterMs = Math.max(1_000, oldestInWindow + windowMs - now);
    requestLogByIp.set(key, activeTimestamps);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
    };
  }

  // Delete and re-insert to preserve insertion-order recency for bounded LRU eviction
  requestLogByIp.delete(key);
  if (requestLogByIp.size >= MAX_TRACKED_IPS) {
    pruneExpiredEntries(windowStart);
    while (requestLogByIp.size >= MAX_TRACKED_IPS) {
      const oldestKey = requestLogByIp.keys().next().value;
      if (oldestKey === undefined) break;
      requestLogByIp.delete(oldestKey);
    }
  }

  activeTimestamps.push(now);
  requestLogByIp.set(key, activeTimestamps);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - activeTimestamps.length),
    retryAfterSeconds: 0,
  };
}

export function getRateLimiterSizeForTests(): number {
  return requestLogByIp.size;
}

export function resetRateLimiterForTests(): void {
  requestLogByIp.clear();
  lastSweepAtMs = 0;
}
