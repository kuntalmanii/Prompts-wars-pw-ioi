'use client';

import { useId, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Eraser,
  Plus,
  RotateCcw,
  Target,
  Trash2,
} from 'lucide-react';
import type {
  ConceptCard,
  PracticeProblem,
  RunSummary,
} from '@/shared/types';
import { getArrayGridClasses } from './arrayGridClasses';
import { renderInlineCode } from './InlineFormattedText';

type ScratchpadPin = 'L' | 'M' | 'H';

interface ConceptPanelProps {
  conceptCard: ConceptCard;
  activeProblem: PracticeProblem;
  availableProblems: readonly PracticeProblem[];
  summary: RunSummary | null;
  isActive: boolean;
  isBusy: boolean;
  onSelectProblem: (problem: PracticeProblem) => void;
  onDeleteCustomProblem: (problemId: string) => void;
  onOpenAddModal: () => void;
  onResetToOfficial: () => void;
}

function cyclePin(current: ScratchpadPin | undefined): ScratchpadPin | undefined {
  if (!current) return 'L';
  if (current === 'L') return 'M';
  if (current === 'M') return 'H';
  return undefined;
}

function getPinBadgeClasses(pin: ScratchpadPin): string {
  switch (pin) {
    case 'L':
      return 'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81]';
    case 'M':
      return 'border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]';
    case 'H':
      return 'border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]';
  }
}

export function ConceptPanel({
  conceptCard,
  activeProblem,
  availableProblems,
  summary,
  isActive,
  isBusy,
  onSelectProblem,
  onDeleteCustomProblem,
  onOpenAddModal,
  onResetToOfficial,
}: ConceptPanelProps) {
  const selectorId = useId();
  const coveredSet = useMemo(
    () => new Set(summary?.coveredElements ?? []),
    [summary?.coveredElements],
  );
  const [pins, setPins] = useState<Record<number, ScratchpadPin>>({});

  const hasAnyPins = Object.keys(pins).length > 0;
  const isCustomProblem =
    !activeProblem.isOfficial && activeProblem.badge === 'Custom';
  const maxIndex = Math.max(0, activeProblem.array.length - 1);
  const problemSteps = useMemo(
    () => [
      {
        stepNumber: 1,
        description: `Initialize \`low = 0\`, \`high = length - 1\` for \`length = ${activeProblem.array.length}\` (indices \`0..${maxIndex}\`).`,
      },
      {
        stepNumber: 2,
        description:
          conceptCard.learningNotes[1]?.description ??
          '`mid = floor((low + high) / 2)`.',
      },
      {
        stepNumber: 3,
        leadIn: `Compare \`array[mid]\` with target \`${activeProblem.target}\`:`,
        branches: [
          `if equal -> found at \`mid\``,
          `if \`array[mid] < ${activeProblem.target}\` -> \`low = mid + 1\``,
          `if \`array[mid] > ${activeProblem.target}\` -> \`high = mid - 1\``,
        ],
      },
      {
        stepNumber: 4,
        description: `Repeat while \`low <= high\`. If \`low > high\`, target \`${activeProblem.target}\` is not present.`,
      },
    ],
    [activeProblem.array.length, activeProblem.target, conceptCard.learningNotes, maxIndex],
  );
  const dynamicProperties = useMemo(
    () =>
      conceptCard.importantPoints.map((point) => {
        if (point === 'Sorted ascending input required') {
          return `Sorted ascending (${activeProblem.array.length} ${
            activeProblem.array.length === 1 ? 'item' : 'items'
          })`;
        }
        if (point === '0-based indexing') {
          return `0-based indices (0..${maxIndex})`;
        }
        return point;
      }),
    [activeProblem.array.length, conceptCard.importantPoints, maxIndex],
  );

  function handleCycleTilePin(index: number) {
    if (!isActive) return;
    setPins((prev) => {
      const next = { ...prev };
      const cycled = cyclePin(prev[index]);
      if (cycled) {
        next[index] = cycled;
      } else {
        delete next[index];
      }
      return next;
    });
  }

  return (
    <aside
      aria-label="Practice problem and Binary Search concept reference"
      className="flex flex-col gap-3 lg:h-full lg:min-h-0"
    >
      {/* Pinned Practice Problem Card — permanently visible on desktop */}
      <section className="shrink-0 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
        {/* Compact Problem Switcher Row */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <label htmlFor={selectorId} className="sr-only">
              Select Binary Search practice problem
            </label>
            <select
              id={selectorId}
              disabled={isBusy}
              value={activeProblem.id}
              onChange={(event) => {
                const chosen = availableProblems.find(
                  (p) => p.id === event.target.value,
                );
                if (chosen) {
                  onSelectProblem(chosen);
                }
              }}
              className="min-w-0 flex-1 truncate rounded-lg border border-[#CBD5E1] bg-[#F7F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {availableProblems.map((problem) => (
                <option key={problem.id} value={problem.id}>
                  {problem.title}
                </option>
              ))}
            </select>

            {isCustomProblem && (
              <button
                type="button"
                disabled={isBusy}
                aria-label={`Delete custom problem ${activeProblem.title}`}
                onClick={() => onDeleteCustomProblem(activeProblem.id)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] transition-colors hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#991B1B] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onOpenAddModal}
            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Custom Binary Search</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <h2 className="truncate text-base font-semibold tracking-tight text-[#0F172A] sm:text-lg">
              {activeProblem.isOfficial ? 'Binary Search Trace' : activeProblem.title}
            </h2>
            {!activeProblem.isOfficial && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onResetToOfficial}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#15803D] underline-offset-2 hover:underline disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset to Official</span>
              </button>
            )}
          </div>

          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#BEF264] bg-[#ECFCCB] px-3 py-1 font-mono text-xs font-semibold text-[#14532D]">
            <Target className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            <span>Target: {activeProblem.target}</span>
          </div>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[#475569] sm:text-sm">
          Trace how Binary Search locates the target in this ascending 0-indexed array.
        </p>

        {/* Monospace Index-Value Array Tiles + Zero-Spoiler Personal Scratchpad */}
        <div className="mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#475569]">
            <span title="Personal scratchpad — not graded">
              {isActive
                ? 'Click tiles to pin L / M / H · Personal scratchpad — not graded'
                : 'Sorted Array (0-based indices)'}
            </span>
            <div className="flex items-center gap-2">
              {isActive && hasAnyPins && (
                <button
                  type="button"
                  onClick={() => setPins({})}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F7F8F5] px-2 py-0.5 text-[11px] font-medium text-[#475569] transition-colors hover:border-[#CBD5E1] hover:text-[#0F172A]"
                >
                  <Eraser className="h-3 w-3" aria-hidden="true" />
                  <span>Clear pins</span>
                </button>
              )}
              <span className="font-mono">length = {activeProblem.array.length}</span>
            </div>
          </div>

          <div
            role="list"
            aria-label="Sorted array elements with 0-based indices and optional scratchpad pins"
            className={`mt-1.5 grid gap-1.5 ${getArrayGridClasses(
              activeProblem.array.length,
            )}`}
          >
            {activeProblem.array.map((value, index) => {
              const pin = pins[index];
              return (
                <div
                  key={index}
                  role="listitem"
                  className="flex min-w-0 flex-col items-center"
                >
                  <button
                    type="button"
                    disabled={!isActive}
                    title={
                      isActive
                        ? 'Personal scratchpad — not graded (click to cycle None → L → M → H)'
                        : undefined
                    }
                    aria-label={`Index ${index}, value ${value}${
                      pin ? `, pinned ${pin}` : ''
                    }. Personal scratchpad, not graded.`}
                    onClick={() => handleCycleTilePin(index)}
                    className={`flex w-full flex-col items-center overflow-hidden rounded-xl border transition-all ${
                      pin
                        ? 'border-[#0F172A] bg-[#F7F8F5]'
                        : 'border-slate-200 bg-white'
                    } ${
                      isActive
                        ? 'cursor-pointer hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50/50'
                        : 'cursor-default'
                    }`}
                  >
                    <span className="flex w-full items-center justify-center bg-transparent py-1.5 font-mono text-sm font-semibold text-[#0F172A]">
                      {value}
                    </span>
                    <span className="w-full border-t border-slate-200/80 bg-[#F7F8F5]/75 py-0.5 text-center font-mono text-[11px] font-medium text-[#475569]">
                      {index}
                    </span>
                  </button>

                  {/* Fixed-height scratchpad pin indicator (prevents layout shift) */}
                  <div className="mt-1 flex h-4 items-center justify-center">
                    {pin && (
                      <span
                        className={`inline-flex h-4 min-w-5 items-center justify-center rounded border px-1 font-mono text-[10px] font-bold leading-none ${getPinBadgeClasses(
                          pin,
                        )}`}
                      >
                        {pin}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 5-Point Required Explanation Checklist */}
        <div className="mt-2 border-t border-[#E2E8F0] pt-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            Include in Your Explanation
          </h3>
          <ol className="mt-1.5 space-y-1">
            {conceptCard.practiceProblem.requiredElements.map((item, idx) => {
              const isCovered = summary ? coveredSet.has(item) : false;
              return (
                <li key={item} className="flex items-start gap-2.5 text-xs leading-5">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold ${
                      summary
                        ? isCovered
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-[#F1F5F9] text-[#475569]'
                        : 'border border-[#E2E8F0] bg-[#F7F8F5] text-[#0F172A]'
                    }`}
                  >
                    {summary && isCovered ? (
                      <Check className="h-2.5 w-2.5" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span
                    className={
                      summary && isCovered
                        ? 'font-medium text-[#0F172A]'
                        : 'text-[#475569]'
                    }
                  >
                    {item}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Independently Scrollable Collapsible Concept Card Reference (Unified Single White Card) */}
      <div
        className="editorial-accordion lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1"
        aria-label="Concept card reference"
      >
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <details>
            <summary className="flex cursor-pointer items-center gap-2.5 px-4 py-3 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] sm:px-5">
              <ChevronDown
                aria-hidden="true"
                className="accordion-chevron h-4 w-4 shrink-0 text-[#475569]"
              />
              <span>What is Binary Search &amp; Steps</span>
              <span className="ml-auto truncate rounded-full border border-slate-200 bg-[#F7F8F5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#475569]">
                n = {activeProblem.array.length} · Target {activeProblem.target}
              </span>
            </summary>
            <div className="border-t border-slate-100 px-4 py-3.5 text-xs leading-relaxed text-[#475569] sm:px-5">
              <p className="rounded-lg border border-[#E2E8F0] bg-[#F7F8F5] px-3 py-2 text-[#0F172A]">
                <span className="font-semibold">Objective: </span>
                {conceptCard.learningObjective}
              </p>
              <p className="mt-3 font-medium text-[#0F172A]">
                Tracing{' '}
                <code className="rounded border border-[#E2E8F0] bg-[#F7F8F5] px-1.5 py-0.5 font-mono text-[11px]">
                  [{activeProblem.array.join(', ')}]
                </code>{' '}
                for target{' '}
                <code className="rounded border border-[#BEF264] bg-[#ECFCCB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#14532D]">
                  {activeProblem.target}
                </code>
                :
              </p>
              <ol className="mt-2.5 space-y-2">
                {problemSteps.map((step) => {
                  if ('branches' in step && step.branches) {
                    return (
                      <li key={step.stepNumber} className="flex gap-2">
                        <span className="font-mono font-semibold text-[#15803D]">
                          {step.stepNumber}.
                        </span>
                        <div className="space-y-1.5">
                          <p>{renderInlineCode(step.leadIn)}</p>
                          <ul className="space-y-1 border-l-2 border-[#E2E8F0] pl-3">
                            {step.branches.map((branch, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span
                                  aria-hidden="true"
                                  className="mt-0.5 font-mono text-[11px] font-semibold text-[#15803D]"
                                >
                                  {idx === 0 ? '=' : idx === 1 ? '<' : '>'}
                                </span>
                                <span>{renderInlineCode(branch)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li key={step.stepNumber} className="flex gap-2">
                      <span className="font-mono font-semibold text-[#15803D]">
                        {step.stepNumber}.
                      </span>
                      <span>{renderInlineCode(step.description)}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </details>

          <details className="border-t border-slate-100">
            <summary className="flex cursor-pointer items-center gap-2.5 px-4 py-3 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] sm:px-5">
              <ChevronDown
                aria-hidden="true"
                className="accordion-chevron h-4 w-4 shrink-0 text-[#475569]"
              />
              <span>Key Properties</span>
            </summary>
            <div className="border-t border-slate-100 px-4 py-3.5 sm:px-5">
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {dynamicProperties.map((point) => (
                  <li
                    key={point}
                    className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F7F8F5] px-3 py-2 text-xs font-medium text-[#0F172A]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#15803D]"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </div>
      </div>
    </aside>
  );
}
