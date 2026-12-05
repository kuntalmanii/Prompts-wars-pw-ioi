import { NextResponse } from 'next/server';
import { z } from 'zod';
import { logServerEvent } from '@/server/logger';
import {
  checkSlidingWindowRateLimit,
  extractClientIp,
} from '@/server/rateLimit';
import { validatePracticeProblem } from '@/server/referenceSolution';
import { signState } from '@/server/sessionToken';
import {
  createInitialRunState,
  InvalidConceptError,
} from '@/server/stateMachine';
import {
  BUILT_IN_PROBLEMS,
  OFFICIAL_PROBLEM,
} from '@/shared/conceptCard';
import type {
  ApiErrorResponse,
  PracticeProblem,
  StartSessionResponse,
} from '@/shared/types';

const StartSessionBodySchema = z
  .object({
    conceptId: z.string().min(1).max(64).optional(),
    problem: z
      .object({
        id: z.string().min(1).max(64).optional(),
        title: z.string().max(80).optional(),
        array: z.array(z.number().int().finite()).min(1).max(15),
        target: z.number().int().finite(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .optional();

function resolveActiveProblem(input?: {
  id?: string;
  title?: string;
  array: number[];
  target: number;
}): { ok: true; problem: PracticeProblem } | { ok: false; error: string } {
  if (!input) {
    return {
      ok: true,
      problem: {
        ...OFFICIAL_PROBLEM,
        array: [...OFFICIAL_PROBLEM.array],
      },
    };
  }

  const validation = validatePracticeProblem(input.array, input.target);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const matchedBuiltIn = BUILT_IN_PROBLEMS.find(
    (p) =>
      p.id === input.id &&
      p.target === validation.target &&
      p.array.length === validation.array.length &&
      p.array.every((val, idx) => val === validation.array[idx]),
  );

  if (matchedBuiltIn) {
    return {
      ok: true,
      problem: {
        ...matchedBuiltIn,
        array: [...matchedBuiltIn.array],
      },
    };
  }

  const cleanTitle = (
    input.title?.trim() || `Custom: Target ${validation.target}`
  ).slice(0, 80);

  return {
    ok: true,
    problem: {
      id: input.id?.trim() || `custom-${Date.now()}`,
      title: cleanTitle,
      array: validation.array,
      target: validation.target,
      isOfficial: false,
      badge: 'Custom',
    },
  };
}

const MAX_START_BODY_CHARS = 8_192;

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const clientIp = extractClientIp(request);
    const rate = checkSlidingWindowRateLimit(`start:${clientIp}`, {
      maxRequests: 60,
    });
    if (!rate.allowed) {
      const errorBody: ApiErrorResponse = {
        error: 'Too many session start requests. Please wait briefly.',
        code: 'RATE_LIMITED',
      };
      return NextResponse.json(errorBody, {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      });
    }

    let rawBody: unknown = undefined;
    const contentLength = request.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_START_BODY_CHARS) {
      const errorBody: ApiErrorResponse = {
        error: 'Request payload exceeds maximum allowed size.',
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 413 });
    }

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_START_BODY_CHARS) {
      const errorBody: ApiErrorResponse = {
        error: 'Request payload exceeds maximum allowed size.',
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 413 });
    }

    if (rawText.trim().length > 0 || (contentLength && Number(contentLength) > 0)) {
      try {
        rawBody = JSON.parse(rawText);
      } catch {
        const errorBody: ApiErrorResponse = {
          error: 'Malformed JSON in request body.',
          code: 'INVALID_REQUEST',
        };
        return NextResponse.json(errorBody, { status: 400 });
      }
    }

    const parsed = StartSessionBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      const errorBody: ApiErrorResponse = {
        error: 'Invalid start session request payload.',
        code: 'INVALID_REQUEST',
        details: parsed.error.issues.map((i) => i.message).join('; '),
      };
      return NextResponse.json(errorBody, { status: 400 });
    }

    const resolvedProblem = resolveActiveProblem(parsed.data?.problem);
    if (!resolvedProblem.ok) {
      const errorBody: ApiErrorResponse = {
        error: resolvedProblem.error,
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 400 });
    }

    const state = createInitialRunState(parsed.data?.conceptId, {
      problem: resolvedProblem.problem,
    });
    const token = signState(state);

    const responseBody: StartSessionResponse = {
      state,
      token,
    };

    return NextResponse.json(responseBody, { status: 200 });
  } catch (err) {
    if (err instanceof InvalidConceptError) {
      const errorBody: ApiErrorResponse = {
        error: err.message,
        code: 'INVALID_REQUEST',
      };
      return NextResponse.json(errorBody, { status: 400 });
    }

    logServerEvent('error', 'session_start_unexpected_error', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });

    const errorBody: ApiErrorResponse = {
      error: 'Unable to start tutoring session.',
      code: 'INTERNAL_ERROR',
    };
    return NextResponse.json(errorBody, { status: 500 });
  }
}
