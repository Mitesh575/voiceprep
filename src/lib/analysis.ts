import type { LanguageCode } from "@/types/interview";

const ENGLISH_FILLERS = [
  "you know",
  "i mean",
  "sort of",
  "kind of",
  "actually",
  "basically",
  "literally",
  "honestly",
  "like",
  "um",
  "umm",
  "uh",
  "uhh",
  "er",
  "erm",
  "ah",
  "so yeah",
];

const HINDI_FILLERS = [
  "matlab",
  "jaise",
  "toh",
  "yani",
  "aaan",
  "haan toh",
  "मतलब",
  "जैसे",
  "यानी",
  "तो",
];

const TAMIL_FILLERS = [
  "athaavathu",
  "appuram",
  "vanthu",
  "athu vanthu",
  "aaan",
  "அதாவது",
  "அப்புறம்",
  "வந்து",
];

const ALL_FILLERS = Array.from(
  new Set([...ENGLISH_FILLERS, ...HINDI_FILLERS, ...TAMIL_FILLERS])
);

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function detectFillerWords(text: string): {
  matches: string[];
  breakdown: Record<string, number>;
} {
  const normalized = text
    .toLowerCase()
    .replace(/[.,!?;:"'()\[\]{}।]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return { matches: [], breakdown: {} };
  }

  const breakdown: Record<string, number> = {};
  const matches: string[] = [];

  for (const filler of ALL_FILLERS) {
    // Check token boundary across Latin and Indic scripts safely
    const escaped = filler.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|\\s)(${escaped})(?=\\s|$)`, "giu");
    let count = 0;
    while (regex.exec(normalized) !== null) {
      count += 1;
    }

    // Avoid over-flagging "like" when used clearly as a verb/preposition ("like this", "would like")
    if (filler === "like" && count > 0) {
      const verbPrepositionMatches =
        normalized.match(
          /\b(?:would like|i like|we like|feel like|looks like|such like|like to)\b/g
        )?.length ?? 0;
      count = Math.max(0, count - verbPrepositionMatches);
    }

    // Avoid over-flagging "toh" / "तो" unless repeated or sentence-initial filler usage
    if ((filler === "toh" || filler === "तो") && count <= 1) {
      count = 0;
    }

    if (count > 0) {
      breakdown[filler] = count;
      for (let i = 0; i < count; i += 1) {
        matches.push(filler);
      }
    }
  }

  return { matches, breakdown };
}

export function calculateWpm(wordCount: number, durationSeconds: number): number {
  if (wordCount <= 0) return 0;
  const effectiveSeconds = Math.max(durationSeconds, 3);
  return Math.round((wordCount / effectiveSeconds) * 60);
}

export function classifyPace(wpm: number): "too_slow" | "ideal" | "too_fast" {
  if (wpm === 0 || wpm < 115) return "too_slow";
  if (wpm <= 155) return "ideal";
  return "too_fast";
}

export function computeHeuristicScores(params: {
  answers: string[];
  averageWpm: number;
  fillerCount: number;
  totalWords: number;
  language: LanguageCode;
  topFillers?: string[];
}): {
  structureScore: number;
  clarityScore: number;
  overallScore: number;
  structureNotes: string;
  clarityNotes: string;
  concreteTip: string;
  strengths: string[];
} {
  const {
    answers,
    averageWpm,
    fillerCount,
    totalWords,
    language,
    topFillers = [],
  } = params;
  const avgWordsPerAnswer =
    answers.length > 0 ? totalWords / answers.length : 0;

  // Structure signals: multi-sentence reasoning, transition/signpost connectors, balanced length
  const connectorRegex =
    /\b(first|second|finally|because|therefore|however|for example|in summary|overall|firstly|secondly|moreover|पहिले|पहला|दूसरा|क्योंकि|इसलिए|उदाहरण|अंततः|முதலில்|இரண்டாவது|ஏனெனில்|எனவே|உதாரணமாக|முடிவாக)\b/giu;

  let connectorHits = 0;
  let multiSentenceAnswers = 0;
  for (const ans of answers) {
    const sentences = ans
      .split(/[.!?।\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.split(/\s+/).length >= 3);
    if (sentences.length >= 2) multiSentenceAnswers += 1;
    connectorHits += ans.match(connectorRegex)?.length ?? 0;
  }

  let structureScore = 5;
  if (avgWordsPerAnswer >= 35) structureScore += 2;
  else if (avgWordsPerAnswer >= 20) structureScore += 1;
  else if (avgWordsPerAnswer < 12) structureScore -= 1;

  if (answers.length > 0 && multiSentenceAnswers / answers.length >= 0.6) {
    structureScore += 1;
  }
  if (connectorHits >= 2) structureScore += 2;
  else if (connectorHits === 1) structureScore += 1;
  structureScore = Math.max(2, Math.min(9, structureScore));

  // Clarity signals: low filler ratio, balanced pace, sufficient detail
  const fillerRatio = totalWords > 0 ? fillerCount / totalWords : 0;
  let clarityScore = 6;
  if (fillerRatio <= 0.02) clarityScore += 2;
  else if (fillerRatio <= 0.05) clarityScore += 1;
  else if (fillerRatio > 0.1) clarityScore -= 2;
  else clarityScore -= 1;

  const pace = classifyPace(averageWpm);
  if (pace === "ideal") clarityScore += 1;
  else if (averageWpm > 0) clarityScore -= 0;

  if (avgWordsPerAnswer >= 25 && avgWordsPerAnswer <= 180) {
    clarityScore += 1;
  }
  clarityScore = Math.max(2, Math.min(9, clarityScore));

  const overallScore = Math.round((structureScore + clarityScore) / 2);

  const enFillerSample =
    topFillers.length > 0 ? topFillers.slice(0, 3).join(", ") : "um or basically";
  const hiFillerSample =
    topFillers.length > 0 ? topFillers.slice(0, 3).join(", ") : "'मतलब' या 'बेसिकली'";
  const taFillerSample =
    topFillers.length > 0 ? topFillers.slice(0, 3).join(", ") : "'அதாவது' அல்லது 'வந்து'";

  // Pick one localized, concrete tip based on the biggest bottleneck
  const tipByFocus = {
    en: {
      tooShort:
        "Aim for a 3-part answer (direct stance, one concrete example, and a brief closing) so each response lasts 35–60 seconds.",
      fillers:
        `Pause silently for one second before starting a sentence instead of repeating filler words like ${enFillerSample}.`,
      fastPace:
        "Slow down slightly after your first sentence — pausing between points makes your argument sound calm and authoritative.",
      slowPace:
        "Keep a steady conversational rhythm around 120–150 words per minute so panel members stay engaged.",
      structure:
        "State your main point in your first sentence before giving background or examples.",
      strong:
        "Add one concrete local policy example or metric to your follow-up answers to make them even sharper.",
    },
    hi: {
      tooShort:
        "हर उत्तर को तीन भागों में दें — सीधा मुख्य विचार, एक उदाहरण और छोटा निष्कर्ष — ताकि उत्तर 35 से 60 सेकंड का रहे।",
      fillers:
        `वाक्य शुरू करते समय ${hiFillerSample} बोलने के बजाय एक सेकंड का शांत विराम लें।`,
      fastPace:
        "मुख्य बात कहने के बाद थोड़ा रुककर बोलें — शांत गति से आपकी बात अधिक प्रभावशाली लगती है।",
      slowPace:
        "120 से 150 शब्द प्रति मिनट की सहज गति रखने का प्रयास करें ताकि पैनल का ध्यान बना रहे।",
      structure:
        "पृष्ठभूमि बताने से पहले अपने पहले ही वाक्य में मुख्य उत्तर स्पष्ट रूप से रखें।",
      strong:
        "फॉलो-अप उत्तरों में अपने ज़िले या राज्य का एक ठोस उदाहरण जोड़ें, इससे प्रभाव और बढ़ेगा।",
    },
    ta: {
      tooShort:
        "ஒவ்வொரு பதிலையும் மூன்று பகுதிகளாகக் கூறுங்கள் — நேரடி கருத்து, ஒரு நடைமுறை உதாரணம், சிறிய முடிவு.",
      fillers:
        `வாக்கியம் தொடங்கும்போது ${taFillerSample} போன்ற சொற்களைத் தவிர்த்து ஒரு நொடி அமைதியாக நிறுத்திப் பேசுங்கள்.`,
      fastPace:
        "முக்கிய கருத்தைச் சொன்னபின் சற்று நிதானமாகப் பேசுங்கள் — அமைதியான வேகம் உங்கள் பதிலுக்கு வலிமை சேர்க்கும்.",
      slowPace:
        "நிமிடத்திற்கு 120 முதல் 150 சொற்கள் என்ற சீரான வேகத்தில் பேசப் பயிற்சி செய்யுங்கள்.",
      structure:
        "பின்னணி விவரங்களைத் தருவதற்கு முன், முதல் வாக்கியத்திலேயே உங்கள் முக்கிய பதிலைச் சொல்லிவிடுங்கள்.",
      strong:
        "தொடர் கேள்விகளில் உங்கள் மாவட்டம் சார்ந்த ஒரு நடைமுறை உதாரணத்தைச் சேர்த்தால் பதில் இன்னும் சிறப்பாக இருக்கும்.",
    },
  };

  let focusKey: keyof typeof tipByFocus.en = "strong";
  if (avgWordsPerAnswer < 22) focusKey = "tooShort";
  else if (fillerCount >= 4 || fillerRatio > 0.06) focusKey = "fillers";
  else if (connectorHits < 2) focusKey = "structure";
  else if (pace === "too_fast") focusKey = "fastPace";
  else if (pace === "too_slow" && averageWpm > 0) focusKey = "slowPace";

  const notesCopy = {
    en: {
      structureGood:
        "Your answers followed a clear flow with supporting points.",
      structureNeedsWork:
        "Some responses jumped straight into details without an opening thesis or closing summary.",
      clarityGood:
        "Your delivery stayed focused and easy to follow with low filler interference.",
      clarityNeedsWork:
        "Frequent fillers or uneven length reduced crispness on a few turns.",
      strengthPace: "Maintained a calm, panel-friendly speaking pace",
      strengthFillers: "Kept filler words low under interview pressure",
      strengthDetail: "Gave substantive answers with helpful context",
    },
    hi: {
      structureGood: "आपके उत्तरों में स्पष्ट क्रम और सहायक बिंदु दिखाई दिए।",
      structureNeedsWork:
        "कुछ उत्तरों में शुरुआती मुख्य बिंदु और अंतिम निष्कर्ष स्पष्ट नहीं था।",
      clarityGood: "आपकी प्रस्तुति केंद्रित और समझने में आसान रही।",
      clarityNeedsWork:
        "बीच-बीच में फिलर शब्दों या छोटे उत्तरों के कारण स्पष्टता कुछ कम हुई।",
      strengthPace: "पैनल के अनुकूल संतुलित बोलने की गति बनाए रखी",
      strengthFillers: "दबाव में भी फिलर शब्दों का प्रयोग कम रखा",
      strengthDetail: "संदर्भ सहित पर्याप्त और उपयोगी उत्तर दिए",
    },
    ta: {
      structureGood:
        "உங்கள் பதில்களில் தெளிவான தொடக்கமும் துணைக் கருத்துகளும் இருந்தன.",
      structureNeedsWork:
        "சில பதில்களில் நேரடி மையக் கருத்தும் முடிவும் இன்னும் தெளிவாக இருக்கலாம்.",
      clarityGood:
        "உங்கள் பேச்சு தெளிவாகவும் தேவையற்ற இடைச்சொற்கள் குறைவாகவும் இருந்தது.",
      clarityNeedsWork:
        "சில பதில்களில் இடைச்சொற்கள் அல்லது சுருக்கமான வாக்கியங்களால் தெளிவு சற்று குறைந்தது.",
      strengthPace: "நேர்முகக் குழுவிற்கு ஏற்ற சீரான வேகத்தைப் பேணினீர்கள்",
      strengthFillers: "பதற்றமின்றி இடைச்சொற்களைக் குறைவாகப் பயன்படுத்தினீர்கள்",
      strengthDetail: "நல்ல பின்னணி விளக்கத்துடன் பதிலளித்தீர்கள்",
    },
  }[language];

  const strengths: string[] = [];
  if (pace === "ideal") strengths.push(notesCopy.strengthPace);
  if (fillerCount <= 2) strengths.push(notesCopy.strengthFillers);
  if (avgWordsPerAnswer >= 30) strengths.push(notesCopy.strengthDetail);
  if (strengths.length === 0) {
    strengths.push(
      language === "hi"
        ? "पूरा मॉक सत्र बोलकर पूरा करने का सराहनीय प्रयास"
        : language === "ta"
          ? "முழு மாதிரி நேர்முகத்தையும் பேசி முடித்த நல்ல முயற்சி"
          : "Completed spoken panel practice aloud under realistic pacing"
    );
  }

  return {
    structureScore,
    clarityScore,
    overallScore,
    structureNotes:
      structureScore >= 7
        ? notesCopy.structureGood
        : notesCopy.structureNeedsWork,
    clarityNotes:
      clarityScore >= 7 ? notesCopy.clarityGood : notesCopy.clarityNeedsWork,
    concreteTip: tipByFocus[language][focusKey],
    strengths,
  };
}
