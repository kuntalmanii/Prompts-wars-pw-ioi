import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { RunState, TutorLanguage } from '@/shared/types';
import { logServerEvent } from './logger';
import {
  buildSystemPrompt,
  buildUserPrompt,
  computeTurnConstraints,
  TutorModelOutputSchema,
  type TutorModelOutput,
} from './promptBuilder';

export class GeminiUnavailableError extends Error {
  constructor(message: string, public readonly causeError?: unknown) {
    super(message);
    this.name = 'GeminiUnavailableError';
  }
}

export interface GeminiEvaluationResult {
  output: TutorModelOutput;
  modelUsed: string;
}

const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    classification: {
      type: Type.STRING,
      enum: [
        'correct',
        'partial',
        'incorrect',
        'off_topic',
        'prompt_injection',
        'show_solution_request',
      ],
      description: 'Classification of the learner submission.',
    },
    detectedMisconception: {
      type: Type.STRING,
      nullable: true,
      description: 'Specific misconception detected, or null if none.',
    },
    missingCheckpoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of missing or incorrect required explanation checkpoints.',
    },
    suggestedAction: {
      type: Type.STRING,
      enum: [
        'clarification',
        'hint_1',
        'hint_2',
        'redirect',
        'complete_correct',
        'reveal_solution',
      ],
      description: 'Next pedagogical action chosen from allowedActions.',
    },
    tutorReply: {
      type: Type.STRING,
      description: 'Concise, grounded Socratic tutor response.',
    },
    summaryRationale: {
      type: Type.STRING,
      nullable: true,
      description: 'Brief summary rationale for assessment, or null if still active.',
    },
    nextStepRecommendation: {
      type: Type.STRING,
      nullable: true,
      description: 'Concrete next step recommendation when ending the run, or null.',
    },
  },
  required: [
    'classification',
    'detectedMisconception',
    'missingCheckpoints',
    'suggestedAction',
    'tutorReply',
    'summaryRationale',
    'nextStepRecommendation',
  ],
};

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_TIMEOUT_MS = 12_000;

let cachedGeminiClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getOrCreateGeminiClient(apiKey: string): GoogleGenAI {
  if (cachedGeminiClient && cachedGeminiClient.apiKey === apiKey) {
    return cachedGeminiClient.client;
  }
  const client = new GoogleGenAI({ apiKey });
  cachedGeminiClient = { apiKey, client };
  return client;
}

export function getGeminiApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'your_gemini_api_key_here') {
    return null;
  }
  return raw;
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function getGeminiModelName(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_GEMINI_MODEL;
}

export function getGeminiFallbackModelName(): string {
  const configured = process.env.GEMINI_FALLBACK_MODEL?.trim();
  return configured && configured.length > 0
    ? configured
    : DEFAULT_GEMINI_FALLBACK_MODEL;
}

export function getCandidateModels(): string[] {
  const primary = getGeminiModelName();
  const fallback = getGeminiFallbackModelName();
  return primary === fallback ? [primary] : [primary, fallback];
}

/**
 * Safely extracts raw JSON from Gemini output in O(n) time without backtracking
 * regexes, handling optional markdown code fences or surrounding commentary.
 */
export function extractJsonText(rawText: string): string {
  let text = rawText.trim();

  if (text.startsWith('```')) {
    const firstNewline = text.indexOf('\n');
    const lastFence = text.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      text = text.slice(firstNewline + 1, lastFence).trim();
    }
  } else {
    const openFence = text.indexOf('```');
    if (openFence !== -1) {
      const firstNewlineAfterFence = text.indexOf('\n', openFence + 3);
      const closeFence = text.lastIndexOf('```');
      if (
        firstNewlineAfterFence !== -1 &&
        closeFence > firstNewlineAfterFence
      ) {
        text = text.slice(firstNewlineAfterFence + 1, closeFence).trim();
      }
    }
  }

  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1).trim();
  }

  return text;
}

/**
 * Calls Gemini using a model cascade (GEMINI_MODEL -> GEMINI_FALLBACK_MODEL)
 * bounded strictly within a <= 12-second total AbortController budget.
 * Each candidate gets an isolated timeout so a primary timeout cascades cleanly.
 */
export async function evaluateWithGeminiDetailed(
  state: RunState,
  learnerMessage: string,
  language: TutorLanguage = 'en',
  deps?: {
    totalBudgetMs?: number;
    generateContent?: (params: {
      model: string;
      contents: string;
      systemInstruction: string;
      signal: AbortSignal;
    }) => Promise<string | undefined>;
  },
): Promise<GeminiEvaluationResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey && !deps?.generateContent) {
    throw new GeminiUnavailableError('GEMINI_API_KEY is not configured.');
  }

  const candidateModels = getCandidateModels();
  const constraints = computeTurnConstraints(state);
  const systemInstruction = buildSystemPrompt(state.activeProblem);
  const userPrompt = buildUserPrompt(state, learnerMessage, constraints, language);

  const totalBudgetMs = Math.min(GEMINI_TIMEOUT_MS, deps?.totalBudgetMs ?? GEMINI_TIMEOUT_MS);
  const deadlineMs = Date.now() + totalBudgetMs;
  const ai = apiKey && !deps?.generateContent ? getOrCreateGeminiClient(apiKey) : null;

  let lastError: unknown = null;

  for (let idx = 0; idx < candidateModels.length; idx++) {
    const model = candidateModels[idx];
    const remainingBudgetMs = deadlineMs - Date.now();
    if (remainingBudgetMs <= 50) {
      break;
    }

    const hasNextFallback = idx < candidateModels.length - 1;
    const perAttemptMs = hasNextFallback
      ? Math.max(500, Math.min(7_000, Math.floor(remainingBudgetMs * 0.6)))
      : remainingBudgetMs;

    const attemptController = new AbortController();
    const timeoutId = setTimeout(() => attemptController.abort(), perAttemptMs);

    try {
      const rawText = deps?.generateContent
        ? await deps.generateContent({
            model,
            contents: userPrompt,
            systemInstruction,
            signal: attemptController.signal,
          })
        : (
            await ai!.models.generateContent({
              model,
              contents: userPrompt,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: GEMINI_RESPONSE_SCHEMA,
                temperature: 0.2,
                abortSignal: attemptController.signal,
              },
            })
          ).text;

      const trimmed = rawText?.trim();
      if (!trimmed) {
        throw new GeminiUnavailableError(
          `Gemini (${model}) returned an empty response.`,
        );
      }

      const jsonText = extractJsonText(trimmed);
      const parsedJson: unknown = JSON.parse(jsonText);
      const validated = TutorModelOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new GeminiUnavailableError(
          `Gemini (${model}) JSON failed schema validation.`,
        );
      }

      return {
        output: validated.data,
        modelUsed: model,
      };
    } catch (err) {
      lastError = err;
      logServerEvent('warn', 'gemini_cascade_attempt_failed', {
        model,
        timedOut: attemptController.signal.aborted,
        errorName: err instanceof Error ? err.name : 'UnknownError',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new GeminiUnavailableError(
    lastError instanceof Error
      ? lastError.message
      : 'All Gemini cascade models failed.',
    lastError,
  );
}

export async function evaluateWithGemini(
  state: RunState,
  learnerMessage: string,
  language: TutorLanguage = 'en',
): Promise<TutorModelOutput> {
  const result = await evaluateWithGeminiDetailed(state, learnerMessage, language);
  return result.output;
}
