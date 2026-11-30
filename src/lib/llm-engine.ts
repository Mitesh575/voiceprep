import {
  KEYWORD_FOLLOWUP_RULES,
  SAMPLE_QUESTION_BANKS,
  type SampleQuestionItem,
} from "@/data/question-banks";
import { LOCALES } from "@/data/locale";
import {
  calculateWpm,
  classifyPace,
  computeHeuristicScores,
  countWords,
  detectFillerWords,
} from "@/lib/analysis";
import type {
  DeliveryCoaching,
  EngineMode,
  ExamType,
  FeedbackReport,
  InterviewTurn,
  LanguageCode,
  TopicCategory,
  TurnCoaching,
} from "@/types/interview";

export interface NextTurnInput {
  exam: ExamType;
  language: LanguageCode;
  history: Pick<
    InterviewTurn,
    "questionNumber" | "isFollowUp" | "topic" | "questionText" | "answerText"
  >[];
  targetQuestions: number;
  action: "first" | "next" | "rephrase";
  currentQuestion?: string;
  currentTopic?: TopicCategory;
  candidateProfile?: string;
  customExamLabel?: string;
  apiKeyOverride?: string;
}

export interface NextTurnOutput {
  questionText: string;
  topic: TopicCategory;
  isFollowUp: boolean;
  shouldEnd: boolean;
  engineUsed: EngineMode;
  note?: string;
}

const TOPIC_SEQUENCE: TopicCategory[] = [
  "background",
  "district_state",
  "current_affairs",
  "situational_ethics",
  "hobbies_motivation",
];

function languageInstruction(language: LanguageCode): string {
  if (language === "hi") {
    return "Respond ONLY in natural formal Hindi (Devanagari script), suitable for a civil service/bank interview panel. Simple English technical terms like UPSC, digital, AI, or policy may be written naturally if standard.";
  }
  if (language === "ta") {
    return "Respond ONLY in natural formal Tamil (Tamil script), suitable for a civil service/bank interview panel. Common acronyms like UPSC, UPI, or AI may stay in English.";
  }
  return "Respond ONLY in crisp, formal Indian English suitable for a public service interview panel.";
}

async function callGeminiJson<T>(
  prompt: string,
  systemInstruction: string,
  apiKey: string
): Promise<T> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0.55,
    responseMimeType: "application/json",
  };
  if (/gemini-(2\.5|3)/i.test(model)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Empty Gemini response");
  }
  return JSON.parse(rawText) as T;
}

function findMatchingBankItem(
  exam: ExamType,
  topic: TopicCategory
): SampleQuestionItem {
  const bank = SAMPLE_QUESTION_BANKS[exam];
  return bank.find((q) => q.topic === topic) ?? bank[0];
}

function planStructuredSlot(
  historyLength: number,
  targetQuestions: number
): { topic: TopicCategory; isFollowUp: boolean } {
  if (historyLength === 0) {
    return { topic: "background", isFollowUp: false };
  }

  if (targetQuestions <= 2) {
    return historyLength === 1
      ? { topic: "situational_ethics", isFollowUp: false }
      : { topic: "hobbies_motivation", isFollowUp: false };
  }

  if (targetQuestions <= 5) {
    return {
      topic: TOPIC_SEQUENCE[historyLength % TOPIC_SEQUENCE.length],
      isFollowUp: false,
    };
  }

  if (targetQuestions === 6) {
    const plan: Array<{ topic: TopicCategory; isFollowUp: boolean }> = [
      { topic: "background", isFollowUp: false },
      { topic: "background", isFollowUp: true },
      { topic: "district_state", isFollowUp: false },
      { topic: "current_affairs", isFollowUp: false },
      { topic: "situational_ethics", isFollowUp: false },
      { topic: "hobbies_motivation", isFollowUp: false },
    ];
    return plan[historyLength % plan.length];
  }

  const extendedPlan: Array<{ topic: TopicCategory; isFollowUp: boolean }> = [
    { topic: "background", isFollowUp: false },
    { topic: "background", isFollowUp: true },
    { topic: "district_state", isFollowUp: false },
    { topic: "current_affairs", isFollowUp: false },
    { topic: "current_affairs", isFollowUp: true },
    { topic: "situational_ethics", isFollowUp: false },
    { topic: "situational_ethics", isFollowUp: true },
    { topic: "hobbies_motivation", isFollowUp: false },
  ];
  return extendedPlan[historyLength % extendedPlan.length];
}

function generateLocalNextTurn(input: NextTurnInput): NextTurnOutput {
  const { exam, language, history, targetQuestions, action } = input;
  const bank = SAMPLE_QUESTION_BANKS[exam];

  if (action === "rephrase" && input.currentQuestion) {
    const matching =
      bank.find(
        (item) =>
          item.question[language] === input.currentQuestion ||
          item.topic === input.currentTopic
      ) ?? bank[0];
    return {
      questionText: matching.rephrased[language],
      topic: input.currentTopic ?? matching.topic,
      isFollowUp: false,
      shouldEnd: false,
      engineUsed: "local_fallback",
    };
  }

  if (history.length >= targetQuestions) {
    return {
      questionText: "",
      topic: "hobbies_motivation",
      isFollowUp: false,
      shouldEnd: true,
      engineUsed: "local_fallback",
    };
  }

  if (history.length === 0 || action === "first") {
    const firstItem = bank[0];
    return {
      questionText: firstItem.question[language],
      topic: firstItem.topic,
      isFollowUp: false,
      shouldEnd: false,
      engineUsed: "local_fallback",
    };
  }

  const slot = planStructuredSlot(history.length, targetQuestions);
  const lastTurn = history[history.length - 1];

  if (slot.isFollowUp) {
    const lowerAnswer = lastTurn.answerText.toLowerCase();
    const matchedRule = KEYWORD_FOLLOWUP_RULES.find((rule) =>
      rule.keywords.some((kw) => lowerAnswer.includes(kw))
    );

    if (matchedRule) {
      return {
        questionText: matchedRule.followUp[language],
        topic: slot.topic,
        isFollowUp: true,
        shouldEnd: false,
        engineUsed: "local_fallback",
      };
    }

    const baseItem = findMatchingBankItem(exam, slot.topic);
    return {
      questionText: baseItem.defaultFollowUp[language],
      topic: slot.topic,
      isFollowUp: true,
      shouldEnd: false,
      engineUsed: "local_fallback",
    };
  }

  const nextItem = findMatchingBankItem(exam, slot.topic);

  return {
    questionText: nextItem.question[language],
    topic: nextItem.topic,
    isFollowUp: false,
    shouldEnd: false,
    engineUsed: "local_fallback",
  };
}

export async function getNextInterviewTurn(
  input: NextTurnInput
): Promise<NextTurnOutput> {
  if (input.history.length >= input.targetQuestions && input.action !== "rephrase") {
    return {
      questionText: "",
      topic: "hobbies_motivation",
      isFollowUp: false,
      shouldEnd: true,
      engineUsed: "local_fallback",
    };
  }

  const apiKey = input.apiKeyOverride?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return generateLocalNextTurn(input);
  }

  const examName = input.customExamLabel?.trim() || LOCALES.en.examNames[input.exam];
  const systemInstruction = [
    `You are the chairperson of a calm, respectful, realistic ${examName} mock interview panel in India.`,
    languageInstruction(input.language),
    `Keep all questions focused strictly on common interview readiness and ${examName}-relevant competencies ONLY — never drift into unrelated exams.`,
    "Keep each question concise (1 to 2 sentences max, under 32 words) so it sounds natural when spoken aloud.",
    "Never invent fake official exam rules or claim affiliation with any government commission.",
    "Return valid JSON only matching the requested schema.",
  ].join(" ");

  if (input.action === "rephrase" && input.currentQuestion) {
    const prompt = `Rephrase this interview question into simpler, clearer words without changing its topic (${input.currentTopic ?? "general"}):
Original question: "${input.currentQuestion}"
Respond with JSON: { "questionText": string, "topic": string }`;
    try {
      const parsed = await callGeminiJson<{
        questionText: string;
        topic?: TopicCategory;
      }>(prompt, systemInstruction, apiKey);
      return {
        questionText: parsed.questionText,
        topic: input.currentTopic ?? parsed.topic ?? "background",
        isFollowUp: false,
        shouldEnd: false,
        engineUsed: "gemini",
      };
    } catch {
      return generateLocalNextTurn(input);
    }
  }

  const slot = planStructuredSlot(input.history.length, input.targetQuestions);
  const shouldAskFollowUp = slot.isFollowUp;
  const nextTopic = slot.topic;

  const transcriptHistory = input.history
    .map(
      (t) =>
        `Q${t.questionNumber} [${t.topic}${t.isFollowUp ? ", follow-up" : ""}]: ${t.questionText}\nCandidate Answer: ${t.answerText}`
    )
    .join("\n\n");

  const profileLine = input.candidateProfile?.trim()
    ? `Candidate optional background hint: "${input.candidateProfile.trim().slice(0, 140)}". Weave this naturally into background/district questions if relevant.`
    : "";

  const prompt =
    input.history.length === 0
      ? `Start the ${examName} mock interview with a COMMON opening Question 1 on topic "background": ask briefly about the candidate's educational/personal background and why they chose ${examName}.
${profileLine}
Keep it warm, formal, and concise (1–2 sentences, under 28 words). Respond with JSON: { "questionText": string, "topic": "background", "isFollowUp": false }`
      : `Structured interview stage ${input.history.length + 1} of ${input.targetQuestions} for ${examName}:
${profileLine}
${transcriptHistory}

Task:
${
  shouldAskFollowUp
    ? `Briefly acknowledge the candidate's answer in 2–3 words (e.g. "Thank you."), then ask ONE crisp follow-up strictly tied to their last answer and ${examName}. Set "isFollowUp": true and "topic": "${nextTopic}".`
    : `Briefly transition (e.g. "Thank you.") and ask ONE structured, crisp question tailored ONLY to ${examName} (or universal common workplace/public-service readiness) on area "${LOCALES.en.topicNames[nextTopic]}". Set "isFollowUp": false and "topic": "${nextTopic}".`
}
Remember: Candidate may use mixed Indian English / Hindi / Tamil terms — understand them gracefully and respond strictly in the target language. Keep total output under 32 words.
Respond with JSON: { "questionText": string, "topic": string, "isFollowUp": boolean }`;

  try {
    const parsed = await callGeminiJson<{
      questionText: string;
      topic: TopicCategory;
      isFollowUp: boolean;
    }>(prompt, systemInstruction, apiKey);

    if (!parsed.questionText?.trim()) {
      return generateLocalNextTurn(input);
    }

    return {
      questionText: parsed.questionText.trim(),
      topic: TOPIC_SEQUENCE.includes(parsed.topic) ? parsed.topic : nextTopic,
      isFollowUp: shouldAskFollowUp,
      shouldEnd: false,
      engineUsed: "gemini",
    };
  } catch {
    return generateLocalNextTurn(input);
  }
}

function buildFallbackDeliveryCoach(params: {
  language: LanguageCode;
  averageWpm: number;
  paceLabel: "too_slow" | "ideal" | "too_fast";
  fillerCount: number;
  breakdown: Record<string, number>;
  detectedUpgrades?: Array<{ insteadOf: string; trySaying: string }>;
}): DeliveryCoaching {
  const {
    language,
    averageWpm,
    paceLabel,
    fillerCount,
    breakdown,
    detectedUpgrades = [],
  } = params;
  const topFiller = Object.entries(breakdown).sort((a, b) => b[1] - a[1])[0]?.[0];

  if (language === "hi") {
    return {
      howToSpeakTone:
        "पैनल से बात करते समय शांत, विनम्र और संतुलित स्वर रखें। उत्तर रक्षात्मक न होकर तथ्यात्मक और सम्मानजनक होना चाहिए।",
      howToImproveClarity:
        "हर उत्तर के पहले ही वाक्य में अपनी मुख्य बात स्पष्ट कहें, फिर 1 ठोस उदाहरण या तर्क जोड़ें और छोटे निष्कर्ष पर समाप्त करें।",
      pauseAndPaceAdvice:
        paceLabel === "too_fast"
          ? `आपकी गति ${averageWpm} WPM रही। मुख्य बिंदुओं के बीच 1 सेकंड का शांत विराम लें।`
          : paceLabel === "too_slow"
            ? `आपकी गति ${averageWpm} WPM रही। 120–150 WPM की सहज प्रवाह वाली गति रखने का अभ्यास करें।`
            : `आपकी गति ${averageWpm} WPM अच्छी रही। ${
                fillerCount > 0 && topFiller
                  ? `"${topFiller}" जैसे फिलर शब्द की जगह 1 सेकंड चुप रहकर अगला वाक्य शुरू करें।`
                  : "बिंदुओं के बीच छोटा विराम आपकी स्पष्टता को और बेहतर बनाएगा।"
              }`,
      phrasingUpgrades: [
        {
          insteadOf: topFiller ? `"${topFiller}..." (वाक्य भरने के लिए)` : "बहुत बड़ी समस्या है",
          trySaying: "एक प्रमुख प्रशासनिक चुनौती है जिसका व्यावहारिक समाधान संभव है",
        },
        {
          insteadOf: "मुझे लगता है शायद ऐसा करना चाहिए",
          trySaying: "मेरा मानना है कि इस स्थिति में पहला कदम यह होना चाहिए",
        },
      ],
    };
  }

  if (language === "ta") {
    return {
      howToSpeakTone:
        "நேர்முகக் குழுவிடம் பேசும்போது அமைதியான, மரியாதையான மற்றும் சமநிலையான குரலில் பேசுங்கள்; அவசரமின்றி தெளிவாகப் பதிலளிக்கவும்.",
      howToImproveClarity:
        "முதல் வாக்கியத்திலேயே நேரடிப் பதிலைக் கூறி, அதன்பின் ஒரு நடைமுறை உதாரணமும் சுருக்கமான முடிவும் தாருங்கள்.",
      pauseAndPaceAdvice:
        paceLabel === "too_fast"
          ? `உங்கள் வேகம் ${averageWpm} WPM ஆக இருந்தது. முக்கிய கருத்துகளுக்கு இடையே 1 நொடி அமைதியாக நிறுத்திப் பேசுங்கள்.`
          : paceLabel === "too_slow"
            ? `உங்கள் வேகம் ${averageWpm} WPM ஆக இருந்தது. நிமிடத்திற்கு 120–150 சொற்கள் என்ற சீரான வேகத்தில் பேச முயற்சிக்கவும்.`
            : `உங்கள் வேகம் ${averageWpm} WPM சிறப்பாக இருந்தது. ${
                fillerCount > 0 && topFiller
                  ? `"${topFiller}" போன்ற இடைச்சொற்களுக்குப் பதிலாக அமைதியான இடைவெளி விடுங்கள்.`
                  : "வாக்கியங்களுக்கு இடையே சிறிய நிறுத்தம் தெளிவை அதிகரிக்கும்."
              }`,
      phrasingUpgrades: [
        {
          insteadOf: topFiller ? `"${topFiller}..."` : "இது ரொம்பப் பெரிய பிரச்சனை",
          trySaying: "இது கவனம் செலுத்த வேண்டிய முக்கிய நிர்வாகச் சவால்",
        },
        {
          insteadOf: "ஒருவேளை இதைச் செய்யலாம்",
          trySaying: "முதல் கட்டமாக இந்த நடைமுறை நடவடிக்கையை எடுக்கலாம்",
        },
      ],
    };
  }

  return {
    howToSpeakTone:
      "Speak in a calm, steady, conversational register—like briefing a senior officer rather than reciting memorized notes. Keep your tone respectful and non-defensive even on follow-ups.",
    howToImproveClarity:
      "Lead with your direct answer in Sentence 1, support it with one concrete ground-level example in Sentence 2, and close in one crisp takeaway sentence.",
    pauseAndPaceAdvice:
      paceLabel === "too_fast"
        ? `At ${averageWpm} WPM you are rushing slightly. Pause for one full beat after stating your opening stance so the panel absorbs your point.`
        : paceLabel === "too_slow"
          ? `At ${averageWpm} WPM your delivery is slightly hesitant. Aim for 120–150 WPM by keeping sentences under 18 words.`
          : `Your ${averageWpm} WPM pace sits cleanly in the 120–150 WPM ideal zone. ${
              fillerCount > 0 && topFiller
                ? `Replace "${topFiller}" with a silent 1-second breath before starting the next point.`
                : "Maintain your clean pauses between main points."
            }`,
    phrasingUpgrades:
      detectedUpgrades.length >= 2
        ? detectedUpgrades.slice(0, 2)
        : detectedUpgrades.length === 1
          ? [
              detectedUpgrades[0],
              {
                insteadOf: topFiller
                  ? `Starting sentences with "${topFiller}..."`
                  : `"I think maybe we should focus on citizens"`,
                trySaying: topFiller
                  ? `1-second silent pause before opening your main sentence`
                  : `"My priority would be a practical two-step measure for citizen access"`,
              },
            ]
          : [
              {
                insteadOf: topFiller
                  ? `Starting sentences with "${topFiller}..."`
                  : `"It is a very big problem in my area"`,
                trySaying: `"It is a persistent local challenge that can be addressed in phases"`,
              },
              {
                insteadOf: `"I think maybe we should try to help people"`,
                trySaying: `"My priority would be a practical two-step measure focused on citizen access"`,
              },
            ],
  };
}

interface GrammarRepairRule {
  pattern: RegExp;
  replace: string | ((match: string, ...args: string[]) => string);
  describeFix?: (matched: string, replaced: string) => string;
}

const ENGLISH_GRAMMAR_REPAIRS: GrammarRepairRule[] = [
  {
    pattern: /\bI am having\s+(?:(a|an|the)\s+)?(B\.?\s?Tech|B\.?\s?E|B\.?\s?Sc|M\.?\s?Tech|M\.?\s?B\.?\s?A|degree|diploma|certification|background)\b/gi,
    replace: (_m, art, noun) => `I hold ${art ? `${art.toLowerCase()} ` : "a "}${noun}`,
    describeFix: (m, r) => `'${m}' → '${r}'`,
  },
  {
    pattern: /\bI am having\b/gi,
    replace: "I have",
    describeFix: (m) => `'${m}' → 'I have'`,
  },
  {
    pattern: /\bI am belong(?:ing)? to\b/gi,
    replace: "I come from",
    describeFix: (m) => `'${m}' → 'I come from'`,
  },
  {
    pattern: /\bmyself\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g,
    replace: (_m, name) => `my name is ${name}`,
    describeFix: (m, r) => `'${m}' → '${r}'`,
  },
  {
    pattern: /\bpass(?:ed)? out from\b/gi,
    replace: "graduated from",
    describeFix: (m) => `'${m}' → 'graduated from'`,
  },
  {
    pattern: /\bworked in IT\b/gi,
    replace: "worked in the IT sector",
    describeFix: (m) => `'${m}' → 'worked in the IT sector'`,
  },
  {
    pattern: /\bmore better\b/gi,
    replace: "better",
    describeFix: () => `'more better' → 'better'`,
  },
  {
    pattern: /\bdidn't knew\b/gi,
    replace: "did not know",
    describeFix: () => `'didn't knew' → 'did not know'`,
  },
  {
    pattern: /\bcould not able to\b/gi,
    replace: "was unable to",
    describeFix: () => `'could not able to' → 'was unable to'`,
  },
  {
    pattern: /\bpeoples\b/gi,
    replace: "people",
    describeFix: () => `'peoples' → 'people'`,
  },
  {
    pattern: /\binformations\b/gi,
    replace: "information",
    describeFix: () => `'informations' → 'information'`,
  },
  {
    pattern: /\brevert back\b/gi,
    replace: "respond",
    describeFix: () => `'revert back' → 'respond'`,
  },
  {
    pattern: /\bdiscuss about\b/gi,
    replace: "discuss",
    describeFix: () => `'discuss about' → 'discuss'`,
  },
  {
    pattern: /\bexplain about\b/gi,
    replace: "explain",
    describeFix: () => `'explain about' → 'explain'`,
  },
  {
    pattern: /\bgives me a direct chance to\b/gi,
    replace: "gives me a direct opportunity to",
    describeFix: () => `'direct chance' → 'direct opportunity'`,
  },
  {
    pattern: /\bthere is (many|several|lots of)\b/gi,
    replace: (_m, quant) => `there are ${quant.toLowerCase()}`,
    describeFix: (m, r) => `'${m}' → '${r}'`,
  },
  {
    pattern: /\bi\b/g,
    replace: "I",
  },
];

function stripSpokenFillers(raw: string, language: LanguageCode): string {
  const fillerRegex =
    language === "hi"
      ? /(?:^|\s)(?:um+|uh+|ah+|erm+|actually|basically|you know|i mean|मतलब|बेसिकली|एक्चुअली|अम+|जैसे कि)(?=[,\s.!?।]|$)/gi
      : language === "ta"
        ? /(?:^|\s)(?:um+|uh+|ah+|erm+|actually|basically|you know|i mean|அதாவது|வந்து|உம்+)(?=[,\s.!?]|$)/gi
        : /(?:^|\s)(?:um+|uh+|ah+|erm+|basically|actually|you know|i mean|kind of|sort of|matlab|like(?=\s+(?:I|we|they|he|she|it|this|that|there|worked|want|think|have|had)))(?=[,\s.!?]|$)/gi;

  return raw
    .replace(fillerRegex, " ")
    .replace(/\b(\w+)\s+\1\b/gi, "$1")
    .replace(/([.!?।])\s*[,;:]+/g, "$1")
    .replace(/([,;:])\s*([,;:])+/g, "$1")
    .replace(/\s+([,.;!?।])/g, "$1")
    .replace(/([.!?।])\s*[,;:]+/g, "$1")
    .replace(/^\s*[,.;:]+\s*/g, "")
    .replace(/(^|[.!?।]\s+)(?:and|so|but|because)\s+(?=[a-zA-Z])/gi, "$1")
    .replace(/,\s*and\s*,/gi, ", and ")
    .replace(/,\s*,+/g, ",")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function polishSentenceCapitalization(text: string): string {
  return text
    .replace(/(^|[.!?]\s+)([a-z])/g, (_m, prefix: string, ch: string) => {
      return `${prefix}${ch.toUpperCase()}`;
    })
    .replace(/,\s*for example\s+/gi, "; for example, ")
    .replace(/([^.!?।])$/, "$1.");
}

function reconstructCandidateAnswer(
  rawAnswer: string,
  language: LanguageCode
): { reconstructed: string; detectedFixes: string[] } {
  const trimmed = rawAnswer.trim();
  const wc = countWords(trimmed);
  if (wc < 4) {
    const emptyPrompt = {
      en: "Speak at least 2–3 complete sentences from your own experience so VoicePrep can reconstruct your answer.",
      hi: "अपने अनुभव से कम से कम 2–3 पूर्ण वाक्य बोलें ताकि उत्तर को सटीक रूप से सँवारा जा सके।",
      ta: "உங்கள் பதிலைச் சீரமைக்க குறைந்தபட்சம் 2–3 முழு வாக்கியங்களில் பேசவும்.",
    }[language];
    return { reconstructed: emptyPrompt, detectedFixes: [] };
  }

  let polished = stripSpokenFillers(trimmed, language);
  const detectedFixes: string[] = [];

  if (language === "en") {
    for (const rule of ENGLISH_GRAMMAR_REPAIRS) {
      polished = polished.replace(rule.pattern, (match, ...args) => {
        const replacement =
          typeof rule.replace === "function"
            ? rule.replace(match, ...args)
            : rule.replace;
        if (
          rule.describeFix &&
          match.trim().toLowerCase() !== replacement.trim().toLowerCase() &&
          detectedFixes.length < 3
        ) {
          const note = rule.describeFix(match.trim(), replacement.trim());
          if (!detectedFixes.includes(note)) {
            detectedFixes.push(note);
          }
        }
        return replacement;
      });
    }

    polished = polishSentenceCapitalization(
      polished.replace(/\s{2,}/g, " ").trim()
    );

    if (!/^(Sir|Madam|Respected)\b/i.test(polished)) {
      const firstWordMatch = polished.match(/^([A-Za-z]+)/);
      const firstWord = firstWordMatch?.[1] ?? "";
      const lowerFirst =
        firstWord === "I" ||
        (firstWord.length > 1 && firstWord === firstWord.toUpperCase())
          ? polished
          : polished.charAt(0).toLowerCase() + polished.slice(1);
      polished = `Sir/Madam, ${lowerFirst}`;
    }
  } else if (language === "hi") {
    polished = polished.replace(/([^।.!?])$/, "$1।");
    if (!/^(महोदय|महोदया|आदरणीय)/.test(polished)) {
      polished = `महोदय/महोदया, ${polished}`;
    }
  } else {
    polished = polished.replace(/([^.!?])$/, "$1.");
    if (!/^(ஐயா|அம்மா)/.test(polished)) {
      polished = `ஐயா/அம்மா, ${polished}`;
    }
  }

  return { reconstructed: polished, detectedFixes };
}

function buildFallbackTurnCoaching(
  turns: InterviewTurn[],
  language: LanguageCode
): TurnCoaching[] {
  return turns.map((turn) => {
    const wc = turn.wordCount || countWords(turn.answerText);
    const hasFiller = turn.fillerMatches.length >= 2;
    const clarityRating: TurnCoaching["clarityRating"] =
      wc < 18 ? "too_brief" : hasFiller || wc < 28 ? "needs_focus" : "clear";

    const diagnosis = {
      en: {
        too_brief:
          "Too short for a panel answer—expand your point into 2–3 complete sentences.",
        needs_focus:
          hasFiller
            ? `Your core details came through well, though ${turn.fillerMatches.length} filler words diluted crispness.`
            : "Good core point—sharpen sentence flow and transitions for greater clarity.",
        clear:
          "Clear, focused answer using relevant personal details with minimal filler drift.",
      },
      hi: {
        too_brief:
          "उत्तर बहुत संक्षिप्त रहा—अपनी बात को 2–3 पूर्ण वाक्यों में स्पष्ट करें।",
        needs_focus:
          hasFiller
            ? `मुख्य विवरण सही थे, लेकिन ${turn.fillerMatches.length} फिलर शब्दों से स्पष्टता थोड़ी कम हुई।`
            : "मुख्य बिंदु अच्छा था; वाक्यों का प्रवाह और स्पष्ट किया जा सकता है।",
        clear: "स्पष्ट, संतुलित और पैनल के अनुकूल उत्तर।",
      },
      ta: {
        too_brief:
          "பதில் மிகச் சுருக்கமாக உள்ளது—உங்கள் கருத்தை 2–3 முழு வாக்கியங்களில் விரிவாகக் கூறவும்.",
        needs_focus:
          hasFiller
            ? `கருத்து நன்றாக இருந்தது, ஆனால் ${turn.fillerMatches.length} இடைச்சொற்கள் தெளிவைக் குறைத்தன.`
            : "நல்ல கருத்து; வாக்கிய இணைப்பை இன்னும் தெளிவாக அமைக்கலாம்.",
        clear: "தெளிவான, நேரடியான மற்றும் அமைதியான பதில்.",
      },
    }[language][clarityRating];

    const patternByTopic: Record<TopicCategory, Record<LanguageCode, string>> = {
      background: {
        en: "If someone asks about your background: state Degree -> 1 strength it built -> Why public service in 3 crisp sentences.",
        hi: "यदि पृष्ठभूमि पर प्रश्न पूछा जाए: डिग्री -> सीखा गया एक कौशल -> लोक सेवा चुनने का कारण, तीन वाक्यों में बोलें।",
        ta: "பின்னணி பற்றி கேட்டால்: படிப்பு -> வளர்த்த திறன் -> அரசுப் பணி நோக்கம் என 3 தெளிவான வாக்கியங்களில் கூறவும்.",
      },
      district_state: {
        en: "If someone asks about your district: name 1 strength -> 1 root problem -> 1 practical administrative step.",
        hi: "यदि ज़िले के मुद्दे पूछे जाएँ: एक विशेषता -> एक मूल समस्या -> एक व्यावहारिक प्रशासनिक कदम।",
        ta: "மாவட்டப் பிரச்சனை கேட்டால்: ஒரு சிறப்பு -> ஒரு முக்கியச் சவால் -> ஒரு நடைமுறை நிர்வாகத் தீர்வு.",
      },
      current_affairs: {
        en: "If someone asks a current-affairs question: give the benefit -> mention 1 exclusion/risk -> propose a balanced safeguard.",
        hi: "समसामयिक प्रश्न पर: मुख्य लाभ -> एक संभावित जोखिम -> संतुलित सुरक्षा उपाय बताएँ।",
        ta: "நடப்பு நிகழ்வு கேள்விக்கு: நன்மை -> ஒரு சவால் -> சமநிலையான பாதுகாப்பு நடவடிக்கை எனப் பதிலளிக்கவும்.",
      },
      situational_ethics: {
        en: "If someone gives an ethical dilemma: state your principle (safety/law first) -> documented action -> transparent escalation.",
        hi: "नैतिक दुविधा पर: सिद्धांत (जन-सुरक्षा/नियम) -> लिखित प्रमाणिक कदम -> पारदर्शी सूचना।",
        ta: "சூழ்நிலை சிக்கலுக்கு: முதன்மைக் கொள்கை (பாதுகாப்பு/சட்டம்) -> எழுத்துப்பூர்வ நடவடிக்கை -> வெளிப்படையான தகவல்.",
      },
      hobbies_motivation: {
        en: "If someone asks about hobbies or motivation: name the habit -> share 1 concrete lesson -> link it to handling work pressure.",
        hi: "रुचि या प्रेरणा पर: अपनी आदत -> उससे सीखा एक सबक -> कार्य दबाव में उसका उपयोग बताएँ।",
        ta: "பொழுதுபோக்கு பற்றி கேட்டால்: பழக்கம் -> கற்ற பாடம் -> அழுத்தத்தில் அது உதவும் விதம் எனக் கூறவும்.",
      },
    };

    const { reconstructed, detectedFixes } = reconstructCandidateAnswer(
      turn.answerText,
      language
    );

    const grammarFixes: string[] = [...detectedFixes];
    if (turn.fillerMatches.length > 0 && grammarFixes.length < 3) {
      grammarFixes.push(
        language === "hi"
          ? `फिलर शब्द (${turn.fillerMatches.slice(0, 3).join(", ")}) हटाकर सीधे पूर्ण वाक्य से शुरू करें।`
          : language === "ta"
            ? `இடைச்சொற்களை (${turn.fillerMatches.slice(0, 3).join(", ")}) தவிர்த்து நேரடி வாக்கியத்தில் தொடங்குங்கள்.`
            : `Remove spoken fillers (${turn.fillerMatches.slice(0, 3).join(", ")}) and begin directly with your main clause.`
      );
    }
    if (wc < 18 && grammarFixes.length < 3) {
      grammarFixes.push(
        language === "hi"
          ? "वाक्य को पूरा करें: कारण और उदाहरण जोड़कर कम से कम 2–3 पूर्ण वाक्य बोलें।"
          : language === "ta"
            ? "வாக்கியத்தை முழுமையாக்கி, காரணமும் உதாரணமும் சேர்த்து 2–3 வாக்கியங்களில் கூறுங்கள்."
            : "Expand short fragments into 2–3 complete sentences covering stance, reason, and example."
      );
    }
    if (grammarFixes.length === 0) {
      grammarFixes.push(
        language === "hi"
          ? "वाक्य संरचना ठीक है; औपचारिक शब्दावली और संक्षिप्त विराम से प्रभाव बढ़ाएँ।"
          : language === "ta"
            ? "இலக்கணம் தெளிவாக உள்ளது; வாக்கிய இணைப்பை இன்னும் செம்மையாக்கலாம்."
            : "Grammar is sound; polish formal connectors (e.g., '; for example,') for crisp delivery."
      );
    }

    return {
      questionNumber: turn.questionNumber,
      clarityRating,
      whatWorkedOrMissed: diagnosis,
      grammarFixes,
      suggestedAnswer: reconstructed,
      ifAskedLikeThisTip: patternByTopic[turn.topic][language],
    };
  });
}

export async function buildSessionFeedback(params: {
  sessionId: string;
  exam: ExamType;
  language: LanguageCode;
  turns: InterviewTurn[];
  customExamLabel?: string;
  apiKeyOverride?: string;
}): Promise<FeedbackReport> {
  const { sessionId, exam, language, turns, customExamLabel, apiKeyOverride } = params;

  const answers = turns.map((t) => t.answerText);
  const combinedAnswerText = answers.join(" ");
  const totalWords = turns.reduce(
    (sum, t) => sum + (t.wordCount || countWords(t.answerText)),
    0
  );
  const totalDurationSeconds = turns.reduce(
    (sum, t) => sum + Math.max(t.durationSeconds, 1),
    0
  );
  const averageWpm = calculateWpm(totalWords, totalDurationSeconds);
  const paceLabel = classifyPace(averageWpm);
  const { matches, breakdown } = detectFillerWords(combinedAnswerText);
  const fillerCount = matches.length;
  const topFillers = Object.entries(breakdown)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([word]) => word);

  const heuristic = computeHeuristicScores({
    answers,
    averageWpm,
    fillerCount,
    totalWords,
    language,
    topFillers,
  });

  const pacePhrase = {
    en:
      paceLabel === "ideal"
        ? `Your pace was ${averageWpm} words per minute, which sits cleanly in the ideal 120 to 150 range.`
        : paceLabel === "too_fast"
          ? `Your pace was ${averageWpm} words per minute, slightly fast compared to the ideal 120 to 150 range.`
          : `Your pace was ${averageWpm} words per minute, a bit slow compared to the ideal 120 to 150 range.`,
    hi:
      paceLabel === "ideal"
        ? `आपकी गति ${averageWpm} शब्द प्रति मिनट रही, जो 120 से 150 की आदर्श सीमा में है।`
        : paceLabel === "too_fast"
          ? `आपकी गति ${averageWpm} शब्द प्रति मिनट रही, जो 120 से 150 की आदर्श गति से थोड़ी तेज़ है।`
          : `आपकी गति ${averageWpm} शब्द प्रति मिनट रही, जो 120 से 150 की आदर्श गति से थोड़ी धीमी है।`,
    ta:
      paceLabel === "ideal"
        ? `உங்கள் பேச்சு வேகம் நிமிடத்திற்கு ${averageWpm} சொற்கள் — இது 120 முதல் 150 என்ற சிறந்த அளவில் உள்ளது.`
        : paceLabel === "too_fast"
          ? `உங்கள் பேச்சு வேகம் நிமிடத்திற்கு ${averageWpm} சொற்கள் — இது 120 முதல் 150 என்ற சிறந்த அளவை விட சற்று வேகமாக உள்ளது.`
          : `உங்கள் பேச்சு வேகம் நிமிடத்திற்கு ${averageWpm} சொற்கள் — இது 120 முதல் 150 என்ற அளவை விட சற்று மெதுவாக உள்ளது.`,
  }[language];

  const localSpokenSummary = {
    en: `You completed ${turns.length} questions. We detected ${fillerCount} filler ${
      fillerCount === 1 ? "word" : "words"
    }${topFillers.length ? ` such as ${topFillers.slice(0, 2).join(" and ")}` : ""}. ${pacePhrase} For structure, you scored ${heuristic.structureScore} out of 10. One tip: ${heuristic.concreteTip}`,
    hi: `आपने ${turns.length} प्रश्नों के उत्तर दिए। कुल ${fillerCount} फिलर शब्द मिले${
      topFillers.length ? ` जैसे ${topFillers.slice(0, 2).join(" और ")}` : ""
    }। ${pacePhrase} उत्तर की संरचना में आपका स्कोर 10 में से ${heuristic.structureScore} है। एक सुझाव: ${heuristic.concreteTip}`,
    ta: `நீங்கள் ${turns.length} கேள்விகளுக்குப் பதிலளித்தீர்கள். ${fillerCount} இடைச்சொற்கள் கண்டறியப்பட்டன${
      topFillers.length ? ` (${topFillers.slice(0, 2).join(", ")})` : ""
    }. ${pacePhrase} கட்டமைப்பு மதிப்பெண் 10-க்கு ${heuristic.structureScore}. ஒரு முக்கிய ஆலோசனை: ${heuristic.concreteTip}`,
  }[language];

  const fallbackTurnCoaching = buildFallbackTurnCoaching(turns, language);
  const detectedUpgrades = fallbackTurnCoaching
    .flatMap((tc) => tc.grammarFixes)
    .map((fix) => {
      const parts = fix.split("→").map((p) => p.trim());
      return parts.length === 2
        ? { insteadOf: parts[0], trySaying: parts[1] }
        : null;
    })
    .filter((item): item is { insteadOf: string; trySaying: string } => Boolean(item))
    .slice(0, 2);

  const fallbackDeliveryCoach = buildFallbackDeliveryCoach({
    language,
    averageWpm,
    paceLabel,
    fillerCount,
    breakdown,
    detectedUpgrades,
  });

  const fallbackGrammarScore = Math.max(
    4,
    Math.min(
      9,
      Math.round(
        (heuristic.clarityScore + (fillerCount <= 2 ? 8 : fillerCount <= 5 ? 6 : 5)) / 2
      )
    )
  );

  const apiKey = apiKeyOverride?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || turns.length === 0) {
    return {
      sessionId,
      exam,
      language,
      engineUsed: "local_fallback",
      totalQuestions: turns.length,
      totalWords,
      totalDurationSeconds,
      averageWpm,
      paceLabel,
      fillerCount,
      fillerBreakdown: breakdown,
      structureScore: heuristic.structureScore,
      clarityScore: heuristic.clarityScore,
      grammarScore: fallbackGrammarScore,
      overallScore: heuristic.overallScore,
      spokenSummary: localSpokenSummary,
      structureNotes: heuristic.structureNotes,
      clarityNotes: heuristic.clarityNotes,
      concreteTip: heuristic.concreteTip,
      strengths: heuristic.strengths,
      deliveryCoach: fallbackDeliveryCoach,
      turnCoaching: fallbackTurnCoaching,
      createdAt: Date.now(),
    };
  }

  const examName = customExamLabel?.trim() || LOCALES.en.examNames[exam];
  const systemInstruction = [
    `You are an encouraging yet rigorous ${examName} interview coach evaluating a candidate's mock session.`,
    languageInstruction(language),
    "Never invent statistics or claim official board standards.",
    "Keep spokenSummary under 75 words so it takes ~25-30 seconds to read aloud cleanly.",
    "Make every phrasing suggestion sound natural when spoken aloud to a real Indian interview board.",
    "Return valid JSON only.",
  ].join(" ");

  const sessionDump = turns
    .map(
      (t) =>
        `Q${t.questionNumber}: ${t.questionText}\nAnswer (${t.durationSeconds}s, ${t.wordCount} words, fillers: ${t.fillerMatches.length}): ${t.answerText}`
    )
    .join("\n\n");

  const prompt = `Measured metrics (do not alter these numbers):
- Questions answered: ${turns.length}
- Total words: ${totalWords}
- Speaking pace: ${averageWpm} WPM (ideal benchmark: 120-150 WPM)
- Filler words detected: ${fillerCount} (${JSON.stringify(breakdown)})

Transcript:
${sessionDump}

Evaluate how the candidate spoke, grammar accuracy, how clear each answer was, and reconstruct EACH answer strictly from what the candidate actually said.
CRITICAL RULE FOR suggestedAnswer:
- Frame suggestedAnswer ONLY by reconstructing the candidate's own spoken facts, degree, city, work history, examples, and reasoning into clean, grammatically correct, natural formal sentences.
- NEVER invent new facts, places, projects, or generic boilerplate they did not mention. Keep their exact core ideas and fix only the grammar, fillers, sentence structure, and formal vocabulary.
Return JSON matching:
{
  "structureScore": number (integer 1-10),
  "clarityScore": number (integer 1-10),
  "grammarScore": number (integer 1-10),
  "structureNotes": string (1-2 sentences),
  "clarityNotes": string (1-2 sentences),
  "concreteTip": string (1 specific actionable sentence based on their actual answers),
  "strengths": string[] (1-2 brief bullet strings),
  "spokenSummary": string (~55-75 words referencing the measured filler count ${fillerCount}, pace ${averageWpm} WPM, clarity quality, and the concreteTip),
  "deliveryCoach": {
    "howToSpeakTone": string (1-2 sentences on vocal tone, composure, and panel etiquette),
    "howToImproveClarity": string (1-2 sentences on structuring answers clearly from sentence 1),
    "pauseAndPaceAdvice": string (1-2 sentences on pauses/speed based on ${averageWpm} WPM and fillers),
    "phrasingUpgrades": [
      { "insteadOf": string (phrase or habit from their transcript), "trySaying": string (clearer formal phrasing) }
    ] (2 items max)
  },
  "turnCoaching": [
    {
      "questionNumber": number,
      "clarityRating": "clear" | "needs_focus" | "too_brief",
      "whatWorkedOrMissed": string (1 crisp sentence on clarity/completeness),
      "grammarFixes": string[] (1-3 specific grammar, tense, preposition, or phrasing fixes quoting their answer, e.g. "'I am having big problem' -> 'My district faces a key challenge'"),
      "suggestedAnswer": string (2-3 grammatically correct, natural, formal sentences reconstructed strictly from the exact points the candidate stated in THIS turn),
      "ifAskedLikeThisTip": string (1 reusable answering rule starting with "If someone asks like this...")
    }
  ]
}`;

  try {
    const parsed = await callGeminiJson<{
      structureScore: number;
      clarityScore: number;
      grammarScore?: number;
      structureNotes: string;
      clarityNotes: string;
      concreteTip: string;
      strengths: string[];
      spokenSummary: string;
      deliveryCoach?: Partial<DeliveryCoaching>;
      turnCoaching?: Array<Partial<TurnCoaching>>;
    }>(prompt, systemInstruction, apiKey);

    const clampScore = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(1, Math.min(10, Math.round(n))) : fallback;
    };

    const structureScore = clampScore(
      parsed.structureScore,
      heuristic.structureScore
    );
    const clarityScore = clampScore(
      parsed.clarityScore,
      heuristic.clarityScore
    );
    const grammarScore = clampScore(parsed.grammarScore, fallbackGrammarScore);
    const overallScore = Math.round((structureScore + clarityScore) / 2);

    const parsedUpgrades = Array.isArray(parsed.deliveryCoach?.phrasingUpgrades)
      ? parsed.deliveryCoach.phrasingUpgrades
          .filter(
            (u): u is { insteadOf: string; trySaying: string } =>
              Boolean(u && typeof u.insteadOf === "string" && typeof u.trySaying === "string")
          )
          .slice(0, 3)
      : [];

    const deliveryCoach: DeliveryCoaching = {
      howToSpeakTone:
        parsed.deliveryCoach?.howToSpeakTone?.trim() ||
        fallbackDeliveryCoach.howToSpeakTone,
      howToImproveClarity:
        parsed.deliveryCoach?.howToImproveClarity?.trim() ||
        fallbackDeliveryCoach.howToImproveClarity,
      pauseAndPaceAdvice:
        parsed.deliveryCoach?.pauseAndPaceAdvice?.trim() ||
        fallbackDeliveryCoach.pauseAndPaceAdvice,
      phrasingUpgrades:
        parsedUpgrades.length > 0
          ? parsedUpgrades
          : fallbackDeliveryCoach.phrasingUpgrades,
    };

    const parsedTurnsMap = new Map<number, Partial<TurnCoaching>>();
    if (Array.isArray(parsed.turnCoaching)) {
      for (const item of parsed.turnCoaching) {
        if (item && typeof item.questionNumber === "number") {
          parsedTurnsMap.set(item.questionNumber, item);
        }
      }
    }

    const turnCoaching: TurnCoaching[] = fallbackTurnCoaching.map((fb) => {
      const match = parsedTurnsMap.get(fb.questionNumber);
      if (!match) return fb;
      const validRating =
        match.clarityRating === "clear" ||
        match.clarityRating === "needs_focus" ||
        match.clarityRating === "too_brief"
          ? match.clarityRating
          : fb.clarityRating;
      const parsedFixes = Array.isArray(match.grammarFixes)
        ? match.grammarFixes.filter((f): f is string => typeof f === "string" && Boolean(f.trim())).slice(0, 3)
        : [];
      return {
        questionNumber: fb.questionNumber,
        clarityRating: validRating,
        whatWorkedOrMissed:
          match.whatWorkedOrMissed?.trim() || fb.whatWorkedOrMissed,
        grammarFixes: parsedFixes.length > 0 ? parsedFixes : fb.grammarFixes,
        suggestedAnswer: match.suggestedAnswer?.trim() || fb.suggestedAnswer,
        ifAskedLikeThisTip:
          match.ifAskedLikeThisTip?.trim() || fb.ifAskedLikeThisTip,
      };
    });

    return {
      sessionId,
      exam,
      language,
      engineUsed: "gemini",
      totalQuestions: turns.length,
      totalWords,
      totalDurationSeconds,
      averageWpm,
      paceLabel,
      fillerCount,
      fillerBreakdown: breakdown,
      structureScore,
      clarityScore,
      grammarScore,
      overallScore,
      spokenSummary: parsed.spokenSummary?.trim() || localSpokenSummary,
      structureNotes: parsed.structureNotes?.trim() || heuristic.structureNotes,
      clarityNotes: parsed.clarityNotes?.trim() || heuristic.clarityNotes,
      concreteTip: parsed.concreteTip?.trim() || heuristic.concreteTip,
      strengths:
        Array.isArray(parsed.strengths) && parsed.strengths.length > 0
          ? parsed.strengths.slice(0, 3)
          : heuristic.strengths,
      deliveryCoach,
      turnCoaching,
      createdAt: Date.now(),
    };
  } catch {
    return {
      sessionId,
      exam,
      language,
      engineUsed: "local_fallback",
      totalQuestions: turns.length,
      totalWords,
      totalDurationSeconds,
      averageWpm,
      paceLabel,
      fillerCount,
      fillerBreakdown: breakdown,
      structureScore: heuristic.structureScore,
      clarityScore: heuristic.clarityScore,
      grammarScore: fallbackGrammarScore,
      overallScore: heuristic.overallScore,
      spokenSummary: localSpokenSummary,
      structureNotes: heuristic.structureNotes,
      clarityNotes: heuristic.clarityNotes,
      concreteTip: heuristic.concreteTip,
      strengths: heuristic.strengths,
      deliveryCoach: fallbackDeliveryCoach,
      turnCoaching: fallbackTurnCoaching,
      createdAt: Date.now(),
    };
  }
}
