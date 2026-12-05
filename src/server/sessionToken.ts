import crypto from 'node:crypto';
import { z } from 'zod';
import {
  MAX_HINTS,
  MAX_PRACTICE_TURNS,
  type RunState,
} from '@/shared/types';
import { logServerEvent } from './logger';
import { validatePracticeProblem } from './referenceSolution';

export class SessionTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SessionTokenError';
  }
}

const TutorActionSchema = z.enum([
  'clarification',
  'hint_1',
  'hint_2',
  'redirect',
  'complete_correct',
  'reveal_solution',
]);

const UnderstandingLabelSchema = z.enum([
  'Demonstrated Understanding',
  'Developing',
  'Getting Started',
]);

const PracticeProblemSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().min(1).max(80),
    array: z.array(z.number().int()).min(1).max(15),
    target: z.number().int(),
    isOfficial: z.boolean(),
    badge: z.string().max(32).optional(),
  })
  .superRefine((problem, ctx) => {
    const check = validatePracticeProblem(problem.array, problem.target);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.error,
      });
    }
  });

const ReferenceTraceIterationSchema = z.object({
  iteration: z.number().int().positive(),
  low: z.number().int().nonnegative(),
  high: z.number().int().nonnegative(),
  mid: z.number().int().nonnegative(),
  value: z.number(),
  decision: z.string(),
  comparison: z.string(),
  nextBoundaryUpdate: z.string(),
  nextLow: z.number().int().nonnegative(),
  nextHigh: z.number().int().min(-1),
});

const ReferenceSolutionSchema = z.object({
  target: z.number(),
  foundAtIndex: z.number().int().min(-1),
  foundIndex: z.number().int().min(-1),
  middleElementsInspected: z.number().int().positive(),
  inspectedCount: z.number().int().positive(),
  searchSuccessful: z.boolean(),
  midSequence: z.array(z.number().int().nonnegative()),
  iterations: z.array(ReferenceTraceIterationSchema),
  finalResultSummary: z.string(),
  finalSummaryText: z.string(),
});

const ChatMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['learner', 'tutor', 'system']),
  content: z.string(),
  createdAt: z.string(),
  turnNumber: z.number().int().nonnegative().optional(),
  action: TutorActionSchema.optional(),
  usedFallback: z.boolean().optional(),
  detectedMisconception: z.string().nullable().optional(),
});

const RunSummarySchema = z.object({
  understandingLabel: UnderstandingLabelSchema,
  reason: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  coveredElements: z.array(z.string()),
  missingElements: z.array(z.string()),
  nextStepRecommendation: z.string(),
  referenceSolution: ReferenceSolutionSchema.optional(),
});

const RunStateSchema = z.object({
  runId: z.string().min(1),
  conceptId: z.string().min(1),
  activeProblem: PracticeProblemSchema,
  turnCount: z.number().int().min(0).max(MAX_PRACTICE_TURNS),
  maxTurns: z.literal(MAX_PRACTICE_TURNS),
  hintCount: z.number().int().min(0).max(MAX_HINTS),
  maxHints: z.literal(MAX_HINTS),
  clarificationUsed: z.boolean(),
  status: z.enum(['active', 'completed']),
  messages: z.array(ChatMessageSchema),
  summary: RunSummarySchema.nullable(),
  solutionRevealed: z.boolean(),
  fallbackUsed: z.boolean(),
  lastAction: TutorActionSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const SignedEnvelopeSchema = z.object({
  v: z.literal(1),
  state: RunStateSchema,
});

const globalForSecret = globalThis as typeof globalThis & {
  __teachDontTellEphemeralSecret?: string;
};

function getSigningSecret(): string {
  const configuredSecret = process.env.SESSION_SECRET?.trim();
  if (configuredSecret && configuredSecret.length > 0) {
    return configuredSecret;
  }

  // Domain-separated HMAC key derivation so raw GEMINI_API_KEY is never reused directly
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'your_gemini_api_key_here') {
    return crypto
      .createHmac('sha256', 'teach-dont-tell-session-key-v1')
      .update(geminiKey)
      .digest('hex');
  }

  // Runtime cryptographically random CSPRNG secret (zero hardcoded secrets)
  if (!globalForSecret.__teachDontTellEphemeralSecret) {
    globalForSecret.__teachDontTellEphemeralSecret = crypto
      .randomBytes(32)
      .toString('hex');
    logServerEvent('warn', 'ephemeral_session_secret_generated', {
      reason: 'SESSION_SECRET not configured; generated process CSPRNG key.',
    });
  }
  return globalForSecret.__teachDontTellEphemeralSecret;
}

function computeHmacSignature(payloadBase64Url: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(payloadBase64Url)
    .digest('base64url');
}

/**
 * Signs an authoritative RunState into a tamper-proof Base64URL token (`payload.signature`).
 */
export function signState(state: RunState): string {
  const validatedState = RunStateSchema.parse(state);
  const envelope = {
    v: 1 as const,
    state: validatedState,
  };
  const payload = Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64url');
  const signature = computeHmacSignature(payload, getSigningSecret());
  return `${payload}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token and returns the authoritative RunState.
 * Throws SessionTokenError if missing, malformed, tampered, or invalid.
 */
const MAX_TOKEN_LENGTH = 65_536;

export function verifyState(token: string): RunState {
  if (typeof token !== 'string' || token.trim().length === 0) {
    throw new SessionTokenError('Session token is required.');
  }

  if (token.length > MAX_TOKEN_LENGTH) {
    throw new SessionTokenError('Session token exceeds maximum allowed size.');
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new SessionTokenError('Malformed session token format.');
  }

  const [payload, providedSignature] = parts;
  const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;
  if (!BASE64URL_REGEX.test(payload) || !BASE64URL_REGEX.test(providedSignature)) {
    throw new SessionTokenError('Malformed session token encoding.');
  }

  const expectedSignature = computeHmacSignature(payload, getSigningSecret());

  const providedBuf = Buffer.from(providedSignature, 'base64url');
  const expectedBuf = Buffer.from(expectedSignature, 'base64url');

  if (
    providedBuf.length !== 32 ||
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new SessionTokenError('Invalid or tampered session token signature.');
  }

  let parsedJson: unknown;
  try {
    const decoded = Buffer.from(payload, 'base64url').toString('utf8');
    parsedJson = JSON.parse(decoded);
  } catch {
    throw new SessionTokenError('Unable to decode session token payload.');
  }

  const parsedEnvelope = SignedEnvelopeSchema.safeParse(parsedJson);
  if (!parsedEnvelope.success) {
    throw new SessionTokenError('Session token payload failed schema validation.');
  }

  return parsedEnvelope.data.state;
}

export function safeVerifyState(
  token: string,
): { ok: true; state: RunState } | { ok: false; error: string } {
  try {
    return { ok: true, state: verifyState(token) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid session token.',
    };
  }
}
