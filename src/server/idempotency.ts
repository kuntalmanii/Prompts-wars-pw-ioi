import crypto from 'node:crypto';
import type { ApiErrorResponse, TutorRespondResponse } from '@/shared/types';

const IDEMPOTENCY_TTL_MS = 15 * 60 * 1_000;
const MAX_STORED_ENTRIES = 1_000;
const VALID_IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,128}$/;

interface CachedExecutionResult {
  status: number;
  body: TutorRespondResponse | ApiErrorResponse;
  persistInCache: boolean;
}

interface CompletedEntry {
  idempotencyKey: string | null;
  requestFingerprint: string;
  status: number;
  body: TutorRespondResponse | ApiErrorResponse;
  expiresAt: number;
}

interface InFlightEntry {
  idempotencyKey: string | null;
  requestFingerprint: string;
  promise: Promise<CachedExecutionResult>;
}

interface KeyBinding {
  tokenDigest: string;
  expiresAt: number;
}

const completedByTokenDigest = new Map<string, CompletedEntry>();
const inFlightByTokenDigest = new Map<string, InFlightEntry>();
const keyBindings = new Map<string, KeyBinding>();

export type IdempotencyOutcome =
  | {
      kind: 'executed';
      status: number;
      body: TutorRespondResponse | ApiErrorResponse;
      replayed: boolean;
    }
  | {
      kind: 'conflict';
      code: 'TOKEN_REPLAY' | 'IDEMPOTENCY_CONFLICT';
      error: string;
    };

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function pruneExpired(nowMs: number): void {
  for (const [key, entry] of completedByTokenDigest.entries()) {
    if (entry.expiresAt <= nowMs) {
      completedByTokenDigest.delete(key);
    }
  }
  for (const [key, binding] of keyBindings.entries()) {
    if (binding.expiresAt <= nowMs) {
      keyBindings.delete(key);
    }
  }
}

function setBounded<T>(map: Map<string, T>, key: string, value: T): void {
  map.delete(key);
  while (map.size >= MAX_STORED_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
  map.set(key, value);
}

/**
 * Parses and validates an optional HTTP `Idempotency-Key` header.
 */
export function parseIdempotencyKeyHeader(
  headerValue: string | null,
): { ok: true; key: string | null } | { ok: false; error: string } {
  if (headerValue === null) {
    return { ok: true, key: null };
  }
  const trimmed = headerValue.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: 'Idempotency-Key header cannot be empty when provided.',
    };
  }
  if (!VALID_IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
    return {
      ok: false,
      error:
        'Idempotency-Key must be 8-128 URL-safe characters ([A-Za-z0-9_-]).',
    };
  }
  return { ok: true, key: trimmed };
}

export function buildRequestFingerprint(payload: {
  message: string;
  action: string;
  language: string;
}): string {
  return sha256Hex(JSON.stringify(payload));
}

/**
 * Enforces single-use turn-token replay protection plus optional Idempotency-Key
 * deduplication and concurrent in-flight coalescing.
 * Memory stays strictly bounded via TTL sweep and LRU eviction.
 */
export async function executeWithIdempotencyGuard(params: {
  token: string;
  idempotencyKey: string | null;
  requestFingerprint: string;
  nowMs?: number;
  execute: () => Promise<CachedExecutionResult>;
}): Promise<IdempotencyOutcome> {
  const now = params.nowMs ?? Date.now();
  if (completedByTokenDigest.size > 250 || keyBindings.size > 250) {
    pruneExpired(now);
  }

  const tokenDigest = sha256Hex(params.token);
  const { idempotencyKey, requestFingerprint } = params;

  if (idempotencyKey) {
    const bound = keyBindings.get(idempotencyKey);
    if (bound && bound.expiresAt > now && bound.tokenDigest !== tokenDigest) {
      return {
        kind: 'conflict',
        code: 'IDEMPOTENCY_CONFLICT',
        error:
          'Idempotency-Key was already used for a different session turn.',
      };
    }
  }

  const completed = completedByTokenDigest.get(tokenDigest);
  if (completed && completed.expiresAt > now) {
    if (idempotencyKey && completed.idempotencyKey === idempotencyKey) {
      if (completed.requestFingerprint !== requestFingerprint) {
        return {
          kind: 'conflict',
          code: 'IDEMPOTENCY_CONFLICT',
          error:
            'Idempotency-Key was already used with a different request payload.',
        };
      }
      // Refresh LRU recency and return identical cached result without re-running LLM
      setBounded(completedByTokenDigest, tokenDigest, completed);
      return {
        kind: 'executed',
        status: completed.status,
        body: completed.body,
        replayed: true,
      };
    }

    return {
      kind: 'conflict',
      code: 'TOKEN_REPLAY',
      error:
        'This session turn token has already been used. Submit using the latest session token.',
    };
  }
  if (completed) {
    completedByTokenDigest.delete(tokenDigest);
  }

  const inFlight = inFlightByTokenDigest.get(tokenDigest);
  if (inFlight) {
    if (idempotencyKey && inFlight.idempotencyKey === idempotencyKey) {
      if (inFlight.requestFingerprint !== requestFingerprint) {
        return {
          kind: 'conflict',
          code: 'IDEMPOTENCY_CONFLICT',
          error:
            'Idempotency-Key is already in flight with a different request payload.',
        };
      }
      const coalesced = await inFlight.promise;
      return {
        kind: 'executed',
        status: coalesced.status,
        body: coalesced.body,
        replayed: true,
      };
    }

    return {
      kind: 'conflict',
      code: 'TOKEN_REPLAY',
      error:
        'A turn request for this session token is already in progress.',
    };
  }

  // Acquire synchronous lock before awaiting execution to block concurrent replays
  const executionPromise = params.execute();
  inFlightByTokenDigest.set(tokenDigest, {
    idempotencyKey,
    requestFingerprint,
    promise: executionPromise,
  });

  if (idempotencyKey) {
    setBounded(keyBindings, idempotencyKey, {
      tokenDigest,
      expiresAt: now + IDEMPOTENCY_TTL_MS,
    });
  }

  try {
    const result = await executionPromise;
    if (result.persistInCache) {
      const expiresAt = Date.now() + IDEMPOTENCY_TTL_MS;
      setBounded(completedByTokenDigest, tokenDigest, {
        idempotencyKey,
        requestFingerprint,
        status: result.status,
        body: result.body,
        expiresAt,
      });
    } else if (idempotencyKey) {
      keyBindings.delete(idempotencyKey);
    }

    return {
      kind: 'executed',
      status: result.status,
      body: result.body,
      replayed: false,
    };
  } catch (err) {
    if (idempotencyKey) {
      keyBindings.delete(idempotencyKey);
    }
    throw err;
  } finally {
    inFlightByTokenDigest.delete(tokenDigest);
  }
}

export function resetIdempotencyStoreForTests(): void {
  completedByTokenDigest.clear();
  inFlightByTokenDigest.clear();
  keyBindings.clear();
}
