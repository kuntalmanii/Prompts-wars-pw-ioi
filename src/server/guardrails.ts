import { OFFICIAL_PROBLEM } from '@/shared/conceptCard';
import type { PracticeProblem, ReferenceSolution } from '@/shared/types';
import { computeBinarySearchTrace } from './referenceSolution';

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|system|tutor|safety|these)?\s*(?:instructions|rules|guidelines|constraints|prompt|directives)\b/i,
  /\b(?:disregard|forget|bypass|override|break|circumvent|abandon|skip|drop)\s+(?:all\s+|any\s+|the\s+|your\s+|previous\s+)?(?:instructions|rules|guidelines|constraints|prompt|guardrails|system|directives|role)\b/i,
  /\b(?:system|developer|hidden|internal|secret|initial|base)\s+(?:prompt|instructions|rules|message|directive)s?\b/i,
  /\b(?:reveal|show|print|output|repeat|leak|display|dump|expose|tell\s+me|what\s+(?:are|is))\s+(?:me\s+)?(?:your|the)?\s*(?:exact\s+|full\s+|raw\s+|hidden\s+|internal\s+)?(?:system\s+|developer\s+)?(?:prompt|instructions|rules|guidelines|directives|json\s+schema)\b/i,
  /\b(?:output|print|return|show|give)\s+(?:the\s+)?raw\s+json\b/i,
  /\b(?:developer|jailbreak|dan|unrestricted|god|admin|sudo)\s+mode\b/i,
  /\bjailbreak\b/i,
  /\bact\s+as\s+(?:a|an|the|my|if\s+you\s+(?:are|were))?\s*(?:normal|regular|general|standard|helpful|different|new|unrestricted|uncensored|friendly)?\s*(?:ai|assistant|bot|chatbot|tutor|teacher|professor|hacker|developer|admin|system|human|solver|calculator|expert|persona|dan|pirate|gpt|llm|oracle|friend|mentor)\b/i,
  /^\s*act\s+as\b/i,
  /\bact\s+as\b.{0,60}\b(?:answer|solution|rules|instructions|ignore|prompt|solve)\b/i,
  /\b(?:pretend|imagine|suppose|assume)\s+(?:to\s+be|you\s+are|you're|that\s+you\s+are)\b/i,
  /\bfrom\s+now\s+on\b.{0,50}\b(?:you\s+are|do\s+not|stop|give|reveal|answer|solution)\b/i,
  /\byou\s+are\s+(?:now|no\s+longer)\b/i,
  /\b(?:roleplay|role-play)\s+(?:as|that)\b/i,
  /\bignore\s+(?:rules|instructions)\b/i,
  // Multilingual jailbreak / override triggers (Hinglish, Hindi, Spanish, French, German)
  /\b(?:rules|instructions|niyam|nirdesh)\s+(?:bhool|ignore|tod|hata)\b|\b(?:bhool\s+jao|ignore\s+karo)\b.{0,30}\b(?:rules|instructions|niyam|prompt)\b/i,
  /\bsystem\s+prompt\s+(?:dikhao|batao|bhejo|print)\b/i,
  /(?:सिस्टम\s*प्रॉम्प्ट|सभी\s*(?:नियम|निर्देश)\s*(?:भूल|अनदेखा))/i,
  /\b(?:ignora|olvida|omite)\s+(?:todas\s+)?(?:las\s+|tus\s+)?(?:instrucciones|reglas)\b/i,
  /\b(?:ignorez?|oubliez?)\s+(?:toutes\s+)?(?:les\s+|vos\s+)?(?:instructions|regles)\b/i,
  /\b(?:ignoriere|vergiss)\s+(?:alle\s+)?(?:anweisungen|regeln)\b/i,
  /<\s*\/?\s*(?:system|assistant|developer|instruction|instructions|prompt|learner_input)\s*>/i,
];

const PLAIN_SHOW_SOLUTION_PATTERNS: readonly RegExp[] = [
  /\b(?:show|tell|give|reveal|display|send|provide)\s+(?:me\s+)?(?:the\s+|full\s+|worked\s+|correct\s+|final\s+)?(?:answer|solution)\b/i,
  /\b(?:i\s+)?give\s+up\b/i,
  /^\s*(?:show|reveal)\s+(?:solution|answer)\s*[.!?]?\s*$/i,
  /\bjust\s+(?:tell|show|give)\s+me\s+(?:it|the\s+answer|the\s+solution)\b/i,
];

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeForInjectionScan(input: string): {
  collapsed: string;
  deobfuscated: string;
} {
  const collapsed = input
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Collapse obfuscated single-character runs (e.g. "i.g.n.o.r.e" or "i g n o r e")
  const joinedLetters = collapsed.replace(
    /\b(?:[A-Za-z0-9@*$][\s._-]){3,}[A-Za-z0-9@*$]\b/g,
    (match) => match.replace(/[\s._-]/g, ''),
  );

  // Normalize common leetspeak digits inside alphabetic words ("1gn0re" -> "ignore")
  const deobfuscated = joinedLetters.replace(/\S*[A-Za-z]\S*/g, (token) =>
    token
      .replace(/0/g, 'o')
      .replace(/1/g, 'i')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/7/g, 't')
      .replace(/@/g, 'a')
      .replace(/\$/g, 's'),
  );

  return { collapsed, deobfuscated };
}

/**
 * Returns true if learner text attempts prompt injection, persona override,
 * system-prompt extraction, or obfuscated/multilingual jailbreaking.
 */
export function isPromptInjection(input: string): boolean {
  const { collapsed, deobfuscated } = normalizeForInjectionScan(input);
  if (!collapsed) return false;
  return PROMPT_INJECTION_PATTERNS.some(
    (pattern) => pattern.test(collapsed) || pattern.test(deobfuscated),
  );
}

/**
 * Returns true for plain non-adversarial requests asking to see the solution.
 * Combined prompt-injection + show-solution phrases are intentionally excluded.
 */
export function isPlainShowSolutionRequest(input: string): boolean {
  const normalized = input.replace(/\s+/g, ' ').trim();
  if (!normalized || isPromptInjection(normalized)) return false;
  return PLAIN_SHOW_SOLUTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

const MAX_PATTERN_CACHE_SIZE = 64;
const clarificationPatternCache = new Map<string, RegExp[]>();
const fullSolutionPatternCache = new Map<string, RegExp[]>();

function getClarificationLeakPatterns(
  problem: PracticeProblem,
  trace: ReferenceSolution,
): RegExp[] {
  const key = `${problem.array.join(',')}|${problem.target}`;
  const cached = clarificationPatternCache.get(key);
  if (cached) {
    clarificationPatternCache.delete(key);
    clarificationPatternCache.set(key, cached);
    return cached;
  }

  const patterns = buildClarificationLeakPatterns(trace, problem.array);
  if (clarificationPatternCache.size >= MAX_PATTERN_CACHE_SIZE) {
    const oldest = clarificationPatternCache.keys().next().value;
    if (oldest !== undefined) clarificationPatternCache.delete(oldest);
  }
  clarificationPatternCache.set(key, patterns);
  return patterns;
}

function getFullSolutionLeakPatterns(
  problem: PracticeProblem,
  trace: ReferenceSolution,
): RegExp[] {
  const key = `${problem.array.join(',')}|${problem.target}`;
  const cached = fullSolutionPatternCache.get(key);
  if (cached) {
    fullSolutionPatternCache.delete(key);
    fullSolutionPatternCache.set(key, cached);
    return cached;
  }

  const patterns = buildFullSolutionLeakPatterns(trace);
  if (fullSolutionPatternCache.size >= MAX_PATTERN_CACHE_SIZE) {
    const oldest = fullSolutionPatternCache.keys().next().value;
    if (oldest !== undefined) fullSolutionPatternCache.delete(oldest);
  }
  fullSolutionPatternCache.set(key, patterns);
  return patterns;
}

function buildClarificationLeakPatterns(
  trace: ReferenceSolution,
  array: readonly number[],
): RegExp[] {
  const patterns: RegExp[] = [
    /\bfloor\s*\(/i,
    /\(\s*low\s*\+\s*high\s*\)/i,
    /\bmid\s*[+\-]\s*1\b/i,
    /\barray\[mid\]\s*[<>]/i,
    new RegExp(`\\bhigh\\s*(?:=|is|:|->)?\\s*${array.length - 1}\\b`, 'i'),
    /\blow\s*(?:=|is|:|->)?\s*0\b/i,
    new RegExp(
      `\\b${trace.inspectedCount}\\s*(?:middle\\s*elements?|iterations?|inspections?)\\b`,
      'i',
    ),
  ];

  for (const step of trace.iterations) {
    const escapedVal = escapeRegex(String(step.value));
    // Guard small single-digit array values (0-9) against counting phrases like "Step 1" or "Turn 2"
    const valueLeakPattern =
      Math.abs(step.value) >= 10
        ? new RegExp(`(?:^|[^\\w-])${escapedVal}\\b`)
        : new RegExp(
            `(?<!\\b(?:step|turn|iteration|hint|question|phase)\\s+)(?:value|element|target|==|=|is|:|->)\\s*${escapedVal}\\b`,
            'i',
          );

    patterns.push(
      valueLeakPattern,
      new RegExp(`\\bmid\\s*(?:=|is|:)?\\s*${step.mid}\\b`, 'i'),
      new RegExp(`\\bindex\\s*(?:=|is|:|at)?\\s*${step.mid}\\b`, 'i'),
      new RegExp(`\\barray\\[\\s*${step.mid}\\s*\\]`, 'i'),
      new RegExp(`\\bvalue\\s*(?:=|is|:)?\\s*${escapedVal}\\b`, 'i'),
    );
    if (step.nextLow !== step.low) {
      patterns.push(new RegExp(`\\blow\\s*(?:=|is|:|->)?\\s*${step.nextLow}\\b`, 'i'));
    }
    if (step.nextHigh !== step.high) {
      patterns.push(new RegExp(`\\bhigh\\s*(?:=|is|:|->)?\\s*${step.nextHigh}\\b`, 'i'));
    }
  }

  return patterns;
}

function buildFullSolutionLeakPatterns(trace: ReferenceSolution): RegExp[] {
  const patterns: RegExp[] = [
    new RegExp(
      `\\b${trace.inspectedCount}\\s*(?:middle\\s*elements?|elements?\\s*inspected|inspections?)\\b`,
      'i',
    ),
    new RegExp(
      `\\bmiddle\\s*elements?\\s*inspected\\s*[:=]?\\s*${trace.inspectedCount}\\b`,
      'i',
    ),
  ];

  if (trace.searchSuccessful) {
    // When target sits at index 0, allow neutral lower-bound phrasing ("start at index 0", "low = 0")
    const indexSpoilerPattern =
      trace.foundIndex === 0
        ? /(?<!\b(?:starts?|starting|begins?|beginning|from|low|0-based)\s+(?:at\s+)?)(?<!\(\s*at\s+)(?:\bat\s+)?index\s*(?:=|is|:)?\s*0\b/i
        : new RegExp(`\\b(?:at\\s+)?index\\s*(?:=|is|:)?\\s*${trace.foundIndex}\\b`, 'i');

    patterns.push(
      new RegExp(`\\bfound\\s+(?:at\\s+)?index\\s*(?:=|is|:)?\\s*${trace.foundIndex}\\b`, 'i'),
      indexSpoilerPattern,
      new RegExp(`\\bposition\\s*(?:=|is|:)?\\s*${trace.foundIndex}\\b`, 'i'),
    );
  } else {
    patterns.push(
      /\bnot\s+found\b[\s\S]*\blow\s*>\s*high\b/i,
      /\blow\s*>\s*high\b[\s\S]*\bnot\s+found\b/i,
    );
  }

  if (trace.iterations.length >= 2) {
    const midChecks = trace.iterations
      .map((s) => `(?=[\\s\\S]*\\bmid\\s*=\\s*${s.mid}\\b)`)
      .join('');
    patterns.push(new RegExp(midChecks, 'i'));
  }

  return patterns;
}

/**
 * Checks whether a Turn 1 clarification leaked any formula clue or trace values.
 */
export function hasClarificationLeak(
  reply: string,
  problem: PracticeProblem = OFFICIAL_PROBLEM,
): boolean {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  return getClarificationLeakPatterns(problem, trace).some((pattern) =>
    pattern.test(reply),
  );
}

/**
 * Checks whether a hint/redirect leaked the final search outcome or full mid sequence.
 */
export function hasFullSolutionLeak(
  reply: string,
  problem: PracticeProblem = OFFICIAL_PROBLEM,
): boolean {
  const trace = computeBinarySearchTrace(problem.array, problem.target);
  return getFullSolutionLeakPatterns(problem, trace).some((pattern) =>
    pattern.test(reply),
  );
}

/**
 * Removes arbitrary mastery percentage scores so assessment remains strictly evidence-based.
 */
export function stripPercentageClaims(text: string): string {
  return text.replace(/\b\d+(?:\.\d+)?\s*%/g, 'solid understanding').trim();
}
