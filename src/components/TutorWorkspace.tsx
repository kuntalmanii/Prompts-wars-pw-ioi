'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  HelpCircle,
  Info,
  Lightbulb,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  ChatMessage,
  PracticeProblem,
  RunState,
  TutorAction,
  TutorLanguage,
} from '@/shared/types';
import { TraceInputDock } from './TraceInputDock';
import {
  renderFormattedBlocks,
  renderInlineCode,
} from './InlineFormattedText';
import { UnderstandingSummaryCard } from './UnderstandingSummaryCard';

interface TutorWorkspaceProps {
  activeProblem: PracticeProblem;
  state: RunState | null;
  language: TutorLanguage;
  isStarting: boolean;
  isSubmitting: boolean;
  focusInputTrigger: number;
  errorMessage: string | null;
  sessionInvalidated?: boolean;
  aiConfigured?: boolean | null;
  onDismissError: () => void;
  onSubmitAttempt: (message: string) => Promise<boolean>;
  onShowSolution: () => Promise<void>;
  onStartNewRun: () => Promise<void>;
  onSummaryCopied?: () => void;
}

function getTutorBadgeMeta(action?: TutorAction): {
  label: string;
  sublabel?: string;
  className: string;
  cardBorderClassName: string;
  railClassName: string;
  icon: ReactNode;
} {
  switch (action) {
    case 'clarification':
      return {
        label: 'Clarifying Question',
        className: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-slate-400',
        icon: <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'hint_1':
      return {
        label: 'Hint 1 of 2',
        className: 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-amber-500',
        icon: <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'hint_2':
      return {
        label: 'Hint 2 of 2',
        className: 'border-[#BEF264] bg-[#ECFCCB] text-[#365314]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-lime-600',
        icon: <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'redirect':
      return {
        label: 'Redirect',
        sublabel: 'Turn used · No hint counted',
        className: 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-zinc-400',
        icon: <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'reveal_solution':
      return {
        label: 'Worked Solution',
        className: 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-emerald-600',
        icon: <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'complete_correct':
      return {
        label: 'Trace Verified',
        className: 'border-[#BEF264] bg-[#ECFCCB] text-[#14532D]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-emerald-600',
        icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    default:
      return {
        label: 'Tutor',
        className: 'border-[#E2E8F0] bg-[#F7F8F5] text-[#475569]',
        cardBorderClassName: 'border-[#E2E8F0] bg-[#FFFFFF]',
        railClassName: 'border-l-[3px] border-l-slate-400',
        icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
      };
  }
}

function MessageCard({ message }: { message: ChatMessage }) {
  if (message.role === 'learner') {
    return (
      <motion.article
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="ml-auto max-w-[92%] rounded-2xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:max-w-[85%]"
      >
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            Your Explanation
          </span>
          {message.turnNumber !== undefined && (
            <span className="rounded-full border border-[#E2E8F0] bg-[#F7F8F5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F172A]">
              Turn {message.turnNumber}
            </span>
          )}
        </div>
        <div className="text-sm leading-relaxed text-[#0F172A]">
          {renderFormattedBlocks(message.content)}
        </div>
      </motion.article>
    );
  }

  const badge = getTutorBadgeMeta(message.action);
  const showMisconceptionPill =
    (message.action === 'hint_1' || message.action === 'hint_2') &&
    Boolean(message.detectedMisconception);

  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`mr-auto max-w-[96%] rounded-2xl border px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:max-w-[92%] ${badge.cardBorderClassName} ${badge.railClassName}`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
        >
          {badge.icon}
          <span>{badge.label}</span>
        </span>
        {badge.sublabel && (
          <span className="text-[11px] font-medium text-[#475569]">
            {badge.sublabel}
          </span>
        )}
      </div>

      {showMisconceptionPill && message.detectedMisconception && (
        <div className="mb-2.5 inline-flex max-w-full items-start gap-1.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-xs font-medium text-[#92400E]">
          <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">Focus area:</strong>{' '}
            {renderInlineCode(message.detectedMisconception)}
          </span>
        </div>
      )}

      <div className="space-y-1 text-sm leading-relaxed text-[#0F172A]">
        {renderFormattedBlocks(message.content)}
      </div>
    </motion.article>
  );
}

export function TutorWorkspace({
  activeProblem,
  state,
  language,
  isStarting,
  isSubmitting,
  focusInputTrigger,
  errorMessage,
  sessionInvalidated = false,
  aiConfigured = null,
  onDismissError,
  onSubmitAttempt,
  onShowSolution,
  onStartNewRun,
  onSummaryCopied,
}: TutorWorkspaceProps) {
  const streamEndRef = useRef<HTMLDivElement>(null);

  const isCompleted = state?.status === 'completed';
  const isBusy = isStarting || isSubmitting || !state || sessionInvalidated;
  const messages = state?.messages ?? [];

  // Keep newest tutor feedback / summary in view smoothly
  useEffect(() => {
    if (messages.length > 0 || isSubmitting || isCompleted) {
      streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, isSubmitting, isCompleted]);

  return (
    <section
      aria-label="Socratic tutor conversation"
      className="flex flex-col gap-3 lg:h-full lg:min-h-0"
    >
      {/* Fallback Banner (honest disclosure when Gemini fallback was used) */}
      <AnimatePresence>
        {state?.fallbackUsed && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex shrink-0 items-start gap-2.5 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs leading-relaxed text-[#78350F]"
          >
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold">Fallback Mode Active</strong> —{' '}
              {aiConfigured === false
                ? 'Server AI API key is not configured on this deployment; using rule-based evaluation.'
                : 'Gemini API temporarily unavailable; using rule-based evaluation.'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Conversation Stream + Summary + Tracer */}
      <div className="flex flex-col space-y-3.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1.5">
        {/* Opening Tutor Welcome Card (0 turns consumed) */}
        <article className="rounded-2xl border border-[#E2E8F0] border-l-[3px] border-l-emerald-600 bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
            AI Learning Companion
          </p>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Walk me through how Binary Search locates{' '}
            <code className="rounded border border-[#E2E8F0] bg-[#F7F8F5] px-1.5 py-0.5 font-mono text-sm font-semibold text-[#15803D]">
              {activeProblem.target}
            </code>
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
            Explain each step in your own words: start with your initial{' '}
            <code className="rounded border border-[#E2E8F0] bg-[#F7F8F5] px-1 py-0.5 font-mono text-xs text-[#0F172A]">
              low
            </code>{' '}
            and{' '}
            <code className="rounded border border-[#E2E8F0] bg-[#F7F8F5] px-1 py-0.5 font-mono text-xs text-[#0F172A]">
              high
            </code>
            , trace every{' '}
            <code className="rounded border border-[#E2E8F0] bg-[#F7F8F5] px-1 py-0.5 font-mono text-xs text-[#0F172A]">
              mid
            </code>{' '}
            index and value, describe how the search window updates, and finish with the final outcome and total middle elements inspected.
          </p>
        </article>

        {/* Quiet Centered 3-Step Run Overview before Turn 1 */}
        {messages.length === 0 && !isSubmitting && !isStarting && (
          <div
            aria-label="3-turn run overview"
            className="flex flex-1 flex-col items-center justify-center px-4 py-6 text-center"
          >
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
              <div className="flex items-center gap-2 text-xs text-[#475569]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 opacity-75">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="font-medium text-slate-600">
                  Turn 1: Attempt
                </span>
              </div>

              <ArrowRight
                className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block"
                aria-hidden="true"
              />

              <div className="flex items-center gap-2 text-xs text-[#475569]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 opacity-75">
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="font-medium text-slate-600">
                  Turn 2: Targeted Hint
                </span>
              </div>

              <ArrowRight
                className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block"
                aria-hidden="true"
              />

              <div className="flex items-center gap-2 text-xs text-[#475569]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 opacity-75">
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="font-medium text-slate-600">
                  Turn 3: Summary &amp; Visual Trace
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Initial Session Initialization Loading State */}
        {isStarting && !state && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 text-xs font-medium text-[#475569]"
          >
            Initializing signed tutoring session…
          </div>
        )}

        {/* Turn Messages (polite live region for screen-reader announcements) */}
        <div aria-live="polite" aria-relevant="additions" className="space-y-3.5">
          {messages.map((msg) => (
            <MessageCard key={msg.id} message={msg} />
          ))}
        </div>

        {/* Loading Skeleton while awaiting tutor evaluation */}
        <AnimatePresence>
          {isSubmitting && (
            <motion.div
              role="status"
              aria-live="polite"
              aria-label="Tutor is reviewing your explanation"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mr-auto w-full max-w-[92%] rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#84CC16] motion-safe:animate-pulse" />
                <span className="text-xs font-medium text-[#475569]">
                  Analyzing your Binary Search trace…
                </span>
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-3 w-4/5 rounded bg-[#E2E8F0] motion-safe:animate-pulse" />
                <div className="h-3 w-3/5 rounded bg-[#F1F5F9] motion-safe:animate-pulse" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* End-of-Run Understanding Summary Card */}
        {isCompleted && state?.summary && (
          <UnderstandingSummaryCard
            state={state}
            array={activeProblem.array}
            isStarting={isStarting}
            onStartNewRun={() => void onStartNewRun()}
            onSummaryCopied={onSummaryCopied}
          />
        )}

        <div ref={streamEndRef} />
      </div>

      {/* Inline Network / API Error Recovery Banner */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            <div className="flex items-center gap-2">
              {(!state || sessionInvalidated) && (
                <button
                  type="button"
                  disabled={isStarting}
                  onClick={() => void onStartNewRun()}
                  className="rounded-md border border-[#FCA5A5] bg-[#FFFFFF] px-2.5 py-1 font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:opacity-50"
                >
                  {!state
                    ? 'Retry Session'
                    : isStarting
                      ? 'Starting New Run…'
                      : 'Start New Run'}
                </button>
              )}
              {!sessionInvalidated && (
                <button
                  type="button"
                  onClick={onDismissError}
                  className="rounded-md px-2 py-1 font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
                >
                  Dismiss
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dual-Mode Input Dock */}
      <TraceInputDock
        activeProblem={activeProblem}
        language={language}
        isBusy={isBusy}
        isStarting={isStarting}
        isCompleted={Boolean(isCompleted)}
        isSubmitting={isSubmitting}
        focusInputTrigger={focusInputTrigger}
        onSubmitAttempt={onSubmitAttempt}
        onShowSolution={onShowSolution}
        onStartNewRun={() => void onStartNewRun()}
      />
    </section>
  );
}
