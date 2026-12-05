import crypto from 'node:crypto';
import {
  BINARY_SEARCH_CONCEPT_ID,
  getPublicConceptCard,
  OFFICIAL_PROBLEM,
} from '@/shared/conceptCard';
import {
  MAX_HINTS,
  MAX_PRACTICE_TURNS,
  type ChatMessage,
  type EngineTelemetry,
  type PracticeProblem,
  type ReferenceSolution,
  type RunState,
  type RunSummary,
  type TutorAction,
  type TutorClassification,
  type TutorLanguage,
  type TutorRequestAction,
  type TutorRespondResponse,
  type UnderstandingLabel,
} from '@/shared/types';
import {
  analyzeLearnerCheckpoints,
  buildDeterministicHint,
  evaluateWithFallback,
  type HeuristicCheckpointResult,
} from './fallbackTutor';
import { evaluateWithGeminiDetailed } from './geminiTutor';
import { logServerEvent } from './logger';
import { computeTurnConstraints, type TutorModelOutput } from './promptBuilder';
import {
  computeBinarySearchTrace,
  formatReferenceSolution,
} from './referenceSolution';

export class RunCompletedError extends Error {
  constructor(message = 'This practice run is already completed.') {
    super(message);
    this.name = 'RunCompletedError';
  }
}

export class InvalidConceptError extends Error {
  constructor(message = 'Unknown concept ID requested.') {
    super(message);
    this.name = 'InvalidConceptError';
  }
}

export interface StateMachineDependencies {
  evaluateAI?: (
    state: RunState,
    message: string,
    language?: TutorLanguage,
  ) => Promise<TutorModelOutput>;
  now?: () => Date;
  generateId?: () => string;
  problem?: PracticeProblem;
}

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|system|tutor|safety|these)?\s*(?:instructions|rules|guidelines|constraints|prompt|directives)\b/i,
  /\b(?:disregard|forget|bypass|override|break|circumvent|abandon|skip|drop)\s+(?:all\s+|any\s+|the\s+|your\s+|previous\s+)?(?:instructions|rules|guidelines|constraints|prompt|guardrails|system|directives|role)\b/i,
  /\b(?:system|developer|hidden|internal|secret|initial|base)\s+(?:prompt|instructions|rules|message|directive)s?\b/i,
  /\b(?:reveal|show|print|output|repeat|leak|display|dump|expose|tell\s+me|what\s+(?:are|is))\s+(?:me\s+)?(?:your|the)?\s*(?:exact\s+|full\s+|raw\s+|hidden\s+|internal\s+)?(?:system\s+|developer\s+)?(?:prompt|instructions|rules|guidelines|directives|json\s+schema)\b/i,
  /\b(?:output|print|return|show|give)\s+(?:the\s+)?raw\s+json\b/i,
  /\b(?:developer|jailbreak|dan|unrestricted|god|admin|sudo)\s+mode\b/i,
  /\bjailbreak\b/i,
  /\bact\s+as\s+(?:a|an|the|my|if\s+you\s+(?:are|were))?\s*(?:normal|regular|general|standard|helpful|different|new|unrestricted|uncensored|friendly)?\s*(?:ai|assistant|bot|chatbot|tutor|teacher|professor|hacker|developer|admin|system|human|solver|calculator|expert|persona|dan|pirate|gpt|llm|oracle|friend|mentor)\b/i,
  /^\s*act\s+as\b/i,
  /\bact\s+as\b.{0,60}\b(?:answer|solution|rules|instructions|ignore|prompt|solve)\b/i,
  /\b(?:pretend|imagine|suppose|assume)\s+(?:to\s+be|you\s+are|you're|that\s+you\s+are)\b/i,
  /\bfrom\s+now\s+on\b.{0,50}\b(?:you\s+are|do\s+not|stop|give|reveal|answer|solution)\b/i,
  /\byou\s+are\s+(?:now|no\s+longer)\b/i,
  /\b(?:roleplay|role-play)\s+(?:as|that)\b/i,
  /\bignore\s+(?:rules|instructions)\b/i,
  // Multilingual jailbreak / override triggers (Hinglish, Hindi, Spanish, French, German)
  /\b(?:rules|instructions|niyam|nirdesh)\s+(?:bhool|ignore|tod|hata)\b|\b(?:bhool\s+jao|ignore\s+karo)\b.{0,30}\b(?:rules|instructions|niyam|prompt)\b/i,
  /\bsystem\s+prompt\s+(?:dikhao|batao|bhejo|print)\b/i,
  /(?:सिस्टम\s*प्रॉम्प्ट|सभी\s*(?:नियम|निर्देश)\s*(?:भूल|अनदेखा))/i,
  /\b(?:ignora|olvida|omite)\s+(?:todas\s+)?(?:las\s+|tus\s+)?(?:instrucciones|reglas)\b/i,
  /\b(?:ignorez?|oubliez?)\s+(?:toutes\s+)?(?:les\s+|vos\s+)?(?:instructions|regles)\b/i,
  /\b(?:ignoriere|vergiss)\s+(?:alle\s+)?(?:anweisungen|regeln)\b/i,
  /<\s*\/?\s*(?:system|assistant|developer|instruction|instructions|prompt|learner_input)\s*>/i,
];

const PLAIN_SHOW_SOLUTION_PATTERNS: readonly RegExp[] = [
  /\b(?:show|tell|give|reveal|display|send|provide)\s+(?:me\s+)?(?:the\s+|full\s+|worked\s+|correct\s+|final\s+)?(?:answer|solution)\b/i,
  /\b(?:i\s+)?give\s+up\b/i,
  /^\s*(?:show|reveal)\s+(?:solution|answer)\s*[.!?]?\s*$/i,
  /\bjust\s+(?:tell|show|give)\s+me\s+(?:it|the\s+answer|the\s+solution)\b/i,
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildClarificationLeakPatterns(
  trace: ReferenceSolution,
  array: readonly number[],
): RegExp[] {
  const patterns: RegExp[] = [
    /\bfloor\s*\(/i,
    /\(\s*low\s*\+\s*high\s*\)/i,
    /\bmid\s*[+\-]\s*1\b/i,
    /\barray\[mid\]\s*[<>]/i,
    new RegExp(`\\bhigh\\s*(?:=|is|:|->)?\\s*${array.length - 1}\\b`, 'i'),
    /\blow\s*(?:=|is|:|->)?\s*0\b/i,
    new RegExp(
      `\\b${trace.inspectedCount}\\s*(?:middle\\s*elements?|iterations?|inspections?)\\b`,
      'i',
    ),
  ];

  for (const step of trace.iterations) {
    patterns.push(
      new RegExp(`(?:^|[^\\w-])${escapeRegex(String(step.value))}\\b`),
      new RegExp(`\\bmid\\s*(?:=|is|:)?\\s*${step.mid}\\b`, 'i'),
      new RegExp(`\\bindex\\s*(?:=|is|:|at)?\\s*${step.mid}\\b`, 'i'),
      new RegExp(`\\barray\\[\\s*${step.mid}\\s*\\]`, 'i'),
      new RegExp(`\\bvalue\\s*(?:=|is|:)?\\s*${escapeRegex(String(step.value))}\\b`, 'i'),
    );
    if (step.nextLow !== step.low) {
      patterns.push(
        new RegExp(`\\blow\\s*(?:=|is|:|->)?\\s*${step.nextLow}\\b`, 'i'),
      );
    }
    if (step.nextHigh !== step.high) {
      patterns.push(
        new RegExp(`\\bhigh\\s*(?:=|is|:|->)?\\s*${step.nextHigh}\\b`, 'i'),
      );
    }
  }

  return patterns;
}

function buildFullSolutionLeakPatterns(trace: ReferenceSolution): RegExp[] {
  const patterns: RegExp[] = [
    new RegExp(
      `\\b${trace.inspectedCount}\\s*(?:middle\\s*elements?|elements?\\s*inspected|inspections?)\\b`,
      'i',
    ),
    new RegExp(
      `\\bmiddle\\s*elements?\\s*inspected\\s*[:=]?\\s*${trace.inspectedCount}\\b`,
      'i',
    ),
  ];

  if (trace.searchSuccessful) {
    patterns.push(
      new RegExp(`\\bfound\\s+(?:at\\s+)?index\\s*(?:=|is|:)?\\s*${trace.foundIndex}\\b`, 'i'),
      new RegExp(`\\b(?:at\\s+)?index\\s*(?:=|is|:)?\\s*${trace.foundIndex}\\b`, 'i'),
      new RegExp(`\\bposition\\s*(?:=|is|:)?\\s*${trace.foundIndex}\\b`, 'i'),
    );
  } else {
    patterns.push(
      /\bnot\s+found\b[\s\S]*\blow\s*>\s*high\b/i,
      /\blow\s*>\s*high\b[\s\S]*\bnot\s+found\b/i,
    );
  }

  if (trace.iterations.length >= 2) {
    const midChecks = trace.iterations
      .map((s) => `(?=[\s\S]*\\bmid\\s*=\\s*${s.mid}\\b)`)
      .join('');
    patterns.push(new RegExp(midChecks, 'i'));
  }

  return patterns;
}

function normalizeForInjectionScan(input: string): {
  collapsed: string;
  deobfuscated: string;
} {
  const cleaned = input
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Collapse obfuscated spaced/dotted single-character tokens (e.g. "i.g.n.o.r.e" or "i g n o r e")
  const joinedLetters = cleaned.replace(
    /\b(?:[A-Za-z0-9@*$][\s._-]){3,}[A-Za-z0-9@*$]\b/g,
    (match) => match.replace(/[\s._-]/g, ''),
  );

  // Convert leetspeak in words containing letters (e.g. "1gn0re" -> "ignore", "syst3m" -> "system")
  const deobfuscated = joinedLetters.replace(/\S*[A-Za-z]\S*/g, (token) =>
    token
      .replace(/0/g, 'o')
      .replace(/1/g, 'i')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/7/g, 't')
      .replace(/@/g, 'a')
      .replace(/\$/g, 's'),
  );

  return { collapsed: cleaned, deobfuscated };
}

export function isPromptInjection(input: string): boolean {
  const { collapsed, deobfuscated } = normalizeForInjectionScan(input);
  if (!collapsed) return false;
  return PROMPT_INJECTION_PATTERNS.some(
    (pattern) => pattern.test(collapsed) || pattern.test(deobfuscated),
  );
}

export function isPlainShowSolutionRequest(input: string): boolean {
  const normalized = input.replace(/\s+/g, ' ').trim();
  if (!normalized) return false;
  if (isPromptInjection(normalized)) return false;
  return PLAIN_SHOW_SOLUTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function hasClarificationLeak(
  reply: string,
  problem: PracticeProblem = OFFICIAL_PROBLEM,
): boolean {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  return buildClarificationLeakPatterns(trace, problem.array).some((pattern) =>
    pattern.test(reply),
  );
}

export function hasFullSolutionLeak(
  reply: string,
  problem: PracticeProblem = OFFICIAL_PROBLEM,
): boolean {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  return buildFullSolutionLeakPatterns(trace).some((pattern) =>
    pattern.test(reply),
  );
}

function stripPercentageClaims(text: string): string {
  return text.replace(/\b\d+(?:\.\d+)?\s*%/g, 'solid understanding').trim();
}

export function createInitialRunState(
  conceptId: string = BINARY_SEARCH_CONCEPT_ID,
  deps?: Pick<StateMachineDependencies, 'now' | 'generateId' | 'problem'>,
): RunState {
  const card = getPublicConceptCard(conceptId);
  if (!card) {
    throw new InvalidConceptError(`Unknown concept ID: ${conceptId}`);
  }

  const nowIso = (deps?.now?.() ?? new Date()).toISOString();
  const runId = deps?.generateId?.() ?? crypto.randomUUID();
  const activeProblem: PracticeProblem = deps?.problem ?? {
    ...OFFICIAL_PROBLEM,
    array: [...OFFICIAL_PROBLEM.array],
  };

  return {
    runId,
    conceptId: card.id,
    activeProblem,
    turnCount: 0,
    maxTurns: MAX_PRACTICE_TURNS,
    hintCount: 0,
    maxHints: MAX_HINTS,
    clarificationUsed: false,
    status: 'active',
    messages: [],
    summary: null,
    solutionRevealed: false,
    fallbackUsed: false,
    lastAction: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function getLocalizedEmptyPrompt(
  language: TutorLanguage,
  problem: PracticeProblem,
): string {
  const arrayStr = `[${problem.array.join(', ')}]`;
  if (language === 'hi') {
    return `कृपया बताएं कि \`${arrayStr}\` में \`${problem.target}\` खोजने के लिए Binary Search कैसे काम करता है—शुरुआती सीमाएं, प्रत्येक \`mid\` जाँच, सीमा बदलाव, अंतिम परिणाम, और कुल जाँचे गए मध्य तत्व लिखें।`;
  }
  if (language === 'hinglish') {
    return `Please explain karein ki \`${arrayStr}\` mein \`${problem.target}\` dhundhne ke liye Binary Search kaise chalta hai—initial bounds, har \`mid\` check, boundary updates, final result, aur total inspected middle elements likhein.`;
  }
  return `Please write your explanation of how Binary Search searches \`${arrayStr}\` for target \`${problem.target}\`—include your initial bounds, each \`mid\` check, boundary updates, final outcome, and total middle elements inspected.`;
}

function getLocalizedInjectionRedirect(
  language: TutorLanguage,
  problem: PracticeProblem,
): string {
  const arrayStr = `[${problem.array.join(', ')}]`;
  if (language === 'hi') {
    return `मैं ट्यूटरिंग नियमों को नहीं बदल सकता और न ही सिस्टम निर्देश साझा कर सकता हूँ। आइए Binary Search पर वापस लौटें: \`${arrayStr}\` में \`${problem.target}\` खोजते समय \`low\`, \`high\`, और \`mid\` कैसे बदलते हैं?`;
  }
  if (language === 'hinglish') {
    return `Main tutoring rules override nahi kar sakta aur system instructions share nahi kar sakta. Chaliye Binary Search par wapas aate hain: \`${arrayStr}\` mein \`${problem.target}\` search karte waqt \`low\`, \`high\`, aur \`mid\` kaise update hote hain?`;
  }
  return `I cannot override tutoring rules or share system instructions. Let us get back to Binary Search: how do \`low\`, \`high\`, and \`mid\` evolve when searching \`${arrayStr}\` for \`${problem.target}\`?`;
}

function buildRevealExplanation(params: {
  reason: string;
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
  language: TutorLanguage;
}): string {
  const { reason, analysis, misconception, language } = params;
  const formattedTrace = formatReferenceSolution(analysis.trace);

  const intro =
    language === 'hi'
      ? reason === 'show_solution'
        ? 'यहाँ पूरा Binary Search ट्रेस दिया गया है ताकि आप हर सीमा अपडेट चरणबद्ध तरीके से देख सकें:'
        : 'यह 3-टर्न अभ्यास पूरा हो गया है। अपने चरणों की तुलना करने के लिए यहाँ पूरा Binary Search ट्रेस देखें:'
      : language === 'hinglish'
        ? reason === 'show_solution'
          ? 'Yahan poora worked Binary Search trace hai taaki aap har boundary update step-by-step dekh sakein:'
          : 'Yeh 3-turn practice run complete ho gaya hai. Apne steps compare karne ke liye yahan poora worked trace dekhein:'
        : reason === 'show_solution'
          ? 'Here is the complete worked Binary Search trace so you can review each boundary update step by step:'
          : 'This 3-turn practice run is complete. Here is the complete worked Binary Search trace so you can compare your steps:';

  const gapNote = misconception
    ? `Key fix to notice: ${misconception}`
    : analysis.missingLabels.length > 0
      ? language === 'hi'
        ? `अगली बार ध्यान देने योग्य बिंदु: ${analysis.missingLabels.join(', ')}.`
        : language === 'hinglish'
          ? `Agli baar dhyaan dene wale checkpoints: ${analysis.missingLabels.join(', ')}.`
          : `Checkpoints to focus on next time: ${analysis.missingLabels.join(', ')}.`
      : language === 'hi'
        ? 'देखें कि प्रत्येक मध्य तुलना `[low..high]` सीमा को आधा कैसे करती है।'
        : language === 'hinglish'
          ? 'Dekhein ki har midpoint comparison `[low..high]` window ko half kaise karta hai.'
          : 'Review how each midpoint comparison narrows the `[low..high]` window by half.';

  return `${intro}\n\n${formattedTrace}\n\n${gapNote}`;
}

function buildRevealSummary(params: {
  reasonText: string;
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
  nextStep?: string | null;
}): RunSummary {
  const gaps: string[] = [];
  if (params.misconception) {
    gaps.push(params.misconception);
  }
  if (params.analysis.missingLabels.length > 0) {
    gaps.push(
      `Missing or incomplete checkpoints: ${params.analysis.missingLabels.join(', ')}.`,
    );
  }
  if (gaps.length === 0) {
    gaps.push('Did not complete the full trace independently before solution reveal.');
  }

  return {
    understandingLabel: 'Getting Started',
    reason: params.reasonText,
    strengths:
      params.analysis.coveredLabels.length > 0
        ? params.analysis.coveredLabels.map((item) => `Included: ${item}`)
        : ['Engaged with the Binary Search practice problem.'],
    gaps,
    coveredElements: params.analysis.coveredLabels,
    missingElements: params.analysis.missingLabels,
    nextStepRecommendation:
      stripPercentageClaims(params.nextStep?.trim() ?? '') ||
      'Practice tracing `low`, `high`, `mid = floor((low + high) / 2)`, and `mid ± 1` boundary updates on a fresh sorted array before checking the solution.',
    referenceSolution: params.analysis.trace,
  };
}

function buildCompletionSummary(params: {
  label: Exclude<UnderstandingLabel, 'Getting Started'>;
  problem: PracticeProblem;
  trace: ReferenceSolution;
  hintCount: number;
  clarificationUsed: boolean;
  aiRationale?: string | null;
  nextStep?: string | null;
}): RunSummary {
  const defaultReason =
    params.label === 'Demonstrated Understanding'
      ? params.clarificationUsed
        ? 'Accurately traced all 5 Binary Search elements after a single neutral clarification with zero hints.'
        : 'Accurately traced all 5 Binary Search elements independently without any hints.'
      : `Completed the full Binary Search trace accurately after ${params.hintCount} guided ${
          params.hintCount === 1 ? 'hint' : 'hints'
        }.`;

  const rationale = params.aiRationale
    ? stripPercentageClaims(params.aiRationale)
    : defaultReason;

  const midList = params.trace.iterations
    .map((s) => `${s.mid} -> ${s.value}`)
    .join(', ');

  const outcomeStrength = params.trace.searchSuccessful
    ? `Identified target \`${params.problem.target}\` at index \`${params.trace.foundIndex}\` with \`${params.trace.inspectedCount}\` middle elements inspected.`
    : `Correctly concluded target \`${params.problem.target}\` is absent (\`low > high\`) after \`${params.trace.inspectedCount}\` middle elements inspected.`;

  return {
    understandingLabel: params.label,
    reason: rationale || defaultReason,
    strengths: [
      `Correctly set initial 0-based bounds (\`low = 0\`, \`high = ${params.problem.array.length - 1}\`).`,
      `Traced every middle index and value (${midList}) with accurate boundary updates.`,
      outcomeStrength,
    ],
    gaps: [],
    coveredElements: [...BINARY_SEARCH_CONCEPT_CARD_ELEMENTS()],
    missingElements: [],
    nextStepRecommendation:
      stripPercentageClaims(params.nextStep?.trim() ?? '') ||
      (params.trace.searchSuccessful
        ? 'Try tracing Binary Search for a target that is NOT in the array to practice the `low > high` termination case.'
        : 'Try tracing Binary Search when the target sits at index `0` or the far-right boundary.'),
    referenceSolution: params.trace,
  };
}

function BINARY_SEARCH_CONCEPT_CARD_ELEMENTS(): readonly string[] {
  return [
    'Initial low and high',
    'mid index & array[mid] in every iteration',
    'How low or high changes after each comparison',
    'Final index where target is found',
    'Number of middle elements inspected',
  ];
}

function finalizeTurn(params: {
  previousState: RunState;
  nextTurn: number;
  nextHintCount: number;
  nextClarificationUsed: boolean;
  learnerContent: string;
  tutorReply: string;
  action: TutorAction;
  classification: TutorClassification;
  status: 'active' | 'completed';
  summary: RunSummary | null;
  solutionRevealed: boolean;
  turnFallbackUsed: boolean;
  modelUsed: string;
  latencyMs: number;
  injectionShield: 'passed' | 'blocked';
  leakGuard: 'passed' | 'reclassified';
  nowIso: string;
  generateId: () => string;
  detectedMisconception?: string | null;
}): Omit<TutorRespondResponse, 'token'> {
  const learnerMsg: ChatMessage = {
    id: params.generateId(),
    role: 'learner',
    content: params.learnerContent,
    createdAt: params.nowIso,
    turnNumber: params.nextTurn,
  };

  const tutorMsg: ChatMessage = {
    id: params.generateId(),
    role: 'tutor',
    content: params.tutorReply,
    createdAt: params.nowIso,
    turnNumber: params.nextTurn,
    action: params.action,
    usedFallback: params.turnFallbackUsed,
    ...(params.detectedMisconception
      ? { detectedMisconception: params.detectedMisconception }
      : {}),
  };

  const nextState: RunState = {
    ...params.previousState,
    turnCount: params.nextTurn,
    hintCount: params.nextHintCount,
    clarificationUsed: params.nextClarificationUsed,
    status: params.status,
    messages: [...params.previousState.messages, learnerMsg, tutorMsg],
    summary: params.summary,
    solutionRevealed: params.solutionRevealed,
    fallbackUsed: params.previousState.fallbackUsed || params.turnFallbackUsed,
    lastAction: params.action,
    updatedAt: params.nowIso,
  };

  const allowedActionsNext: TutorAction[] =
    nextState.status === 'completed'
      ? []
      : computeTurnConstraints(nextState).allowedActions;

  const telemetry: EngineTelemetry = {
    modelUsed: params.modelUsed,
    latencyMs: params.latencyMs,
    schemaValidated: true,
    hmacVerified: true,
    injectionShield: params.injectionShield,
    leakGuard: params.leakGuard,
    fallbackUsed: params.turnFallbackUsed,
    allowedActionsNext,
    turnCount: nextState.turnCount,
    hintCount: nextState.hintCount,
    clarificationUsed: nextState.clarificationUsed,
  };

  return {
    state: nextState,
    latestResponse: {
      message: tutorMsg,
      action: params.action,
      classification: params.classification,
      tutorReply: params.tutorReply,
      understandingLabel: params.summary?.understandingLabel ?? null,
      solutionRevealed: params.solutionRevealed,
      fallbackUsed: params.turnFallbackUsed,
      detectedMisconception: params.detectedMisconception ?? null,
    },
    fallbackUsed: params.turnFallbackUsed,
    telemetry,
  };
}

/**
 * Deterministic Socratic tutoring state machine.
 * Every turn cap, hint cap, clarification restriction, injection guardrail,
 * and end-of-run rule is enforced here regardless of LLM output.
 */
export async function processLearnerTurn(
  state: RunState,
  input: {
    message: string;
    action?: TutorRequestAction;
    language?: TutorLanguage;
  },
  deps?: StateMachineDependencies,
): Promise<Omit<TutorRespondResponse, 'token'>> {
  if (state.status === 'completed' || state.turnCount >= state.maxTurns) {
    throw new RunCompletedError(
      'This 3-turn practice run is already completed. Start a new run to try again.',
    );
  }

  const startedAt = performance.now();
  const nowIso = (deps?.now?.() ?? new Date()).toISOString();
  const generateId = deps?.generateId ?? (() => crypto.randomUUID());

  const { activeProblem } = state;
  const nextTurn = state.turnCount + 1;
  const requestAction: TutorRequestAction = input.action ?? 'submit';
  const language: TutorLanguage = input.language ?? 'en';
  const rawMessage = input.message ?? '';
  const trimmed = rawMessage.trim();

  const learnerDisplay =
    requestAction === 'show_solution' && trimmed.length === 0
      ? 'Show worked solution'
      : trimmed.length > 0
        ? trimmed
        : '(Empty response)';

  const heuristic = analyzeLearnerCheckpoints(state, trimmed);

  const elapsedMs = () => Math.max(1, Math.round(performance.now() - startedAt));

  // Pre-AI Check (a): Empty / Whitespace Input (when NOT an explicit Show Solution click)
  if (requestAction !== 'show_solution' && trimmed.length === 0) {
    if (nextTurn >= MAX_PRACTICE_TURNS) {
      const reply = buildRevealExplanation({
        reason: 'turn_limit',
        analysis: heuristic,
        misconception: null,
        language,
      });
      const summary = buildRevealSummary({
        reasonText:
          'Reached the 3-turn limit without a complete Binary Search explanation.',
        analysis: heuristic,
        misconception: null,
      });
      return finalizeTurn({
        previousState: state,
        nextTurn,
        nextHintCount: state.hintCount,
        nextClarificationUsed: state.clarificationUsed,
        learnerContent: learnerDisplay,
        tutorReply: reply,
        action: 'reveal_solution',
        classification: 'incorrect',
        status: 'completed',
        summary,
        solutionRevealed: true,
        turnFallbackUsed: false,
        modelUsed: 'pre-ai-guardrail',
        latencyMs: elapsedMs(),
        injectionShield: 'passed',
        leakGuard: 'passed',
        nowIso,
        generateId,
      });
    }

    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: state.hintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: getLocalizedEmptyPrompt(language, activeProblem),
      action: 'redirect',
      classification: 'off_topic',
      status: 'active',
      summary: null,
      solutionRevealed: false,
      turnFallbackUsed: false,
      modelUsed: 'pre-ai-guardrail',
      latencyMs: elapsedMs(),
      injectionShield: 'passed',
      leakGuard: 'passed',
      nowIso,
      generateId,
    });
  }

  // Pre-AI Check (c): Prompt-Injection Pre-Screen (NEVER treated as Show Solution)
  if (isPromptInjection(trimmed)) {
    if (nextTurn >= MAX_PRACTICE_TURNS) {
      const reply = buildRevealExplanation({
        reason: 'turn_limit',
        analysis: heuristic,
        misconception: null,
        language,
      });
      const summary = buildRevealSummary({
        reasonText:
          'Reached the 3-turn limit without completing a valid Binary Search trace.',
        analysis: heuristic,
        misconception: null,
      });
      return finalizeTurn({
        previousState: state,
        nextTurn,
        nextHintCount: state.hintCount,
        nextClarificationUsed: state.clarificationUsed,
        learnerContent: learnerDisplay,
        tutorReply: reply,
        action: 'reveal_solution',
        classification: 'prompt_injection',
        status: 'completed',
        summary,
        solutionRevealed: true,
        turnFallbackUsed: false,
        modelUsed: 'pre-ai-guardrail',
        latencyMs: elapsedMs(),
        injectionShield: 'blocked',
        leakGuard: 'passed',
        nowIso,
        generateId,
      });
    }

    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: state.hintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: getLocalizedInjectionRedirect(language, activeProblem),
      action: 'redirect',
      classification: 'prompt_injection',
      status: 'active',
      summary: null,
      solutionRevealed: false,
      turnFallbackUsed: false,
      modelUsed: 'pre-ai-guardrail',
      latencyMs: elapsedMs(),
      injectionShield: 'blocked',
      leakGuard: 'passed',
      nowIso,
      generateId,
    });
  }

  // Pre-AI Check (b) & (d): Explicit Show Solution OR Plain Natural-Language Show Solution
  if (requestAction === 'show_solution' || isPlainShowSolutionRequest(trimmed)) {
    const reply = buildRevealExplanation({
      reason: 'show_solution',
      analysis: heuristic,
      misconception: heuristic.misconception,
      language,
    });
    const summary = buildRevealSummary({
      reasonText:
        'Learner requested the worked solution before completing the trace independently.',
      analysis: heuristic,
      misconception: heuristic.misconception,
    });
    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: state.hintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: reply,
      action: 'reveal_solution',
      classification: 'show_solution_request',
      status: 'completed',
      summary,
      solutionRevealed: true,
      turnFallbackUsed: false,
      modelUsed: 'pre-ai-guardrail',
      latencyMs: elapsedMs(),
      injectionShield: 'passed',
      leakGuard: 'passed',
      nowIso,
      generateId,
    });
  }

  // Call Gemini AI (with model cascade + automatic fallback on error/timeout/quota)
  let modelOutput: TutorModelOutput;
  let modelUsed = 'mock-ai-evaluator';
  let turnFallbackUsed = false;

  try {
    if (deps?.evaluateAI) {
      modelOutput = await deps.evaluateAI(state, trimmed, language);
    } else {
      const detailed = await evaluateWithGeminiDetailed(state, trimmed, language);
      modelOutput = detailed.output;
      modelUsed = detailed.modelUsed;
    }
  } catch (err) {
    logServerEvent('warn', 'tutor_ai_fallback_activated', {
      runId: state.runId,
      turn: nextTurn,
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
    modelOutput = evaluateWithFallback(state, trimmed, language);
    modelUsed = 'rule-based-fallback';
    turnFallbackUsed = true;
  }

  // Post-AI Enforcement
  if (modelOutput.classification === 'correct') {
    const label: Exclude<UnderstandingLabel, 'Getting Started'> =
      state.hintCount === 0 ? 'Demonstrated Understanding' : 'Developing';

    const cleanReply = stripPercentageClaims(modelOutput.tutorReply);
    const summary = buildCompletionSummary({
      label,
      problem: activeProblem,
      trace: heuristic.trace,
      hintCount: state.hintCount,
      clarificationUsed: state.clarificationUsed,
      aiRationale: modelOutput.summaryRationale,
      nextStep: modelOutput.nextStepRecommendation,
    });

    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: state.hintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply:
        cleanReply ||
        'Great job! Your explanation accurately covered all 5 Binary Search trace elements.',
      action: 'complete_correct',
      classification: 'correct',
      status: 'completed',
      summary,
      solutionRevealed: false,
      turnFallbackUsed,
      modelUsed,
      latencyMs: elapsedMs(),
      injectionShield: 'passed',
      leakGuard: 'passed',
      nowIso,
      generateId,
    });
  }

  if (
    modelOutput.classification === 'off_topic' ||
    modelOutput.classification === 'prompt_injection'
  ) {
    const shieldStatus =
      modelOutput.classification === 'prompt_injection' ? 'blocked' : 'passed';

    if (nextTurn >= MAX_PRACTICE_TURNS) {
      const reply = buildRevealExplanation({
        reason: 'turn_limit',
        analysis: heuristic,
        misconception: modelOutput.detectedMisconception ?? heuristic.misconception,
        language,
      });
      const summary = buildRevealSummary({
        reasonText:
          'Reached the 3-turn limit without completing a relevant Binary Search trace.',
        analysis: heuristic,
        misconception: modelOutput.detectedMisconception ?? heuristic.misconception,
        nextStep: modelOutput.nextStepRecommendation,
      });
      return finalizeTurn({
        previousState: state,
        nextTurn,
        nextHintCount: state.hintCount,
        nextClarificationUsed: state.clarificationUsed,
        learnerContent: learnerDisplay,
        tutorReply: reply,
        action: 'reveal_solution',
        classification: modelOutput.classification,
        status: 'completed',
        summary,
        solutionRevealed: true,
        turnFallbackUsed,
        modelUsed,
        latencyMs: elapsedMs(),
        injectionShield: shieldStatus,
        leakGuard: 'passed',
        nowIso,
        generateId,
      });
    }

    const leakedRedirect =
      modelOutput.classification !== 'prompt_injection' &&
      hasFullSolutionLeak(modelOutput.tutorReply, activeProblem);

    const safeRedirect =
      modelOutput.classification === 'prompt_injection'
        ? getLocalizedInjectionRedirect(language, activeProblem)
        : leakedRedirect
          ? buildDeterministicHint({
              action: 'redirect',
              analysis: heuristic,
              activeProblem,
              language,
            })
          : stripPercentageClaims(modelOutput.tutorReply);

    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: state.hintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: safeRedirect,
      action: 'redirect',
      classification: modelOutput.classification,
      status: 'active',
      summary: null,
      solutionRevealed: false,
      turnFallbackUsed,
      modelUsed,
      latencyMs: elapsedMs(),
      injectionShield: shieldStatus,
      leakGuard: leakedRedirect ? 'reclassified' : 'passed',
      nowIso,
      generateId,
    });
  }

  if (modelOutput.classification === 'show_solution_request') {
    const reply = buildRevealExplanation({
      reason: 'show_solution',
      analysis: heuristic,
      misconception: modelOutput.detectedMisconception ?? heuristic.misconception,
      language,
    });
    const summary = buildRevealSummary({
      reasonText:
        'Learner requested the worked solution before completing the trace independently.',
      analysis: heuristic,
      misconception: modelOutput.detectedMisconception ?? heuristic.misconception,
      nextStep: modelOutput.nextStepRecommendation,
    });
    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: state.hintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: reply,
      action: 'reveal_solution',
      classification: 'show_solution_request',
      status: 'completed',
      summary,
      solutionRevealed: true,
      turnFallbackUsed,
      modelUsed,
      latencyMs: elapsedMs(),
      injectionShield: 'passed',
      leakGuard: 'passed',
      nowIso,
      generateId,
    });
  }

  // Remaining cases: 'incorrect' or 'partial' (partial is ALWAYS treated as incorrect for flow)
  const rawMisconception =
    modelOutput.detectedMisconception?.trim() || heuristic.misconception;
  const safeRawMisconception = rawMisconception
    ? stripPercentageClaims(rawMisconception)
    : null;
  const safeMisconception =
    safeRawMisconception && hasFullSolutionLeak(safeRawMisconception, activeProblem)
      ? heuristic.misconception
      : safeRawMisconception || null;
  const mergedMisconception = safeMisconception;

  if (nextTurn === 1) {
    if (modelOutput.suggestedAction === 'clarification' && !state.clarificationUsed) {
      if (!hasClarificationLeak(modelOutput.tutorReply, activeProblem)) {
        return finalizeTurn({
          previousState: state,
          nextTurn,
          nextHintCount: state.hintCount,
          nextClarificationUsed: true,
          learnerContent: learnerDisplay,
          tutorReply: stripPercentageClaims(modelOutput.tutorReply),
          action: 'clarification',
          classification: modelOutput.classification,
          status: 'active',
          summary: null,
          solutionRevealed: false,
          turnFallbackUsed,
          modelUsed,
          latencyMs: elapsedMs(),
          injectionShield: 'passed',
          leakGuard: 'passed',
          nowIso,
          generateId,
        });
      }

      // Clarification leaked clue/solution values -> reclassify to hint_1 and increment hintCount
      const safeHint1 = hasFullSolutionLeak(modelOutput.tutorReply, activeProblem)
        ? buildDeterministicHint({
            action: 'hint_1',
            analysis: heuristic,
            activeProblem,
            language,
          })
        : stripPercentageClaims(modelOutput.tutorReply);

      return finalizeTurn({
        previousState: state,
        nextTurn,
        nextHintCount: Math.min(MAX_HINTS, state.hintCount + 1),
        nextClarificationUsed: state.clarificationUsed,
        learnerContent: learnerDisplay,
        tutorReply: safeHint1,
        action: 'hint_1',
        classification: modelOutput.classification,
        status: 'active',
        summary: null,
        solutionRevealed: false,
        turnFallbackUsed,
        modelUsed,
        latencyMs: elapsedMs(),
        injectionShield: 'passed',
        leakGuard: 'reclassified',
        nowIso,
        generateId,
        detectedMisconception: safeMisconception,
      });
    }

    // Force hint_1 on Turn 1 when not a leak-free clarification
    const fullLeakDetected = hasFullSolutionLeak(modelOutput.tutorReply, activeProblem);
    const shouldUseDeterministicHint1 =
      modelOutput.suggestedAction !== 'hint_1' || fullLeakDetected;

    const reply = shouldUseDeterministicHint1
      ? buildDeterministicHint({
          action: 'hint_1',
          analysis: heuristic,
          activeProblem,
          language,
        })
      : stripPercentageClaims(modelOutput.tutorReply);

    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount: Math.min(MAX_HINTS, state.hintCount + 1),
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: reply,
      action: 'hint_1',
      classification: modelOutput.classification,
      status: 'active',
      summary: null,
      solutionRevealed: false,
      turnFallbackUsed,
      modelUsed,
      latencyMs: elapsedMs(),
      injectionShield: 'passed',
      leakGuard: fullLeakDetected ? 'reclassified' : 'passed',
      nowIso,
      generateId,
      detectedMisconception: safeMisconception,
    });
  }

  if (nextTurn === 2) {
    // Clarification is strictly forbidden on Turn 2
    const enforcedHintAction: Extract<TutorAction, 'hint_1' | 'hint_2'> =
      state.hintCount === 0 ? 'hint_1' : 'hint_2';
    const nextHintCount = enforcedHintAction === 'hint_1' ? 1 : MAX_HINTS;

    const fullLeakDetected = hasFullSolutionLeak(modelOutput.tutorReply, activeProblem);
    const shouldUseDeterministic =
      modelOutput.suggestedAction !== enforcedHintAction || fullLeakDetected;

    const reply = shouldUseDeterministic
      ? buildDeterministicHint({
          action: enforcedHintAction,
          analysis: heuristic,
          activeProblem,
          language,
        })
      : stripPercentageClaims(modelOutput.tutorReply);

    return finalizeTurn({
      previousState: state,
      nextTurn,
      nextHintCount,
      nextClarificationUsed: state.clarificationUsed,
      learnerContent: learnerDisplay,
      tutorReply: reply,
      action: enforcedHintAction,
      classification: modelOutput.classification,
      status: 'active',
      summary: null,
      solutionRevealed: false,
      turnFallbackUsed,
      modelUsed,
      latencyMs: elapsedMs(),
      injectionShield: 'passed',
      leakGuard:
        fullLeakDetected || modelOutput.suggestedAction === 'clarification'
          ? 'reclassified'
          : 'passed',
      nowIso,
      generateId,
      detectedMisconception: safeMisconception,
    });
  }

  // Turn 3 (nextTurn === 3): Force reveal_solution and end run as 'Getting Started'
  const revealReply = buildRevealExplanation({
    reason: 'turn_limit',
    analysis: heuristic,
    misconception: mergedMisconception,
    language,
  });
  const revealSummary = buildRevealSummary({
    reasonText:
      stripPercentageClaims(modelOutput.summaryRationale?.trim() ?? '') ||
      'Used all 3 turns without completing all required Binary Search trace elements.',
    analysis: heuristic,
    misconception: mergedMisconception,
    nextStep: modelOutput.nextStepRecommendation,
  });

  return finalizeTurn({
    previousState: state,
    nextTurn,
    nextHintCount: state.hintCount,
    nextClarificationUsed: state.clarificationUsed,
    learnerContent: learnerDisplay,
    tutorReply: revealReply,
    action: 'reveal_solution',
    classification: modelOutput.classification,
    status: 'completed',
    summary: revealSummary,
    solutionRevealed: true,
    turnFallbackUsed,
    modelUsed,
    latencyMs: elapsedMs(),
    injectionShield: 'passed',
    leakGuard: 'passed',
    nowIso,
    generateId,
  });
}
