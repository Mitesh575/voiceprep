import type { ExamType, LanguageCode } from "@/types/interview";

export type VoiceCommandIntent =
  | { type: "start_interview"; exam?: ExamType; language?: LanguageCode }
  | { type: "select_exam"; exam: ExamType; language?: LanguageCode }
  | { type: "switch_language"; language: LanguageCode }
  | { type: "repeat_question" }
  | { type: "rephrase_question" }
  | { type: "end_interview" }
  | { type: "replay_answers" }
  | { type: "practice_again" }
  | { type: "affirmative" }
  | { type: "negative" }
  | { type: "answer" };

function detectLanguageInUtterance(text: string): LanguageCode | undefined {
  const lower = text.toLowerCase();
  if (/\b(hindi|हिन्दी|हिंदी)\b/.test(lower)) return "hi";
  if (/\b(tamil|தமிழ்)\b/.test(lower)) return "ta";
  if (/\b(english|अंग्रेजी|ஆங்கிலம்)\b/.test(lower)) return "en";
  return undefined;
}

export function detectExamInUtterance(text: string): ExamType | undefined {
  const lower = text.toLowerCase();
  if (
    /\b(upsc|ias|ips|ifs|civil\s*services?|civils)\b/.test(lower) ||
    /यूपीएससी|सिविल/.test(lower) ||
    /யுபிஎஸ்சி|குடிமை/.test(lower)
  ) {
    return "upsc";
  }
  if (
    /\b(state\s*psc|psc|tnpsc|mppsc|uppsc|bpsc|kpsc|ras|group\s*1|group\s*one)\b/.test(
      lower
    ) ||
    /पीएससी|राज्य/.test(lower) ||
    /டிஎன்பிஎஸ்சி|மாநில/.test(lower)
  ) {
    return "state_psc";
  }
  if (
    /\b(bank\s*po|bank|banking|ibps|sbi\s*po|po\s*exam)\b/.test(lower) ||
    /बैंक/.test(lower) ||
    /வங்கி/.test(lower)
  ) {
    return "bank_po";
  }
  return undefined;
}

export function parseVoiceCommand(
  transcript: string,
  context: {
    phase: "idle" | "setup_exam" | "active" | "summarizing" | "completed";
    awaitingRephraseConfirm?: boolean;
  }
): VoiceCommandIntent {
  const cleaned = transcript.trim().toLowerCase();
  if (!cleaned) return { type: "answer" };

  const language = detectLanguageInUtterance(cleaned);
  const exam = detectExamInUtterance(cleaned);

  // Explicit control commands valid across states
  if (
    /^(repeat|repeat question|say again|pardon|dobara|dobara boliye|phir se|meendum|மீண்டும்|दोबारा)\b/.test(
      cleaned
    ) ||
    cleaned.includes("repeat the question") ||
    cleaned.includes("repeat question")
  ) {
    return { type: "repeat_question" };
  }

  if (
    /^(rephrase|simplify|explain again|saral|सरल|எளிமையாக)\b/.test(cleaned) ||
    cleaned.includes("rephrase the question") ||
    cleaned.includes("say it simpler")
  ) {
    return { type: "rephrase_question" };
  }

  if (
    /^(end interview|stop interview|finish interview|quit interview|end session|stop session|interview band|समाप्त|நிறுத்து)\b/.test(
      cleaned
    )
  ) {
    return { type: "end_interview" };
  }

  if (
    context.phase === "completed" &&
    (cleaned.includes("replay") ||
      cleaned.includes("play back") ||
      cleaned.includes("my answers") ||
      cleaned.includes("मेरा उत्तर") ||
      cleaned.includes("என் பதில்"))
  ) {
    return { type: "replay_answers" };
  }

  if (
    context.phase === "completed" &&
    (cleaned.includes("practice again") ||
      cleaned.includes("new interview") ||
      cleaned.includes("start again") ||
      cleaned.includes("start interview"))
  ) {
    return { type: "practice_again" };
  }

  if (context.phase === "idle") {
    const looksLikeStart =
      cleaned.includes("start") ||
      cleaned.includes("begin") ||
      cleaned.includes("shuru") ||
      cleaned.includes("aaramb") ||
      cleaned.includes("thodang") ||
      cleaned.includes("शुरू") ||
      cleaned.includes("தொடங்கு") ||
      Boolean(exam);

    if (looksLikeStart) {
      return { type: "start_interview", exam, language };
    }
    if (language && cleaned.split(/\s+/).length <= 4) {
      return { type: "switch_language", language };
    }
  }

  if (context.phase === "setup_exam") {
    if (exam) {
      return { type: "select_exam", exam, language };
    }
    if (language && cleaned.split(/\s+/).length <= 3) {
      return { type: "switch_language", language };
    }
  }

  if (context.awaitingRephraseConfirm && cleaned.split(/\s+/).length <= 5) {
    if (
      /\b(yes|yeah|please|ok|okay|rephrase|haan|ji|aamaam|ஆம்|हाँ)\b/.test(
        cleaned
      )
    ) {
      return { type: "affirmative" };
    }
    if (/\b(no|nah|nope|nahi|illai|नहीं|இல்லை)\b/.test(cleaned)) {
      return { type: "negative" };
    }
  }

  return { type: "answer" };
}
