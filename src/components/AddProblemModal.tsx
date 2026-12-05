'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowUpDown, CheckCircle2, Plus, X } from 'lucide-react';
import type { PracticeProblem } from '@/shared/types';

interface AddProblemModalProps {
  open: boolean;
  onClose: () => void;
  onCreateProblem: (problem: PracticeProblem) => Promise<void>;
}

function parseRawIntegers(raw: string): {
  validTokens: boolean;
  numbers: number[];
  error?: string;
} {
  const tokens = raw
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return {
      validTokens: false,
      numbers: [],
      error: 'Enter 1 to 15 comma- or space-separated integers.',
    };
  }

  const numbers: number[] = [];
  for (const token of tokens) {
    if (!/^-?\d+$/.test(token)) {
      return {
        validTokens: false,
        numbers: [],
        error: `"${token}" is not a valid integer.`,
      };
    }
    const parsed = Number(token);
    if (!Number.isSafeInteger(parsed)) {
      return {
        validTokens: false,
        numbers: [],
        error: `"${token}" is outside safe integer range.`,
      };
    }
    numbers.push(parsed === 0 ? 0 : parsed);
  }

  return { validTokens: true, numbers };
}

export function AddProblemModal({
  open,
  onClose,
  onCreateProblem,
}: AddProblemModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const pressedOutsideRef = useRef<boolean>(false);

  const titleInputId = useId();
  const arrayInputId = useId();
  const targetInputId = useId();
  const headingId = useId();

  const [title, setTitle] = useState('');
  const [arrayInput, setArrayInput] = useState('4, 11, 19, 25, 34, 48, 60');
  const [targetInput, setTargetInput] = useState('34');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      titleInputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const parsedArray = useMemo(() => parseRawIntegers(arrayInput), [arrayInput]);

  const checks = useMemo(() => {
    const nums = parsedArray.numbers;
    const withinCount = parsedArray.validTokens && nums.length >= 1 && nums.length <= 15;

    let isAscending = withinCount;
    let isDistinct = withinCount;
    for (let i = 1; i < nums.length; i++) {
      if (nums[i] === nums[i - 1]) {
        isDistinct = false;
        isAscending = false;
      } else if (nums[i] < nums[i - 1]) {
        isAscending = false;
      }
    }

    const trimmedTarget = targetInput.trim();
    const targetValid =
      /^-?\d+$/.test(trimmedTarget) && Number.isSafeInteger(Number(trimmedTarget));

    const rawTargetNum = targetValid ? Number(trimmedTarget) : 0;
    const targetNum = rawTargetNum === 0 ? 0 : rawTargetNum;
    const isTargetAbsent = targetValid && withinCount && !nums.includes(targetNum);

    return {
      withinCount,
      isAscending,
      isDistinct,
      targetValid,
      targetNum,
      isTargetAbsent,
      allValid: withinCount && isAscending && isDistinct && targetValid,
    };
  }, [parsedArray, targetInput]);

  function handleAutoSortAndDedupe() {
    if (!parsedArray.validTokens || parsedArray.numbers.length === 0) return;
    const uniqueSorted = Array.from(new Set(parsedArray.numbers))
      .sort((a, b) => a - b)
      .slice(0, 15);
    setArrayInput(uniqueSorted.join(', '));
  }

  function isPointerOutsideDialog(
    clientX: number,
    clientY: number,
    dialog: HTMLDialogElement,
  ): boolean {
    const rect = dialog.getBoundingClientRect();
    return (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checks.allValid || submitting) return;

    setSubmitting(true);
    try {
      const cleanTitle =
        title.trim() || `Custom: Target ${checks.targetNum}`;
      const newProblem: PracticeProblem = {
        id: `custom-${Date.now()}`,
        title: cleanTitle,
        array: parsedArray.numbers,
        target: checks.targetNum,
        isOfficial: false,
        badge: 'Custom',
      };
      await onCreateProblem(newProblem);
      setTitle('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={() => {
        if (open) onClose();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        pressedOutsideRef.current = isPointerOutsideDialog(
          e.clientX,
          e.clientY,
          dialog,
        );
      }}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (
          pressedOutsideRef.current &&
          isPointerOutsideDialog(e.clientX, e.clientY, dialog)
        ) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className="editorial-dialog m-auto w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-[#CBD5E1] bg-[#FFFFFF] p-0 text-[#0F172A] shadow-2xl"
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#15803D]">
              Custom Binary Search Trace
            </p>
            <h2 id={headingId} className="mt-0.5 text-lg font-semibold text-[#0F172A]">
              Add Practice Problem
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Optional Problem Title */}
          <div>
            <label
              htmlFor={titleInputId}
              className="block text-xs font-semibold text-[#0F172A]"
            >
              Problem Title <span className="font-normal text-[#475569]">(optional)</span>
            </label>
            <input
              ref={titleInputRef}
              id={titleInputId}
              type="text"
              autoFocus
              maxLength={64}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Custom Trace #1"
              className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B]"
            />
          </div>

          {/* Sorted Array Input */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={arrayInputId}
                className="block text-xs font-semibold text-[#0F172A]"
              >
                Sorted Array <span className="font-normal text-[#475569]">(1–15 distinct integers)</span>
              </label>

              {parsedArray.validTokens &&
                (!checks.isAscending || !checks.isDistinct || parsedArray.numbers.length > 15) && (
                  <button
                    type="button"
                    onClick={handleAutoSortAndDedupe}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#BEF264] bg-[#ECFCCB] px-2.5 py-1 text-[11px] font-semibold text-[#14532D] transition-colors hover:bg-[#DCFCE7]"
                  >
                    <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    <span>Auto-Sort &amp; Deduplicate</span>
                  </button>
                )}
            </div>

            <input
              id={arrayInputId}
              type="text"
              value={arrayInput}
              onChange={(e) => setArrayInput(e.target.value)}
              placeholder="4, 11, 19, 25, 34, 48, 60"
              className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#0F172A] placeholder:text-[#64748B]"
            />

            {/* Instant Validation Badges */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  checks.withinCount
                    ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {checks.withinCount ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                )}
                <span>1–15 integers</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  checks.isAscending
                    ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {checks.isAscending ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Strictly ascending</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  checks.isDistinct
                    ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {checks.isDistinct ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Distinct elements</span>
              </span>
            </div>

            {!parsedArray.validTokens && parsedArray.error && (
              <p className="mt-1.5 text-xs text-[#991B1B]">{parsedArray.error}</p>
            )}
          </div>

          {/* Target Element Input */}
          <div>
            <label
              htmlFor={targetInputId}
              className="block text-xs font-semibold text-[#0F172A]"
            >
              Target Element
            </label>
            <input
              id={targetInputId}
              type="text"
              inputMode="numeric"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="34"
              className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#0F172A]"
            />
            <p className="mt-1.5 text-xs text-[#475569]">
              Tip: Pick a number <strong>not</strong> in the array to practice absent-target (
              <code className="font-mono text-[11px]">low &gt; high</code>) termination.
              {checks.isTargetAbsent && (
                <span className="ml-1.5 font-semibold text-[#15803D]">
                  (Absent target selected)
                </span>
              )}
            </p>
          </div>

          {/* Live 0-Indexed Tile Preview */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#475569]">
              <span>Live 0-Indexed Preview</span>
              <span className="font-mono">
                {parsedArray.validTokens
                  ? `${parsedArray.numbers.length} elements`
                  : 'Waiting for valid integers'}
              </span>
            </div>

            {parsedArray.validTokens && parsedArray.numbers.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {parsedArray.numbers.slice(0, 15).map((val, idx) => (
                  <div
                    key={`${idx}-${val}`}
                    className="flex min-w-9 flex-col items-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#FFFFFF]"
                  >
                    <span className="px-2 py-1 font-mono text-xs font-semibold text-[#0F172A]">
                      {val}
                    </span>
                    <span className="w-full border-t border-[#E2E8F0] bg-[#F7F8F5] py-0.5 text-center font-mono text-[10px] text-[#475569]">
                      {idx}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#475569]">
                Valid integers will appear here with 0-based indices.
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!checks.allValid || submitting}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{submitting ? 'Starting…' : 'Save & Start Run'}</span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
