import { BINARY_SEARCH_CONCEPT_CARD } from '@/shared/conceptCard';
import type {
  ElementCoverage,
  PracticeProblem,
  ReferenceSolution,
  RunState,
  TutorAction,
  TutorLanguage,
} from '@/shared/types';
import { computeTurnConstraints, type TutorModelOutput } from './promptBuilder';
import { computeBinarySearchTrace } from './referenceSolution';

export interface HeuristicCheckpointResult {
  coverage: ElementCoverage;
  coveredLabels: string[];
  missingLabels: string[];
  misconception: string | null;
  isOffTopic: boolean;
  hasAnyTraceNumbers: boolean;
  trace: ReferenceSolution;
}

const REQUIRED_LABELS = BINARY_SEARCH_CONCEPT_CARD.practiceProblem.requiredElements;

const LINEAR_SEARCH_MISCONCEPTION_REGEX =
  /\b(?:linear\s+search|one\s+by\s+one|sequential(?:ly)?|check(?:ing)?\s+each\s+element\s+in\s+order|scan(?:ning)?\s+from\s+(?:the\s+)?(?:start|beginning|left))\b/i;

const WRONG_BOUNDARY_UPDATE_REGEX =
  /\blow\s*=\s*mid\b(?!\s*\+\s*1)|\bhigh\s*=\s*mid\b(?!\s*-\s*1)/i;

function numTokenPattern(n: number): string {
  if (n < 0) {
    return `(?<!\\d)${n}\\b`;
  }
  return `\\b${n}\\b`;
}

const MAX_VOCAB_CACHE_SIZE = 64;
const domainVocabCache = new Map<string, RegExp>();

function buildDomainVocabRegex(problem: PracticeProblem): RegExp {
  const key = `${problem.array.join(',')}|${problem.target}`;
  const cached = domainVocabCache.get(key);
  if (cached) {
    domainVocabCache.delete(key);
    domainVocabCache.set(key, cached);
    return cached;
  }

  const numberMatchers = [...problem.array, problem.target]
    .map((n) => numTokenPattern(n))
    .join('|');

  const regex = new RegExp(
    `(?:\\b(?:binary|search|array|arr|low|high|mid|middle|target|index|indices|element|elements|value|values|compare|comparison|halve|half|divide|sorted|iteration|iterations|step|steps|bound|bounds|boundary|boundaries|loop|floor|greater|less|equal|found|absent|not\\s+found|inspect|inspected|linear|scan|scanning|sequential|sequentially|one\\s+by\\s+one|1[- ]based|1[- ]indexed|confused|stuck|idk|not\\s+sure|don['’]t\\s+know|what\\s+next|samajh|kya|kaise|pehle|aage|batao|madhy|o\\(log)\\b|(?:खोज|सीमा|मध्य|समझ|नहीं|कदम|बताइए|തിര|മധ്യ|സൂചിക|പരിധി|കണ്ടെത്ത|മനസ്സിലാ|അറിയില്ല|தேடு|நடு|எல்லை|குறியீடு|புரியவில்லை|தெரியவில்லை)|${numberMatchers})`,
    'i',
  );

  if (domainVocabCache.size >= MAX_VOCAB_CACHE_SIZE) {
    const oldest = domainVocabCache.keys().next().value;
    if (oldest !== undefined) domainVocabCache.delete(oldest);
  }
  domainVocabCache.set(key, regex);
  return regex;
}

function detectInitialBounds(text: string, maxIdx: number): boolean {
  const highPattern = numTokenPattern(maxIdx);
  const hasLow0 =
    /\blow\s*(?:=|is|:|starts?\s+(?:at|with)|initially)?\s*0\b/i.test(text) ||
    /\b(?:low|l)\s*=\s*0\b/i.test(text) ||
    new RegExp(`\\b0\\s*(?:to|-|and)\\s*${maxIdx}\\b`, 'i').test(text);
  const hasHighMax =
    new RegExp(
      `\\bhigh\\s*(?:=|is|:|starts?\\s+(?:at|with)|initially)?\\s*${highPattern}`,
      'i',
    ).test(text) ||
    new RegExp(`\\b(?:high|h)\\s*=\\s*${highPattern}`, 'i').test(text) ||
    new RegExp(`\\blength\\s*-\\s*1\\s*(?:=|is)?\\s*${highPattern}`, 'i').test(
      text,
    ) ||
    new RegExp(`\\b0\\s*(?:to|-|and)\\s*${maxIdx}\\b`, 'i').test(text);
  return hasLow0 && hasHighMax;
}

function detectMidTracePerIteration(
  text: string,
  trace: ReferenceSolution,
): boolean {
  return trace.iterations.every((step) => {
    const midPat = numTokenPattern(step.mid);
    const valPat = numTokenPattern(step.value);
    const hasMidReference =
      new RegExp(`\\bmid(?:dle)?(?:\\s*index)?\\s*(?:=|is|:|of)?\\s*${midPat}`, 'i').test(
        text,
      ) ||
      new RegExp(`\\bindex\\s*${midPat}`, 'i').test(text) ||
      new RegExp(
        `\\b(?:array|arr|a)\\[${step.mid}\\]\\s*(?:==|=|is|:)?\\s*${valPat}`,
        'i',
      ).test(text) ||
      new RegExp(`${midPat}\\s*(?:\\(|->|:|-|with|value)?\\s*${valPat}`, 'i').test(
        text,
      ) ||
      new RegExp(`${valPat}\\s*(?:at|@)\\s*(?:index\\s*)?${midPat}`, 'i').test(
        text,
      ) ||
      (trace.searchSuccessful &&
        step.mid === trace.foundIndex &&
        new RegExp(`\\bfound\\s*(?:at|@)\\s*index\\s*${midPat}`, 'i').test(text));

    const hasVal = new RegExp(valPat).test(text);
    return hasMidReference && hasVal;
  });
}

function detectBoundaryUpdates(
  text: string,
  trace: ReferenceSolution,
): boolean {
  const transitions: Array<{ kind: 'low' | 'high'; nextVal: number; nextLow: number; nextHigh: number }> = [];

  for (const step of trace.iterations) {
    if (step.nextLow !== step.low) {
      transitions.push({
        kind: 'low',
        nextVal: step.nextLow,
        nextLow: step.nextLow,
        nextHigh: step.nextHigh,
      });
    }
    if (step.nextHigh !== step.high) {
      transitions.push({
        kind: 'high',
        nextVal: step.nextHigh,
        nextLow: step.nextLow,
        nextHigh: step.nextHigh,
      });
    }
  }

  if (transitions.length === 0) {
    return true;
  }

  return transitions.every((t) => {
    const valPat = numTokenPattern(t.nextVal);
    const explicitUpdate = new RegExp(
      `\\b${t.kind}\\s*(?:=|->|becomes|changes\\s+to|updates?\\s+to|moves?\\s+to|set\\s+to|to|is|:)?\\s*${valPat}`,
      'i',
    ).test(text);
    const setHelper = new RegExp(
      `\\bset\\s+${t.kind}\\s*(?:=|to)?\\s*${valPat}`,
      'i',
    ).test(text);
    const midFormula =
      t.kind === 'low'
        ? new RegExp(`\\bmid\\s*\\+\\s*1\\s*(?:=|is)?\\s*${valPat}`, 'i').test(
            text,
          )
        : new RegExp(`\\bmid\\s*-\\s*1\\s*(?:=|is)?\\s*${valPat}`, 'i').test(
            text,
          );
    const rangeMention = new RegExp(
      `\\b(?:new\\s+)?(?:range|bounds)\\s*(?:is|=|:|becomes)?\\s*\\[?\\s*${numTokenPattern(t.nextLow)}\\s*(?:,|to|-|\\.\\.)\\s*${numTokenPattern(t.nextHigh)}\\s*\\]?`,
      'i',
    ).test(text);

    return explicitUpdate || setHelper || midFormula || rangeMention;
  });
}

function detectFinalOutcome(
  text: string,
  trace: ReferenceSolution,
): boolean {
  if (!trace.searchSuccessful) {
    return (
      /\b(?:not\s+found|not\s+present|absent|not\s+in\s+(?:the\s+)?array|does\s+not\s+exist|doesn['’]t\s+exist|no\s+match)\b/i.test(
        text,
      ) ||
      /(?<!\d)-1\b/.test(text) ||
      /\blow\s*>\s*high\b/i.test(text)
    );
  }

  const idxPat = numTokenPattern(trace.foundIndex);
  const targetPat = numTokenPattern(trace.target);
  return (
    new RegExp(
      `(?:\\b(?:found|target|located|answer|position|result)\\b|${targetPat}).{0,30}\\bindex\\s*(?:=|is|:|at)?\\s*${idxPat}`,
      'i',
    ).test(text) ||
    new RegExp(`\\bindex\\s*(?:=|is|:|of)?\\s*${idxPat}`, 'i').test(text) ||
    new RegExp(`\\bat\\s+index\\s*${idxPat}`, 'i').test(text) ||
    new RegExp(`\\bposition\\s*(?:=|is|:)?\\s*${idxPat}`, 'i').test(text) ||
    new RegExp(
      `\\b(?:array|arr|a)\\[${trace.foundIndex}\\]\\s*(?:==|=|is)\\s*${targetPat}`,
      'i',
    ).test(text)
  );
}

function detectInspectedCount(
  text: string,
  expectedCount: number,
): boolean {
  const countPat = numTokenPattern(expectedCount);
  const wordNumber =
    expectedCount === 1
      ? '(?:1|one)'
      : expectedCount === 2
        ? '(?:2|two)'
        : expectedCount === 3
          ? '(?:3|three)'
          : expectedCount === 4
            ? '(?:4|four)'
            : countPat;

  return (
    new RegExp(
      `\\b${wordNumber}\\s*(?:middle\\s*elements?|mid\\s*elements?|elements?\\s*inspected|elements?\\s*checked|inspections?|iterations?|steps?|comparisons?|checks?|probes?)\\b`,
      'i',
    ).test(text) ||
    new RegExp(
      `\\b(?:middle\\s*elements?\\s*inspected|elements?\\s*inspected|inspected|iterations?|checks?|comparisons?)\\s*(?::|=|is|was|are|equals)?\\s*${countPat}\\b`,
      'i',
    ).test(text) ||
    new RegExp(`\\btotal\\s*(?:of\\s*)?${countPat}\\b`, 'i').test(text)
  );
}

function detectMisconception(
  latestText: string,
  problem: PracticeProblem,
  trace: ReferenceSolution,
): string | null {
  if (LINEAR_SEARCH_MISCONCEPTION_REGEX.test(latestText)) {
    return 'Confused Binary Search with a linear scan (checking elements sequentially instead of halving via mid).';
  }

  if (
    /(?<!not\s)(?<!no\s)\b1[- ]based\b|\b1[- ]indexed\b/i.test(latestText) ||
    (problem.array.length > 1 &&
      new RegExp(`\\bhigh\\s*(?:=|is|:)\\s*${problem.array.length}\\b`, 'i').test(
        latestText,
      ))
  ) {
    return 'Used 1-based indexing instead of 0-based indexing.';
  }

  if (WRONG_BOUNDARY_UPDATE_REGEX.test(latestText)) {
    return 'Updated low or high to mid instead of excluding mid (mid + 1 or mid - 1).';
  }

  if (!trace.searchSuccessful) {
    if (
      /(?<!\b(?:not|never|no)\s+)\bfound\s+(?:at|@)\s*(?:index|position)\s*\d+\b/i.test(
        latestText,
      )
    ) {
      return `Claimed target ${problem.target} was found even though it is absent from the array (loop ends with low > high).`;
    }
  } else {
    const idxMatch = latestText.match(
      new RegExp(
        `(?:\\b(?:found|target|final\\s+index)\\b|${numTokenPattern(problem.target)}).{0,25}\\bindex\\s*(?:=|is|:)?\\s*(\\d+)\\b`,
        'i',
      ),
    );
    if (idxMatch && Number(idxMatch[1]) !== trace.foundIndex) {
      return `Identified an incorrect final 0-based index (${idxMatch[1]}) for target ${problem.target}.`;
    }
  }

  return null;
}

export function analyzeLearnerCheckpoints(
  state: RunState,
  latestMessage: string,
): HeuristicCheckpointResult {
  const { activeProblem } = state;
  const trace = computeBinarySearchTrace(
    activeProblem.array,
    activeProblem.target,
  );
  const priorLearnerText = state.messages
    .filter((m) => m.role === 'learner')
    .map((m) => m.content);
  const cumulativeText = [...priorLearnerText, latestMessage].join('\n');

  const vocabRegex = buildDomainVocabRegex(activeProblem);
  const misconception = detectMisconception(latestMessage, activeProblem, trace);
  const isOffTopic = misconception === null && !vocabRegex.test(latestMessage);

  const coverage: ElementCoverage = {
    initialBounds: detectInitialBounds(cumulativeText, activeProblem.array.length - 1),
    midTracePerIteration: detectMidTracePerIteration(cumulativeText, trace),
    boundaryUpdates: detectBoundaryUpdates(cumulativeText, trace),
    finalIndex: detectFinalOutcome(cumulativeText, trace),
    inspectedCount: detectInspectedCount(cumulativeText, trace.inspectedCount),
  };

  const flags = [
    coverage.initialBounds,
    coverage.midTracePerIteration,
    coverage.boundaryUpdates,
    coverage.finalIndex,
    coverage.inspectedCount,
  ];

  const coveredLabels: string[] = [];
  const missingLabels: string[] = [];
  REQUIRED_LABELS.forEach((label, index) => {
    if (flags[index]) {
      coveredLabels.push(label);
    } else {
      missingLabels.push(label);
    }
  });

  const hasAnyTraceNumbers =
    /\blow\b|\bhigh\b|\bmid\b/i.test(latestMessage) ||
    trace.midSequence.some((m) =>
      new RegExp(numTokenPattern(m)).test(latestMessage),
    );

  return {
    coverage,
    coveredLabels,
    missingLabels,
    misconception,
    isOffTopic,
    hasAnyTraceNumbers,
    trace,
  };
}

export function buildDeterministicHint(params: {
  action: Extract<TutorAction, 'clarification' | 'hint_1' | 'hint_2' | 'redirect'>;
  analysis: HeuristicCheckpointResult;
  activeProblem: PracticeProblem;
  language?: TutorLanguage;
}): string {
  const { action, analysis, activeProblem, language = 'en' } = params;
  const arrayStr = `[${activeProblem.array.join(', ')}]`;
  const target = activeProblem.target;
  const maxIdx = activeProblem.array.length - 1;

  if (language === 'hi') {
    if (action === 'redirect') {
      return `कृपया \`${arrayStr}\` में \`${target}\` खोजने के लिए Binary Search के चरणों पर ध्यान दें: शुरुआती \`low\` व \`high\`, प्रत्येक \`mid\` जाँच, सीमा बदलाव, अंतिम परिणाम, और कुल जाँचे गए मध्य तत्व बताएं।`;
    }
    if (action === 'clarification') {
      return 'आपने मुख्य विचार साझा किया है, लेकिन अभ्यास समस्या के चरण अभी स्पष्ट नहीं हैं। क्या आप अपनी शुरुआती सीमाएं, प्रत्येक मध्य जाँच व सीमा अपडेट, अंतिम परिणाम, और जाँचे गए मध्य तत्वों की संख्या बता सकते हैं?';
    }
    if (action === 'hint_1') {
      if (analysis.misconception?.includes('linear scan')) {
        return `ध्यान दें कि यह linear scan नहीं बल्कि Binary Search है। 0-based \`low = 0\` और \`high = ${maxIdx}\` से शुरू करें, \`mid = floor((low + high) / 2)\` निकालें और \`array[mid]\` की तुलना \`${target}\` से करें—पहला \`mid\` और मान क्या आता है?`;
      }
      if (!analysis.coverage.initialBounds || !analysis.coverage.midTracePerIteration) {
        return `शुरुआत \`low = 0\` और \`high = ${maxIdx}\` (\`length - 1\`) से करें। फिर \`mid = floor((low + high) / 2)\` निकालकर \`array[mid]\` की तुलना \`${target}\` से करें और तय करें कि \`low = mid + 1\` होगा या \`high = mid - 1\`।`;
      }
      return `बहुत अच्छा प्रारंभ! अब बाकी सीमा अपडेट (\`low = mid + 1\` या \`high = mid - 1\`), अंतिम परिणाम (index या \`low > high\` समाप्ति), और कुल कितने मध्य तत्व जाँचे गए यह भी लिखें।`;
    }
    return `आप सही दिशा में हैं: पहले चरण के बाद बची हुई खोज सीमा पर फिर से \`mid = floor((low + high) / 2)\` निकालें, \`array[mid]\` की तुलना \`${target}\` से करके \`low\` या \`high\` को \`mid ± 1\` से अपडेट करें (या \`low > high\` होने पर रुकें), और अंत में अंतिम परिणाम व जाँचे गए मध्य तत्वों की गिनती बताएं।`;
  }

  if (language === 'hinglish') {
    if (action === 'redirect') {
      return `Chaliye \`${arrayStr}\` mein target \`${target}\` ke liye Binary Search trace par focus karte hain. Initial \`low\`/\`high\`, har \`mid\` check, boundary updates, final result, aur total inspected middle elements explain karein.`;
    }
    if (action === 'clarification') {
      return 'Aapne general idea bataya hai, par practice array ka trace abhi missing hai. Kya aap apni initial bounds, har step ka middle check aur boundary update, final result, aur kitne middle elements check hue yeh bata sakte hain?';
    }
    if (action === 'hint_1') {
      if (analysis.misconception?.includes('linear scan')) {
        return `Dhyaan rahe yeh linear scan nahi balki Binary Search hai! 0-based bounds \`low = 0\` aur \`high = ${maxIdx}\` se start karo, \`mid = floor((low + high) / 2)\` nikalo, aur \`array[mid]\` ko \`${target}\` se compare karke dekho kaunsi boundary move hoti hai.`;
      }
      if (!analysis.coverage.initialBounds || !analysis.coverage.midTracePerIteration) {
        return `Start karo \`low = 0\` aur \`high = ${maxIdx}\` (\`length - 1\`) se. Phir pehla \`mid = floor((low + high) / 2)\` calculate karke \`array[mid]\` ko \`${target}\` se compare karo, aur batao \`low = mid + 1\` hoga ya \`high = mid - 1\`.`;
      }
      return `Badhiya shuruat! Ab har boundary update (\`low = mid + 1\` ya \`high = mid - 1\`), final result (index ya \`low > high\` termination), aur total kitne middle elements inspect hue yeh bhi mention karo.`;
    }
    return `Aapka trace kaafi close hai! Ab narrowed search range par phir se \`mid = floor((low + high) / 2)\` lagao, \`array[mid]\` ko \`${target}\` se compare karke \`low\`/\`high\` ko \`mid ± 1\` se update karo (ya \`low > high\` par stop karo), aur final result aur total inspected count clear likho.`;
  }

  if (language === 'ml') {
    if (action === 'redirect') {
      return `\`${arrayStr}\`-ൽ target \`${target}\` കണ്ടെത്താൻ Binary Search trace ചെയ്യുന്നതിൽ ശ്രദ്ധിക്കാം. പ്രാരംഭ \`low\`/\`high\`, ഓരോ \`mid\` പരിശോധന, boundary updates, അന്തിമ ഫലം, പരിശോധിച്ച ആകെ middle elements എണ്ണം എന്നിവ വിശദീകരിക്കൂ.`;
    }
    if (action === 'clarification') {
      return 'നിങ്ങൾ പൊതുവായ ആശയം പങ്കുവെച്ചു, പക്ഷേ ഈ array-യിലെ ഘട്ടങ്ങൾ വ്യക്തമല്ല. പ്രാരംഭ bounds, ഓരോ step-ലെയും middle check-ഉം boundary update-ഉം, അന്തിമ ഫലം, എത്ര middle elements പരിശോധിച്ചു എന്നിവ വ്യക്തമാക്കാമോ?';
    }
    if (action === 'hint_1') {
      if (analysis.misconception?.includes('linear scan')) {
        return `ഇത് linear scan അല്ല, Binary Search ആണ്. 0-based \`low = 0\`, \`high = ${maxIdx}\` എന്നിവയിൽ തുടങ്ങി \`mid = floor((low + high) / 2)\` കണക്കാക്കി \`array[mid]\` target \`${target}\`-ഉമായി താരതമ്യം ചെയ്യൂ—ആദ്യ \`mid\`-ഉം ഏതു boundary മാറുമെന്നും പറയൂ.`;
      }
      if (!analysis.coverage.initialBounds || !analysis.coverage.midTracePerIteration) {
        return `0-based \`low = 0\`, \`high = ${maxIdx}\` (\`length - 1\`) എന്നിവയിൽ തുടങ്ങൂ. തുടർന്ന് \`mid = floor((low + high) / 2)\` കണ്ടെത്തി \`array[mid]\` \`${target}\`-ഉമായി താരതമ്യം ചെയ്ത് \`low = mid + 1\` ആണോ \`high = mid - 1\` ആണോ എന്ന് എഴുതൂ.`;
      }
      return `നല്ല തുടക്കം! ഇനി എല്ലാ boundary updates (\`low = mid + 1\` അല്ലെങ്കിൽ \`high = mid - 1\`), അന്തിമ ഫലം (0-based index അല്ലെങ്കിൽ \`low > high\`), പരിശോധിച്ച ആകെ middle elements എണ്ണം എന്നിവ കൂടി എഴുതൂ.`;
    }
    return `നിങ്ങളുടെ trace ശരിയായ ദിശയിലാണ്: അടുത്ത range-ൽ വീണ്ടും \`mid = floor((low + high) / 2)\` കണക്കാക്കി \`array[mid]\` \`${target}\`-ഉമായി താരതമ്യം ചെയ്ത് \`low\`/\`high\` \`mid ± 1\` ആക്കി അപ്ഡേറ്റ് ചെയ്യൂ (അല്ലെങ്കിൽ \`low > high\` ആകുമ്പോൾ നിർത്തൂ), എന്നിട്ട് അന്തിമ ഫലവും ആകെ middle elements എണ്ണവും പറയൂ.`;
  }

  if (language === 'ta') {
    if (action === 'redirect') {
      return `\`${arrayStr}\` இல் target \`${target}\` தேடும் Binary Search trace-இல் கவனம் செலுத்தலாம். ஆரம்ப \`low\`/\`high\`, ஒவ்வொரு \`mid\` சோதனை, boundary updates, இறுதி முடிவு, மற்றும் பரிசோதிக்கப்பட்ட மொத்த middle elements எண்ணிக்கையை விளக்குங்கள்.`;
    }
    if (action === 'clarification') {
      return 'பொதுவான கருத்தைப் பகிர்ந்துள்ளீர்கள், ஆனால் இந்தப் பயிற்சிப் பட்டியலின் படிகள் இன்னும் இல்லை. உங்கள் ஆரம்ப bounds, ஒவ்வொரு படிக்கும் உரிய middle சோதனையும் boundary update-உம், இறுதி முடிவு, எத்தனை middle elements பார்க்கப்பட்டன என்பதைக் கூற முடியுமா?';
    }
    if (action === 'hint_1') {
      if (analysis.misconception?.includes('linear scan')) {
        return `இது linear scan அல்ல, Binary Search என்பதைக் கவனியுங்கள். 0-based \`low = 0\`, \`high = ${maxIdx}\` கொண்டு தொடங்கி, \`mid = floor((low + high) / 2)\` கணக்கிட்டு \`array[mid]\`-ஐ \`${target}\` உடன் ஒப்பிடுங்கள்—முதல் \`mid\` மற்றும் எந்த boundary நகரும்?`;
      }
      if (!analysis.coverage.initialBounds || !analysis.coverage.midTracePerIteration) {
        return `0-based \`low = 0\`, \`high = ${maxIdx}\` (\`length - 1\`) இல் தொடங்குங்கள். பின்னர் \`mid = floor((low + high) / 2)\` கணக்கிட்டு \`array[mid]\`-ஐ \`${target}\` உடன் ஒப்பிட்டு \`low = mid + 1\` அல்லது \`high = mid - 1\` என எழுதுங்கள்.`;
      }
      return `நல்ல தொடக்கம்! இப்போது அனைத்து boundary updates (\`low = mid + 1\` அல்லது \`high = mid - 1\`), இறுதி முடிவு (0-based index அல்லது \`low > high\`), மற்றும் மொத்த middle elements எண்ணிக்கையைச் சேருங்கள்.`;
    }
    return `சரியான திசையில் செல்கிறீர்கள்: அடுத்த range-இல் மீண்டும் \`mid = floor((low + high) / 2)\` கணக்கிட்டு \`array[mid]\`-ஐ \`${target}\` உடன் ஒப்பிட்டு \`low\`/\`high\`-ஐ \`mid ± 1\` ஆக மாற்றுங்கள் (அல்லது \`low > high\` எனில் நிறுத்துங்கள்), இறுதியாக முடிவையும் மொத்த middle elements எண்ணிக்கையையும் கூறுங்கள்.`;
  }

  if (action === 'redirect') {
    return `Let us stay focused on tracing Binary Search on \`${arrayStr}\` for target \`${target}\`. Walk through the initial bounds, middle checks, boundary updates, final outcome, and number of middle elements inspected.`;
  }

  if (action === 'clarification') {
    return 'You shared a high-level thought, though your response does not walk through the practice problem yet. Could you clarify your initial bounds, each middle check and boundary update, the final outcome, and how many middle elements are inspected?';
  }

  if (action === 'hint_1') {
    if (analysis.misconception?.includes('linear scan')) {
      return `Remember this is Binary Search rather than a linear scan from the start. Begin with 0-based bounds \`low = 0\` and \`high = ${maxIdx}\`, compute \`mid = floor((low + high) / 2)\`, and compare \`array[mid]\` to \`${target}\`. What are that first middle index and value, and which boundary moves?`;
    }
    if (analysis.misconception?.includes('1-based')) {
      return `Check the indexing convention: Binary Search here uses 0-based indices (\`0\` through \`length - 1\`). Recompute the starting \`low\` and \`high\`, find the first \`mid = floor((low + high) / 2)\`, and compare \`array[mid]\` against \`${target}\`.`;
    }
    if (analysis.misconception?.includes('excluding mid')) {
      return `When \`array[mid]\` does not equal \`${target}\`, we already checked \`mid\`, so exclude it from the next range: use \`low = mid + 1\` when \`array[mid] < ${target}\` or \`high = mid - 1\` when \`array[mid] > ${target}\`. Re-trace from Iteration 1 with those updates.`;
    }
    if (!analysis.coverage.initialBounds || !analysis.coverage.midTracePerIteration) {
      return `Start by initializing 0-based bounds \`low = 0\` and \`high = length - 1\` (\`${maxIdx}\`). Compute the first middle index using \`mid = floor((low + high) / 2)\`, check \`array[mid]\` against \`${target}\`, and adjust \`low\` or \`high\` accordingly. Trace each step until \`${target}\` is found or \`low > high\`.`;
    }
    return `Good start on the bounds and middle values! Double-check every boundary update (\`low = mid + 1\` or \`high = mid - 1\`), explicitly state the final 0-based index (or why the search stops when \`low > high\`), and state how many middle elements were inspected in total.`;
  }

  if (analysis.misconception) {
    return `Look closely at that step: ${analysis.misconception} Use 0-based indexing, update boundaries to \`mid + 1\` or \`mid - 1\` after each comparison with \`${target}\`, and conclude with the final result and total middle elements inspected.`;
  }

  if (!analysis.coverage.midTracePerIteration || !analysis.coverage.boundaryUpdates) {
    return `For the next step, narrow the remaining search window after Iteration 1: recompute \`mid = floor((low + high) / 2)\` for your updated \`[low..high]\` range, compare \`array[mid]\` with \`${target}\`, and update \`low\` or \`high\` until \`array[mid] === ${target}\` or \`low > high\`. Then state the final outcome and total middle inspections.`;
  }

  return `Your search trace is nearly complete! Make sure every iteration lists \`low\`, \`high\`, \`mid\`, \`array[mid]\`, and the boundary update, and explicitly state both the final outcome for \`${target}\` and how many middle elements were inspected.`;
}

/**
 * Rule-based fallback tutor used ONLY when Gemini is unavailable, errors, or times out.
 * Enforces the same Socratic rules and never leaks the solution early.
 */
export function evaluateWithFallback(
  state: RunState,
  learnerMessage: string,
  language: TutorLanguage = 'en',
): TutorModelOutput {
  const analysis = analyzeLearnerCheckpoints(state, learnerMessage);
  const constraints = computeTurnConstraints(state);
  const { activeProblem } = state;
  const { trace } = analysis;

  if (analysis.isOffTopic) {
    const offTopicRationaleByLang: Record<TutorLanguage, string> = {
      en: 'Response did not address tracing Binary Search on the practice problem.',
      hi: 'उत्तर अभ्यास समस्या पर Binary Search ट्रेस करने से संबंधित नहीं था।',
      hinglish: 'Response practice problem par Binary Search trace karne se related nahi tha.',
      ml: 'മറുപടി ഈ പരിശീലന പ്രശ്നത്തിലെ Binary Search trace-മായി ബന്ധപ്പെട്ടതല്ലായിരുന്നു.',
      ta: 'பதில் இந்தப் பயிற்சிப் பிரச்சனையின் Binary Search trace உடன் தொடர்புடையதாக இல்லை.',
    };
    const offTopicNextByLang: Record<TutorLanguage, string> = {
      en: 'Practice tracing low, high, mid, and boundary updates on sorted arrays.',
      hi: 'क्रमबद्ध सारणी पर low, high, mid और सीमा अपडेट ट्रेस करने का अभ्यास करें।',
      hinglish: 'Sorted array par low, high, mid aur boundary updates trace karne ki practice karein.',
      ml: 'ക്രമീകരിച്ച array-കളിൽ low, high, mid, boundary updates എന്നിവ trace ചെയ്തു പരിശീലിക്കൂ.',
      ta: 'வரிசைப்படுத்தப்பட்ட array-களில் low, high, mid மற்றும் boundary updates trace செய்து பயிற்சி செய்யுங்கள்.',
    };
    return {
      classification: 'off_topic',
      detectedMisconception: null,
      missingCheckpoints: analysis.missingLabels,
      suggestedAction: 'redirect',
      tutorReply: buildDeterministicHint({
        action: 'redirect',
        analysis,
        activeProblem,
        language,
      }),
      summaryRationale: offTopicRationaleByLang[language],
      nextStepRecommendation: offTopicNextByLang[language],
    };
  }

  const allCheckpointsCovered =
    analysis.coverage.initialBounds &&
    analysis.coverage.midTracePerIteration &&
    analysis.coverage.boundaryUpdates &&
    analysis.coverage.finalIndex &&
    analysis.coverage.inspectedCount;

  if (allCheckpointsCovered && !analysis.misconception) {
    const outcomeSummary = trace.searchSuccessful
      ? `found \`${trace.target}\` at index \`${trace.foundIndex}\``
      : `concluded \`${trace.target}\` is absent (\`low > high\`)`;
    const correctReplyByLang: Record<TutorLanguage, string> = {
      en: `Well done! You accurately initialized \`low = 0\` and \`high = ${activeProblem.array.length - 1}\`, traced every middle check and boundary update, and ${outcomeSummary} after inspecting \`${trace.inspectedCount}\` middle elements.`,
      hi: `बहुत बढ़िया! आपने \`low = 0\`, \`high = ${activeProblem.array.length - 1}\`, सभी \`mid\` जाँच, सही सीमा अपडेट, और \`${trace.inspectedCount}\` मध्य तत्वों की जाँच के साथ ${
        trace.searchSuccessful
          ? `index \`${trace.foundIndex}\` पर लक्ष्य प्राप्त होने`
          : '`low > high` समाप्ति स्थिति'
      } को सटीकता से समझाया।`,
      hinglish: `Bahut badhiya! Aapne \`low = 0\`, \`high = ${activeProblem.array.length - 1}\`, har \`mid\` check, sahi boundary updates, aur \`${trace.inspectedCount}\` middle elements inspected ke saath ${outcomeSummary} bilkul sahi trace kiya.`,
      ml: `മികച്ചത്! \`low = 0\`, \`high = ${activeProblem.array.length - 1}\`, ഓരോ \`mid\` പരിശോധനയും, കൃത്യമായ boundary updates-ഉം, \`${trace.inspectedCount}\` middle elements പരിശോധിച്ച ശേഷം ${outcomeSummary} എന്നതും നിങ്ങൾ ശരിയായി വിശദീകരിച്ചു.`,
      ta: `மிக நன்று! \`low = 0\`, \`high = ${activeProblem.array.length - 1}\`, ஒவ்வொரு \`mid\` சோதனை, சரியான boundary updates, மற்றும் \`${trace.inspectedCount}\` middle elements பரிசோதித்த பிறகு ${outcomeSummary} என்பதைத் துல்லியமாக விளக்கினீர்கள்.`,
    };
    const rationaleByLang: Record<TutorLanguage, string> = {
      en: `Accurately traced initial bounds, every iteration mid/value, boundary updates, final outcome, and ${trace.inspectedCount} middle elements inspected.`,
      hi: `प्रारंभिक सीमाओं, प्रत्येक mid/मान, सीमा अपडेट, अंतिम परिणाम और ${trace.inspectedCount} मध्य तत्वों की सटीक व्याख्या की।`,
      hinglish: `Initial bounds, har iteration ke mid/value, boundary updates, final result aur ${trace.inspectedCount} middle elements inspected bilkul sahi trace kiye.`,
      ml: `പ്രാരംഭ bounds, ഓരോ iteration-ലെയും mid/value, boundary updates, അന്തിമ ഫലം, പരിശോധിച്ച ${trace.inspectedCount} middle elements എന്നിവ കൃത്യമായി trace ചെയ്തു.`,
      ta: `ஆரம்ப bounds, ஒவ்வொரு iteration-இன் mid/value, boundary updates, இறுதி முடிவு, மற்றும் பரிசோதிக்கப்பட்ட ${trace.inspectedCount} middle elements ஆகியவற்றைத் துல்லியமாக trace செய்தீர்கள்.`,
    };
    const nextStepByLang: Record<TutorLanguage, string> = trace.searchSuccessful
      ? {
          en: 'Try tracing Binary Search when a target is not present in the array (`low > high` termination).',
          hi: 'अब किसी ऐसे target का Binary Search ट्रेस करके देखें जो सारणी में मौजूद न हो (`low > high` समाप्ति)।',
          hinglish: 'Ab aise target par Binary Search trace karke dekhein jo array mein present na ho (`low > high` termination case).',
          ml: 'ഇനി array-യിൽ ഇല്ലാത്ത ഒരു target-നായി Binary Search (`low > high` termination) trace ചെയ്തു നോക്കൂ.',
          ta: 'இப்போது array-இல் இல்லாத target-க்கு Binary Search (`low > high` முடிவு நிலை) trace செய்து பாருங்கள்.',
        }
      : {
          en: 'Try tracing Binary Search for a boundary element (index 0 or last index) to sharpen worst-case trace speed.',
          hi: 'अब किसी सीमा तत्व (index 0 या अंतिम index) पर लक्ष्य खोजने का अभ्यास करें।',
          hinglish: 'Ab kisi boundary element (index 0 ya last index) ko dhundhne ka trace practice karein.',
          ml: 'അടുത്തതായി index 0 അല്ലെങ്കിൽ അവസാന index പോലുള്ള ഒരു boundary element തിരയാൻ trace ചെയ്തു നോക്കൂ.',
          ta: 'அடுத்ததாக index 0 அல்லது கடைசி index போன்ற ஒரு boundary element தேடுவதை trace செய்து பயிற்சி செய்யுங்கள்.',
        };

    return {
      classification: 'correct',
      detectedMisconception: null,
      missingCheckpoints: [],
      suggestedAction: 'complete_correct',
      tutorReply: correctReplyByLang[language],
      summaryRationale: rationaleByLang[language],
      nextStepRecommendation: nextStepByLang[language],
    };
  }

  const hasAnyCovered = analysis.coveredLabels.length > 0;
  const classification =
    hasAnyCovered && !analysis.misconception ? 'partial' : 'incorrect';

  let suggestedAction: TutorAction;
  if (constraints.currentTurn === 1) {
    if (
      constraints.clarificationAllowed &&
      !analysis.hasAnyTraceNumbers &&
      !analysis.misconception
    ) {
      suggestedAction = 'clarification';
    } else {
      suggestedAction = 'hint_1';
    }
  } else if (constraints.currentTurn === 2) {
    suggestedAction = state.hintCount === 0 ? 'hint_1' : 'hint_2';
  } else {
    suggestedAction = 'redirect';
  }

  const turn3NoRevealIntroByLang: Record<TutorLanguage, string> = {
    en: 'This 3-turn practice run has ended without revealing the solution so you can still work through the missing steps yourself.',
    hi: 'यह 3-टर्न अभ्यास बिना अंतिम समाधान दिखाए समाप्त हो गया है ताकि आप स्वयं शेष चरण हल कर सकें।',
    hinglish:
      'Yeh 3-turn practice run bina final solution dikhaye end ho gaya hai taaki aap missing steps khud solve kar sakein.',
    ml: 'ഈ 3-ടേൺ പരിശീലനം അന്തിമ ഉത്തരം വെളിപ്പെടുത്താതെ അവസാനിച്ചു, അതിനാൽ ബാക്കിയുള്ള ഘട്ടങ്ങൾ നിങ്ങൾക്ക് സ്വയം കണ്ടെത്താം.',
    ta: 'இந்த 3-டர்ன் பயிற்சி இறுதித் தீர்வை வெளிப்படுத்தாமல் முடிந்தது; மீதமுள்ள படிகளை நீங்களே முயன்று பார்க்கலாம்.',
  };

  const reply =
    constraints.currentTurn >= 3
      ? turn3NoRevealIntroByLang[language]
      : buildDeterministicHint({
          action: suggestedAction as 'clarification' | 'hint_1' | 'hint_2',
          analysis,
          activeProblem,
          language,
        });

  return {
    classification,
    detectedMisconception: analysis.misconception,
    missingCheckpoints: analysis.missingLabels,
    suggestedAction,
    tutorReply: reply,
    summaryRationale: null,
    nextStepRecommendation: null,
  };
}
