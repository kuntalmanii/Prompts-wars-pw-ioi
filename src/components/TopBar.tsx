'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, HelpCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import type { RunState, TutorLanguage } from '@/shared/types';

interface TopBarProps {
  state: RunState | null;
  language: TutorLanguage;
  inspectorOpen: boolean;
  inspectorButtonRef?: RefObject<HTMLButtonElement | null>;
  isStarting: boolean;
  isSubmitting: boolean;
  onChangeLanguage: (language: TutorLanguage) => void;
  onToggleInspector: () => void;
  onStartNewRun: () => void;
}

const LANGUAGE_OPTIONS: readonly { value: TutorLanguage; label: string }[] = [
  { value: 'en', label: 'EN' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'hinglish', label: 'Hinglish' },
];

export function TopBar({
  state,
  language,
  inspectorOpen,
  inspectorButtonRef,
  isStarting,
  isSubmitting,
  onChangeLanguage,
  onToggleInspector,
  onStartNewRun,
}: TopBarProps) {
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const popoverId = useId();
  const titleId = useId();
  const langSelectId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const turnCount = state?.turnCount ?? 0;
  const maxTurns = state?.maxTurns ?? 3;
  const hintCount = state?.hintCount ?? 0;
  const maxHints = state?.maxHints ?? 2;
  const clarificationUsed = state?.clarificationUsed ?? false;
  const isCompleted = state?.status === 'completed';

  useEffect(() => {
    if (!howItWorksOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setHowItWorksOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setHowItWorksOpen(false);
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [howItWorksOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-sm lg:h-16">
      <div className="mx-auto flex h-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:flex-nowrap lg:px-8 lg:py-0">
        {/* Minimal Brand Link back to Landing Page */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 rounded-lg py-1 transition-opacity hover:opacity-80"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#BEF264] bg-[#ECFCCB] text-[#15803D]"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-[#0F172A] sm:text-base">
            Teach, Don&apos;t Tell
          </span>
        </Link>

        {/* Single Unified Status Capsule + Right Utility Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:flex-nowrap">
          {/* Unified White Run Status Pill */}
          <div
            role="status"
            aria-live="polite"
            className="flex max-w-full shrink-0 items-center divide-x divide-slate-200 whitespace-nowrap rounded-full border border-slate-200 bg-white px-1 py-1 text-xs text-[#475569] shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <span
              aria-label={`Turn ${turnCount} of ${maxTurns}`}
              className="inline-flex items-center gap-1.5 px-3 py-0.5 font-mono font-semibold text-[#0F172A]"
            >
              <span>
                Turn {turnCount}/{maxTurns}
              </span>
              <span className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: maxTurns }).map((_, index) => {
                  const filled = index < turnCount;
                  return (
                    <motion.span
                      key={index}
                      initial={false}
                      animate={{
                        scale: filled ? 1 : 0.9,
                        backgroundColor: filled
                          ? isCompleted
                            ? '#15803D'
                            : '#0F172A'
                          : '#CBD5E1',
                      }}
                      transition={{ duration: 0.18 }}
                      className="h-1.5 w-1.5 rounded-full"
                    />
                  );
                })}
              </span>
            </span>

            <span
              aria-label={`Hints used: ${hintCount} of ${maxHints}`}
              className="px-3 py-0.5 font-mono font-medium text-[#0F172A]"
            >
              Hints {hintCount}/{maxHints}
            </span>

            <span
              aria-label={`Clarification status: ${
                clarificationUsed ? 'Used' : 'Available'
              }`}
              className={`hidden px-3 py-0.5 font-medium sm:inline-flex ${
                clarificationUsed ? 'text-[#475569]' : 'text-[#15803D]'
              }`}
            >
              Clarification: {clarificationUsed ? 'Used' : 'Available'}
            </span>
          </div>

          {/* Right Utility Controls (h-9, matching pill radii, clean separation) */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 lg:border-l lg:border-slate-200 lg:pl-3">
            {/* Compact Language Select */}
            <div className="shrink-0">
              <label htmlFor={langSelectId} className="sr-only">
                Tutor response language
              </label>
              <select
                id={langSelectId}
                value={language}
                onChange={(event) =>
                  onChangeLanguage(event.target.value as TutorLanguage)
                }
                className="h-9 cursor-pointer rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              ref={inspectorButtonRef}
              type="button"
              aria-expanded={inspectorOpen}
              onClick={onToggleInspector}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${
                inspectorOpen
                  ? 'border-[#BEF264] bg-[#ECFCCB] text-[#14532D]'
                  : 'border-transparent text-[#475569] hover:border-slate-200 hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inspector</span>
            </button>

            <div className="relative shrink-0">
              <button
                ref={triggerRef}
                type="button"
                aria-expanded={howItWorksOpen}
                aria-controls={popoverId}
                onClick={() => setHowItWorksOpen((prev) => !prev)}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-3 text-xs font-medium text-[#475569] transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">How It Works</span>
              </button>

              <AnimatePresence>
                {howItWorksOpen && (
                  <motion.div
                    ref={popoverRef}
                    id={popoverId}
                    role="dialog"
                    aria-labelledby={titleId}
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="fixed inset-x-4 top-20 z-50 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
                          Socratic Pedagogy
                        </p>
                        <h2
                          id={titleId}
                          className="mt-0.5 text-sm font-semibold text-[#0F172A]"
                        >
                          3-Turn Learning Flow
                        </h2>
                      </div>
                      <button
                        type="button"
                        aria-label="Close How It Works"
                        onClick={() => {
                          setHowItWorksOpen(false);
                          triggerRef.current?.focus();
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#475569]">
                      <li className="flex gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECFCCB] font-mono text-[11px] font-semibold text-[#14532D]">
                          1
                        </span>
                        <span>
                          <strong className="font-semibold text-[#0F172A]">
                            3 Learner Turns Max:
                          </strong>{' '}
                          Walk through all 5 trace checkpoints within 3 turns. Every submission—including empty or off-topic turns—uses 1 turn.
                        </span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECFCCB] font-mono text-[11px] font-semibold text-[#14532D]">
                          2
                        </span>
                        <span>
                          <strong className="font-semibold text-[#0F172A]">
                            Targeted Hints &amp; Clarification:
                          </strong>{' '}
                          Turn 1 allows at most 1 leak-free clarifying question (0 hints used) or Hint 1. Turn 2 provides your next hint without giving away the final index.
                        </span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECFCCB] font-mono text-[11px] font-semibold text-[#14532D]">
                          3
                        </span>
                        <span>
                          <strong className="font-semibold text-[#0F172A]">
                            Worked Solution &amp; Assessment:
                          </strong>{' '}
                          Solve accurately to earn{' '}
                          <span className="font-medium text-[#15803D]">
                            Demonstrated Understanding
                          </span>{' '}
                          (0 hints) or{' '}
                          <span className="font-medium text-[#0F172A]">
                            Developing
                          </span>{' '}
                          (1+ hints). Click <em>Show Solution</em> anytime to inspect the worked trace.
                        </span>
                      </li>
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Start New Run button */}
            <button
              type="button"
              disabled={isStarting || isSubmitting}
              onClick={onStartNewRun}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw
                className={`h-3.5 w-3.5 ${isStarting ? 'motion-safe:animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isStarting ? 'Resetting…' : 'Start New Run'}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
