export type LanguageCode = "en" | "hi" | "ta";

export type ExamType = "upsc" | "state_psc" | "bank_po";

export type TopicCategory =
  | "background"
  | "district_state"
  | "current_affairs"
  | "situational_ethics"
  | "hobbies_motivation";

export type InterviewPhase =
  | "idle"
  | "setup_exam"
  | "active"
  | "summarizing"
  | "completed";

export type MicState =
  | "idle"
  | "panel_speaking"
  | "listening"
  | "processing";

export type SttProviderMode = "web_speech" | "wispr_flow";

export type EngineMode = "gemini" | "local_fallback";

export interface UncertainWord {
  word: string;
  confidence: number;
  index: number;
}

export interface InterviewTurn {
  id: string;
  questionNumber: number;
  isFollowUp: boolean;
  topic: TopicCategory;
  questionText: string;
  answerText: string;
  durationSeconds: number;
  wordCount: number;
  wpm: number;
  fillerMatches: string[];
  uncertainWords: UncertainWord[];
  audioUrl?: string;
  sttUsed?: SttProviderMode;
  timestamp: number;
}

export interface TurnCoaching {
  questionNumber: number;
  clarityRating: "clear" | "needs_focus" | "too_brief";
  whatWorkedOrMissed: string;
  grammarFixes: string[];
  suggestedAnswer: string;
  ifAskedLikeThisTip: string;
}

export interface DeliveryCoaching {
  howToSpeakTone: string;
  howToImproveClarity: string;
  pauseAndPaceAdvice: string;
  phrasingUpgrades: Array<{
    insteadOf: string;
    trySaying: string;
  }>;
}

export interface FeedbackReport {
  sessionId: string;
  exam: ExamType;
  language: LanguageCode;
  engineUsed: EngineMode;
  totalQuestions: number;
  totalWords: number;
  totalDurationSeconds: number;
  averageWpm: number;
  paceLabel: "too_slow" | "ideal" | "too_fast";
  fillerCount: number;
  fillerBreakdown: Record<string, number>;
  structureScore: number; // 1-10
  clarityScore: number; // 1-10
  grammarScore: number; // 1-10
  overallScore: number; // 1-10
  spokenSummary: string;
  structureNotes: string;
  clarityNotes: string;
  concreteTip: string;
  strengths: string[];
  deliveryCoach: DeliveryCoaching;
  turnCoaching: TurnCoaching[];
  createdAt: number;
}

export interface SessionRecord {
  id: string;
  createdAt: number;
  exam: ExamType;
  language: LanguageCode;
  questionCount: number;
  averageWpm: number;
  fillerCount: number;
  structureScore: number;
  clarityScore: number;
  overallScore: number;
  concreteTip: string;
}

export interface CapabilitiesStatus {
  geminiConfigured: boolean;
  wisprConfigured: boolean;
  sarvamConfigured: boolean;
}
