'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Check, Eye, Mic, MicOff, RotateCcw, Send } from 'lucide-react';
import type { PracticeProblem, TutorLanguage } from '@/shared/types';
import { SampleInputsPopover } from './SampleInputsPopover';
import { TraceBuilderForm, type BuilderRow } from './TraceBuilderForm';
import { useSpeechDictation } from './useSpeechDictation';

type InputMode = 'freeform' | 'builder';

interface TraceInputDockProps {
  activeProblem: PracticeProblem;
  language: TutorLanguage;
  isBusy: boolean;
  isStarting?: boolean;
  isCompleted: boolean;
  isSubmitting: boolean;
  focusInputTrigger: number;
  onSubmitAttempt: (message: string) => Promise<boolean>;
  onShowSolution: () => Promise<void>;
  onStartNewRun?: () => void;
}

const COMPLETENESS_CHECKS: readonly { label: string; pattern: RegExp }[] = [
  { label: 'Bounds', pattern: /low|high/i },
  { label: 'Mid Steps', pattern: /mid/i },
  { label: 'Updates', pattern: /update|set|greater|smaller|left|right/i },
  { label: 'Final Index', pattern: /index|found|not found|-1/i },
  {
    label: 'Count',
    pattern: /inspect|count|element|check|\d+\s*(middle|step|iteration)/i,
  },
];

function createEmptyRow(idSeed: number): BuilderRow {
  return { id: `step-${idSeed}`, mid: '', midValue: '', decision: '' };
}

function serializeBuilderTrace(params: {
  target: number;
  initialLow: string;
  initialHigh: string;
  rows: readonly BuilderRow[];
  isNotFound: boolean;
  finalIndex: string;
  inspectedCount: string;
}): string {
  const parts: string[] = [];

  if (params.initialLow.trim() || params.initialHigh.trim()) {
    const bounds: string[] = [];
    if (params.initialLow.trim()) bounds.push(`low = ${params.initialLow.trim()}`);
    if (params.initialHigh.trim()) bounds.push(`high = ${params.initialHigh.trim()}`);
    parts.push(`Initially ${bounds.join(' and ')}.`);
  }

  params.rows.forEach((row, idx) => {
    const m = row.mid.trim();
    const v = row.midValue.trim();
    const d = row.decision.trim();
    if (!m && !v && !d) return;

    const segments: string[] = [];
    if (m) segments.push(`mid = ${m}`);
    if (v) segments.push(m ? `array[${m}] = ${v}` : `value = ${v}`);
    if (d) segments.push(d);
    parts.push(`Iteration ${idx + 1}: ${segments.join(', ')}.`);
  });

  if (params.isNotFound) {
    parts.push(
      `Target ${params.target} is not found (loop terminates with low > high).`,
    );
  } else if (params.finalIndex.trim()) {
    parts.push(
      `Target ${params.target} found at index ${params.finalIndex.trim()}.`,
    );
  }

  if (params.inspectedCount.trim()) {
    parts.push(`Middle elements inspected: ${params.inspectedCount.trim()}.`);
  }

  return parts.join(' ').trim();
}

export function TraceInputDock({
  activeProblem,
  language,
  isBusy,
  isStarting = false,
  isCompleted,
  isSubmitting,
  focusInputTrigger,
  onSubmitAttempt,
  onShowSolution,
  onStartNewRun,
}: TraceInputDockProps) {
  const [mode, setMode] = useState<InputMode>('freeform');
  const [inputValue, setInputValue] = useState('');

  // Trace Builder state
  const rowIdCounterRef = useRef<number>(2);
  const [initialLow, setInitialLow] = useState('');
  const [initialHigh, setInitialHigh] = useState('');
  const [rows, setRows] = useState<BuilderRow[]>(() => [createEmptyRow(1)]);
  const [finalIndex, setFinalIndex] = useState('');
  const [isNotFound, setIsNotFound] = useState(false);
  const [inspectedCount, setInspectedCount] = useState('');

  const focusTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const textareaId = useId();
  const hintTextId = useId();

  const appendDictation = useCallback((cleaned: string) => {
    setInputValue((prev) => {
      const next = prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned;
      return next.slice(0, 2000);
    });
  }, []);

  const { speechSupported, isListening, stopDictation, toggleDictation } =
    useSpeechDictation({
      language,
      isCompleted,
      onTranscriptChunk: appendDictation,
    });

  const hasBuilderInput = useMemo(
    () =>
      Boolean(
        initialLow.trim() ||
          initialHigh.trim() ||
          isNotFound ||
          finalIndex.trim() ||
          inspectedCount.trim() ||
          rows.some(
            (row) => row.mid.trim() || row.midValue.trim() || row.decision.trim(),
          ),
      ),
    [initialLow, initialHigh, isNotFound, finalIndex, inspectedCount, rows],
  );

  const hasSubmitInput =
    mode === 'freeform' ? inputValue.trim().length > 0 : hasBuilderInput;

  const completeness = useMemo(
    () =>
      COMPLETENESS_CHECKS.map((item) => ({
        label: item.label,
        matched: item.pattern.test(inputValue),
      })),
    [inputValue],
  );

  useEffect(() => {
    if (focusInputTrigger > 0 && !isCompleted && !isBusy) {
      textareaRef.current?.focus();
    }
  }, [focusInputTrigger, isCompleted, isBusy]);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  function resetBuilderFields() {
    setInitialLow('');
    setInitialHigh('');
    const nextSeed = rowIdCounterRef.current++;
    setRows([createEmptyRow(nextSeed)]);
    setFinalIndex('');
    setIsNotFound(false);
    setInspectedCount('');
  }

  async function submitCurrentInput() {
    if (isBusy || isCompleted || !hasSubmitInput) return;
    if (isListening) stopDictation();

    if (mode === 'freeform') {
      const ok = await onSubmitAttempt(inputValue);
      if (ok) setInputValue('');
      return;
    }

    const formatted = serializeBuilderTrace({
      target: activeProblem.target,
      initialLow,
      initialHigh,
      rows,
      isNotFound,
      finalIndex,
      inspectedCount,
    });
    const ok = await onSubmitAttempt(formatted);
    if (ok) resetBuilderFields();
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCurrentInput();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      void submitCurrentInput();
    }
  }

  function handleSelectSampleInput(text: string) {
    setMode('freeform');
    setInputValue(text);
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }
    focusTimerRef.current = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  }

  return (
    <form
      onSubmit={handleFormSubmit}
      className={`shrink-0 rounded-2xl border bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors ${
        isCompleted ? 'border-[#E2E8F0] bg-[#F8FAFC]' : 'border-[#CBD5E1]'
      }`}
    >
      {/* Dock Header */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'freeform' && !isCompleted ? (
            <label
              htmlFor={textareaId}
              className="text-xs font-semibold uppercase tracking-wider text-[#475569]"
            >
              Your Trace Explanation
            </label>
          ) : (
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              {isCompleted ? 'Session Completed' : 'Your Trace Explanation'}
            </span>
          )}

          {!isCompleted && (
            <div
              role="group"
              aria-label="Input mode"
              className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F7F8F5] p-0.5"
            >
              <button
                type="button"
                aria-pressed={mode === 'freeform'}
                onClick={() => setMode('freeform')}
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  mode === 'freeform'
                    ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Freeform
              </button>
              <button
                type="button"
                aria-pressed={mode === 'builder'}
                onClick={() => {
                  if (isListening) stopDictation();
                  setMode('builder');
                }}
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  mode === 'builder'
                    ? 'bg-[#FFFFFF] text-[#15803D] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Trace Builder
              </button>
            </div>
          )}
        </div>

        <span id={hintTextId} className="text-[11px] text-[#475569]">
          {isCompleted
            ? 'Start a new run to practice again'
            : mode === 'freeform'
              ? `${
                  language === 'hi'
                    ? 'हिन्दी · '
                    : language === 'hinglish'
                      ? 'Hinglish · '
                      : language === 'ml'
                        ? 'മലയാളം · '
                        : language === 'ta'
                          ? 'தமிழ் · '
                          : ''
                }Cmd/Ctrl + Enter`
              : 'Guided builder formats your trace on submit'}
        </span>
      </div>

      {/* Zero-Spoiler Ultra-Compact Completeness Indicators */}
      {mode === 'freeform' && !isCompleted && (
        <div
          className="mb-2 flex flex-wrap items-center gap-1"
          title="Checks whether each topic is mentioned — does not grade accuracy."
        >
          {completeness.map((pill) => (
            <span
              key={pill.label}
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                pill.matched
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200/80 bg-slate-50/70 text-[#475569]'
              }`}
            >
              {pill.matched && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
              <span>{pill.label}</span>
            </span>
          ))}
        </div>
      )}

      {/* Input Area */}
      {mode === 'freeform' ? (
        <div className="relative">
          <div
            className="growable-textarea-wrap text-sm leading-relaxed"
            data-replicated-value={inputValue}
          >
            <textarea
              ref={textareaRef}
              id={textareaId}
              aria-describedby={hintTextId}
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              onKeyDown={handleTextareaKeyDown}
              disabled={isBusy || isCompleted}
              maxLength={2000}
              rows={3}
              placeholder="Explain your step-by-step trace (initial low & high, each mid index and value, updates, final index, and count)..."
              className={`auto-grow-textarea w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] py-3 pl-3.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#64748B] focus:border-[#15803D] disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#64748B] ${
                speechSupported && !isCompleted
                  ? inputValue.length > 0
                    ? 'pr-28'
                    : 'pr-12'
                  : inputValue.length > 0 && !isCompleted
                    ? 'pr-20'
                    : 'pr-3.5'
              }`}
            />
          </div>

          {inputValue.length > 0 && !isCompleted && (
            <span
              aria-live="polite"
              className={`pointer-events-none absolute bottom-3 font-mono text-[10px] text-[#475569]/80 ${
                speechSupported ? 'right-12' : 'right-3.5'
              }`}
            >
              ({inputValue.length}/2000)
            </span>
          )}

          {speechSupported && !isCompleted && (
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
              title={isListening ? 'Stop voice dictation' : 'Dictate your explanation'}
              onClick={toggleDictation}
              className={`absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
                isListening
                  ? 'border-[#84CC16] bg-[#ECFCCB] text-[#14532D]'
                  : 'border-[#E2E8F0] bg-[#F7F8F5] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#84CC16] ring-2 ring-[#FFFFFF] motion-safe:animate-pulse"
                  />
                </>
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      ) : (
        <TraceBuilderForm
          activeProblem={activeProblem}
          isBusy={isBusy}
          isCompleted={isCompleted}
          initialLow={initialLow}
          initialHigh={initialHigh}
          rows={rows}
          finalIndex={finalIndex}
          isNotFound={isNotFound}
          inspectedCount={inspectedCount}
          onChangeInitialLow={setInitialLow}
          onChangeInitialHigh={setInitialHigh}
          onChangeFinalIndex={setFinalIndex}
          onToggleNotFound={() => setIsNotFound((v) => !v)}
          onChangeInspectedCount={setInspectedCount}
          onAddRow={() => {
            if (rows.length >= 6) return;
            const nextSeed = rowIdCounterRef.current++;
            setRows((prev) => [...prev, createEmptyRow(nextSeed)]);
          }}
          onRemoveRow={(rowId) =>
            setRows((prev) =>
              prev.length > 1 ? prev.filter((r) => r.id !== rowId) : prev,
            )
          }
          onUpdateRow={(rowId, field, val) =>
            setRows((prev) =>
              prev.map((row) =>
                row.id === rowId ? { ...row, [field]: val } : row,
              ),
            )
          }
        />
      )}

      {/* Action Buttons Row */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {isCompleted ? (
          <>
            <span className="text-xs font-medium text-[#475569]">
              Practice run complete — start a fresh 3-turn session anytime.
            </span>

            <button
              type="button"
              disabled={isStarting}
              onClick={() => onStartNewRun?.()}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw
                className={`h-3.5 w-3.5 ${isStarting ? 'motion-safe:animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isStarting ? 'Starting New Run…' : 'Start New Run'}</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onShowSolution()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show Solution</span>
              </button>

              <SampleInputsPopover
                disabled={isBusy}
                onSelectSample={handleSelectSampleInput}
              />
            </div>

            <button
              type="submit"
              disabled={isBusy || !hasSubmitInput}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#15803D]"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSubmitting ? 'Evaluating…' : 'Submit Attempt'}</span>
            </button>
          </>
        )}
      </div>
    </form>
  );
}
