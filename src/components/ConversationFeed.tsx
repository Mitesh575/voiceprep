"use client";

import { useState } from "react";
import { Check, Pause, Play, Volume2, X } from "lucide-react";
import { LOCALES } from "@/data/locale";
import type {
  InterviewTurn,
  LanguageCode,
  SttProviderMode,
  TopicCategory,
} from "@/types/interview";

interface ConversationFeedProps {
  turns: InterviewTurn[];
  language: LanguageCode;
  activeQuestion: {
    questionNumber: number;
    text: string;
    topic: TopicCategory;
    isFollowUp: boolean;
  } | null;
  pendingStatusText?: string | null;
  setupPromptText: string | null;
  liveFinalText: string;
  liveInterimText: string;
  isListening: boolean;
  sttMode: SttProviderMode;
  activeAudioTurnId: string | null;
  onToggleAudioTurn: (turn: InterviewTurn) => void;
  onSpeakQuestion: (text: string) => void;
  onFixWord: (turnId: string, wordIndex: number, correctedWord: string) => void;
}

export function ConversationFeed({
  turns,
  language,
  activeQuestion,
  pendingStatusText,
  setupPromptText,
  liveFinalText,
  liveInterimText,
  isListening,
  sttMode,
  activeAudioTurnId,
  onToggleAudioTurn,
  onSpeakQuestion,
  onFixWord,
}: ConversationFeedProps) {
  const locale = LOCALES[language];
  const [editingWord, setEditingWord] = useState<{
    turnId: string;
    wordIndex: number;
    draft: string;
  } | null>(null);

  const renderAnswerTokens = (turn: InterviewTurn) => {
    const words = turn.answerText.split(/\s+/).filter(Boolean);
    const uncertainMap = new Map(
      turn.uncertainWords.map((u) => [u.index, u.confidence])
    );

    if (uncertainMap.size === 0) {
      return <span>{turn.answerText}</span>;
    }

    return (
      <span className="leading-relaxed">
        {words.map((word, idx) => {
          const confidence = uncertainMap.get(idx);
          const isUncertain = confidence !== undefined;
          return (
            <span key={`${turn.id}-w-${idx}`}>
              {isUncertain ? (
                <button
                  type="button"
                  onClick={() =>
                    setEditingWord({
                      turnId: turn.id,
                      wordIndex: idx,
                      draft: word,
                    })
                  }
                  title={`Tap to fix uncertain word (${Math.round(
                    confidence * 100
                  )}% confidence)`}
                  className="border-b-2 border-dotted border-amber-500 text-slate-900 hover:bg-amber-100/70 rounded-xs px-0.5 transition-colors cursor-pointer"
                >
                  {word}
                </button>
              ) : (
                word
              )}
              {idx < words.length - 1 ? " " : ""}
            </span>
          );
        })}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {setupPromptText && turns.length === 0 && !activeQuestion && (
        <div className="rounded-2xl liquid-glass-dark text-slate-50 p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              Panel Setup
            </span>
            <button
              type="button"
              onClick={() => onSpeakQuestion(setupPromptText)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              aria-label="Replay setup prompt"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Listen
            </button>
          </div>
          <p className="text-[15px] leading-relaxed font-medium">
            {setupPromptText}
          </p>
        </div>
      )}

      {turns.map((turn) => {
        const isPlaying = activeAudioTurnId === turn.id;
        return (
          <div key={turn.id} className="flex flex-col gap-2">
            <div className="rounded-2xl liquid-glass-dark text-slate-50 p-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    Panel · Q{turn.questionNumber}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                    {locale.topicNames[turn.topic]}
                  </span>
                  {turn.isFollowUp && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      Follow-up
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onSpeakQuestion(turn.questionText)}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                  aria-label="Replay question"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[15px] leading-relaxed">{turn.questionText}</p>
            </div>

            <div className="ml-4 sm:ml-8 rounded-2xl liquid-glass p-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Your Spoken Answer
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                    {turn.wpm} wpm
                  </span>
                  {turn.fillerMatches.length > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      {turn.fillerMatches.length}{" "}
                      {turn.fillerMatches.length === 1 ? "filler" : "fillers"}
                    </span>
                  )}
                  {turn.audioUrl && (
                    <button
                      type="button"
                      onClick={() => onToggleAudioTurn(turn)}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3 w-3" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3" /> Play
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[15px] text-slate-800 leading-relaxed">
                {renderAnswerTokens(turn)}
              </p>

              {turn.uncertainWords.length > 0 && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Dotted underline words had lower speech confidence — tap any
                  to correct spelling if needed.
                </p>
              )}

              {editingWord && editingWord.turnId === turn.id && (
                <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-amber-50 p-2 border border-amber-200">
                  <input
                    type="text"
                    value={editingWord.draft}
                    onChange={(e) =>
                      setEditingWord({ ...editingWord, draft: e.target.value })
                    }
                    className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    aria-label="Correct misheard word"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (editingWord.draft.trim()) {
                        onFixWord(
                          editingWord.turnId,
                          editingWord.wordIndex,
                          editingWord.draft.trim()
                        );
                      }
                      setEditingWord(null);
                    }}
                    className="rounded-lg bg-slate-900 p-1.5 text-white hover:bg-slate-800"
                    aria-label="Save word fix"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingWord(null)}
                    className="rounded-lg bg-white p-1.5 text-slate-600 border border-slate-200 hover:bg-slate-100"
                    aria-label="Cancel word fix"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {activeQuestion && (
        <div className="flex flex-col gap-2">
          <div className="rounded-2xl liquid-glass-dark text-white p-4 ring-1 ring-amber-400/40">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Panel · Q{activeQuestion.questionNumber}
                </span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                  {locale.topicNames[activeQuestion.topic]}
                </span>
                {activeQuestion.isFollowUp && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                    Follow-up
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSpeakQuestion(activeQuestion.text)}
                className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Repeat
              </button>
            </div>
            <p className="text-base leading-relaxed font-medium">
              {activeQuestion.text}
            </p>
          </div>

          {(isListening || liveFinalText || liveInterimText) && (
            <div className="ml-4 sm:ml-8 rounded-2xl liquid-glass-amber p-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                  <span className="h-2 w-2 rounded-full bg-amber-600 animate-pulse" />
                  Live Transcript
                </span>
                <span className="text-[11px] text-amber-700 font-mono">
                  {sttMode === "wispr_flow" ? "Wispr Flow Audio" : "Web Speech"}
                </span>
              </div>
              <p className="text-[15px] text-slate-800 leading-relaxed min-h-6">
                {liveFinalText}
                {liveInterimText && (
                  <span className="text-slate-500 italic">
                    {liveFinalText ? " " : ""}
                    {liveInterimText}
                  </span>
                )}
                {!liveFinalText && !liveInterimText && isListening && (
                  <span className="text-slate-500 italic">
                    {sttMode === "wispr_flow"
                      ? "Recording 16kHz audio for Wispr Flow transcription…"
                      : "Speak aloud — words appear here as you talk…"}
                  </span>
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {!activeQuestion && pendingStatusText && (
        <div className="rounded-2xl liquid-glass-dark text-white p-4 ring-1 ring-amber-400/25">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <p className="text-sm font-medium text-stone-100">
              {pendingStatusText}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
