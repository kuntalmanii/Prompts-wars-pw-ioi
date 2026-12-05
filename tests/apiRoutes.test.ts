import { afterEach, describe, expect, it } from 'vitest';
import { GET as healthGET } from '@/app/api/health/route';
import { POST as startPOST } from '@/app/api/session/start/route';
import { POST as respondPOST } from '@/app/api/tutor/respond/route';
import {
  buildRequestFingerprint,
  executeWithIdempotencyGuard,
  resetIdempotencyStoreForTests,
} from '@/server/idempotency';
import {
  checkSlidingWindowRateLimit,
  extractClientIp,
  getRateLimiterSizeForTests,
  resetRateLimiterForTests,
} from '@/server/rateLimit';
import {
  evaluateWithGeminiDetailed,
  extractJsonText,
  getCandidateModels,
} from '@/server/geminiTutor';
import { validatePracticeProblem } from '@/server/referenceSolution';
import { createInitialRunState } from '@/server/stateMachine';

describe('Next.js API Route Handlers & Production Hardening', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFallbackModel = process.env.GEMINI_FALLBACK_MODEL;
  const originalSecret = process.env.SESSION_SECRET;

  afterEach(() => {
    resetRateLimiterForTests();
    resetIdempotencyStoreForTests();
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
    if (originalModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = originalModel;
    }
    if (originalFallbackModel === undefined) {
      delete process.env.GEMINI_FALLBACK_MODEL;
    } else {
      process.env.GEMINI_FALLBACK_MODEL = originalFallbackModel;
    }
    if (originalSecret === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = originalSecret;
    }
  });

  it('GET /api/health reports aiConfigured without ever exposing the key', async () => {
    delete process.env.GEMINI_API_KEY;
    const resUnconfigured = await healthGET();
    expect(resUnconfigured.status).toBe(200);
    expect(await resUnconfigured.json()).toEqual({
      status: 'ok',
      aiConfigured: false,
    });

    process.env.GEMINI_API_KEY = 'super-secret-gemini-key-value';
    const resConfigured = await healthGET();
    const body = await resConfigured.json();
    expect(body).toEqual({
      status: 'ok',
      aiConfigured: true,
    });
    expect(JSON.stringify(body)).not.toContain('super-secret-gemini-key-value');
  });

  it('POST /api/session/start and POST /api/tutor/respond return telemetry and support multilingual mode', async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.SESSION_SECRET = 'integration-test-secret';

    const startRes = await startPOST(
      new Request('http://localhost/api/session/start', { method: 'POST' }),
    );
    expect(startRes.status).toBe(200);
    const startData = await startRes.json();
    expect(startData.state.turnCount).toBe(0);
    expect(startData.state.status).toBe('active');
    expect(typeof startData.token).toBe('string');

    // Tampered token rejected with 401
    const tamperedRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: `${startData.token}broken`,
          message: 'hello',
        }),
      }),
    );
    expect(tamperedRes.status).toBe(401);

    // Valid Turn 1 partial response in Hinglish triggers fallback + telemetry
    const turn1Res = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: startData.token,
          message: 'low=0 and high=8, first mid is 4 with value 23 so low becomes 5',
          language: 'hinglish',
        }),
      }),
    );
    expect(turn1Res.status).toBe(200);
    const turn1Data = await turn1Res.json();
    expect(turn1Data.fallbackUsed).toBe(true);
    expect(turn1Data.state.turnCount).toBe(1);
    expect(turn1Data.state.hintCount).toBe(1);
    expect(turn1Data.latestResponse.action).toBe('hint_1');
    expect(turn1Data.telemetry).toMatchObject({
      modelUsed: 'rule-based-fallback',
      schemaValidated: true,
      hmacVerified: true,
      injectionShield: 'passed',
      leakGuard: 'passed',
      fallbackUsed: true,
      turnCount: 1,
      hintCount: 1,
      clarificationUsed: false,
    });
    expect(turn1Data.telemetry.allowedActionsNext).toContain('hint_2');

    // Valid Turn 2 completion across cumulative messages in Hindi keeps English UnderstandingLabel
    const turn2Res = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: turn1Data.token,
          message:
            'Next mid = 6 with value 38 > 31 so high = 5. Then mid = 5 with value 31. Found at index 5 with 3 middle elements inspected.',
          language: 'hi',
        }),
      }),
    );
    expect(turn2Res.status).toBe(200);
    const turn2Data = await turn2Res.json();
    expect(turn2Data.state.status).toBe('completed');
    expect(turn2Data.latestResponse.action).toBe('complete_correct');
    expect(turn2Data.state.summary?.understandingLabel).toBe('Developing');
    expect(turn2Data.telemetry.allowedActionsNext).toEqual([]);

    // Turn 3 after completion rejected with 409
    const turn3Res = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: turn2Data.token,
          message: 'another try',
        }),
      }),
    );
    expect(turn3Res.status).toBe(409);

    // Verify Malayalam ('ml') and Tamil ('ta') language options pass validation and localize tutor replies while preserving English labels
    const mlStart = await startPOST(
      new Request('http://localhost/api/session/start', { method: 'POST' }),
    );
    const mlStartData = await mlStart.json();
    const mlTurn1Res = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: mlStartData.token,
          message: 'low = 0, high = 8, first mid is 4 with value 23 so low becomes 5',
          language: 'ml',
        }),
      }),
    );
    expect(mlTurn1Res.status).toBe(200);
    const mlTurn1Data = await mlTurn1Res.json();
    expect(mlTurn1Data.latestResponse.action).toBe('hint_1');
    expect(mlTurn1Data.latestResponse.tutorReply).toMatch(/[\u0D00-\u0D7F]/);

    const taTurn2Res = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token: mlTurn1Data.token,
          message:
            'Next mid = 6 with value 38 > 31 so high = 5. Then mid = 5 with value 31. Found at index 5 with 3 middle elements inspected.',
          language: 'ta',
        }),
      }),
    );
    expect(taTurn2Res.status).toBe(200);
    const taTurn2Data = await taTurn2Res.json();
    expect(taTurn2Data.state.status).toBe('completed');
    expect(taTurn2Data.latestResponse.tutorReply).toMatch(/[\u0B80-\u0BFF]/);
    expect(taTurn2Data.state.summary?.understandingLabel).toBe('Developing');
  });

  it('rejects messages exceeding 2000 characters and enforces sliding-window rate limiting (429)', async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.SESSION_SECRET = 'rate-limit-test-secret';

    const startRes = await startPOST(
      new Request('http://localhost/api/session/start', { method: 'POST' }),
    );
    const { token } = await startRes.json();

    const tooLongRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.10',
        },
        body: JSON.stringify({
          token,
          message: 'x'.repeat(2001),
        }),
      }),
    );
    expect(tooLongRes.status).toBe(400);

    // Exhaust 40 req/min sliding window on a dedicated IP
    const ip = '198.51.100.77';
    for (let i = 0; i < 39; i++) {
      const check = checkSlidingWindowRateLimit(ip, { nowMs: 1_000_000 + i * 10 });
      expect(check.allowed).toBe(true);
    }
    const lastAllowed = checkSlidingWindowRateLimit(ip, { nowMs: 1_000_500 });
    expect(lastAllowed.allowed).toBe(true);
    const blocked = checkSlidingWindowRateLimit(ip, { nowMs: 1_000_600 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Also verify route returns 429 when rate limit is saturated for a caller IP
    const routeIp = '198.51.100.88';
    for (let i = 0; i < 40; i++) {
      checkSlidingWindowRateLimit(routeIp);
    }
    const rateLimitedRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': routeIp,
        },
        body: JSON.stringify({ token, message: 'test' }),
      }),
    );
    expect(rateLimitedRes.status).toBe(429);
    const rateLimitedBody = await rateLimitedRes.json();
    expect(rateLimitedBody.code).toBe('RATE_LIMITED');
  });

  it('orders primary and fallback Gemini models cleanly for cascade', () => {
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
    expect(getCandidateModels()).toEqual([
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite',
    ]);

    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
    expect(getCandidateModels()).toEqual(['gemini-3.5-flash-lite']);

    delete process.env.GEMINI_FALLBACK_MODEL;
    expect(getCandidateModels()).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
    ]);
  });

  it('extracts JSON from markdown fences and cascades to fallback model on primary timeout/error', async () => {
    const fenced = 'Here is the JSON:\n```json\n{"classification":"partial","detectedMisconception":null,"missingCheckpoints":[],"suggestedAction":"hint_1","tutorReply":"Check bounds","summaryRationale":null,"nextStepRecommendation":null}\n```';
    expect(extractJsonText(fenced).startsWith('{')).toBe(true);

    process.env.GEMINI_API_KEY = 'unit-test-dummy-key';
    process.env.GEMINI_MODEL = 'primary-test-model';
    process.env.GEMINI_FALLBACK_MODEL = 'fallback-test-model';

    const attemptedModels: string[] = [];
    const result = await evaluateWithGeminiDetailed(
      createInitialRunState(),
      'low=0 high=8',
      'en',
      {
        totalBudgetMs: 2_000,
        generateContent: async ({ model, signal }) => {
          attemptedModels.push(model);
          if (model === 'primary-test-model') {
            await new Promise((_resolve, reject) => {
              signal.addEventListener('abort', () => reject(new Error('Aborted timeout')));
            });
          }
          return fenced;
        },
      },
    );

    expect(attemptedModels).toEqual(['primary-test-model', 'fallback-test-model']);
    expect(result.modelUsed).toBe('fallback-test-model');
    expect(result.output.suggestedAction).toBe('hint_1');
  });

  it('evicts expired IP entries so the in-memory rate limiter stays bounded', () => {
    resetRateLimiterForTests();
    for (let i = 0; i < 260; i++) {
      checkSlidingWindowRateLimit(`203.0.113.${i}`, { nowMs: 1_000 });
    }
    expect(getRateLimiterSizeForTests()).toBe(260);

    // Trigger periodic sweep after 60s window expires
    checkSlidingWindowRateLimit('198.51.100.1', { nowMs: 120_000 });
    expect(getRateLimiterSizeForTests()).toBe(1);
  });

  it('rejects oversized request bodies (413), unsafe integers, and forged IP headers', async () => {
    const startTooLarge = await startPOST(
      new Request('http://localhost/api/session/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: ' '.repeat(9_000),
      }),
    );
    expect(startTooLarge.status).toBe(413);

    const respondTooLarge = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: ' '.repeat(75_000),
      }),
    );
    expect(respondTooLarge.status).toBe(413);

    expect(
      validatePracticeProblem([1, Number.MAX_SAFE_INTEGER + 1], 1).valid,
    ).toBe(false);
    expect(validatePracticeProblem([1, 5], 1e20).valid).toBe(false);

    const reqWithForgedIp = new Request('http://localhost/api/tutor/respond', {
      headers: { 'x-forwarded-for': 'not-an-ip-injection!<script>' },
    });
    expect(extractClientIp(reqWithForgedIp)).toBe('local-client');
  });

  it('enforces Idempotency-Key deduplication, concurrent coalescing, payload conflict detection, and single-use token replay rejection', async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.SESSION_SECRET = 'idempotency-guard-test-secret';

    const startRes = await startPOST(
      new Request('http://localhost/api/session/start', { method: 'POST' }),
    );
    const { token } = await startRes.json();

    // 1. Rejects malformed Idempotency-Key header cleanly (400)
    const badHeaderRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': 'short',
        },
        body: JSON.stringify({ token, message: 'low=0 high=8' }),
      }),
    );
    expect(badHeaderRes.status).toBe(400);

    // 2. Retrying same token + same Idempotency-Key + same payload returns cached response with X-Idempotent-Replay
    const key1 = 'idem-turn-1-valid-key-0001';
    const reqPayload = JSON.stringify({
      token,
      message: 'low = 0, high = 8, mid = 4 with value 23 so low = 5',
    });

    const firstRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': key1,
        },
        body: reqPayload,
      }),
    );
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get('X-Idempotent-Replay')).toBeNull();
    const firstBody = await firstRes.json();

    const retryRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': key1,
        },
        body: reqPayload,
      }),
    );
    expect(retryRes.status).toBe(200);
    expect(retryRes.headers.get('X-Idempotent-Replay')).toBe('true');
    expect(await retryRes.json()).toEqual(firstBody);

    // 3. Reusing the same Idempotency-Key with modified payload returns 409 IDEMPOTENCY_CONFLICT
    const conflictPayloadRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': key1,
        },
        body: JSON.stringify({
          token,
          message: 'different attempt message',
        }),
      }),
    );
    expect(conflictPayloadRes.status).toBe(409);
    expect((await conflictPayloadRes.json()).code).toBe('IDEMPOTENCY_CONFLICT');

    // 4. Replaying an already-consumed token without matching Idempotency-Key is blocked with 409 TOKEN_REPLAY
    const replayRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': 'different-key-same-token-0002',
        },
        body: reqPayload,
      }),
    );
    expect(replayRes.status).toBe(409);
    expect((await replayRes.json()).code).toBe('TOKEN_REPLAY');

    // 5. Reusing key1 across the next token returns 409 IDEMPOTENCY_CONFLICT
    const crossTokenRes = await respondPOST(
      new Request('http://localhost/api/tutor/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': key1,
        },
        body: JSON.stringify({
          token: firstBody.token,
          message: 'Next step',
        }),
      }),
    );
    expect(crossTokenRes.status).toBe(409);
    expect((await crossTokenRes.json()).code).toBe('IDEMPOTENCY_CONFLICT');

    // 6. Concurrent identical in-flight requests coalesce onto one execution, while differing concurrent keys reject
    let execCount = 0;
    const fp = buildRequestFingerprint({
      message: 'test concurrent',
      action: 'submit',
      language: 'en',
    });
    const concurrentToken = 'concurrent.token.sig';
    const concurrentKey = 'concurrent-key-12345678';
    const [c1, c2, c3] = await Promise.all([
      executeWithIdempotencyGuard({
        token: concurrentToken,
        idempotencyKey: concurrentKey,
        requestFingerprint: fp,
        execute: async () => {
          execCount += 1;
          await new Promise((r) => setTimeout(r, 25));
          return {
            status: 200,
            body: firstBody,
            persistInCache: true,
          };
        },
      }),
      executeWithIdempotencyGuard({
        token: concurrentToken,
        idempotencyKey: concurrentKey,
        requestFingerprint: fp,
        execute: async () => {
          execCount += 1;
          return { status: 200, body: firstBody, persistInCache: true };
        },
      }),
      executeWithIdempotencyGuard({
        token: concurrentToken,
        idempotencyKey: 'conflicting-key-12345678',
        requestFingerprint: fp,
        execute: async () => {
          execCount += 1;
          return { status: 200, body: firstBody, persistInCache: true };
        },
      }),
    ]);
    expect(execCount).toBe(1);
    expect(c1.kind).toBe('executed');
    expect(c2).toMatchObject({ kind: 'executed', replayed: true });
    expect(c3).toMatchObject({ kind: 'conflict', code: 'TOKEN_REPLAY' });
  });
});
