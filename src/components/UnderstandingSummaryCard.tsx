'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import type { PracticeProblem, RunState, UnderstandingLabel } from '@/shared/types';
import { renderInlineCode } from './InlineFormattedText';

const VisualBinarySearchTracer = dynamic(
  () =>
    import('./VisualBinarySearchTracer').then(
      (mod) => mod.VisualBinarySearchTracer,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-4 text-xs text-[#475569]"
      >
        Loading interactive Binary Search trace walkthrough…
      </div>
    ),
  },
);

interface UnderstandingSummaryCardProps {
  state: RunState;
  array: readonly number[];
  isStarting: boolean;
  onStartNewRun: () => void;
  onSummaryCopied?: () => void;
}

function getUnderstandingBadgeClasses(label: UnderstandingLabel): string {
  switch (label) {
    case 'Demonstrated Understanding':
      return 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]';
    case 'Developing':
      return 'border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]';
    case 'Getting Started':
      return 'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81]';
  }
}

function buildStudyReceiptMarkdown(
  state: RunState,
  problem: PracticeProblem,
): string {
  const { summary } = state;
  if (!summary) return '';

  const lines: string[] = [
    `# Binary Search Study Receipt — Teach, Don't Tell`,
    '',
    `- **Problem:** ${problem.title}`,
    `- **Sorted Array (0-indexed):** \`[${problem.array.join(', ')}]\``,
    `- **Target:** \`${problem.target}\``,
    `- **Understanding Label:** **${summary.understandingLabel}**`,
    `- **Run Breakdown:** Turns Used: ${state.turnCount}/${state.maxTurns} · Hints Used: ${state.hintCount}/${state.maxHints} · Clarification Used: ${state.clarificationUsed ? 'Yes' : 'No'}`,
    '',
    `## Evidence-Based Rationale`,
    summary.reason,
    '',
    `## What You Demonstrated`,
    ...summary.strengths.map((s) => `- ${s}`),
    '',
  ];

  if (summary.gaps.length > 0) {
    lines.push('## Observed Gaps', ...summary.gaps.map((g) => `- ${g}`), '');
  }

  if (summary.referenceSolution) {
    const ref = summary.referenceSolution;
    lines.push(
      '## Worked Reference Trace',
      '',
      '| Iteration | Low | High | Mid | Array[Mid] | Decision |',
      '| --- | --- | --- | --- | --- | --- |',
      ...ref.iterations.map(
        (step) =>
          `| ${step.iteration} | ${step.low} | ${step.high} | ${step.mid} | ${step.value} | ${step.decision} |`,
      ),
      '',
      `**Result:** ${ref.finalSummaryText}`,
      '',
    );
  }

  lines.push(
    '## Recommended Next Step',
    summary.nextStepRecommendation,
    '',
  );

  return lines.join('\n');
}

export function UnderstandingSummaryCard({
  state,
  array,
  isStarting,
  onStartNewRun,
  onSummaryCopied,
}: UnderstandingSummaryCardProps) {
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const { summary } = state;
  if (!summary || state.status !== 'completed') {
    return null;
  }

  async function handleCopySummary() {
    const markdown = buildStudyReceiptMarkdown(state, state.activeProblem);
    if (!markdown) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(markdown);
      } else {
        const helper = document.createElement('textarea');
        helper.value = markdown;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      setCopied(true);
      onSummaryCopied?.();
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure silently
    }
  }

  function handleExportMarkdown() {
    const markdown = buildStudyReceiptMarkdown(state, state.activeProblem);
    if (!markdown) return;

    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `binary-search-receipt-${state.activeProblem.id}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <motion.section
      aria-label="Understanding summary"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="rounded-2xl border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.06)] sm:p-6"
    >
      {/* Header + Understanding Label Badge + Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#BEF264] bg-[#ECFCCB] text-[#15803D]"
          >
            <Award className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
              End-of-Run Assessment
            </p>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Understanding Summary
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-semibold ${getUnderstandingBadgeClasses(
              summary.understandingLabel,
            )}`}
          >
            {summary.understandingLabel}
          </span>
        </div>
      </div>

      {/* Study Receipt Export Toolbar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2">
        <span className="text-[11px] font-medium text-[#475569]">
          Study Receipt (Markdown · zero user data stored)
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span className="text-[#15803D]">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                <span>Copy Summary</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
          >
            <Download className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
            <span>Export .md</span>
          </button>
        </div>
      </div>

      {/* Run Breakdown Strip */}
      <div
        aria-label="Run breakdown metrics"
        className="mt-4 grid grid-cols-3 gap-2.5"
      >
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#475569]">Turns Used</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
            {state.turnCount}/{state.maxTurns}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#475569]">Hints Used</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
            {state.hintCount}/{state.maxHints}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#475569]">Clarification</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
            {state.clarificationUsed ? 'Yes' : 'No'}
          </p>
        </div>
      </div>

      {/* Evidence-Based Rationale */}
      <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
          Evidence-Based Rationale
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-[#0F172A]">
          {renderInlineCode(summary.reason)}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-3 sm:grid-cols-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>What You Demonstrated</span>
            </h3>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#0F172A]">
              {summary.strengths.map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden="true" className="text-[#15803D]">
                    •
                  </span>
                  <span>{renderInlineCode(item)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {summary.gaps.length > 0 ? 'Observed Gaps' : 'Coverage'}
              </span>
            </h3>
            {summary.gaps.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#475569]">
                {summary.gaps.map((gap) => (
                  <li key={gap} className="flex gap-2">
                    <span aria-hidden="true">•</span>
                    <span>{renderInlineCode(gap)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                All 5 required Binary Search checkpoints were covered accurately.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Recommended Next Step Card */}
      <div className="mt-3 rounded-xl border border-[#BEF264] bg-[#ECFCCB]/60 p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#14532D]">
          <Sparkles className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
          <span>Recommended Next Step</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#14532D] sm:text-sm">
          {renderInlineCode(summary.nextStepRecommendation, 'emerald')}
        </p>
      </div>

      {/* Non-Spoiler Post-Run Interactive Visual Binary Search Tracer */}
      {summary.referenceSolution && (
        <VisualBinarySearchTracer
          array={array}
          referenceSolution={summary.referenceSolution}
          solutionRevealed={state.solutionRevealed}
        />
      )}

      {/* Prominent Start New Run CTA */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
        <p className="text-xs text-[#475569]">
          Ready for another attempt? Reset all turns, hints, and trace controls.
        </p>
        <button
          type="button"
          disabled={isStarting}
          onClick={onStartNewRun}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw
            className={`h-4 w-4 ${isStarting ? 'motion-safe:animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{isStarting ? 'Starting New Run…' : 'Start New Run'}</span>
        </button>
      </div>
    </motion.section>
  );
}
