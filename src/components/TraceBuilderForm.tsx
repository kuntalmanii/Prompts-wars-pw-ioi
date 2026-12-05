'use client';

import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { PracticeProblem } from '@/shared/types';

export interface BuilderRow {
  id: string;
  mid: string;
  midValue: string;
  decision: string;
}

interface TraceBuilderFormProps {
  activeProblem: PracticeProblem;
  isBusy: boolean;
  isCompleted: boolean;
  initialLow: string;
  initialHigh: string;
  rows: readonly BuilderRow[];
  finalIndex: string;
  isNotFound: boolean;
  inspectedCount: string;
  onChangeInitialLow: (val: string) => void;
  onChangeInitialHigh: (val: string) => void;
  onChangeFinalIndex: (val: string) => void;
  onToggleNotFound: () => void;
  onChangeInspectedCount: (val: string) => void;
  onAddRow: () => void;
  onRemoveRow: (rowId: string) => void;
  onUpdateRow: (
    rowId: string,
    field: 'mid' | 'midValue' | 'decision',
    val: string,
  ) => void;
}

/**
 * Guided structured Binary Search trace builder with linked accessible form fields.
 */
export function TraceBuilderForm({
  activeProblem,
  isBusy,
  isCompleted,
  initialLow,
  initialHigh,
  rows,
  finalIndex,
  isNotFound,
  inspectedCount,
  onChangeInitialLow,
  onChangeInitialHigh,
  onChangeFinalIndex,
  onToggleNotFound,
  onChangeInspectedCount,
  onAddRow,
  onRemoveRow,
  onUpdateRow,
}: TraceBuilderFormProps) {
  const lowId = useId();
  const highId = useId();
  const finalIndexId = useId();
  const inspectedId = useId();

  const fieldDisabled = isBusy || isCompleted;

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-3">
      {/* Initial Bounds & Outcome Fields */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="min-w-0">
          <label
            htmlFor={lowId}
            className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569]"
          >
            Initial low
          </label>
          <input
            id={lowId}
            type="text"
            inputMode="numeric"
            disabled={fieldDisabled}
            value={initialLow}
            onChange={(e) => onChangeInitialLow(e.target.value)}
            placeholder="0"
            className="mt-1 w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#0F172A]"
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor={highId}
            className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569]"
          >
            Initial high
          </label>
          <input
            id={highId}
            type="text"
            inputMode="numeric"
            disabled={fieldDisabled}
            value={initialHigh}
            onChange={(e) => onChangeInitialHigh(e.target.value)}
            placeholder={String(activeProblem.array.length - 1)}
            className="mt-1 w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#0F172A]"
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor={finalIndexId}
            className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569]"
          >
            Final Index
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              id={finalIndexId}
              type="text"
              inputMode="numeric"
              disabled={fieldDisabled || isNotFound}
              value={isNotFound ? 'Not Found' : finalIndex}
              onChange={(e) => onChangeFinalIndex(e.target.value)}
              placeholder="e.g. 5"
              className="w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#475569]"
            />
            <button
              type="button"
              aria-pressed={isNotFound}
              disabled={fieldDisabled}
              onClick={onToggleNotFound}
              className={`shrink-0 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                isNotFound
                  ? 'border-[#15803D] bg-[#ECFCCB] text-[#14532D]'
                  : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Absent
            </button>
          </div>
        </div>

        <div className="min-w-0">
          <label
            htmlFor={inspectedId}
            className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569]"
          >
            Inspected Count
          </label>
          <input
            id={inspectedId}
            type="text"
            inputMode="numeric"
            disabled={fieldDisabled}
            value={inspectedCount}
            onChange={(e) => onChangeInspectedCount(e.target.value)}
            placeholder="e.g. 3"
            className="mt-1 w-full min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#0F172A]"
          />
        </div>
      </div>

      {/* Iteration Rows */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
            Iterations
          </span>
          {rows.length < 6 && (
            <button
              type="button"
              disabled={fieldDisabled}
              onClick={onAddRow}
              className="inline-flex items-center gap-1 rounded-md border border-[#BEF264] bg-[#ECFCCB] px-2 py-0.5 text-[11px] font-semibold text-[#14532D] hover:bg-[#DCFCE7] disabled:opacity-50"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Add Step</span>
            </button>
          )}
        </div>

        <div className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
          {rows.map((row, idx) => (
            <div key={row.id} className="grid grid-cols-12 items-center gap-1.5">
              <span className="col-span-1 font-mono text-[11px] font-semibold text-[#475569]">
                #{idx + 1}
              </span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Iteration ${idx + 1} mid index`}
                disabled={fieldDisabled}
                value={row.mid}
                onChange={(e) => onUpdateRow(row.id, 'mid', e.target.value)}
                placeholder="mid"
                className="col-span-2 min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-1 font-mono text-xs text-[#0F172A]"
              />
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Iteration ${idx + 1} array[mid] value`}
                disabled={fieldDisabled}
                value={row.midValue}
                onChange={(e) => onUpdateRow(row.id, 'midValue', e.target.value)}
                placeholder="array[mid]"
                className="col-span-3 min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-1 font-mono text-xs text-[#0F172A]"
              />
              <input
                type="text"
                aria-label={`Iteration ${idx + 1} decision or bound update`}
                disabled={fieldDisabled}
                value={row.decision}
                onChange={(e) => onUpdateRow(row.id, 'decision', e.target.value)}
                placeholder="e.g. 23 < 31 → low = 5"
                className="col-span-5 min-w-0 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-1 text-xs text-[#0F172A]"
              />
              <button
                type="button"
                aria-label={`Remove iteration ${idx + 1}`}
                disabled={rows.length === 1 || fieldDisabled}
                onClick={() => onRemoveRow(row.id)}
                className="col-span-1 inline-flex h-7 items-center justify-center rounded-md text-[#475569] hover:bg-[#FFFFFF] hover:text-[#991B1B] disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
