import { NextResponse } from "next/server";
import { LOCALES } from "@/data/locale";
import type { ExamType, LanguageCode } from "@/types/interview";

const WISPR_REST_ENDPOINT = "https://platform-api.wisprflow.ai/api/v1/dash/api";

const DOMAIN_DICTIONARY = [
  "UPSC",
  "TNPSC",
  "MPPSC",
  "UPPSC",
  "BPSC",
  "IBPS",
  "SBI PO",
  "IAS",
  "IPS",
  "IFS",
  "DAF",
  "Panchayat",
  "Gram Sabha",
  "Taluk",
  "Tehsil",
  "Collectorate",
  "MGNREGA",
  "UPI",
  "Aadhaar",
  "NITI Aayog",
  "RBI",
  "SEBI",
  "NABARD",
  "MSME",
];

async function transcribeWithGemini(params: {
  audioBase64: string;
  mimeType: string;
  language: LanguageCode;
  currentQuestion?: string;
  apiKey: string;
}): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const langHint =
    params.language === "hi"
      ? "Hindi (Devanagari script, or English acronyms like UPSC/RBI/AI as spoken)"
      : params.language === "ta"
        ? "Tamil (Tamil script, or English acronyms like UPSC/RBI/AI as spoken)"
        : "Indian English (with natural Indian proper nouns, districts, schemes, and acronyms)";

  const questionContext = params.currentQuestion?.trim()
    ? `Interview question asked: "${params.currentQuestion.trim().slice(0, 220)}"`
    : "";

  const prompt = [
    "Transcribe the candidate's spoken audio verbatim cleanly without adding words or commentary.",
    `Expected language: ${langHint}.`,
    `Common domain terms: ${DOMAIN_DICTIONARY.join(", ")}.`,
    questionContext,
    'If the audio has no intelligible speech or only silence/noise, return {"text": ""}.',
    'Respond with JSON only: {"text": string}',
  ]
    .filter(Boolean)
    .join("\n");

  const generationConfig: Record<string, unknown> = {
    temperature: 0.1,
    responseMimeType: "application/json",
  };
  if (/gemini-(2\.5|3)/i.test(model)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: params.mimeType || "audio/webm",
                data: params.audioBase64,
              },
            },
          ],
        },
      ],
      generationConfig,
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const details = await res.text().catch(() => "");
    throw new Error(`Gemini STT returned ${res.status}: ${details.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return "";
  try {
    const parsed = JSON.parse(rawText) as { text?: string };
    return (parsed.text ?? "").trim();
  } catch {
    return rawText.trim();
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      audioBase64?: string;
      mimeType?: string;
      language?: LanguageCode;
      exam?: ExamType;
      currentQuestion?: string;
    };

    const wisprKey =
      request.headers.get("x-wispr-key")?.trim() ||
      process.env.WISPR_API_KEY?.trim();
    const geminiKey =
      request.headers.get("x-gemini-key")?.trim() ||
      process.env.GEMINI_API_KEY?.trim();

    if (!wisprKey && !geminiKey) {
      return NextResponse.json(
        {
          error: "STT_NOT_CONFIGURED",
          message:
            "Neither Wispr Flow nor Gemini API key is configured for server speech transcription.",
        },
        { status: 400 }
      );
    }

    if (!body.audioBase64 || typeof body.audioBase64 !== "string") {
      return NextResponse.json(
        { error: "INVALID_AUDIO", message: "Missing base64 audio payload." },
        { status: 400 }
      );
    }

    const lang: LanguageCode =
      body.language && body.language in LOCALES ? body.language : "en";
    const isoCode = LOCALES[lang].wisprIso;
    const mimeType = body.mimeType?.trim() || "audio/wav";

    if (wisprKey && mimeType === "audio/wav") {
      const wisprRes = await fetch(WISPR_REST_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${wisprKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio: body.audioBase64,
          language: [isoCode],
          context: {
            app: {
              name: "VoicePrep",
              type: "ai",
            },
            dictionary_context: DOMAIN_DICTIONARY,
            textbox_contents: {
              before_text: body.currentQuestion?.slice(0, 240) ?? "",
              selected_text: "",
              after_text: "",
            },
          },
        }),
        signal: AbortSignal.timeout(25000),
      });

      if (wisprRes.ok) {
        const data = (await wisprRes.json()) as { id?: string; text?: string };
        return NextResponse.json({
          id: data.id ?? null,
          text: (data.text ?? "").trim(),
          provider: "wispr_flow",
        });
      }

      if (!geminiKey) {
        const details = await wisprRes.text().catch(() => "");
        return NextResponse.json(
          {
            error: "WISPR_UPSTREAM_ERROR",
            message: `Wispr Flow STT returned ${wisprRes.status}. ${details.slice(0, 160)}`,
          },
          { status: wisprRes.status }
        );
      }
    }

    if (geminiKey) {
      const text = await transcribeWithGemini({
        audioBase64: body.audioBase64,
        mimeType,
        language: lang,
        currentQuestion: body.currentQuestion,
        apiKey: geminiKey,
      });
      return NextResponse.json({
        id: null,
        text,
        provider: "gemini_audio",
      });
    }

    return NextResponse.json(
      {
        error: "STT_UNAVAILABLE",
        message: "Unable to transcribe audio with configured providers.",
      },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "STT_FAILED",
        message:
          err instanceof Error ? err.message : "Failed to transcribe audio.",
      },
      { status: 500 }
    );
  }
}
