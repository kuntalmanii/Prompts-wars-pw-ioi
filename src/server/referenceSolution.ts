import { OFFICIAL_PROBLEM } from '@/shared/conceptCard';
import type {
  ReferenceSolution,
  ReferenceTraceIteration,
} from '@/shared/types';

export type ProblemValidationResult =
  | { valid: true; array: number[]; target: number }
  | { valid: false; error: string };

/**
 * Validates that a Binary Search practice problem meets Concept Card prerequisites:
 * - Non-empty integer array of length 1..15
 * - Strictly ascending with distinct elements (no duplicates)
 * - Valid finite integer target (may be absent from the array)
 */
export function validatePracticeProblem(
  array: unknown,
  target: unknown,
): ProblemValidationResult {
  if (!Array.isArray(array)) {
    return { valid: false, error: 'Array must be a list of integers.' };
  }

  if (array.length < 1 || array.length > 15) {
    return {
      valid: false,
      error: 'Array must contain between 1 and 15 elements.',
    };
  }

  const parsedArray: number[] = [];
  for (let i = 0; i < array.length; i++) {
    const val = array[i];
    if (
      typeof val !== 'number' ||
      !Number.isFinite(val) ||
      !Number.isSafeInteger(val)
    ) {
      return {
        valid: false,
        error: `Array element at index ${i} must be a safe integer.`,
      };
    }
    if (i > 0) {
      if (val === parsedArray[i - 1]) {
        return {
          valid: false,
          error: `Duplicate element (${val}) found. Elements must be strictly distinct.`,
        };
      }
      if (val < parsedArray[i - 1]) {
        return {
          valid: false,
          error: `Array must be strictly sorted in ascending order (${parsedArray[i - 1]} precedes ${val}).`,
        };
      }
    }
    parsedArray.push(val);
  }

  if (
    typeof target !== 'number' ||
    !Number.isFinite(target) ||
    !Number.isSafeInteger(target)
  ) {
    return { valid: false, error: 'Target must be a safe integer.' };
  }

  return {
    valid: true,
    array: parsedArray,
    target,
  };
}

const MAX_TRACE_CACHE_SIZE = 64;
const traceCache = new Map<string, ReferenceSolution>();

/**
 * Pure deterministic Binary Search trace engine for ANY valid practice problem.
 * Memoized with a bounded LRU cache to eliminate redundant per-turn allocations.
 */
export function computeBinarySearchTrace(
  array: readonly number[],
  target: number,
): ReferenceSolution {
  const cacheKey = `${array.join(',')}|${target}`;
  const cached = traceCache.get(cacheKey);
  if (cached) {
    traceCache.delete(cacheKey);
    traceCache.set(cacheKey, cached);
    return cached;
  }

  const iterations: ReferenceTraceIteration[] = [];
  const midSequence: number[] = [];

  let low = 0;
  let high = array.length - 1;
  let foundIndex = -1;
  let iteration = 0;

  while (low <= high) {
    iteration += 1;
    const mid = Math.floor((low + high) / 2);
    const value = array[mid];
    midSequence.push(mid);

    if (value === target) {
      iterations.push({
        iteration,
        low,
        high,
        mid,
        value,
        decision: 'Target found',
        comparison: `${target} == ${value}`,
        nextBoundaryUpdate: 'Target found',
        nextLow: low,
        nextHigh: high,
      });
      foundIndex = mid;
      break;
    }

    if (value < target) {
      const nextLow = mid + 1;
      iterations.push({
        iteration,
        low,
        high,
        mid,
        value,
        decision: `${target} > ${value}, set low=${nextLow}`,
        comparison: `${target} > ${value}`,
        nextBoundaryUpdate: `set low=${nextLow}`,
        nextLow,
        nextHigh: high,
      });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      iterations.push({
        iteration,
        low,
        high,
        mid,
        value,
        decision: `${target} < ${value}, set high=${nextHigh}`,
        comparison: `${target} < ${value}`,
        nextBoundaryUpdate: `set high=${nextHigh}`,
        nextLow: low,
        nextHigh,
      });
      high = nextHigh;
    }
  }

  const searchSuccessful = foundIndex !== -1;
  const inspectedCount = iterations.length;

  const finalSummaryText = searchSuccessful
    ? `Target ${target}, Found at index ${foundIndex}, Middle elements inspected: ${inspectedCount}, Search successful: Yes.`
    : `Target ${target}, Not found (loop terminated because low=${low} > high=${high}), Middle elements inspected: ${inspectedCount}, Search successful: No.`;

  const solution: ReferenceSolution = {
    target,
    foundAtIndex: foundIndex,
    foundIndex,
    middleElementsInspected: inspectedCount,
    inspectedCount,
    searchSuccessful,
    midSequence,
    iterations,
    finalResultSummary: finalSummaryText,
    finalSummaryText,
  };

  if (traceCache.size >= MAX_TRACE_CACHE_SIZE) {
    const oldestKey = traceCache.keys().next().value;
    if (oldestKey !== undefined) {
      traceCache.delete(oldestKey);
    }
  }
  traceCache.set(cacheKey, solution);

  return solution;
}

/**
 * Server-only reference solution for the Official Binary Search practice problem.
 * Never import this file from client components or expose it before completion.
 */
export const BINARY_SEARCH_REFERENCE_SOLUTION: ReferenceSolution =
  computeBinarySearchTrace(OFFICIAL_PROBLEM.array, OFFICIAL_PROBLEM.target);

export function formatReferenceSolution(
  solution: ReferenceSolution = BINARY_SEARCH_REFERENCE_SOLUTION,
): string {
  const traceLines = solution.iterations.map((step) => {
    return `Iteration ${step.iteration}: low=${step.low}, high=${step.high}, mid=${step.mid}, value=${step.value} -> ${
      step.nextBoundaryUpdate === 'Target found'
        ? 'Target found'
        : `${step.comparison}, ${step.nextBoundaryUpdate}`
    }`;
  });

  return [
    ...traceLines,
    `Final result: ${solution.finalSummaryText}`,
  ].join('\n');
}
