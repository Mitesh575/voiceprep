import { NextResponse } from "next/server";
import { LOCALES } from "@/data/locale";
import type { LanguageCode } from "@/types/interview";

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
const GEMINI_TTS_MODEL = "gemini-2.5-flash-preview-tts";

function buildWavHeader(pcmByteLength: number, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcmByteLength, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // Linear PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // Byte rate (16-bit mono)
  header.writeUInt16LE(2, 32); // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcmByteLength, 40);
  return header;
}

async function synthesizeWithSarvam(params: {
  text: string;
  language: LanguageCode;
  speaker?: string;
  apiKey: string;
}): Promise<Buffer | null> {
  const bcp47 = LOCALES[params.language]?.bcp47 ?? "en-IN";
  const speaker = params.speaker?.trim().toLowerCase() || "shubh";

  const res = await fetch(SARVAM_TTS_URL, {
    method: "POST",
    headers: {
      "api-subscription-key": params.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: params.text.slice(0, 1400),
      target_language_code: bcp47,
      model: "bulbul:v3",
      speaker,
      pace: 0.98,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as { audios?: string[] };
  const base64Audio = data.audios?.[0];
  if (!base64Audio) {
    return null;
  }

  return Buffer.from(base64Audio, "base64");
}

async function synthesizeWithGemini(params: {
  text: string;
  voiceName?: string;
  apiKey: string;
}): Promise<Buffer | null> {
  const voiceName = params.voiceName?.trim() || "Charon";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent?key=${encodeURIComponent(
    params.apiKey
  )}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: params.text.slice(0, 900) }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName,
            },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(14000),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };

  const inlineData = data.candidates?.[0]?.content?.parts?.find(
    (p) => p.inlineData?.data
  )?.inlineData;

  if (!inlineData?.data) {
    return null;
  }

  const rateMatch = inlineData.mimeType?.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const pcmBuffer = Buffer.from(inlineData.data, "base64");
  const wavHeader = buildWavHeader(pcmBuffer.length, sampleRate);
  return Buffer.concat([wavHeader, pcmBuffer]);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: string;
      language?: LanguageCode;
      voiceName?: string;
      sarvamSpeaker?: string;
    };

    const text = body.text?.trim();
    if (!text) {
      return NextResponse.json(
        { error: "INVALID_TEXT", message: "Text is required." },
        { status: 400 }
      );
    }

    const language: LanguageCode =
      body.language === "en" || body.language === "hi" || body.language === "ta"
        ? body.language
        : "en";

    const sarvamKey =
      request.headers.get("x-sarvam-key")?.trim() ||
      process.env.SARVAM_API_KEY?.trim();

    if (sarvamKey) {
      const sarvamWav = await synthesizeWithSarvam({
        text,
        language,
        speaker: body.sarvamSpeaker,
        apiKey: sarvamKey,
      }).catch(() => null);

      if (sarvamWav) {
        return new NextResponse(new Uint8Array(sarvamWav), {
          status: 200,
          headers: {
            "Content-Type": "audio/wav",
            "X-TTS-Provider": "sarvam-bulbul-v3",
            "Cache-Control": "no-store",
          },
        });
      }
    }

    const geminiKey =
      request.headers.get("x-gemini-key")?.trim() ||
      process.env.GEMINI_API_KEY?.trim();

    if (geminiKey) {
      const geminiWav = await synthesizeWithGemini({
        text,
        voiceName: body.voiceName,
        apiKey: geminiKey,
      }).catch(() => null);

      if (geminiWav) {
        return new NextResponse(new Uint8Array(geminiWav), {
          status: 200,
          headers: {
            "Content-Type": "audio/wav",
            "X-TTS-Provider": "gemini-flash-tts",
            "Cache-Control": "no-store",
          },
        });
      }
    }

    return NextResponse.json(
      {
        error: "TTS_UNAVAILABLE",
        message: "Neither Sarvam AI nor Gemini TTS key succeeded.",
      },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "TTS_FAILED",
        message: err instanceof Error ? err.message : "TTS generation failed.",
      },
      { status: 500 }
    );
  }
}
