"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Flag,
  HelpCircle,
  MicOff,
  RotateCcw,
  Settings2,
  Volume2,
  WifiOff,
} from "lucide-react";
import { AudioWaveform } from "@/components/AudioWaveform";
import { BackdropLayer } from "@/components/BackdropLayer";
import { ConversationFeed } from "@/components/ConversationFeed";
import { FeedbackPanel } from "@/components/FeedbackPanel";
import { MicOrb } from "@/components/MicOrb";
import {
  PanelBoardStrip,
  getPanelistForTopic,
} from "@/components/PanelBoardStrip";
import { ProgressDrawer } from "@/components/ProgressDrawer";
import { SettingsModal } from "@/components/SettingsModal";
import { LOCALES } from "@/data/locale";
import {
  calculateWpm,
  countWords,
  detectFillerWords,
} from "@/lib/analysis";
import {
  AnswerAudioRecorder,
  blobToWisprBase64Wav,
  type RecordedClip,
} from "@/lib/audio-wav";
import { clearSessions, loadSessions, saveSession } from "@/lib/session-store";
import {
  isWebSpeechSttSupported,
  prefetchPanelSpeech,
  speakAsPanel,
  stopPanelSpeech,
  WebSpeechSttController,
  type SttErrorCode,
  type SttResultPayload,
} from "@/lib/speech";
import { loadStudioPrefs, saveStudioPrefs } from "@/lib/studio-prefs";
import { parseVoiceCommand } from "@/lib/voice-commands";
import type {
  CapabilitiesStatus,
  EngineMode,
  ExamType,
  FeedbackReport,
  InterviewPhase,
  InterviewTurn,
  LanguageCode,
  MicState,
  SessionRecord,
  SttProviderMode,
  TopicCategory,
  UncertainWord,
} from "@/types/interview";

const MAX_ANSWER_SECONDS = 120;

interface ActiveQuestionState {
  questionNumber: number;
  text: string;
  topic: TopicCategory;
  isFollowUp: boolean;
}

function InterviewRoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [language, setLanguage] = useState<LanguageCode>("en");
  const [exam, setExam] = useState<ExamType>("upsc");
  const [phase, setPhase] = useState<InterviewPhase>("setup_exam");
  const [micState, setMicState] = useState<MicState>("idle");
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [activeQuestion, setActiveQuestion] =
    useState<ActiveQuestionState | null>(null);
  const [setupPromptText, setSetupPromptText] = useState<string | null>(
    LOCALES.en.welcomeAskExam
  );
  const [feedbackReport, setFeedbackReport] = useState<FeedbackReport | null>(
    null
  );

  // Live STT & audio state
  const [liveFinalText, setLiveFinalText] = useState("");
  const [liveInterimText, setLiveInterimText] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeMicStream, setActiveMicStream] = useState<MediaStream | null>(
    null
  );
  const [activeAudioTurnId, setActiveAudioTurnId] = useState<string | null>(
    null
  );
  const [isReplayingAll, setIsReplayingAll] = useState(false);

  // Preferences & capabilities
  const [capabilities, setCapabilities] = useState<CapabilitiesStatus>({
    geminiConfigured: false,
    wisprConfigured: false,
    sarvamConfigured: false,
  });
  const [sttMode, setSttMode] = useState<SttProviderMode>("web_speech");
  const [targetQuestions, setTargetQuestions] = useState<number>(6);
  const [autoSubmitOnPause, setAutoSubmitOnPause] = useState<boolean>(false);
  const [customGeminiKey, setCustomGeminiKey] = useState("");
  const [customWisprKey, setCustomWisprKey] = useState("");
  const [customSarvamKey, setCustomSarvamKey] = useState("");
  const [candidateProfile, setCandidateProfile] = useState("");
  const [activeEngineMode, setActiveEngineMode] =
    useState<EngineMode>("local_fallback");

  // Modals & notices
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [isProgressOpen, setIsProgressOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [webSpeechAvailable, setWebSpeechAvailable] = useState(true);

  // Refs for timers & async speech callbacks
  const phaseRef = useRef(phase);
  const micStateRef = useRef(micState);
  const languageRef = useRef(language);
  const examRef = useRef(exam);
  const turnsRef = useRef(turns);
  const activeQuestionRef = useRef(activeQuestion);
  const sttModeRef = useRef(sttMode);
  const targetQuestionsRef = useRef(targetQuestions);
  const autoSubmitRef = useRef(autoSubmitOnPause);
  const customGeminiKeyRef = useRef(customGeminiKey);
  const customWisprKeyRef = useRef(customWisprKey);
  const customSarvamKeyRef = useRef(customSarvamKey);
  const capabilitiesRef = useRef(capabilities);
  const candidateProfileRef = useRef(candidateProfile);

  useEffect(() => {
    phaseRef.current = phase;
    micStateRef.current = micState;
    languageRef.current = language;
    examRef.current = exam;
    turnsRef.current = turns;
    activeQuestionRef.current = activeQuestion;
    sttModeRef.current = sttMode;
    targetQuestionsRef.current = targetQuestions;
    autoSubmitRef.current = autoSubmitOnPause;
    customGeminiKeyRef.current = customGeminiKey;
    customWisprKeyRef.current = customWisprKey;
    customSarvamKeyRef.current = customSarvamKey;
    capabilitiesRef.current = capabilities;
    candidateProfileRef.current = candidateProfile;
  }, [
    phase,
    micState,
    language,
    exam,
    turns,
    activeQuestion,
    sttMode,
    targetQuestions,
    autoSubmitOnPause,
    customGeminiKey,
    customWisprKey,
    customSarvamKey,
    capabilities,
    candidateProfile,
  ]);

  const sttControllerRef = useRef<WebSpeechSttController | null>(null);
  const audioRecorderRef = useRef<AnswerAudioRecorder | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const replayAbortRef = useRef(false);
  const sessionIdRef = useRef("");
  const bootStartedRef = useRef(false);
  const isAliveRef = useRef(true);
  const sessionRunIdRef = useRef(0);

  const listeningStartedAtRef = useRef(0);
  const lastSpeechAtRef = useRef(0);
  const hasSpeechDetectedRef = useRef(false);
  const silenceStageRef = useRef<0 | 1 | 2>(0);
  const awaitingRephraseRef = useRef(false);
  const latestPayloadRef = useRef<SttResultPayload>({
    finalText: "",
    interimText: "",
    uncertainWords: [],
    avgConfidence: 1,
  });
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const isFinalizingListenRef = useRef(false);
  const conversationScrollRef = useRef<HTMLDivElement | null>(null);
  const feedBottomRef = useRef<HTMLDivElement | null>(null);

  const locale = LOCALES[language];

  const apiHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (customGeminiKeyRef.current.trim()) {
      headers["x-gemini-key"] = customGeminiKeyRef.current.trim();
    }
    if (customWisprKeyRef.current.trim()) {
      headers["x-wispr-key"] = customWisprKeyRef.current.trim();
    }
    return headers;
  }, []);

  const clearTimers = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (autoStopTimeoutRef.current) {
      clearTimeout(autoStopTimeoutRef.current);
      autoStopTimeoutRef.current = null;
    }
  }, []);

  const stopAudioPlayback = useCallback(() => {
    replayAbortRef.current = true;
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
      audioPlayerRef.current = null;
    }
    setActiveAudioTurnId(null);
    setIsReplayingAll(false);
  }, []);

  const haltRoomActivity = useCallback(
    (markExited = true) => {
      if (markExited) {
        isAliveRef.current = false;
      }
      sessionRunIdRef.current += 1;
      clearTimers();
      stopPanelSpeech();
      stopAudioPlayback();
      sttControllerRef.current?.abort();
      audioRecorderRef.current?.abort();
      audioRecorderRef.current?.releaseStream();
    },
    [clearTimers, stopAudioPlayback]
  );

  const getTtsOptions = useCallback((topic?: TopicCategory) => {
    const customGemKey = customGeminiKeyRef.current.trim();
    const customSarvKey = customSarvamKeyRef.current.trim();
    const canUseNeuralTts =
      capabilitiesRef.current.sarvamConfigured ||
      capabilitiesRef.current.geminiConfigured ||
      Boolean(customSarvKey) ||
      Boolean(customGemKey);
    const panelist = getPanelistForTopic(topic);
    return {
      tryNeuralTts: canUseNeuralTts,
      geminiKey: customGemKey || undefined,
      sarvamKey: customSarvKey || undefined,
      voiceName: panelist.voiceName,
      sarvamSpeaker: panelist.sarvamSpeaker,
    };
  }, []);

  const speakPanel = useCallback(
    async (
      text: string,
      langOverride?: LanguageCode,
      topic?: TopicCategory
    ): Promise<boolean> => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) return false;

      const targetLang = langOverride ?? languageRef.current;
      setMicState("panel_speaking");
      await speakAsPanel(text, targetLang, getTtsOptions(topic));

      if (!isAliveRef.current || runId !== sessionRunIdRef.current) {
        return false;
      }
      if (micStateRef.current === "panel_speaking") {
        setMicState("idle");
      }
      return true;
    },
    [getTtsOptions]
  );

  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const speakAndListen = useCallback(
    async (
      text: string,
      langOverride?: LanguageCode,
      topic?: TopicCategory
    ) => {
      const runId = sessionRunIdRef.current;
      const spoke = await speakPanel(text, langOverride, topic);
      if (!spoke || !isAliveRef.current || runId !== sessionRunIdRef.current) {
        return;
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 280));
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) {
        return;
      }
      await startListeningRef.current();
    },
    [speakPanel]
  );

  const fetchNextQuestion = useCallback(
    async (params: {
      exam: ExamType;
      language: LanguageCode;
      history: InterviewTurn[];
      action: "first" | "next" | "rephrase";
      currentQuestion?: string;
      currentTopic?: TopicCategory;
    }) => {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          exam: params.exam,
          language: params.language,
          history: params.history.map((t) => ({
            questionNumber: t.questionNumber,
            isFollowUp: t.isFollowUp,
            topic: t.topic,
            questionText: t.questionText,
            answerText: t.answerText,
          })),
          targetQuestions: targetQuestionsRef.current,
          action: params.action,
          currentQuestion: params.currentQuestion,
          currentTopic: params.currentTopic,
          candidateProfile: candidateProfileRef.current,
        }),
      });
      if (!res.ok) {
        throw new Error("Interview endpoint unavailable");
      }
      const data = (await res.json()) as {
        questionText: string;
        topic: TopicCategory;
        isFollowUp: boolean;
        shouldEnd: boolean;
        engineUsed: EngineMode;
      };
      setActiveEngineMode(data.engineUsed);
      return data;
    },
    [apiHeaders]
  );

  const finishAndEvaluate = useCallback(
    async (
      finalTurns: InterviewTurn[],
      chosenExam: ExamType,
      chosenLang: LanguageCode
    ) => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) return;

      if (finalTurns.length === 0) {
        await speakAndListen(LOCALES[chosenLang].noAnswersYet, chosenLang);
        return;
      }

      setPhase("summarizing");
      setMicState("processing");
      setActiveQuestion(null);
      audioRecorderRef.current?.releaseStream();

      try {
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({
            sessionId: sessionIdRef.current,
            exam: chosenExam,
            language: chosenLang,
            turns: finalTurns,
          }),
        });
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
        if (!res.ok) {
          throw new Error("Feedback API failed");
        }
        const report = (await res.json()) as FeedbackReport;
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

        setFeedbackReport(report);
        setActiveEngineMode(report.engineUsed);
        setPhase("completed");

        const updatedSessions = saveSession({
          id: report.sessionId,
          createdAt: report.createdAt,
          exam: report.exam,
          language: report.language,
          questionCount: report.totalQuestions,
          averageWpm: report.averageWpm,
          fillerCount: report.fillerCount,
          structureScore: report.structureScore,
          clarityScore: report.clarityScore,
          overallScore: report.overallScore,
          concreteTip: report.concreteTip,
        });
        setSessions(updatedSessions);

        await speakPanel(
          `${LOCALES[chosenLang].endSessionIntro} ${report.spokenSummary}`,
          chosenLang
        );
      } catch {
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
        setStatusNotice(
          "Could not generate summary due to a network error. Please try ending again."
        );
        setMicState("idle");
        setPhase("active");
      }
    },
    [apiHeaders, speakAndListen, speakPanel]
  );

  const startInterviewForExam = useCallback(
    async (chosenExam: ExamType, chosenLang: LanguageCode) => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) return;

      setExam(chosenExam);
      setLanguage(chosenLang);
      examRef.current = chosenExam;
      languageRef.current = chosenLang;

      const loc = LOCALES[chosenLang];
      setPhase("active");
      phaseRef.current = "active";
      setSetupPromptText(null);
      setMicState("processing");

      const q1Promise = fetchNextQuestion({
        exam: chosenExam,
        language: chosenLang,
        history: [],
        action: "first",
      }).then(async (q1) => {
        if (isAliveRef.current && runId === sessionRunIdRef.current) {
          await prefetchPanelSpeech(
            q1.questionText,
            chosenLang,
            getTtsOptions(q1.topic)
          );
        }
        return q1;
      });

      const introOk = await speakPanel(
        loc.confirmExamStart(
          loc.examNames[chosenExam],
          targetQuestionsRef.current
        ),
        chosenLang
      );
      if (!introOk || !isAliveRef.current || runId !== sessionRunIdRef.current) {
        return;
      }

      try {
        const q1 = await q1Promise;
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

        const nextQ: ActiveQuestionState = {
          questionNumber: 1,
          text: q1.questionText,
          topic: q1.topic,
          isFollowUp: q1.isFollowUp,
        };
        setActiveQuestion(nextQ);
        activeQuestionRef.current = nextQ;
        silenceStageRef.current = 0;
        awaitingRephraseRef.current = false;

        await speakAndListen(nextQ.text, chosenLang, nextQ.topic);
      } catch {
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
        setStatusNotice("Could not load first question. Please tap Retry.");
        setMicState("idle");
      }
    },
    [fetchNextQuestion, getTtsOptions, speakAndListen, speakPanel]
  );

  const handleReplayAnswers = useCallback(async () => {
    if (isReplayingAll) {
      stopAudioPlayback();
      return;
    }

    const playableTurns = turnsRef.current.filter((t) => Boolean(t.audioUrl));
    if (playableTurns.length === 0) {
      await speakPanel(LOCALES[languageRef.current].noAudioRecorded);
      return;
    }

    stopPanelSpeech();
    replayAbortRef.current = false;
    setIsReplayingAll(true);

    for (const turn of playableTurns) {
      if (replayAbortRef.current || !turn.audioUrl) break;
      await new Promise<void>((resolve) => {
        const audio = new Audio(turn.audioUrl);
        audioPlayerRef.current = audio;
        setActiveAudioTurnId(turn.id);
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.play().catch(() => resolve());
      });
    }

    setActiveAudioTurnId(null);
    audioPlayerRef.current = null;
    setIsReplayingAll(false);
  }, [isReplayingAll, speakPanel, stopAudioPlayback]);

  const resetSession = useCallback(
    async (startExamPrompt = true) => {
      haltRoomActivity(false);

      for (const turn of turnsRef.current) {
        if (turn.audioUrl) {
          URL.revokeObjectURL(turn.audioUrl);
        }
      }

      sessionIdRef.current = `sess-${Date.now()}`;
      setTurns([]);
      turnsRef.current = [];
      setActiveQuestion(null);
      activeQuestionRef.current = null;
      setFeedbackReport(null);
      setLiveFinalText("");
      setLiveInterimText("");
      setElapsedSeconds(0);
      setActiveMicStream(null);
      setMicError(null);
      setStatusNotice(null);
      silenceStageRef.current = 0;
      awaitingRephraseRef.current = false;
      setMicState("idle");

      const loc = LOCALES[languageRef.current];
      setPhase("setup_exam");
      phaseRef.current = "setup_exam";
      setSetupPromptText(loc.welcomeAskExam);

      if (startExamPrompt) {
        await speakAndListen(loc.welcomeAskExam, languageRef.current);
      }
    },
    [haltRoomActivity, speakAndListen]
  );

  const processCapturedUtterance = useCallback(
    async (
      transcript: string,
      uncertainWords: UncertainWord[],
      avgConfidence: number,
      durationSeconds: number,
      clip: RecordedClip | null,
      usedStt: SttProviderMode,
      interruptedForRamble = false
    ) => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) return;
      const currentPhase = phaseRef.current;
      const currentLang = languageRef.current;
      const loc = LOCALES[currentLang];
      const cleaned = transcript.trim();
      const command = parseVoiceCommand(cleaned, {
        phase: currentPhase,
        awaitingRephraseConfirm: awaitingRephraseRef.current,
      });

      if (currentPhase === "setup_exam") {
        if (command.type === "select_exam") {
          const nextLang = command.language ?? currentLang;
          await startInterviewForExam(command.exam, nextLang);
          return;
        }
        if (command.type === "switch_language") {
          setLanguage(command.language);
          languageRef.current = command.language;
          setSetupPromptText(LOCALES[command.language].welcomeAskExam);
          await speakAndListen(
            LOCALES[command.language].welcomeAskExam,
            command.language
          );
          return;
        }
        await speakAndListen(loc.examUnrecognized, currentLang);
        return;
      }

      if (currentPhase === "completed") {
        if (command.type === "replay_answers") {
          await handleReplayAnswers();
          return;
        }
        if (command.type === "practice_again") {
          await resetSession(true);
          return;
        }
        return;
      }

      if (currentPhase === "active") {
        const currentQ = activeQuestionRef.current;
        if (!currentQ) return;

        if (command.type === "repeat_question") {
          awaitingRephraseRef.current = false;
          await speakAndListen(currentQ.text, currentLang, currentQ.topic);
          return;
        }

        if (
          command.type === "rephrase_question" ||
          (awaitingRephraseRef.current && command.type === "affirmative")
        ) {
          awaitingRephraseRef.current = false;
          setMicState("processing");
          try {
            const rephrased = await fetchNextQuestion({
              exam: examRef.current,
              language: currentLang,
              history: turnsRef.current,
              action: "rephrase",
              currentQuestion: currentQ.text,
              currentTopic: currentQ.topic,
            });
            if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
            const updatedQ: ActiveQuestionState = {
              ...currentQ,
              text: rephrased.questionText,
            };
            await prefetchPanelSpeech(
              updatedQ.text,
              currentLang,
              getTtsOptions(updatedQ.topic)
            );
            if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
            setActiveQuestion(updatedQ);
            activeQuestionRef.current = updatedQ;
            silenceStageRef.current = 0;
            await speakAndListen(updatedQ.text, currentLang, updatedQ.topic);
          } catch {
            if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
            await speakAndListen(currentQ.text, currentLang, currentQ.topic);
          }
          return;
        }

        if (command.type === "end_interview") {
          await finishAndEvaluate(
            turnsRef.current,
            examRef.current,
            currentLang
          );
          return;
        }

        awaitingRephraseRef.current = false;
        const wordCount = countWords(cleaned);

        if (!cleaned || (avgConfidence < 0.42 && wordCount <= 3)) {
          if (clip?.audioUrl) URL.revokeObjectURL(clip.audioUrl);
          await speakAndListen(
            cleaned ? loc.noisyRepeat : loc.noSpeechHeard,
            currentLang
          );
          return;
        }

        if (interruptedForRamble) {
          await speakPanel(loc.rambleInterrupt, currentLang);
        }

        const effectiveDuration = Math.max(
          durationSeconds,
          clip?.durationSeconds ?? 1
        );
        const wpm = calculateWpm(wordCount, effectiveDuration);
        const { matches } = detectFillerWords(cleaned);

        const newTurn: InterviewTurn = {
          id: `turn-${currentQ.questionNumber}-${Date.now()}`,
          questionNumber: currentQ.questionNumber,
          isFollowUp: currentQ.isFollowUp,
          topic: currentQ.topic,
          questionText: currentQ.text,
          answerText: cleaned,
          durationSeconds: effectiveDuration,
          wordCount,
          wpm,
          fillerMatches: matches,
          uncertainWords,
          audioUrl: clip?.audioUrl,
          sttUsed: usedStt,
          timestamp: Date.now(),
        };

        const updatedTurns = [...turnsRef.current, newTurn];
        setTurns(updatedTurns);
        turnsRef.current = updatedTurns;
        setLiveFinalText("");
        setLiveInterimText("");

        if (updatedTurns.length >= targetQuestionsRef.current) {
          await finishAndEvaluate(updatedTurns, examRef.current, currentLang);
          return;
        }

        setMicState("processing");
        try {
          const nextData = await fetchNextQuestion({
            exam: examRef.current,
            language: currentLang,
            history: updatedTurns,
            action: "next",
          });
          if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

          if (nextData.shouldEnd || !nextData.questionText) {
            await finishAndEvaluate(updatedTurns, examRef.current, currentLang);
            return;
          }

          const nextQ: ActiveQuestionState = {
            questionNumber: updatedTurns.length + 1,
            text: nextData.questionText,
            topic: nextData.topic,
            isFollowUp: nextData.isFollowUp,
          };

          await prefetchPanelSpeech(
            nextQ.text,
            currentLang,
            getTtsOptions(nextQ.topic)
          );
          if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

          setActiveQuestion(nextQ);
          activeQuestionRef.current = nextQ;
          silenceStageRef.current = 0;

          await speakAndListen(nextQ.text, currentLang, nextQ.topic);
        } catch {
          if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
          setStatusNotice(
            "Unable to load the next panel question. You can finish now or retry."
          );
          setMicState("idle");
        }
      }
    },
    [
      fetchNextQuestion,
      finishAndEvaluate,
      getTtsOptions,
      handleReplayAnswers,
      resetSession,
      speakAndListen,
      speakPanel,
      startInterviewForExam,
    ]
  );

  const finalizeListening = useCallback(
    async (interruptedForRamble = false) => {
      if (isFinalizingListenRef.current) return;
      isFinalizingListenRef.current = true;
      clearTimers();

      const elapsed = Math.max(
        1,
        Math.round((Date.now() - listeningStartedAtRef.current) / 1000)
      );

      const snapshot = sttControllerRef.current?.stop();
      setActiveMicStream(null);
      const keepWarm = phaseRef.current === "active";
      const clip = await (audioRecorderRef.current?.stop(keepWarm) ??
        Promise.resolve(null));

      const fallbackText =
        latestPayloadRef.current.finalText ||
        latestPayloadRef.current.interimText ||
        snapshot?.finalText ||
        "";
      const uncertainWords = latestPayloadRef.current.uncertainWords;
      const avgConfidence = latestPayloadRef.current.avgConfidence;

      let finalTranscript = fallbackText;
      let usedStt: SttProviderMode = "web_speech";

      if (sttModeRef.current === "wispr_flow" && clip) {
        setMicState("processing");
        try {
          const wavBase64 = await blobToWisprBase64Wav(clip.blob);
          const res = await fetch("/api/stt", {
            method: "POST",
            headers: apiHeaders(),
            body: JSON.stringify({
              audioBase64: wavBase64,
              language: languageRef.current,
              exam: examRef.current,
              currentQuestion: activeQuestionRef.current?.text ?? "",
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { text?: string };
            if (data.text) {
              finalTranscript = data.text;
              usedStt = "wispr_flow";
            }
          } else {
            const errBody = (await res.json().catch(() => null)) as {
              message?: string;
            } | null;
            setStatusNotice(
              errBody?.message ||
                "Wispr Flow STT request failed; falling back to browser speech."
            );
          }
        } catch {
          setStatusNotice(
            "Wispr Flow audio upload failed; using browser fallback if available."
          );
        }
      }

      setLiveFinalText("");
      setLiveInterimText("");
      setElapsedSeconds(0);
      setMicState("idle");
      isFinalizingListenRef.current = false;

      await processCapturedUtterance(
        finalTranscript,
        uncertainWords,
        avgConfidence,
        elapsed,
        clip,
        usedStt,
        interruptedForRamble
      );
    },
    [apiHeaders, clearTimers, processCapturedUtterance]
  );

  const startListening = useCallback(async () => {
    const runId = sessionRunIdRef.current;
    if (!isAliveRef.current || micStateRef.current === "listening") return;
    stopPanelSpeech();
    stopAudioPlayback();
    clearTimers();
    setMicError(null);

    const currentStt = sttModeRef.current;
    const isCommandPhase =
      phaseRef.current === "setup_exam" || phaseRef.current === "completed";

    if (currentStt === "web_speech" && !isWebSpeechSttSupported()) {
      setStatusNotice(LOCALES[languageRef.current].unsupportedBrowserNotice);
      return;
    }

    isFinalizingListenRef.current = false;
    listeningStartedAtRef.current = Date.now();
    lastSpeechAtRef.current = Date.now();
    hasSpeechDetectedRef.current = false;
    latestPayloadRef.current = {
      finalText: "",
      interimText: "",
      uncertainWords: [],
      avgConfidence: 1,
    };
    setLiveFinalText("");
    setLiveInterimText("");
    setElapsedSeconds(0);
    setMicState("listening");

    try {
      await audioRecorderRef.current?.start(phaseRef.current === "active");
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) {
        audioRecorderRef.current?.abort();
        audioRecorderRef.current?.releaseStream();
        return;
      }
      setActiveMicStream(audioRecorderRef.current?.getStream() ?? null);
    } catch (err) {
      const errName = err instanceof Error ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicError(LOCALES[languageRef.current].micDeniedBody);
        setMicState("idle");
        return;
      }
      if (currentStt === "wispr_flow") {
        setMicError(LOCALES[languageRef.current].micDeniedBody);
        setMicState("idle");
        return;
      }
    }

    if (currentStt === "web_speech") {
      const keepAlive = phaseRef.current === "active" && !autoSubmitRef.current;
      const started = sttControllerRef.current?.start({
        language: languageRef.current,
        keepAlive,
        onUpdate: (payload) => {
          latestPayloadRef.current = payload;
          setLiveFinalText(payload.finalText);
          setLiveInterimText(payload.interimText);
          if (payload.finalText || payload.interimText) {
            hasSpeechDetectedRef.current = true;
            lastSpeechAtRef.current = Date.now();

            if (isCommandPhase) {
              if (autoStopTimeoutRef.current) {
                clearTimeout(autoStopTimeoutRef.current);
              }
              const quickCmd = parseVoiceCommand(
                payload.finalText || payload.interimText,
                { phase: phaseRef.current }
              );
              const delayMs =
                payload.finalText && quickCmd.type !== "answer" ? 550 : 1150;
              autoStopTimeoutRef.current = setTimeout(() => {
                if (micStateRef.current === "listening") {
                  void finalizeListening(false);
                }
              }, delayMs);
            }
          }
        },
        onError: (code: SttErrorCode, msg: string) => {
          if (code === "mic_denied") {
            clearTimers();
            audioRecorderRef.current?.abort();
            setMicError(LOCALES[languageRef.current].micDeniedBody);
            setMicState("idle");
            return;
          }
          if (code === "no_mic") {
            clearTimers();
            audioRecorderRef.current?.abort();
            setMicError(msg);
            setMicState("idle");
            return;
          }
          if (code === "network") {
            setStatusNotice(LOCALES[languageRef.current].offlineNotice);
          }
        },
        onEnd: () => {
          if (
            micStateRef.current === "listening" &&
            !isFinalizingListenRef.current &&
            hasSpeechDetectedRef.current &&
            (isCommandPhase || autoSubmitRef.current)
          ) {
            void finalizeListening(false);
          }
        },
      });

      if (!started) {
        audioRecorderRef.current?.abort();
        setMicState("idle");
        return;
      }
    }

    timerIntervalRef.current = setInterval(() => {
      if (micStateRef.current !== "listening") return;
      const now = Date.now();
      const secs = Math.floor((now - listeningStartedAtRef.current) / 1000);
      setElapsedSeconds(secs);

      if (phaseRef.current === "active") {
        if (!hasSpeechDetectedRef.current && sttModeRef.current === "web_speech") {
          if (secs >= 10 && silenceStageRef.current === 0) {
            silenceStageRef.current = 1;
            clearTimers();
            sttControllerRef.current?.abort();
            void audioRecorderRef.current?.stop(true);
            setActiveMicStream(null);
            setMicState("panel_speaking");
            void speakAndListen(
              LOCALES[languageRef.current].silenceTakeTime,
              languageRef.current
            );
            return;
          }
          if (secs >= 20 && silenceStageRef.current === 1) {
            silenceStageRef.current = 2;
            awaitingRephraseRef.current = true;
            clearTimers();
            sttControllerRef.current?.abort();
            void audioRecorderRef.current?.stop(true);
            setActiveMicStream(null);
            setMicState("panel_speaking");
            void speakAndListen(
              LOCALES[languageRef.current].silenceRephrase,
              languageRef.current
            );
            return;
          }
        }

        if (
          autoSubmitRef.current &&
          hasSpeechDetectedRef.current &&
          now - lastSpeechAtRef.current >= 4500
        ) {
          void finalizeListening(false);
          return;
        }

        if (secs >= MAX_ANSWER_SECONDS) {
          void finalizeListening(true);
        }
      }
    }, 500);
  }, [clearTimers, finalizeListening, speakAndListen, stopAudioPlayback]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Initial mount: hydrate preferences, fetch capabilities, and handle autostart
  useEffect(() => {
    let cancelled = false;
    isAliveRef.current = true;
    sttControllerRef.current = new WebSpeechSttController();
    audioRecorderRef.current = new AnswerAudioRecorder();
    sessionIdRef.current = `sess-${Date.now()}`;

    const paramLang = searchParams.get("lang");
    const paramExam = searchParams.get("exam");
    const autostart = searchParams.get("autostart") === "1";

    const prefs = loadStudioPrefs();
    const resolvedLang: LanguageCode =
      paramLang === "en" || paramLang === "hi" || paramLang === "ta"
        ? paramLang
        : prefs.language;
    const resolvedExam: ExamType | undefined =
      paramExam === "upsc" ||
      paramExam === "state_psc" ||
      paramExam === "bank_po"
        ? paramExam
        : undefined;

    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setLanguage(resolvedLang);
      languageRef.current = resolvedLang;
      if (resolvedExam) {
        setExam(resolvedExam);
        examRef.current = resolvedExam;
      } else {
        setExam(prefs.exam);
        examRef.current = prefs.exam;
      }

      setCandidateProfile(prefs.candidateProfile);
      candidateProfileRef.current = prefs.candidateProfile;
      setTargetQuestions(prefs.targetQuestions);
      targetQuestionsRef.current = prefs.targetQuestions;
      setAutoSubmitOnPause(prefs.autoSubmitOnPause);
      autoSubmitRef.current = prefs.autoSubmitOnPause;
      setCustomGeminiKey(prefs.customGeminiKey);
      customGeminiKeyRef.current = prefs.customGeminiKey;
      setCustomWisprKey(prefs.customWisprKey);
      customWisprKeyRef.current = prefs.customWisprKey;
      setCustomSarvamKey(prefs.customSarvamKey);
      customSarvamKeyRef.current = prefs.customSarvamKey;
      setSttMode(prefs.customWisprKey ? "wispr_flow" : prefs.sttMode);

      setSetupPromptText(LOCALES[resolvedLang].welcomeAskExam);
      setSessions(loadSessions());
      setWebSpeechAvailable(isWebSpeechSttSupported());
      setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);

      try {
        const capRes = await fetch("/api/capabilities");
        if (capRes.ok && !cancelled) {
          const cap = (await capRes.json()) as CapabilitiesStatus;
          setCapabilities(cap);
          capabilitiesRef.current = cap;
          if (cap.geminiConfigured || prefs.customGeminiKey) {
            setActiveEngineMode("gemini");
          }
          if (cap.wisprConfigured || prefs.customWisprKey) {
            setSttMode("wispr_flow");
            sttModeRef.current = "wispr_flow";
          }
        }
      } catch {
        // Ignore capabilities fetch errors; local fallback remains active
      }

      if (cancelled || bootStartedRef.current) return;
      bootStartedRef.current = true;

      if (autostart) {
        if (resolvedExam) {
          await startInterviewForExam(resolvedExam, resolvedLang);
        } else {
          await speakAndListen(
            LOCALES[resolvedLang].welcomeAskExam,
            resolvedLang
          );
        }
      }
    });

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleRouteLeave = () => haltRoomActivity(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("pagehide", handleRouteLeave);
    window.addEventListener("beforeunload", handleRouteLeave);
    window.addEventListener("popstate", handleRouteLeave);

    return () => {
      cancelled = true;
      haltRoomActivity(true);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("pagehide", handleRouteLeave);
      window.removeEventListener("beforeunload", handleRouteLeave);
      window.removeEventListener("popstate", handleRouteLeave);
    };
  }, [
    haltRoomActivity,
    searchParams,
    speakAndListen,
    startInterviewForExam,
  ]);

  useEffect(() => {
    if (phase === "completed") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const container = conversationScrollRef.current;
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }
    feedBottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [phase, turns, activeQuestion, liveFinalText, liveInterimText, setupPromptText]);

  const handleMicOrbPress = useCallback(() => {
    if (micState === "processing") return;
    if (micState === "panel_speaking") {
      stopPanelSpeech();
      if (phase === "completed") {
        void startListening();
      }
      return;
    }
    if (micState === "listening") {
      void finalizeListening(false);
      return;
    }
    void startListening();
  }, [finalizeListening, micState, phase, startListening]);

  const handleToggleAudioTurn = useCallback(
    (turn: InterviewTurn) => {
      if (!turn.audioUrl) return;
      if (activeAudioTurnId === turn.id) {
        stopAudioPlayback();
        return;
      }
      stopAudioPlayback();
      const audio = new Audio(turn.audioUrl);
      audioPlayerRef.current = audio;
      setActiveAudioTurnId(turn.id);
      audio.onended = () => {
        setActiveAudioTurnId(null);
        audioPlayerRef.current = null;
      };
      audio.onerror = () => {
        setActiveAudioTurnId(null);
        audioPlayerRef.current = null;
      };
      audio.play().catch(() => setActiveAudioTurnId(null));
    },
    [activeAudioTurnId, stopAudioPlayback]
  );

  const handleFixUncertainWord = useCallback(
    (turnId: string, wordIndex: number, correctedWord: string) => {
      setTurns((prev) =>
        prev.map((turn) => {
          if (turn.id !== turnId) return turn;
          const words = turn.answerText.split(/\s+/).filter(Boolean);
          if (wordIndex < 0 || wordIndex >= words.length) return turn;
          words[wordIndex] = correctedWord;
          const updatedText = words.join(" ");
          const { matches } = detectFillerWords(updatedText);
          return {
            ...turn,
            answerText: updatedText,
            wordCount: countWords(updatedText),
            fillerMatches: matches,
            uncertainWords: turn.uncertainWords.filter(
              (u) => u.index !== wordIndex
            ),
          };
        })
      );
    },
    []
  );

  const handleRephraseCurrent = useCallback(async () => {
    const runId = sessionRunIdRef.current;
    if (!activeQuestion || micState === "processing" || !isAliveRef.current) return;
    clearTimers();
    sttControllerRef.current?.abort();
    void audioRecorderRef.current?.stop(true);
    setActiveMicStream(null);
    setMicState("processing");
    try {
      const rep = await fetchNextQuestion({
        exam,
        language,
        history: turns,
        action: "rephrase",
        currentQuestion: activeQuestion.text,
        currentTopic: activeQuestion.topic,
      });
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
      const nextQ = { ...activeQuestion, text: rep.questionText };
      await prefetchPanelSpeech(
        nextQ.text,
        language,
        getTtsOptions(nextQ.topic)
      );
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
      setActiveQuestion(nextQ);
      activeQuestionRef.current = nextQ;
      await speakAndListen(nextQ.text, language, nextQ.topic);
    } catch {
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
      setMicState("idle");
    }
  }, [
    activeQuestion,
    clearTimers,
    exam,
    fetchNextQuestion,
    getTtsOptions,
    language,
    micState,
    speakAndListen,
    turns,
  ]);

  const handleFinishEarly = useCallback(() => {
    if (micState === "processing" || turns.length === 0) return;
    clearTimers();
    stopPanelSpeech();
    sttControllerRef.current?.abort();
    audioRecorderRef.current?.abort();
    void finishAndEvaluate(turns, exam, language);
  }, [clearTimers, exam, finishAndEvaluate, language, micState, turns]);

  const handleSaveKeys = useCallback(
    (gemKey: string, wisprKey: string, sarvamKey: string) => {
      setCustomGeminiKey(gemKey);
      setCustomWisprKey(wisprKey);
      setCustomSarvamKey(sarvamKey);
      saveStudioPrefs({
        customGeminiKey: gemKey,
        customWisprKey: wisprKey,
        customSarvamKey: sarvamKey,
      });
      if (gemKey.trim() || capabilities.geminiConfigured) {
        setActiveEngineMode("gemini");
      } else {
        setActiveEngineMode("local_fallback");
      }
      if (wisprKey.trim() || capabilities.wisprConfigured) {
        setSttMode("wispr_flow");
      } else {
        setSttMode("web_speech");
      }
    },
    [capabilities.geminiConfigured, capabilities.wisprConfigured]
  );

  const micHintText = useMemo(() => {
    if (micState === "listening") {
      if (phase === "setup_exam") return locale.tapToSelectExamHint;
      if (phase === "active") return locale.tapToStopHint;
      return locale.listeningLabel;
    }
    if (micState === "panel_speaking") return locale.speakingLabel;
    if (micState === "processing") return locale.processingLabel;
    if (phase === "setup_exam") return locale.tapToSelectExamHint;
    if (phase === "completed") {
      return 'Tap & say "Practice again" or "Replay my answers"';
    }
    return "Tap mic to answer aloud";
  }, [locale, micState, phase]);

  return (
    <div
      className={`relative isolate flex flex-col bg-transparent text-stone-900 ${
        phase === "completed" ? "min-h-dvh" : "h-dvh overflow-hidden"
      }`}
    >
      <BackdropLayer />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 shrink-0 px-3 pt-2.5 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-2xl border liquid-glass-bar px-3.5 sm:px-5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              onClick={() => haltRoomActivity(true)}
              className="inline-flex items-center gap-1 rounded-full liquid-glass-subtle px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-white/90"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Studio</span>
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold tracking-tight text-stone-900 text-sm sm:text-base">
                  {phase === "completed" ? "Interview Report" : "Live Interview"}
                </span>
                {phase === "active" && activeQuestion && (
                  <span className="rounded-full bg-amber-100/90 px-2 py-0.5 text-[10px] font-bold text-amber-900 truncate">
                    {locale.examNames[exam]} · Q{activeQuestion.questionNumber}/
                    {targetQuestions}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-stone-500 hidden sm:block truncate">
                {activeEngineMode === "gemini"
                  ? "Gemini AI Panel"
                  : "Local Practice Mode (Zero-Key)"}{" "}
                ·{" "}
                {capabilities.sarvamConfigured || customSarvamKey
                  ? "Sarvam Indian TTS"
                  : capabilities.geminiConfigured || customGeminiKey
                    ? "Gemini Neural TTS"
                    : "Browser Voice"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="flex items-center rounded-full bg-stone-200/70 p-0.5 border border-stone-300/60"
              role="group"
              aria-label="Choose spoken language"
            >
              {(["en", "hi", "ta"] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={phase === "active" || micState === "listening"}
                  onClick={() => {
                    setLanguage(code);
                    saveStudioPrefs({ language: code });
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                    language === code
                      ? "bg-stone-900 text-amber-400 shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  } disabled:opacity-60`}
                >
                  {LOCALES[code].shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsProgressOpen(true)}
              className="relative inline-flex items-center gap-1 rounded-full liquid-glass-subtle px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-white/80"
              aria-label="Open progress history"
            >
              <BarChart3 className="h-4 w-4 text-amber-600" />
              {sessions.length > 0 && (
                <span className="font-mono text-[11px]">{sessions.length}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="relative rounded-full liquid-glass-subtle p-1.5 text-stone-700 hover:bg-white/80"
              aria-label="Open settings"
            >
              <Settings2 className="h-4 w-4" />
              {(capabilities.geminiConfigured ||
                capabilities.wisprConfigured ||
                capabilities.sarvamConfigured ||
                customGeminiKey ||
                customWisprKey ||
                customSarvamKey) && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main
        className={`mx-auto w-full max-w-5xl flex-1 px-3 sm:px-6 flex flex-col ${
          phase === "completed"
            ? "pt-4 pb-6 gap-4"
            : "min-h-0 pt-3 pb-2 gap-3"
        }`}
      >
        {micError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50/90 backdrop-blur-md p-4 text-red-900 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <MicOff className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs sm:text-sm">
                <p className="font-bold">{locale.micDeniedTitle}</p>
                <p className="mt-0.5 text-red-800">{micError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setMicError(null);
                    void startListening();
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-red-700 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800"
                >
                  Retry Microphone
                </button>
              </div>
            </div>
          </div>
        )}

        {isOffline && (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 backdrop-blur-md px-3.5 py-2.5 text-xs text-amber-900">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{locale.offlineNotice}</span>
          </div>
        )}

        {!webSpeechAvailable && sttMode === "web_speech" && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 backdrop-blur-md px-3.5 py-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
            <span>{locale.unsupportedBrowserNotice}</span>
          </div>
        )}

        {statusNotice && (
          <div className="flex items-center justify-between gap-2 rounded-xl liquid-glass px-3.5 py-2.5 text-xs text-stone-700">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-stone-500 hover:text-stone-900 font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Interview Arena (Pinned Panel/Telemetry top -> Scrollable Conversation cleanly above Voice Dock) */}
        {phase !== "completed" && (
          <div className="mx-auto w-full max-w-4xl flex-1 min-h-0 flex flex-col gap-3">
            {phase === "active" ? (
              <div className="shrink-0 flex flex-col gap-2.5">
                <PanelBoardStrip
                  activeTopic={activeQuestion?.topic}
                  coveredTopics={Array.from(
                    new Set(turns.map((t) => t.topic))
                  )}
                  micState={micState}
                  language={language}
                  compact
                />

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl liquid-glass px-3 py-2 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Turn
                    </p>
                    <p className="text-sm font-extrabold text-stone-900">
                      {activeQuestion?.questionNumber ?? turns.length} /{" "}
                      {targetQuestions}
                    </p>
                  </div>
                  <div className="rounded-xl liquid-glass px-3 py-2 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Live Pace
                    </p>
                    <p className="text-sm font-extrabold text-stone-900">
                      {micState === "listening" &&
                      (liveFinalText || liveInterimText)
                        ? `${calculateWpm(
                            countWords(`${liveFinalText} ${liveInterimText}`),
                            Math.max(elapsedSeconds, 3)
                          )} wpm`
                        : turns.length > 0
                          ? `${turns[turns.length - 1].wpm} wpm`
                          : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl liquid-glass px-3 py-2 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Fillers So Far
                    </p>
                    <p className="text-sm font-extrabold text-amber-700">
                      {turns.reduce((sum, t) => sum + t.fillerMatches.length, 0) +
                        detectFillerWords(`${liveFinalText} ${liveInterimText}`)
                          .matches.length}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {(["upsc", "state_psc", "bank_po"] as ExamType[]).map(
                  (examKey) => (
                    <button
                      key={examKey}
                      type="button"
                      onClick={() => void startInterviewForExam(examKey, language)}
                      className="rounded-full liquid-glass px-4 py-2 text-xs font-bold text-stone-900 hover:bg-white/90"
                    >
                      Start {locale.examNames[examKey]} →
                    </button>
                  )
                )}
              </div>
            )}

            {/* Lower Conversation Arena — independently scrollable strictly ABOVE the bottom Mic Dock */}
            <div
              ref={conversationScrollRef}
              className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col scroll-smooth"
            >
              <div className="mt-auto pt-1">
                <ConversationFeed
                  turns={turns}
                  language={language}
                  activeQuestion={activeQuestion}
                  setupPromptText={setupPromptText}
                  liveFinalText={liveFinalText}
                  liveInterimText={liveInterimText}
                  isListening={micState === "listening"}
                  sttMode={sttMode}
                  activeAudioTurnId={activeAudioTurnId}
                  onToggleAudioTurn={handleToggleAudioTurn}
                  onSpeakQuestion={(txt) =>
                    void speakPanel(txt, language, activeQuestion?.topic)
                  }
                  onFixWord={handleFixUncertainWord}
                />
                <div ref={feedBottomRef} className="h-2 shrink-0" />
              </div>
            </div>
          </div>
        )}

        {/* Detailed Post-Interview Report on the SAME Page */}
        {phase === "completed" && feedbackReport && (
          <div className="flex flex-col gap-6">
            <FeedbackPanel
              report={feedbackReport}
              turns={turns}
              isSpeakingSummary={micState === "panel_speaking"}
              isReplayingAll={isReplayingAll}
              activeAudioTurnId={activeAudioTurnId}
              onSpeakSummary={() =>
                void speakPanel(
                  feedbackReport.spokenSummary,
                  feedbackReport.language
                )
              }
              onSpeakSuggestion={(txt, topic) =>
                void speakPanel(txt, feedbackReport.language, topic)
              }
              onStopSpeaking={() => {
                stopPanelSpeech();
                setMicState("idle");
              }}
              onToggleAudioTurn={handleToggleAudioTurn}
              onReplayAnswers={() => void handleReplayAnswers()}
              onPracticeAgain={() => void resetSession(true)}
              onBackHome={() => {
                haltRoomActivity(true);
                router.push("/");
              }}
            />

            <p className="mx-auto rounded-full liquid-glass px-4 py-1.5 text-center text-[11px] font-medium text-stone-600">
              {locale.sampleDisclaimer}
            </p>
          </div>
        )}

        {phase === "completed" && <div ref={feedBottomRef} />}
      </main>

      {/* Bottom Voice Dock ("in the down" strictly below the conversation scroll arena) */}
      <footer
        className={`relative z-30 shrink-0 px-3 pb-3 sm:px-6 ${
          phase === "completed" ? "mt-auto pt-1" : "pt-1"
        }`}
      >
        <div className="mx-auto max-w-4xl rounded-3xl border liquid-glass-bar px-4 py-2.5">
          <div className="flex flex-col gap-1.5">
            <AudioWaveform micState={micState} stream={activeMicStream} />
            <div className="flex items-center justify-between gap-2">
              <div className="w-24 sm:w-32 flex justify-start">
                {phase === "active" && activeQuestion ? (
                  <button
                    type="button"
                    disabled={micState === "processing"}
                    onClick={() => void handleRephraseCurrent()}
                    className="inline-flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:bg-white/70 disabled:opacity-50"
                    aria-label="Rephrase question"
                  >
                    <HelpCircle className="h-4 w-4" />
                    <span>Rephrase</span>
                  </button>
                ) : phase === "completed" ? (
                  <button
                    type="button"
                    onClick={() => void resetSession(true)}
                    className="inline-flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:bg-white/70"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>New</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoSubmitOnPause;
                      setAutoSubmitOnPause(next);
                      saveStudioPrefs({ autoSubmitOnPause: next });
                    }}
                    className={`inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-medium transition-colors ${
                      autoSubmitOnPause
                        ? "bg-amber-100/90 text-amber-900"
                        : "text-stone-600 hover:bg-white/70"
                    }`}
                    title="Toggle hands-free auto-send after 4.5s silence"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>{autoSubmitOnPause ? "Auto-send" : "Tap-send"}</span>
                  </button>
                )}
              </div>

              <MicOrb
                micState={micState}
                hintText={micHintText}
                elapsedSeconds={elapsedSeconds}
                maxSeconds={MAX_ANSWER_SECONDS}
                onPress={handleMicOrbPress}
              />

              <div className="w-24 sm:w-32 flex justify-end">
                {phase === "active" && turns.length > 0 ? (
                  <button
                    type="button"
                    disabled={micState === "processing"}
                    onClick={handleFinishEarly}
                    className="inline-flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50/80 disabled:opacity-50"
                  >
                    <Flag className="h-4 w-4" />
                    <span>Finish</span>
                  </button>
                ) : phase === "setup_exam" ? (
                  <Link
                    href="/"
                    onClick={() => haltRoomActivity(true)}
                    className="inline-flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:bg-white/70"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Studio</span>
                  </Link>
                ) : (
                  <div className="w-10" />
                )}
              </div>
            </div>
          </div>
        </div>
      </footer>

      <ProgressDrawer
        isOpen={isProgressOpen}
        sessions={sessions}
        onClose={() => setIsProgressOpen(false)}
        onClearHistory={() => {
          clearSessions();
          setSessions([]);
        }}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        capabilities={capabilities}
        sttMode={sttMode}
        targetQuestions={targetQuestions}
        autoSubmitOnPause={autoSubmitOnPause}
        customGeminiKey={customGeminiKey}
        customWisprKey={customWisprKey}
        customSarvamKey={customSarvamKey}
        onChangeSttMode={(mode) => {
          setSttMode(mode);
          saveStudioPrefs({ sttMode: mode });
        }}
        onChangeTargetQuestions={(cnt) => {
          setTargetQuestions(cnt);
          saveStudioPrefs({ targetQuestions: cnt });
        }}
        onToggleAutoSubmit={(enabled) => {
          setAutoSubmitOnPause(enabled);
          saveStudioPrefs({ autoSubmitOnPause: enabled });
        }}
        onSaveKeys={handleSaveKeys}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}

export default function InterviewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#f4efe6] text-stone-700 text-sm">
          Loading interview room…
        </div>
      }
    >
      <InterviewRoomContent />
    </Suspense>
  );
}
