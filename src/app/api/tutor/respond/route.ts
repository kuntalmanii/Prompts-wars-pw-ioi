import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  buildRequestFingerprint,
  executeWithIdempotencyGuard,
  parseIdempotencyKeyHeader,
} from '@/server/idempotency';
import { logServerEvent } from '@/server/logger';
import {
  checkSlidingWindowRateLimit,
  extractClientIp,
} from '@/server/rateLimit';
import { SessionTokenError, signState, verifyState } from '@/server/sessionToken';
import { processLearnerTurn, RunCompletedError } from '@/server/stateMachine';
import type { ApiErrorResponse, TutorRespondResponse } from '@/shared/types';

const MAX_RESPOND_BODY_CHARS = 70_000;

const TutorRespondBodySchema = z
  .object({
    token: z
      .string()
      .min(1, 'Session token is required.')
      .max(65_536, 'Session token exceeds maximum length.'),
    message: z
      .string()
      .max(2000, 'Message exceeds the 2000-character limit.')
      .optional()
      .default(''),
    action: z.enum(['submit', 'show_solution']).optional().default('submit'),
    language: z
      .enum(['en', 'hi', 'hinglish', 'ml', 'ta'])
      .optional()
      .default('en'),
  })
  .strict();

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const clientIp = extractClientIp(request);
    const rate = checkSlidingWindowRateLimit(clientIp);
    if (!rate.allowed) {
      const errorBody: ApiErrorResponse = {
        error: 'Rate limit exceeded. Please wait briefly before submitting again.',
        code: 'RATE_LIMITED',
      };
      return NextResponse.json(errorBody, {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      });
    }

    const idempotencyHeader = parseIdempotencyKeyHeader(
      request.headers.get('idempotency-key'),
    );
    if (!idempotencyHeader.ok) {
      const errorBody: ApiErrorResponse = {
        error: idempotencyHeader.error,
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 400 });
    }

    const contentLength = request.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_RESPOND_BODY_CHARS) {
      const errorBody: ApiErrorResponse = {
        error: 'Request payload exceeds maximum allowed size.',
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 413 });
    }

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_RESPOND_BODY_CHARS) {
      const errorBody: ApiErrorResponse = {
        error: 'Request payload exceeds maximum allowed size.',
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 413 });
    }

    let rawBody: unknown;
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      const errorBody: ApiErrorResponse = {
        error: 'Malformed JSON in request body.',
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 400 });
    }

    const parsed = TutorRespondBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      const errorBody: ApiErrorResponse = {
        error: 'Invalid request payload.',
        code: 'INVALID_REQUEST',
        details: parsed.error.issues.map((i) => i.message).join('; '),
      };
      return NextResponse.json(errorBody, { status: 400 });
    }

    const state = verifyState(parsed.data.token);
    const requestFingerprint = buildRequestFingerprint({
      message: parsed.data.message,
      action: parsed.data.action,
      language: parsed.data.language,
    });

    const outcome = await executeWithIdempotencyGuard({
      token: parsed.data.token,
      idempotencyKey: idempotencyHeader.key,
      requestFingerprint,
      execute: async () => {
        try {
          const result = await processLearnerTurn(state, {
            message: parsed.data.message,
            action: parsed.data.action,
            language: parsed.data.language,
          });

          const nextToken = signState(result.state);
          const responseBody: TutorRespondResponse = {
            ...result,
            token: nextToken,
          };

          return {
            status: 200,
            body: responseBody,
            persistInCache: true,
          };
        } catch (err) {
          if (err instanceof RunCompletedError) {
            const errorBody: ApiErrorResponse = {
              error: err.message,
              code: 'RUN_ALREADY_COMPLETED',
            };
            return {
              status: 409,
              body: errorBody,
              persistInCache: false,
            };
          }
          throw err;
        }
      },
    });

    if (outcome.kind === 'conflict') {
      const errorBody: ApiErrorResponse = {
        error: outcome.error,
        code: outcome.code,
      };
      return NextResponse.json(errorBody, { status: 409 });
    }

    return NextResponse.json(outcome.body, {
      status: outcome.status,
      headers: outcome.replayed ? { 'X-Idempotent-Replay': 'true' } : undefined,
    });
  } catch (err) {
    if (err instanceof SessionTokenError) {
      const errorBody: ApiErrorResponse = {
        error: err.message,
        code: 'INVALID_SESSION',
      };
      return NextResponse.json(errorBody, { status: 401 });
    }

    logServerEvent('error', 'tutor_respond_unexpected_error', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });

    const errorBody: ApiErrorResponse = {
      error: 'Unable to process learner response.',
      code: 'INTERNAL_ERROR',
    };
    return NextResponse.json(errorBody, { status: 500 });
  }
}
