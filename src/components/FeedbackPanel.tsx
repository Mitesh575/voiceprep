"use client";

import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Lightbulb,
  MessageSquareQuote,
  MessageSquareWarning,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { LOCALES } from "@/data/locale";
import type {
  FeedbackReport,
  InterviewTurn,
  TopicCategory,
} from "@/types/interview";

interface FeedbackPanelProps {
  report: FeedbackReport;
  turns: InterviewTurn[];
  isSpeakingSummary: boolean;
  isReplayingAll: boolean;
  activeAudioTurnId: string | null;
  onSpeakSummary: () => void;
  onSpeakSuggestion: (text: string, topic: TopicCategory) => void;
  onStopSpeaking: () => void;
  onToggleAudioTurn: (turn: InterviewTurn) => void;
  onReplayAnswers: () => void;
  onPracticeAgain: () => void;
  onBackHome?: () => void;
}

export function FeedbackPanel({
  report,
  turns,
  isSpeakingSummary,
  isReplayingAll,
  activeAudioTurnId,
  onSpeakSummary,
  onSpeakSuggestion,
  onStopSpeaking,
  onToggleAudioTurn,
  onReplayAnswers,
  onPracticeAgain,
  onBackHome,
}: FeedbackPanelProps) {
  const locale = LOCALES[report.language];
  const hasAnyAudio = turns.some((t) => Boolean(t.audioUrl));
  const fillerEntries = Object.entries(report.fillerBreakdown).sort(
    (a, b) => b[1] - a[1]
  );

  const clampedWpm = Math.max(60, Math.min(200, report.averageWpm || 60));
  const markerPercent = ((clampedWpm - 60) / (200 - 60)) * 100;
  const grammarScore = report.grammarScore ?? report.clarityScore;

  return (
    <div className="flex flex-col gap-5 pb-6">
      {/* Summary Header Banner */}
      <div className="rounded-3xl liquid-glass-dark text-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                {locale.examNames[report.exam]}
              </span>
              <span className="rounded-full bg-stone-800 px-2.5 py-0.5 text-[11px] text-stone-300">
                {report.engineUsed === "gemini"
                  ? "Gemini AI Coach"
                  : "Local Practice Engine"}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Detailed Interview Report
            </h1>
            <p className="text-xs text-stone-300 mt-0.5">
              {report.totalQuestions} questions · {report.totalWords} words ·{" "}
              {report.totalDurationSeconds}s spoken
            </p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl bg-amber-500 text-stone-950 px-4 py-2.5 shrink-0 shadow-sm">
            <span className="text-2xl font-extrabold leading-none">
              {report.overallScore}
              <span className="text-xs font-semibold">/10</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider mt-0.5">
              Overall
            </span>
          </div>
        </div>

        <div className="mt-4 rounded-2xl bg-stone-800/75 p-4 border border-stone-700/80">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              Spoken Coaching Summary
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={isSpeakingSummary ? onStopSpeaking : onSpeakSummary}
                className="inline-flex items-center gap-1 rounded-full bg-stone-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-stone-600"
              >
                {isSpeakingSummary ? (
                  <>
                    <Square className="h-3 w-3 fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" /> Speak Feedback
                  </>
                )}
              </button>
              {hasAnyAudio && (
                <button
                  type="button"
                  onClick={onReplayAnswers}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-semibold text-stone-950 hover:bg-amber-400"
                >
                  {isReplayingAll ? (
                    <>
                      <Square className="h-3 w-3 fill-current" /> Stop Replay
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" /> Replay My Answers
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          <p className="text-sm text-stone-100 leading-relaxed">
            {report.spokenSummary}
          </p>
        </div>
      </div>

      {/* 4-Card Quantitative & Language Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl liquid-glass p-4">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wider">
            <MessageSquareWarning className="h-4 w-4 text-amber-600" />
            Filler Words
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-stone-900">
              {report.fillerCount}
            </span>
            <span className="text-xs text-stone-500">detected</span>
          </div>
          {fillerEntries.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {fillerEntries.slice(0, 4).map(([word, count]) => (
                <span
                  key={word}
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                >
                  {word} ×{count}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-emerald-700 font-medium">
              Clean delivery — zero fillers flagged.
            </p>
          )}
        </div>

        <div className="rounded-2xl liquid-glass p-4">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wider">
            <Activity className="h-4 w-4 text-indigo-600" />
            Speaking Pace
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-stone-900">
              {report.averageWpm}
            </span>
            <span className="text-xs text-stone-500">WPM</span>
            <span
              className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                report.paceLabel === "ideal"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {report.paceLabel === "ideal"
                ? "Ideal"
                : report.paceLabel === "too_fast"
                  ? "Fast"
                  : "Measured"}
            </span>
          </div>
          <div className="mt-3">
            <div className="relative h-2 rounded-full bg-stone-200/80 overflow-hidden">
              <div
                className="absolute top-0 bottom-0 bg-emerald-300/80"
                style={{ left: "42.8%", width: "21.5%" }}
              />
              <div
                className="absolute top-0 bottom-0 w-1.5 rounded-full bg-stone-900"
                style={{ left: `calc(${markerPercent}% - 3px)` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-stone-500 font-mono">
              <span>60</span>
              <span className="text-emerald-700 font-semibold">120–150</span>
              <span>200</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl liquid-glass p-4">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wider">
            <Award className="h-4 w-4 text-emerald-700" />
            Answer Structure
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold text-stone-900">
              {report.structureScore}
            </span>
            <span className="text-xs text-stone-500">/ 10</span>
          </div>
          <p className="mt-2 text-xs text-stone-600 leading-snug">
            {report.structureNotes}
          </p>
        </div>

        <div className="rounded-2xl liquid-glass p-4">
          <div className="flex items-center gap-2 text-stone-500 text-xs font-semibold uppercase tracking-wider">
            <CheckCircle2 className="h-4 w-4 text-teal-700" />
            Clarity &amp; Grammar
          </div>
          <div className="mt-2 flex items-center gap-3">
            <div>
              <span className="text-xl font-extrabold text-stone-900">
                {report.clarityScore}/10
              </span>
              <p className="text-[10px] text-stone-500">Clarity</p>
            </div>
            <div className="h-6 w-px bg-stone-300/80" />
            <div>
              <span className="text-xl font-extrabold text-stone-900">
                {grammarScore}/10
              </span>
              <p className="text-[10px] text-stone-500">Grammar</p>
            </div>
          </div>
          <p className="mt-2 text-xs text-stone-600 leading-snug">
            {report.clarityNotes}
          </p>
        </div>
      </div>

      {/* Concrete Tip + Overall Delivery Coach */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-4 rounded-2xl liquid-glass-amber p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-900 text-xs font-bold uppercase tracking-wider mb-1.5">
              <Lightbulb className="h-4 w-4 text-amber-600" />
              #1 Priority Tip
            </div>
            <p className="text-sm font-medium text-stone-900 leading-relaxed">
              {report.concreteTip}
            </p>
          </div>
          {report.strengths.length > 0 && (
            <div className="mt-3 pt-3 border-t border-amber-300/60">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-1">
                What Worked Well
              </p>
              <ul className="text-xs text-stone-700 space-y-1">
                {report.strengths.map((s, idx) => (
                  <li key={idx}>• {s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {report.deliveryCoach && (
          <div className="lg:col-span-8 rounded-2xl liquid-glass p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-stone-800 text-xs font-bold uppercase tracking-wider">
              <Mic className="h-4 w-4 text-amber-600" />
              How to Talk &amp; Sound More Confident
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl liquid-glass-subtle p-3">
                <p className="text-xs font-bold text-stone-900 mb-1">
                  1. Vocal Tone &amp; Poise
                </p>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {report.deliveryCoach.howToSpeakTone}
                </p>
              </div>
              <div className="rounded-xl liquid-glass-subtle p-3">
                <p className="text-xs font-bold text-stone-900 mb-1">
                  2. Answer Clarity
                </p>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {report.deliveryCoach.howToImproveClarity}
                </p>
              </div>
              <div className="rounded-xl liquid-glass-subtle p-3">
                <p className="text-xs font-bold text-stone-900 mb-1">
                  3. Pauses &amp; Rhythm
                </p>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {report.deliveryCoach.pauseAndPaceAdvice}
                </p>
              </div>
            </div>

            {report.deliveryCoach.phrasingUpgrades.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Formal Phrasing Upgrades
                </p>
                {report.deliveryCoach.phrasingUpgrades.map((up, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl liquid-glass-subtle px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 text-xs"
                  >
                    <span className="text-stone-500 line-through decoration-amber-600/70">
                      {up.insteadOf}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-600 hidden sm:block shrink-0" />
                    <span className="font-semibold text-emerald-900">
                      {up.trySaying}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Per-Question Detailed Comparison: What You Told vs Grammatically Correct Way */}
      {report.turnCoaching && report.turnCoaching.length > 0 && (
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <div className="flex items-center gap-2 text-stone-800 text-xs font-bold uppercase tracking-wider">
              <MessageSquareQuote className="h-4 w-4 text-indigo-600" />
              Question-by-Question: What You Told vs. How to Say It Clearly
            </div>
            <span className="text-[11px] text-stone-500">
              Grammar fixes, natural phrasing &amp; reusable rules
            </span>
          </div>

          <div className="flex flex-col gap-4">
            {report.turnCoaching.map((tc) => {
              const turn = turns.find(
                (t) => t.questionNumber === tc.questionNumber
              );
              const isPlaying = turn && activeAudioTurnId === turn.id;
              const badgeStyle =
                tc.clarityRating === "clear"
                  ? "bg-emerald-100 text-emerald-800"
                  : tc.clarityRating === "too_brief"
                    ? "bg-red-100 text-red-800"
                    : "bg-amber-100 text-amber-900";
              const badgeLabel =
                tc.clarityRating === "clear"
                  ? "Clear"
                  : tc.clarityRating === "too_brief"
                    ? "Too Brief"
                    : "Needs Focus";

              return (
                <div
                  key={tc.questionNumber}
                  className="rounded-2xl liquid-glass p-4 sm:p-5 flex flex-col gap-3"
                >
                  {/* Question Header */}
                  <div className="flex items-start justify-between gap-3 flex-wrap pb-2.5 border-b border-stone-200/80">
                    <div className="flex-1 min-w-[220px]">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-xs font-extrabold text-stone-900">
                          Question {tc.questionNumber}
                          {turn ? ` · ${locale.topicNames[turn.topic]}` : ""}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                        >
                          {badgeLabel}
                        </span>
                        {turn && (
                          <span className="text-[11px] font-mono text-stone-500">
                            {turn.wpm} WPM · {turn.fillerMatches.length}{" "}
                            {turn.fillerMatches.length === 1
                              ? "filler"
                              : "fillers"}
                          </span>
                        )}
                      </div>
                      {turn && (
                        <p className="text-sm font-semibold text-stone-900 leading-snug">
                          {turn.questionText}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onSpeakSuggestion(
                          tc.suggestedAnswer,
                          turn?.topic ?? "background"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-1.5 text-xs font-semibold text-amber-400 hover:bg-stone-800 shrink-0"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Hear Ideal Answer
                    </button>
                  </div>

                  {/* Two-Column Comparison */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Left: What You Told + Grammar Fixes */}
                    <div className="rounded-xl liquid-glass-subtle p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                          What You Told
                        </span>
                        {turn?.audioUrl && (
                          <button
                            type="button"
                            onClick={() => onToggleAudioTurn(turn)}
                            className="inline-flex items-center gap-1 rounded-full bg-stone-900 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-stone-800"
                          >
                            {isPlaying ? (
                              <>
                                <Pause className="h-3 w-3" /> Pause
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3" /> Play Yours
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <p className="text-xs sm:text-[13px] text-stone-800 leading-relaxed">
                        {turn?.answerText || "—"}
                      </p>

                      <p className="text-xs text-stone-600 border-t border-stone-200/70 pt-2">
                        <strong className="text-stone-800">Diagnosis: </strong>
                        {tc.whatWorkedOrMissed}
                      </p>

                      {tc.grammarFixes && tc.grammarFixes.length > 0 && (
                        <div className="rounded-lg bg-amber-50/85 border border-amber-200/80 p-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-1">
                            Grammar &amp; Sentence Fixes
                          </p>
                          <ul className="text-xs text-stone-800 space-y-1">
                            {tc.grammarFixes.map((fix, idx) => (
                              <li key={idx}>• {fix}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Right: Grammatically Correct Answer + Pattern Rule */}
                    <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/90 p-3.5 flex flex-col justify-between gap-2.5">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-1.5">
                          <Sparkles className="h-3.5 w-3.5" />
                          You Could Say Like This (Grammatically Correct)
                        </span>
                        <p className="text-xs sm:text-[13px] text-stone-900 leading-relaxed font-medium">
                          &ldquo;{tc.suggestedAnswer}&rdquo;
                        </p>
                      </div>

                      {tc.ifAskedLikeThisTip && (
                        <div className="rounded-lg bg-white/80 border border-emerald-200/80 p-2.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-800 mb-0.5">
                            <Compass className="h-3 w-3" />
                            If Someone Asks Like This
                          </span>
                          <p className="text-xs text-stone-700 leading-snug">
                            {tc.ifAskedLikeThisTip}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onPracticeAgain}
            className="inline-flex items-center gap-2 rounded-full bg-stone-900 px-5 py-2.5 text-sm font-semibold text-amber-400 shadow-sm hover:bg-stone-800 active:scale-95 transition-transform"
          >
            <RotateCcw className="h-4 w-4" />
            Practice Again
          </button>
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 rounded-full liquid-glass px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-white/90"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Studio
            </button>
          )}
        </div>
        <p className="text-[11px] text-stone-600">
          Saved locally on this device · Or say &ldquo;Practice again&rdquo;
        </p>
      </div>
    </div>
  );
}
