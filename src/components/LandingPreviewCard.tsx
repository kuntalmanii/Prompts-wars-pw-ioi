'use client';

import { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, Lightbulb, MessageSquareWarning } from 'lucide-react';

type PreviewMode = 'teaches' | 'tells';

export function LandingPreviewCard() {
  const [mode, setMode] = useState<PreviewMode>('teaches');

  return (
    <MotionConfig reducedMotion="user">
      <div className="rounded-3xl border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] sm:p-6">
      {/* Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#475569]">
            Pedagogy Comparison
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
            Array: <span className="font-mono">[3, 8, …, 31, …, 56]</span> · Target{' '}
            <span className="font-mono text-[#15803D]">31</span>
          </p>
        </div>

        <div
          role="group"
          aria-label="Comparison mode toggle"
          className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-1"
        >
          <button
            type="button"
            aria-pressed={mode === 'tells'}
            onClick={() => setMode('tells')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'tells'
                ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Typical Chatbot (Tells)
          </button>
          <button
            type="button"
            aria-pressed={mode === 'teaches'}
            onClick={() => setMode('teaches')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'teaches'
                ? 'bg-[#15803D] text-[#FFFFFF] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Our AI Companion (Teaches)
          </button>
        </div>
      </div>

      {/* Simulated Learner Misconception */}
      <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F7F8F5] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            Learner Attempt · Turn 1
          </span>
          <span className="rounded-full border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
            Linear Scan Misconception
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[#0F172A]">
          &ldquo;I check 3, 8, 12, 17, 23, 31 one by one from left to right. That takes 6 checks and finds 31 at index 5.&rdquo;
        </p>
      </div>

      {/* Response Contrast */}
      <div className="mt-3.5 min-h-[10.5rem]">
        <AnimatePresence mode="wait">
          {mode === 'tells' ? (
            <motion.div
              key="tells"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2]/60 p-4"
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                  <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Full Answer Spoiled</span>
                </span>
                <span className="text-[11px] text-[#991B1B]">
                  Zero discovery required
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#0F172A]">
                Actually, Binary Search takes 3 checks: Iteration 1 sets{' '}
                <code className="font-mono text-xs">mid=4 (23)</code>, Iteration 2 sets{' '}
                <code className="font-mono text-xs">mid=6 (38)</code>, and Iteration 3 finds{' '}
                <code className="font-mono text-xs">31</code> at{' '}
                <code className="font-mono text-xs">index 5</code>!
              </p>
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Learner copies the trace without learning boundary updates.</span>
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="teaches"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="rounded-2xl border border-[#BEF264] bg-[#ECFCCB]/45 p-4"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hint 1 of 2</span>
                </span>
                <span className="rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D]">
                  Answer Protected
                </span>
              </div>
              <p className="text-sm leading-relaxed text-[#0F172A]">
                Notice that checking elements one by one is a linear scan. In Binary Search, start with 0-based bounds{' '}
                <code className="rounded border border-[#E2E8F0] bg-[#FFFFFF] px-1 py-0.5 font-mono text-xs">
                  low = 0
                </code>{' '}
                and{' '}
                <code className="rounded border border-[#E2E8F0] bg-[#FFFFFF] px-1 py-0.5 font-mono text-xs">
                  high = 8
                </code>
                , compute{' '}
                <code className="rounded border border-[#E2E8F0] bg-[#FFFFFF] px-1 py-0.5 font-mono text-xs">
                  mid = floor((low + high) / 2)
                </code>
                , and compare <code className="font-mono text-xs">array[mid]</code> to{' '}
                <code className="font-mono text-xs">31</code>. Which boundary moves first?
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>
    </MotionConfig>
  );
}
