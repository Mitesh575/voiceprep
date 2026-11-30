import { NextResponse } from "next/server";
import { buildSessionFeedback } from "@/lib/llm-engine";
import type { ExamType, InterviewTurn, LanguageCode } from "@/types/interview";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      sessionId?: string;
      exam?: ExamType;
      language?: LanguageCode;
      turns?: InterviewTurn[];
      customExamLabel?: string;
    };

    const exam: ExamType =
      body.exam === "upsc" || body.exam === "state_psc" || body.exam === "bank_po"
        ? body.exam
        : "upsc";
    const language: LanguageCode =
      body.language === "en" || body.language === "hi" || body.language === "ta"
        ? body.language
        : "en";
    const turns = Array.isArray(body.turns) ? body.turns : [];

    if (turns.length === 0) {
      return NextResponse.json(
        { error: "NO_TURNS", message: "At least one answered question is needed." },
        { status: 400 }
      );
    }

    const apiKeyOverride = request.headers.get("x-gemini-key")?.trim() || undefined;

    const report = await buildSessionFeedback({
      sessionId: body.sessionId || `sess-${Date.now()}`,
      exam,
      language,
      turns,
      customExamLabel: body.customExamLabel,
      apiKeyOverride,
    });

    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      {
        error: "FEEDBACK_ERROR",
        message:
          err instanceof Error ? err.message : "Unable to generate feedback.",
      },
      { status: 500 }
    );
  }
}
