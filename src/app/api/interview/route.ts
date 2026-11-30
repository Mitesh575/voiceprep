import { NextResponse } from "next/server";
import { getNextInterviewTurn } from "@/lib/llm-engine";
import type {
  ExamType,
  InterviewTurn,
  LanguageCode,
  TopicCategory,
} from "@/types/interview";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      exam?: ExamType;
      language?: LanguageCode;
      history?: Pick<
        InterviewTurn,
        "questionNumber" | "isFollowUp" | "topic" | "questionText" | "answerText"
      >[];
      targetQuestions?: number;
      action?: "first" | "next" | "rephrase";
      currentQuestion?: string;
      currentTopic?: TopicCategory;
      candidateProfile?: string;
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
    const targetQuestions = Math.max(
      2,
      Math.min(8, Number(body.targetQuestions) || 6)
    );
    const apiKeyOverride = request.headers.get("x-gemini-key")?.trim() || undefined;

    const result = await getNextInterviewTurn({
      exam,
      language,
      history: Array.isArray(body.history) ? body.history : [],
      targetQuestions,
      action: body.action ?? "next",
      currentQuestion: body.currentQuestion,
      currentTopic: body.currentTopic,
      candidateProfile: body.candidateProfile,
      customExamLabel: body.customExamLabel,
      apiKeyOverride,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: "INTERVIEW_ENGINE_ERROR",
        message:
          err instanceof Error ? err.message : "Unable to generate next turn.",
      },
      { status: 500 }
    );
  }
}
