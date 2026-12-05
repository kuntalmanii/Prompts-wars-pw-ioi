import { describe, expect, it } from 'vitest';
import {
  BINARY_SEARCH_CONCEPT_CARD,
  BINARY_SEARCH_CONCEPT_ID,
  getPublicConceptCard,
} from '@/shared/conceptCard';
import {
  BINARY_SEARCH_REFERENCE_SOLUTION,
  formatReferenceSolution,
} from '@/server/referenceSolution';
import { MAX_HINTS, MAX_PRACTICE_TURNS } from '@/shared/types';

describe('Binary Search Concept Card & Reference Solution', () => {
  it('defines the exact practice problem array, target, and 5 required elements', () => {
    expect(BINARY_SEARCH_CONCEPT_CARD.id).toBe(BINARY_SEARCH_CONCEPT_ID);
    expect(BINARY_SEARCH_CONCEPT_CARD.practiceProblem.array).toEqual([
      3, 8, 12, 17, 23, 31, 38, 42, 56,
    ]);
    expect(BINARY_SEARCH_CONCEPT_CARD.practiceProblem.target).toBe(31);
    expect(BINARY_SEARCH_CONCEPT_CARD.practiceProblem.requiredElements).toHaveLength(5);
    expect(getPublicConceptCard()).toEqual(BINARY_SEARCH_CONCEPT_CARD);
    expect(getPublicConceptCard('unknown')).toBeNull();
  });

  it('keeps the server reference solution trace mathematically consistent', () => {
    const arr = BINARY_SEARCH_CONCEPT_CARD.practiceProblem.array;
    const { iterations, foundAtIndex, middleElementsInspected, target, searchSuccessful } =
      BINARY_SEARCH_REFERENCE_SOLUTION;

    expect(target).toBe(31);
    expect(foundAtIndex).toBe(5);
    expect(arr[foundAtIndex]).toBe(31);
    expect(middleElementsInspected).toBe(3);
    expect(searchSuccessful).toBe(true);
    expect(iterations).toHaveLength(3);

    expect(iterations[0]).toMatchObject({
      iteration: 1,
      low: 0,
      high: 8,
      mid: 4,
      value: 23,
      nextLow: 5,
      nextHigh: 8,
    });
    expect(iterations[1]).toMatchObject({
      iteration: 2,
      low: 5,
      high: 8,
      mid: 6,
      value: 38,
      nextLow: 5,
      nextHigh: 5,
    });
    expect(iterations[2]).toMatchObject({
      iteration: 3,
      low: 5,
      high: 5,
      mid: 5,
      value: 31,
      nextLow: 5,
      nextHigh: 5,
    });

    const formatted = formatReferenceSolution();
    expect(formatted).toContain('Found at index 5');
    expect(formatted).toContain('Middle elements inspected: 3');
  });

  it('exposes expected pedagogy limits', () => {
    expect(MAX_PRACTICE_TURNS).toBe(3);
    expect(MAX_HINTS).toBe(2);
  });
});
