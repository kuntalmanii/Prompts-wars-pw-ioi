'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import type {
  ReferenceSolution,
  ReferenceTraceIteration,
} from '@/shared/types';
import { getArrayGridClasses } from './arrayGridClasses';

interface VisualBinarySearchTracerProps {
  array: readonly number[];
  referenceSolution: ReferenceSolution;
  solutionRevealed: boolean;
}

function formatDecisionLabel(
  step: ReferenceTraceIteration,
  target: number,
  isFinalStep: boolean,
  searchSuccessful: boolean,
): string {
  if (step.value < target) {
    const suffix =
      isFinalStep && !searchSuccessful
        ? ` (low=${step.nextLow} > high=${step.nextHigh} → Not Found)`
        : '';
    return `${step.value} < ${target} → low = ${step.nextLow}${suffix}`;
  }
  if (step.value > target) {
    const suffix =
      isFinalStep && !searchSuccessful
        ? ` (low=${step.nextLow} > high=${step.nextHigh} → Not Found)`
        : '';
    return `${step.value} > ${target} → high = ${step.nextHigh}${suffix}`;
  }
  return `${step.value} === ${target} → Found at index ${step.mid}`;
}

export function VisualBinarySearchTracer({
  array,
  referenceSolution,
  solutionRevealed,
}: VisualBinarySearchTracerProps) {
  const {
    iterations,
    target,
    foundIndex,
    inspectedCount,
    searchSuccessful,
  } = referenceSolution;

  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const safeIndex = Math.min(activeStepIndex, Math.max(0, iterations.length - 1));
  const currentStep = iterations[safeIndex];
  const isFinalStep = safeIndex === iterations.length - 1;

  useEffect(() => {
    if (!isPlaying || iterations.length <= 1) return;

    const timer = window.setTimeout(() => {
      const next = Math.min(safeIndex + 1, iterations.length - 1);
      setActiveStepIndex(next);
      if (next >= iterations.length - 1) {
        setIsPlaying(false);
      }
    }, 1250);

    return () => window.clearTimeout(timer);
  }, [isPlaying, safeIndex, iterations.length]);

  if (!currentStep) {
    return null;
  }

  function handleSelectIteration(index: number) {
    setIsPlaying(false);
    setActiveStepIndex(index);
  }

  function handleTogglePlay() {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (safeIndex >= iterations.length - 1) {
      setActiveStepIndex(0);
    }
    setIsPlaying(true);
  }

  function handleReset() {
    setIsPlaying(false);
    setActiveStepIndex(0);
  }

  const isTargetFoundStep = currentStep.value === target;

  return (
    <div className="mt-5 space-y-4">
      {/* Interactive Step-by-Step Visual Trace Card */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
              Interactive Walkthrough
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Step-by-Step Visual Trace
              </h3>
              {!searchSuccessful && (
                <span className="rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#312E81]">
                  Target Not Found (low &gt; high)
                </span>
              )}
            </div>
          </div>

          {/* Step Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {iterations.map((step, index) => {
              const isSelected = safeIndex === index;
              return (
                <button
                  key={step.iteration}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectIteration(index)}
                  className={`inline-flex min-h-8 items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-[#0F172A] bg-[#0F172A] text-[#FFFFFF]'
                      : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Iteration {step.iteration}
                </button>
              );
            })}

            <button
              type="button"
              disabled={iterations.length <= 1}
              onClick={handleTogglePlay}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#15803D] bg-[#15803D] px-2.5 py-1 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>Play Trace</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset visual trace to Iteration 1"
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Dynamic Element Array Tiles with Pointer Badges & Eliminated Halves */}
        <div
          role="group"
          aria-label={`Binary search state at iteration ${currentStep.iteration}`}
          className={`mt-4 grid gap-1.5 ${getArrayGridClasses(array.length)}`}
        >
          {array.map((value, idx) => {
            const isInWindow = idx >= currentStep.low && idx <= currentStep.high;
            const isLow = idx === currentStep.low;
            const isMid = idx === currentStep.mid;
            const isHigh = idx === currentStep.high;
            const isMatchedMid = isMid && isTargetFoundStep;

            return (
              <div key={idx} className="flex min-w-0 flex-col items-center">
                <motion.div
                  initial={false}
                  animate={{
                    opacity: isInWindow ? 1 : 0.85,
                    scale: isMid ? 1.03 : 1,
                  }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className={`flex w-full flex-col items-center overflow-hidden rounded-lg border ${
                    isMatchedMid
                      ? 'border-2 border-[#15803D] bg-[#DCFCE7] text-[#14532D] shadow-xs'
                      : isMid
                        ? 'border-2 border-[#0F172A] bg-[#FEF3C7] text-[#0F172A] shadow-xs'
                        : isInWindow
                          ? 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A]'
                          : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  <span className="py-2 font-mono text-sm font-semibold">
                    {value}
                  </span>
                  <span
                    className={`w-full border-t py-0.5 text-center font-mono text-[10px] font-medium ${
                      isMatchedMid
                        ? 'border-[#86EFAC] text-[#14532D]'
                        : isMid
                          ? 'border-[#FCD34D] text-[#78350F]'
                          : 'border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    {idx}
                  </span>
                </motion.div>

                {/* Fixed-height pointer slot prevents layout shift across iterations */}
                <div className="mt-1.5 flex min-h-[3.5rem] flex-col items-center gap-0.5">
                  {isLow && (
                    <span className="rounded border border-[#C7D2FE] bg-[#EEF2FF] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase leading-none text-[#312E81]">
                      low
                    </span>
                  )}
                  {isMid && (
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase leading-none ${
                        isMatchedMid
                          ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                          : 'border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]'
                      }`}
                    >
                      mid
                    </span>
                  )}
                  {isHigh && (
                    <span className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase leading-none text-[#0F172A]">
                      high
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Formula & Comparison Decision Bar */}
        <div className="mt-2 grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-xs sm:grid-cols-2">
          <div className="flex flex-col justify-center">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
              Middle Calculation (Iteration {currentStep.iteration})
            </span>
            <p className="mt-0.5 font-mono font-semibold text-[#0F172A]">
              mid = floor(({currentStep.low} + {currentStep.high}) / 2) ={' '}
              {currentStep.mid}
            </p>
          </div>

          <div className="flex flex-col justify-center sm:border-l sm:border-[#E2E8F0] sm:pl-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
              Comparison &amp; Decision
            </span>
            <p
              className={`mt-0.5 font-mono font-semibold ${
                isTargetFoundStep
                  ? 'text-[#15803D]'
                  : isFinalStep && !searchSuccessful
                    ? 'text-[#312E81]'
                    : 'text-[#0F172A]'
              }`}
            >
              {formatDecisionLabel(
                currentStep,
                target,
                isFinalStep,
                searchSuccessful,
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Reference Answer Table, Logic & Final Summary (shown whenever solution is revealed) */}
      {solutionRevealed && (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F7F8F5] px-4 py-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
              Complete Worked Answer &amp; Logic
            </h3>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold text-[#0F172A]">
              <span className="rounded-md border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-0.5">
                Target: {target}
              </span>
              {searchSuccessful ? (
                <span className="rounded-md border border-[#86EFAC] bg-[#DCFCE7] px-2 py-0.5 text-[#14532D]">
                  Index: {foundIndex}
                </span>
              ) : (
                <span className="rounded-md border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-[#312E81]">
                  Target Not Found (low &gt; high)
                </span>
              )}
              <span className="rounded-md border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-0.5">
                Middle elements inspected: {inspectedCount}
              </span>
            </div>
          </div>

          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs leading-relaxed text-[#334155]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
              Binary Search Logic
            </p>
            <p className="mt-1">
              Initialize 0-indexed bounds{' '}
              <code className="rounded bg-[#E2E8F0]/70 px-1 py-0.5 font-mono text-[11px] text-[#0F172A]">
                low = 0
              </code>{' '}
              and{' '}
              <code className="rounded bg-[#E2E8F0]/70 px-1 py-0.5 font-mono text-[11px] text-[#0F172A]">
                high = {Math.max(0, array.length - 1)}
              </code>
              . While{' '}
              <code className="rounded bg-[#E2E8F0]/70 px-1 py-0.5 font-mono text-[11px] text-[#0F172A]">
                low &lt;= high
              </code>
              , compute{' '}
              <code className="rounded bg-[#E2E8F0]/70 px-1 py-0.5 font-mono text-[11px] text-[#0F172A]">
                mid = floor((low + high) / 2)
              </code>
              : if{' '}
              <code className="rounded bg-[#E2E8F0]/70 px-1 py-0.5 font-mono text-[11px] text-[#0F172A]">
                array[mid] === {target}
              </code>
              , return <code className="font-mono text-[#0F172A]">mid</code>; if{' '}
              <code className="rounded bg-[#E2E8F0]/70 px-1 py-0.5 font-mono text-[11px] text-[#0F172A]">
                array[mid] &lt; {target}
              </code>
              , discard the left half (
              <code className="font-mono text-[#0F172A]">low = mid + 1</code>);
              otherwise discard the right half (
              <code className="font-mono text-[#0F172A]">high = mid - 1</code>).
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Binary Search reference trace iterations for target {target}
              </caption>
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#FFFFFF] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                  <th scope="col" className="px-3.5 py-2.5">
                    Iteration
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-mono">
                    Low
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-mono">
                    High
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-mono">
                    Mid
                  </th>
                  <th scope="col" className="px-3.5 py-2.5 font-mono">
                    Array[Mid]
                  </th>
                  <th scope="col" className="px-3.5 py-2.5">
                    Decision
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-[#FFFFFF]">
                {iterations.map((row, idx) => {
                  const isActiveRow = idx === safeIndex;
                  return (
                    <tr
                      key={row.iteration}
                      onClick={() => handleSelectIteration(idx)}
                      className={`cursor-pointer transition-colors ${
                        isActiveRow ? 'bg-[#ECFCCB]/40' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#0F172A]">
                        {row.iteration}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#475569]">
                        {row.low}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#475569]">
                        {row.high}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#0F172A]">
                        {row.mid}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#15803D]">
                        {row.value}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#0F172A]">
                        <span className="font-mono">{row.comparison}</span>{' '}
                        <ArrowRight
                          className="mx-1 inline h-3 w-3 text-[#475569]"
                          aria-hidden="true"
                        />{' '}
                        <span className="font-medium">
                          {row.nextBoundaryUpdate}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#E2E8F0] bg-[#F7F8F5] px-4 py-2.5 font-mono text-xs font-medium text-[#0F172A]">
            {referenceSolution.finalSummaryText}
          </div>
        </div>
      )}
    </div>
  );
}
