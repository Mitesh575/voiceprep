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

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      audioBase64?: string;
      language?: LanguageCode;
      exam?: ExamType;
      currentQuestion?: string;
    };

    const apiKey =
      request.headers.get("x-wispr-key")?.trim() ||
      process.env.WISPR_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "WISPR_NOT_CONFIGURED",
          message:
            "Wispr Flow API key is not configured. Use browser Web Speech API or add WISPR_API_KEY.",
        },
        { status: 400 }
      );
    }

    if (!body.audioBase64 || typeof body.audioBase64 !== "string") {
      return NextResponse.json(
        { error: "INVALID_AUDIO", message: "Missing base64 WAV audio payload." },
        { status: 400 }
      );
    }

    const lang: LanguageCode =
      body.language && body.language in LOCALES ? body.language : "en";
    const isoCode = LOCALES[lang].wisprIso;

    const wisprRes = await fetch(WISPR_REST_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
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

    if (!wisprRes.ok) {
      const details = await wisprRes.text().catch(() => "");
      return NextResponse.json(
        {
          error: "WISPR_UPSTREAM_ERROR",
          message: `Wispr Flow STT returned ${wisprRes.status}. ${details.slice(0, 160)}`,
        },
        { status: wisprRes.status }
      );
    }

    const data = (await wisprRes.json()) as { id?: string; text?: string };
    return NextResponse.json({
      id: data.id ?? null,
      text: (data.text ?? "").trim(),
      provider: "wispr_flow",
    });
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
