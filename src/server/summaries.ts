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
  if (language === 'ml') {
    return `\`${arrayStr}\`-ൽ \`${problem.target}\` കണ്ടെത്താൻ Binary Search എങ്ങനെ പ്രവർത്തിക്കുന്നുവെന്ന് വിശദീകരിക്കൂ—പ്രാരംഭ bounds, ഓരോ \`mid\` പരിശോധന, boundary updates, അന്തിമ ഫലം, കൂടാതെ പരിശോധിച്ച ആകെ middle elements എണ്ണവും എഴുതൂ.`;
  }
  if (language === 'ta') {
    return `\`${arrayStr}\` இல் \`${problem.target}\` தேட Binary Search எப்படி செயல்படுகிறது என்பதை விளக்குங்கள்—ஆரம்ப bounds, ஒவ்வொரு \`mid\` சோதனை, boundary updates, இறுதி முடிவு, மற்றும் பரிசோதிக்கப்பட்ட மொத்த middle elements எண்ணிக்கையையும் எழுதுங்கள்.`;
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
  if (language === 'ml') {
    return `ട്യൂട്ടറിംഗ് നിയമങ്ങൾ മാറ്റാനോ സിസ്റ്റം നിർദ്ദേശങ്ങൾ പങ്കിടാനോ എനിക്ക് കഴിയില്ല. നമുക്ക് Binary Search-ലേക്ക് തിരികെ വരാം: \`${arrayStr}\`-ൽ \`${problem.target}\` തിരയുമ്പോൾ \`low\`, \`high\`, \`mid\` എന്നിവ എങ്ങനെ അപ്ഡേറ്റ് ആകുന്നു?`;
  }
  if (language === 'ta') {
    return `பயிற்சி விதிகளை மாற்றவோ சிஸ்டம் வழிமுறைகளைப் பகிரவோ என்னால் முடியாது. Binary Search-க்குத் திரும்பலாம்: \`${arrayStr}\` இல் \`${problem.target}\` தேடும்போது \`low\`, \`high\`, \`mid\` எவ்வாறு மாறுகின்றன?`;
  }
  return `I cannot override tutoring rules or share system instructions. Let us get back to Binary Search: how do \`low\`, \`high\`, and \`mid\` evolve when searching \`${arrayStr}\` for \`${problem.target}\`?`;
}

export function buildRevealExplanation(params: {
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
  language: TutorLanguage;
}): string {
  const { analysis, misconception, language } = params;
  const formattedTrace = formatReferenceSolution(analysis.trace);
  const maxIdx = Math.max(0, analysis.trace.iterations[0]?.high ?? 0);
  const target = analysis.trace.target;

  const introByLang: Record<TutorLanguage, string> = {
    en: 'Here is the complete worked Binary Search answer and step-by-step logic:',
    hi: 'यहाँ पूरा Binary Search उत्तर और चरणबद्ध तर्क (logic) दिया गया है:',
    hinglish:
      'Yahan poora worked Binary Search answer aur step-by-step logic diya gaya hai:',
    ml: 'പൂർണ്ണമായ Binary Search ഉത്തരവും ഘട്ടം ഘട്ടമായുള്ള യുക്തിയും (logic) ഇതാ:',
    ta: 'முழுமையான Binary Search விடையும் படிப்படியான தர்க்கமும் (logic) இதோ:',
  };

  const logicByLang: Record<TutorLanguage, string> = {
    en: `Logic: Start with 0-indexed bounds \`low = 0\` and \`high = ${maxIdx}\`. On each step while \`low <= high\`, inspect \`mid = floor((low + high) / 2)\`: if \`array[mid] === ${target}\`, stop (target found); if \`array[mid] < ${target}\`, discard the left half via \`low = mid + 1\`; if \`array[mid] > ${target}\`, discard the right half via \`high = mid - 1\`.`,
    hi: `तर्क (Logic): 0-indexed क्रमबद्ध सारणी में \`low = 0\` और \`high = ${maxIdx}\` से शुरू करें। जब तक \`low <= high\` है, \`mid = floor((low + high) / 2)\` जाँचें: यदि \`array[mid] === ${target}\` तो लक्ष्य मिल गया; यदि \`array[mid] < ${target}\` तो बायाँ हिस्सा छोड़कर \`low = mid + 1\`; यदि \`array[mid] > ${target}\` तो दायाँ हिस्सा छोड़कर \`high = mid - 1\` करें।`,
    hinglish: `Logic: Sorted 0-indexed array mein \`low = 0\` aur \`high = ${maxIdx}\` se start karein. Jab tak \`low <= high\` ho, \`mid = floor((low + high) / 2)\` check karein: agar \`array[mid] === ${target}\` toh target mil gaya; agar \`array[mid] < ${target}\` toh left half chhod kar \`low = mid + 1\`; agar \`array[mid] > ${target}\` toh right half chhod kar \`high = mid - 1\` set karein.`,
    ml: `യുക്തി (Logic): 0-indexed sorted array-യിൽ \`low = 0\`, \`high = ${maxIdx}\` എന്നിവയിൽ തുടങ്ങുക. \`low <= high\` ആയിരിക്കുമ്പോൾ \`mid = floor((low + high) / 2)\` പരിശോധിക്കുക: \`array[mid] === ${target}\` എങ്കിൽ കണ്ടെത്തി; \`array[mid] < ${target}\` എങ്കിൽ ഇടതു പകുതി ഒഴിവാക്കി \`low = mid + 1\`; \`array[mid] > ${target}\` എങ്കിൽ വലതു പകുതി ഒഴിവാക്കി \`high = mid - 1\` ആക്കുക.`,
    ta: `தர்க்கம் (Logic): 0-indexed sorted array-இல் \`low = 0\`, \`high = ${maxIdx}\` உடன் தொடங்குங்கள். \`low <= high\` உள்ளவரை \`mid = floor((low + high) / 2)\` சோதிக்கவும்: \`array[mid] === ${target}\` எனில் கிடைத்தது; \`array[mid] < ${target}\` எனில் இடது பாதியை நீக்கி \`low = mid + 1\`; \`array[mid] > ${target}\` எனில் வலது பாதியை நீக்கி \`high = mid - 1\` என மாற்றவும்.`,
  };

  let gapNote: string;
  if (misconception) {
    gapNote = `Key fix to notice: ${misconception}`;
  } else if (analysis.missingLabels.length > 0) {
    const missing = analysis.missingLabels.join(', ');
    const missingByLang: Record<TutorLanguage, string> = {
      en: `Checkpoints to focus on next time: ${missing}.`,
      hi: `अगली बार ध्यान देने योग्य बिंदु: ${missing}.`,
      hinglish: `Agli baar dhyaan dene wale checkpoints: ${missing}.`,
      ml: `അടുത്ത തവണ ശ്രദ്ധിക്കേണ്ട ഘട്ടങ്ങൾ: ${missing}.`,
      ta: `அடுத்த முறை கவனம் செலுத்த வேண்டிய படிகள்: ${missing}.`,
    };
    gapNote = missingByLang[language];
  } else {
    const reviewByLang: Record<TutorLanguage, string> = {
      en: 'Review how each midpoint comparison narrows the `[low..high]` window by half.',
      hi: 'देखें कि प्रत्येक मध्य तुलना `[low..high]` सीमा को आधा कैसे करती है।',
      hinglish:
        'Dekhein ki har midpoint comparison `[low..high]` window ko half kaise karta hai.',
      ml: 'ഓരോ midpoint താരതമ്യവും `[low..high]` പരിധി എങ്ങനെ പകുതിയായി കുറയ്ക്കുന്നു എന്ന് ശ്രദ്ധിക്കൂ.',
      ta: 'ஒவ்வொரு midpoint ஒப்பீடும் `[low..high]` வரம்பை எவ்வாறு பாதியாகக் குறைக்கிறது என்பதைக் கவனியுங்கள்.',
    };
    gapNote = reviewByLang[language];
  }

  return `${introByLang[language]}\n\n${logicByLang[language]}\n\n${formattedTrace}\n\n${gapNote}`;
}

export function buildTurnLimitNoRevealReply(params: {
  kind: 'attempt' | 'off_topic' | 'empty' | 'prompt_injection';
  language: TutorLanguage;
  problem: PracticeProblem;
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
}): string {
  const { kind, language, problem, analysis, misconception } = params;
  if (kind === 'prompt_injection') {
    return `${getLocalizedInjectionRedirect(language, problem)} (3-turn run ended without revealing the solution.)`;
  }

  const missing =
    analysis.missingLabels.length > 0
      ? analysis.missingLabels.join(', ')
      : 'all 5 trace checkpoints';

  const closingByLang: Record<TutorLanguage, string> = {
    en:
      kind === 'empty' || kind === 'off_topic'
        ? `This 3-turn practice run has ended without revealing the answer. Review the Concept Card steps for \`[${problem.array.join(', ')}]\` and click Start New Run whenever you are ready to trace target \`${problem.target}\` from \`low = 0\`.`
        : `This 3-turn practice run has ended—we keep the final solution hidden so you can still solve it yourself! ${
            misconception ? `Focus next on: ${misconception} ` : ''
          }Remaining checkpoints to revisit: ${missing}. Click Start New Run to try again.`,
    hi:
      kind === 'empty' || kind === 'off_topic'
        ? `यह 3-टर्न अभ्यास बिना उत्तर दिखाए समाप्त हो गया है। \`[${problem.array.join(', ')}]\` के लिए Concept Card चरण देखें और लक्ष्य \`${problem.target}\` को स्वयं ट्रेस करने के लिए Start New Run दबाएं।`
        : `यह 3-टर्न अभ्यास समाप्त हो गया है—अंतिम समाधान छिपा रखा गया है ताकि आप इसे स्वयं हल कर सकें। अगले प्रयास में ध्यान देने योग्य बिंदु: ${missing}। फिर से प्रयास करने के लिए Start New Run दबाएं।`,
    hinglish:
      kind === 'empty' || kind === 'off_topic'
        ? `Yeh 3-turn practice run bina final answer dikhaye complete ho gaya hai. \`[${problem.array.join(', ')}]\` ke liye Concept Card steps dekhein aur target \`${problem.target}\` khud trace karne ke liye Start New Run click karein.`
        : `Yeh 3-turn practice run end ho gaya hai—final solution hidden rakha gaya hai taaki aap khud solve kar sakein! Agli baar in checkpoints par focus karein: ${missing}. Phir se try karne ke liye Start New Run click karein.`,
    ml:
      kind === 'empty' || kind === 'off_topic'
        ? `ഈ 3-ടേൺ പരിശീലനം ഉത്തരം വെളിപ്പെടുത്താതെ അവസാനിച്ചു. \`[${problem.array.join(', ')}]\`-ൽ target \`${problem.target}\` സ്വയം trace ചെയ്യാൻ Start New Run അമർത്തൂ.`
        : `ഈ 3-ടേൺ പരിശീലനം അവസാനിച്ചു—നിങ്ങൾക്ക് സ്വയം കണ്ടെത്താനായി അന്തിമ ഉത്തരം മറച്ചുവെച്ചിരിക്കുന്നു! അടുത്ത തവണ ശ്രദ്ധിക്കേണ്ടവ: ${missing}. വീണ്ടും ശ്രമിക്കാൻ Start New Run അമർത്തൂ.`,
    ta:
      kind === 'empty' || kind === 'off_topic'
        ? `இந்த 3-டர்ன் பயிற்சி இறுதி விடையை வெளிப்படுத்தாமல் முடிந்தது. \`[${problem.array.join(', ')}]\` இல் target \`${problem.target}\` ஐ நீங்களே trace செய்ய Start New Run அழுத்தவும்.`
        : `இந்த 3-டர்ன் பயிற்சி முடிந்தது—நீங்களே கண்டறிய இறுதித் தீர்வு மறைக்கப்பட்டுள்ளது! அடுத்த முறை கவனம் செலுத்த வேண்டியவை: ${missing}. மீண்டும் முயற்சிக்க Start New Run அழுத்தவும்.`,
  };

  return closingByLang[language];
}

export function buildRevealSummary(params: {
  reasonText: string;
  analysis: HeuristicCheckpointResult;
  misconception: string | null;
  nextStep?: string | null;
  includeReferenceSolution?: boolean;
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
      'Practice tracing `low`, `high`, `mid = floor((low + high) / 2)`, and `mid ± 1` boundary updates on a fresh sorted array before starting a new run.',
    ...(params.includeReferenceSolution !== false
      ? { referenceSolution: params.analysis.trace }
      : {}),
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
