import type { ConceptCard, PracticeProblem } from './types';

/**
 * Sole public source of truth for the Binary Search Concept Card.
 * Safe for both server and client consumption — contains zero reference answers.
 */
export const BINARY_SEARCH_CONCEPT_ID = 'binary-search-01' as const;

export const OFFICIAL_PROBLEM: PracticeProblem = {
  id: 'official',
  title: 'Official: Target 31',
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 31,
  isOfficial: true,
  badge: 'Official',
};

export const PRESET_PROBLEMS: readonly PracticeProblem[] = [
  {
    id: 'absent_target',
    title: 'Absent Target (6)',
    array: [1, 4, 7, 10, 13],
    target: 6,
    isOfficial: false,
    badge: 'Preset',
  },
  {
    id: 'boundary_left',
    title: 'First Element (2)',
    array: [2, 5, 9, 14, 18, 21, 27],
    target: 2,
    isOfficial: false,
    badge: 'Preset',
  },
];

export const BUILT_IN_PROBLEMS: readonly PracticeProblem[] = [
  OFFICIAL_PROBLEM,
  ...PRESET_PROBLEMS,
];

export const BINARY_SEARCH_CONCEPT_CARD: ConceptCard = {
  id: BINARY_SEARCH_CONCEPT_ID,
  title: 'Binary Search',
  topic: 'Algorithms & Searching',
  learningObjective:
    'Explain how Binary Search works on a sorted array, trace changes to search boundaries, and identify the target position.',
  introLine:
    'Binary Search on an ascending sorted 0-indexed array with distinct elements:',
  learningNotes: [
    {
      stepNumber: 1,
      title: 'Initialize Search Boundaries',
      description: 'Initialize `low = 0`, `high = length - 1`.',
    },
    {
      stepNumber: 2,
      title: 'Compute Middle Index',
      description: '`mid = floor((low + high) / 2)`.',
    },
    {
      stepNumber: 3,
      title: 'Compare and Narrow Range',
      description:
        'Compare `array[mid]` with `target`: if equal -> found; if `array[mid] < target` -> `low = mid + 1`; if `array[mid] > target` -> `high = mid - 1`.',
    },
    {
      stepNumber: 4,
      title: 'Loop Termination',
      description:
        'Repeat while `low <= high`. If `low > high`, target is not present.',
    },
    {
      stepNumber: 5,
      title: 'Important Points',
      description:
        'Important points: sorted ascending input required, 0-based indexing, halves range each step, O(log n) time, O(1) iterative auxiliary space, distinct elements assumed.',
    },
  ],
  importantPoints: [
    'Sorted ascending input required',
    '0-based indexing',
    'Halves range each step',
    'O(log n) time complexity',
    'O(1) iterative auxiliary space',
    'Distinct elements assumed',
  ],
  practiceProblem: {
    prompt:
      'Trace Binary Search step-by-step on the sorted array `[3, 8, 12, 17, 23, 31, 38, 42, 56]` to find target `31`. Explain the initial bounds, every iteration, boundary updates, final index, and total middle elements inspected.',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    requiredElements: [
      'Initial low and high',
      'mid index & array[mid] in every iteration',
      'How low or high changes after each comparison',
      'Final index where target is found',
      'Number of middle elements inspected',
    ],
  },
} as const;

export function getPublicConceptCard(conceptId?: string): ConceptCard | null {
  if (!conceptId || conceptId === BINARY_SEARCH_CONCEPT_ID) {
    return BINARY_SEARCH_CONCEPT_CARD;
  }
  return null;
}
