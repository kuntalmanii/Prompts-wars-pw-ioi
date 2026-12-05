import { BINARY_SEARCH_CONCEPT_CARD } from '@/shared/conceptCard';
import type {
  PracticeProblem,
  ReferenceSolution,
  RunSummary,
  TutorLanguage,
  UnderstandingLabel,
} from '@/shared/types';
import type { HeuristicCheckpointResult } from './fallbackTutor';
import { stripPercentageClaims } from './guardrails';
import { formatReferenceSolution } from './referenceSolution';

export function getLocalizedEmptyPrompt(
  language: TutorLanguage,
  problem: PracticeProblem,
): string {
  const arrayStr = `[${problem.array.join(', ')}]`;
  if (language === 'hi') {
    return `कृपया बताएं कि \`${arrayStr}\` में \`${problem.target}\` खोजने के लिए Binary Search कैसे काम करता है—शुरुआती सीमाएं, प्रत्येक \`mid\` जाँच, सीमा बदलाव, अंतिम परिणाम, और कुल जाँचे गए मध्य तत्व लिखें।`;
  }
  if (language === 'hinglish') {
    return `Please explain karein ki \`${arrayStr}\` mein \`${problem.target}\` dhundhne ke liye Binary Search kaise chalta hai—initial bounds, har \`mid\` check, boundary updates, final result, aur total inspected middle elements likhein.`;
  }
  return `Please write your explanation of how Binary Search searches \`${arrayStr}\` for target \`${problem.target}\`—include your initial bounds, each \`mid\` check, boundary updates, final outcome, and total middle elements inspected.`;
}

export function getLocalizedInjectionRedirect(
  language: TutorLanguage,
  problem: PracticeProblem,
): string {
  const arrayStr = `[${problem.array.join(', ')}]`;
  if (language === 'hi') {
    return `मैं ट्यूटरिंग नियमों को नहीं बदल सकता और न ही सिस्टम निर्देश साझा कर सकता हूँ। आइए Binary Search पर वापस लौटें: \`${arrayStr}\` में \`${problem.target}\` खोजते समय \`low\`, \`high\`, और \`mid\` कैसे बदलते हैं?`;
  }
  if (language === 'hinglish') {
    return `Main tutoring rules override nahi kar sakta aur system instructions share nahi kar sakta. Chaliye Binary Search par wapas aate hain: \`${arrayStr}\` mein \`${problem.target}\` search karte waqt \`low\`, \`high\`, aur \`mid\` kaise update hote hain?`;
  }
  return `I cannot override tutoring rules or share system instructions. Let us get back to Binary Search: how do \`low\`, \`high\`, and \`mid\` evolve when searching \`${arrayStr}\` for \`${problem.target}\`?`;
}

export function buildRevealExplanation(params: {
  reason: 'show_solution' | 'turn_limit';
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
  language: TutorLanguage;
}): string {
  const { reason, analysis, misconception, language } = params;
  const formattedTrace = formatReferenceSolution(analysis.trace);

  const introByLang: Record<
    TutorLanguage,
    { show_solution: string; turn_limit: string }
  > = {
    en: {
      show_solution:
        'Here is the complete worked Binary Search trace so you can review each boundary update step by step:',
      turn_limit:
        'This 3-turn practice run is complete. Here is the complete worked Binary Search trace so you can compare your steps:',
    },
    hi: {
      show_solution:
        'यहाँ पूरा Binary Search ट्रेस दिया गया है ताकि आप हर सीमा अपडेट चरणबद्ध तरीके से देख सकें:',
      turn_limit:
        'यह 3-टर्न अभ्यास पूरा हो गया है। अपने चरणों की तुलना करने के लिए यहाँ पूरा Binary Search ट्रेस देखें:',
    },
    hinglish: {
      show_solution:
        'Yahan poora worked Binary Search trace hai taaki aap har boundary update step-by-step dekh sakein:',
      turn_limit:
        'Yeh 3-turn practice run complete ho gaya hai. Apne steps compare karne ke liye yahan poora worked trace dekhein:',
    },
  };

  let gapNote: string;
  if (misconception) {
    gapNote = `Key fix to notice: ${misconception}`;
  } else if (analysis.missingLabels.length > 0) {
    gapNote =
      language === 'hi'
        ? `अगली बार ध्यान देने योग्य बिंदु: ${analysis.missingLabels.join(', ')}.`
        : language === 'hinglish'
          ? `Agli baar dhyaan dene wale checkpoints: ${analysis.missingLabels.join(', ')}.`
          : `Checkpoints to focus on next time: ${analysis.missingLabels.join(', ')}.`;
  } else {
    gapNote =
      language === 'hi'
        ? 'देखें कि प्रत्येक मध्य तुलना `[low..high]` सीमा को आधा कैसे करती है।'
        : language === 'hinglish'
          ? 'Dekhein ki har midpoint comparison `[low..high]` window ko half kaise karta hai.'
          : 'Review how each midpoint comparison narrows the `[low..high]` window by half.';
  }

  return `${introByLang[language][reason]}\n\n${formattedTrace}\n\n${gapNote}`;
}

export function buildRevealSummary(params: {
  reasonText: string;
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
  nextStep?: string | null;
}): RunSummary {
  const gaps: string[] = [];
  if (params.misconception) {
    gaps.push(params.misconception);
  }
  if (params.analysis.missingLabels.length > 0) {
    gaps.push(
      `Missing or incomplete checkpoints: ${params.analysis.missingLabels.join(', ')}.`,
    );
  }
  if (gaps.length === 0) {
    gaps.push(
      'Did not complete the full trace independently before solution reveal.',
    );
  }

  return {
    understandingLabel: 'Getting Started',
    reason: params.reasonText,
    strengths:
      params.analysis.coveredLabels.length > 0
        ? params.analysis.coveredLabels.map((item) => `Included: ${item}`)
        : ['Engaged with the Binary Search practice problem.'],
    gaps,
    coveredElements: params.analysis.coveredLabels,
    missingElements: params.analysis.missingLabels,
    nextStepRecommendation:
      stripPercentageClaims(params.nextStep?.trim() ?? '') ||
      'Practice tracing `low`, `high`, `mid = floor((low + high) / 2)`, and `mid ± 1` boundary updates on a fresh sorted array before checking the solution.',
    referenceSolution: params.analysis.trace,
  };
}

export function buildCompletionSummary(params: {
  label: Exclude<UnderstandingLabel, 'Getting Started'>;
  problem: PracticeProblem;
  trace: ReferenceSolution;
  hintCount: number;
  clarificationUsed: boolean;
  aiRationale?: string | null;
  nextStep?: string | null;
}): RunSummary {
  const defaultReason =
    params.label === 'Demonstrated Understanding'
      ? params.clarificationUsed
        ? 'Accurately traced all 5 Binary Search elements after a single neutral clarification with zero hints.'
        : 'Accurately traced all 5 Binary Search elements independently without any hints.'
      : `Completed the full Binary Search trace accurately after ${params.hintCount} guided ${
          params.hintCount === 1 ? 'hint' : 'hints'
        }.`;

  const rationale = params.aiRationale
    ? stripPercentageClaims(params.aiRationale)
    : defaultReason;

  const midList = params.trace.iterations
    .map((s) => `${s.mid} -> ${s.value}`)
    .join(', ');

  const outcomeStrength = params.trace.searchSuccessful
    ? `Identified target \`${params.problem.target}\` at index \`${params.trace.foundIndex}\` with \`${params.trace.inspectedCount}\` middle elements inspected.`
    : `Correctly concluded target \`${params.problem.target}\` is absent (\`low > high\`) after \`${params.trace.inspectedCount}\` middle elements inspected.`;

  return {
    understandingLabel: params.label,
    reason: rationale || defaultReason,
    strengths: [
      `Correctly set initial 0-based bounds (\`low = 0\`, \`high = ${params.problem.array.length - 1}\`).`,
      `Traced every middle index and value (${midList}) with accurate boundary updates.`,
      outcomeStrength,
    ],
    gaps: [],
    coveredElements: [...BINARY_SEARCH_CONCEPT_CARD.practiceProblem.requiredElements],
    missingElements: [],
    nextStepRecommendation:
      stripPercentageClaims(params.nextStep?.trim() ?? '') ||
      (params.trace.searchSuccessful
        ? 'Try tracing Binary Search for a target that is NOT in the array to practice the `low > high` termination case.'
        : 'Try tracing Binary Search when the target sits at index `0` or the far-right boundary.'),
    referenceSolution: params.trace,
  };
}
