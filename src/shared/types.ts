export const MAX_PRACTICE_TURNS = 3 as const;
export const MAX_HINTS = 2 as const;

export type TutorLanguage = 'en' | 'hi' | 'hinglish';

export type UnderstandingLabel =
  | 'Demonstrated Understanding'
  | 'Developing'
  | 'Getting Started';

export type TutorAction =
  | 'clarification'
  | 'hint_1'
  | 'hint_2'
  | 'redirect'
  | 'complete_correct'
  | 'reveal_solution';

export type TutorClassification =
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'off_topic'
  | 'prompt_injection'
  | 'show_solution_request';

export type TutorRequestAction = 'submit' | 'show_solution';

export type RunStatus = 'active' | 'completed';

export type MessageRole = 'learner' | 'tutor' | 'system';

export interface LearningNoteStep {
  readonly stepNumber: number;
  readonly title: string;
  readonly description: string;
}

export interface PracticeProblem {
  id: string;
  title: string;
  array: number[];
  target: number;
  isOfficial: boolean;
  badge?: string;
}

export interface ConceptPracticeSpec {
  readonly prompt: string;
  readonly array: readonly number[];
  readonly target: number;
  readonly requiredElements: readonly string[];
}

export interface ConceptCard {
  readonly id: string;
  readonly title: string;
  readonly topic: string;
  readonly learningObjective: string;
  readonly introLine: string;
  readonly learningNotes: readonly LearningNoteStep[];
  readonly importantPoints: readonly string[];
  readonly practiceProblem: ConceptPracticeSpec;
}

export interface ReferenceTraceIteration {
  readonly iteration: number;
  readonly low: number;
  readonly high: number;
  readonly mid: number;
  readonly value: number;
  readonly decision: string;
  readonly comparison: string;
  readonly nextBoundaryUpdate: string;
  readonly nextLow: number;
  readonly nextHigh: number;
}

export interface ReferenceSolution {
  readonly target: number;
  readonly foundAtIndex: number;
  readonly foundIndex: number;
  readonly middleElementsInspected: number;
  readonly inspectedCount: number;
  readonly searchSuccessful: boolean;
  readonly midSequence: readonly number[];
  readonly iterations: readonly ReferenceTraceIteration[];
  readonly finalResultSummary: string;
  readonly finalSummaryText: string;
}

export interface ElementCoverage {
  initialBounds: boolean;
  midTracePerIteration: boolean;
  boundaryUpdates: boolean;
  finalIndex: boolean;
  inspectedCount: boolean;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  turnNumber?: number;
  action?: TutorAction;
  usedFallback?: boolean;
  detectedMisconception?: string | null;
}

export interface RunSummary {
  understandingLabel: UnderstandingLabel;
  reason: string;
  strengths: string[];
  gaps: string[];
  coveredElements: string[];
  missingElements: string[];
  nextStepRecommendation: string;
  referenceSolution?: ReferenceSolution;
}

export interface RunState {
  runId: string;
  conceptId: string;
  activeProblem: PracticeProblem;
  turnCount: number;
  maxTurns: typeof MAX_PRACTICE_TURNS;
  hintCount: number;
  maxHints: typeof MAX_HINTS;
  clarificationUsed: boolean;
  status: RunStatus;
  messages: ChatMessage[];
  summary: RunSummary | null;
  solutionRevealed: boolean;
  fallbackUsed: boolean;
  lastAction: TutorAction | null;
  createdAt: string;
  updatedAt: string;
}

export interface LatestTutorResponse {
  message: ChatMessage;
  action: TutorAction;
  classification: TutorClassification;
  tutorReply: string;
  understandingLabel: UnderstandingLabel | null;
  solutionRevealed: boolean;
  fallbackUsed: boolean;
  detectedMisconception?: string | null;
}

export interface EngineTelemetry {
  modelUsed: string;
  latencyMs: number;
  schemaValidated: boolean;
  hmacVerified: boolean;
  injectionShield: 'passed' | 'blocked';
  leakGuard: 'passed' | 'reclassified';
  fallbackUsed: boolean;
  allowedActionsNext: TutorAction[];
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
}

export interface StartSessionProblemInput {
  id?: string;
  title?: string;
  array: number[];
  target: number;
}

export interface StartSessionRequest {
  conceptId?: string;
  problem?: StartSessionProblemInput;
}

export interface StartSessionResponse {
  state: RunState;
  token: string;
}

export interface TutorRespondRequest {
  token: string;
  message: string;
  action?: TutorRequestAction;
  language?: TutorLanguage;
}

export interface TutorRespondResponse {
  state: RunState;
  token: string;
  latestResponse: LatestTutorResponse;
  fallbackUsed: boolean;
  telemetry: EngineTelemetry;
}

export interface HealthResponse {
  status: 'ok';
  aiConfigured: boolean;
}

export type ApiErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_SESSION'
  | 'RUN_ALREADY_COMPLETED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  error: string;
  code: ApiErrorCode;
  details?: string;
}
