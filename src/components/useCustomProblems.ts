import { useSyncExternalStore } from 'react';
import type { PracticeProblem } from '@/shared/types';

const CUSTOM_PROBLEMS_STORAGE_KEY = 'custom_bs_problems_v1';
const CUSTOM_PROBLEMS_EVENT = 'custom-bs-problems-change';
const EMPTY_PROBLEMS: PracticeProblem[] = [];

let cachedRawJson: string | null = null;
let cachedParsedProblems: PracticeProblem[] = EMPTY_PROBLEMS;

function isStrictlyAscendingSafeIntegers(arr: unknown[]): arr is number[] {
  for (let i = 0; i < arr.length; i++) {
    const val = arr[i];
    if (!Number.isSafeInteger(val)) return false;
    if (i > 0 && (val as number) <= (arr[i - 1] as number)) return false;
  }
  return true;
}

function getCustomProblemsSnapshot(): PracticeProblem[] {
  if (typeof window === 'undefined') return EMPTY_PROBLEMS;
  try {
    const raw = window.localStorage.getItem(CUSTOM_PROBLEMS_STORAGE_KEY);
    if (!raw) {
      cachedRawJson = null;
      cachedParsedProblems = EMPTY_PROBLEMS;
      return EMPTY_PROBLEMS;
    }
    if (raw === cachedRawJson) {
      return cachedParsedProblems;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      cachedRawJson = raw;
      cachedParsedProblems = EMPTY_PROBLEMS;
      return EMPTY_PROBLEMS;
    }
    const valid = parsed.filter(
      (item): item is PracticeProblem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        item.id.length <= 64 &&
        typeof item.title === 'string' &&
        item.title.length > 0 &&
        item.title.length <= 80 &&
        Array.isArray(item.array) &&
        item.array.length >= 1 &&
        item.array.length <= 15 &&
        isStrictlyAscendingSafeIntegers(item.array) &&
        Number.isSafeInteger(item.target),
    );
    cachedRawJson = raw;
    cachedParsedProblems = valid;
    return valid;
  } catch {
    return EMPTY_PROBLEMS;
  }
}

function getServerProblemsSnapshot(): PracticeProblem[] {
  return EMPTY_PROBLEMS;
}

function subscribeCustomProblems(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(CUSTOM_PROBLEMS_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(CUSTOM_PROBLEMS_EVENT, handler);
  };
}

export function saveCustomProblemsToStorage(problems: PracticeProblem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CUSTOM_PROBLEMS_STORAGE_KEY,
      JSON.stringify(problems),
    );
    window.dispatchEvent(new Event(CUSTOM_PROBLEMS_EVENT));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * React 19 SSR-safe hook subscribing to custom Binary Search problems stored in localStorage.
 */
export function useCustomProblems(): PracticeProblem[] {
  return useSyncExternalStore(
    subscribeCustomProblems,
    getCustomProblemsSnapshot,
    getServerProblemsSnapshot,
  );
}
