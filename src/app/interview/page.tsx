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
  Keyboard,
  MicOff,
  RotateCcw,
  Send,
  Settings2,
  Volume2,
  WifiOff,
  X,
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
  blobToBase64WithMime,
  blobToWisprBase64Wav,
  type RecordedClip,
} from "@/lib/audio-wav";
import { clearSessions, loadSessions, saveSession } from "@/lib/session-store";
import {
  isWebSpeechSttSupported,
  prefetchPanelSpeech,
  speakAsPanel,
  stopPanelSpeech,
  unlockAudioPlayback,
  WebSpeechSttController,
  type SpeakResult,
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

  const isAutostartEntry = searchParams.get("autostart") === "1";
  const urlExamParam = searchParams.get("exam");
  const hasPresetExamInUrl =
    urlExamParam === "upsc" ||
    urlExamParam === "state_psc" ||
    urlExamParam === "bank_po";

  const [language, setLanguage] = useState<LanguageCode>("en");
  const [exam, setExam] = useState<ExamType>("upsc");
  const [customExamLabel, setCustomExamLabel] = useState("");
  const [phase, setPhase] = useState<InterviewPhase>(() =>
    isAutostartEntry && hasPresetExamInUrl ? "active" : "setup_exam"
  );
  const [micState, setMicState] = useState<MicState>("idle");
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [activeQuestion, setActiveQuestion] =
    useState<ActiveQuestionState | null>(null);
  const [pendingStatusText, setPendingStatusText] = useState<string | null>(
    () =>
      isAutostartEntry
        ? hasPresetExamInUrl
          ? "Connecting to the interview panel and preparing Question 1…"
          : "Board Chair Dr. A. Sharma is welcoming you…"
        : null
  );
  const [setupPromptText, setSetupPromptText] = useState<string | null>(() =>
    isAutostartEntry ? null : LOCALES.en.welcomeAskExam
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
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isTypingMode, setIsTypingMode] = useState(false);
  const [typedDraft, setTypedDraft] = useState("");

  // Refs for timers & async speech callbacks
  const phaseRef = useRef(phase);
  const micStateRef = useRef(micState);
  const languageRef = useRef(language);
  const examRef = useRef(exam);
  const customExamLabelRef = useRef(customExamLabel);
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
    customExamLabelRef.current = customExamLabel;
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
    customExamLabel,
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
  const webSpeechFailedRef = useRef(false);
  const rmsMonitorCleanupRef = useRef<(() => void) | null>(null);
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
      rmsMonitorCleanupRef.current?.();
      rmsMonitorCleanupRef.current = null;
      stopPanelSpeech();
      stopAudioPlayback();
      sttControllerRef.current?.abort();
      audioRecorderRef.current?.abort();
      audioRecorderRef.current?.releaseStream();
      if (!markExited) {
        setMicState("idle");
      }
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
      topic?: TopicCategory,
      onPlaybackStart?: () => void
    ): Promise<SpeakResult> => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) {
        return { played: false, stopped: true, autoplayBlocked: false };
      }

      const targetLang = langOverride ?? languageRef.current;
      setMicState("panel_speaking");
      const res = await speakAsPanel(text, targetLang, {
        ...getTtsOptions(topic),
        onPlaybackStart: () => {
          if (isAliveRef.current && runId === sessionRunIdRef.current) {
            onPlaybackStart?.();
          }
        },
      });

      if (!isAliveRef.current) {
        return { played: false, stopped: true, autoplayBlocked: res.autoplayBlocked };
      }
      if (res.autoplayBlocked) {
        setAutoplayBlocked(true);
      } else if (res.played) {
        setAutoplayBlocked(false);
      }
      if (micStateRef.current === "panel_speaking") {
        setMicState("idle");
      }
      if (runId !== sessionRunIdRef.current) {
        return { played: false, stopped: true, autoplayBlocked: res.autoplayBlocked };
      }
      return res;
    },
    [getTtsOptions]
  );

  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const speakAndListen = useCallback(
    async (
      text: string,
      langOverride?: LanguageCode,
      topic?: TopicCategory,
      onPlaybackStart?: () => void
    ) => {
      const runId = sessionRunIdRef.current;
      const spoke = await speakPanel(
        text,
        langOverride,
        topic,
        onPlaybackStart
      );
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) {
        return;
      }
      if (spoke.autoplayBlocked) {
        // Leave mic cleanly idle so user can tap Listen/Repeat or Tap Mic to answer
        return;
      }
      if (spoke.stopped) {
        return;
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 260));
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
          customExamLabel: customExamLabelRef.current || undefined,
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
            customExamLabel: customExamLabelRef.current || undefined,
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
    async (
      chosenExam: ExamType,
      chosenLang: LanguageCode,
      customLabel = ""
    ) => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) return;

      const trimmedCustom = customLabel.trim();
      setExam(chosenExam);
      setLanguage(chosenLang);
      setCustomExamLabel(trimmedCustom);
      examRef.current = chosenExam;
      languageRef.current = chosenLang;
      customExamLabelRef.current = trimmedCustom;

      const loc = LOCALES[chosenLang];
      const displayExam = trimmedCustom || loc.examNames[chosenExam];
      setPhase("active");
      phaseRef.current = "active";
      setSetupPromptText(null);
      setActiveQuestion(null);
      activeQuestionRef.current = null;
      setPendingStatusText(
        `Understood (${displayExam}). Board Chair Dr. A. Sharma is preparing your opening question…`
      );
      setAutoplayBlocked(false);
      setIsTypingMode(false);
      setTypedDraft("");
      setStatusNotice(null);
      setMicState("processing");

      try {
        const q1 = await fetchNextQuestion({
          exam: chosenExam,
          language: chosenLang,
          history: [],
          action: "first",
        });
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

        const nextQ: ActiveQuestionState = {
          questionNumber: 1,
          text: q1.questionText,
          topic: q1.topic,
          isFollowUp: q1.isFollowUp,
        };
        silenceStageRef.current = 0;
        awaitingRephraseRef.current = false;

        const q1SpokenIntro =
          chosenLang === "hi"
            ? `ठीक है, ${displayExam}। पहले एक सामान्य परिचय प्रश्न से शुरू करते हैं। प्रश्न 1: ${nextQ.text}`
            : chosenLang === "ta"
              ? `சரி, ${displayExam}. முதலில் ஒரு பொதுவான அறிமுகக் கேள்வியுடன் தொடங்குவோம். கேள்வி 1: ${nextQ.text}`
              : `Understood, ${displayExam}. Let us start with a common opening question. Question 1: ${nextQ.text}`;

        // Prepare voice audio BEFORE showing Q1 text so speech & text start together cleanly
        await prefetchPanelSpeech(
          q1SpokenIntro,
          chosenLang,
          getTtsOptions(nextQ.topic)
        );
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

        let revealed = false;
        const revealQ1 = () => {
          if (revealed) return;
          revealed = true;
          setPendingStatusText(null);
          setActiveQuestion(nextQ);
          activeQuestionRef.current = nextQ;
        };

        await speakAndListen(q1SpokenIntro, chosenLang, nextQ.topic, revealQ1);
        if (!revealed && isAliveRef.current && runId === sessionRunIdRef.current) {
          revealQ1();
        }
      } catch {
        if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
        setPendingStatusText(null);
        setStatusNotice("Could not load first question. Please tap Retry.");
        setMicState("idle");
      }
    },
    [fetchNextQuestion, getTtsOptions, speakAndListen]
  );

  const askExamPromptSynchronized = useCallback(
    async (targetLang: LanguageCode, promptText: string) => {
      const runId = sessionRunIdRef.current;
      if (!isAliveRef.current) return;

      setPhase("setup_exam");
      phaseRef.current = "setup_exam";
      setSetupPromptText(null);
      setPendingStatusText("Board Chair Dr. A. Sharma is welcoming you…");
      setMicState("processing");

      await prefetchPanelSpeech(
        promptText,
        targetLang,
        getTtsOptions("background")
      );
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

      let revealed = false;
      const revealPrompt = () => {
        if (revealed) return;
        revealed = true;
        setPendingStatusText(null);
        setSetupPromptText(promptText);
      };

      await speakAndListen(promptText, targetLang, "background", revealPrompt);
      if (!revealed && isAliveRef.current && runId === sessionRunIdRef.current) {
        revealPrompt();
      }
    },
    [getTtsOptions, speakAndListen]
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
    async (askExamPrompt = true) => {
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
      setCustomExamLabel("");
      customExamLabelRef.current = "";
      setPendingStatusText(null);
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

      if (askExamPrompt) {
        await askExamPromptSynchronized(
          languageRef.current,
          LOCALES[languageRef.current].welcomeAskExam
        );
      } else {
        setPhase("setup_exam");
        phaseRef.current = "setup_exam";
        setSetupPromptText(LOCALES[languageRef.current].welcomeAskExam);
      }
    },
    [askExamPromptSynchronized, haltRoomActivity]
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
          const specificStateMatch = cleaned.match(
            /\b(tnpsc|mppsc|uppsc|bpsc|kpsc|mpsc|ras|group\s*1|ibps|sbi\s*po)\b/i
          );
          const specificLabel = specificStateMatch
            ? specificStateMatch[0].toUpperCase()
            : "";
          await startInterviewForExam(command.exam, nextLang, specificLabel);
          return;
        }
        if (command.type === "switch_language") {
          setLanguage(command.language);
          languageRef.current = command.language;
          await askExamPromptSynchronized(
            command.language,
            LOCALES[command.language].welcomeAskExam
          );
          return;
        }
        const strippedGoal = cleaned
          .replace(
            /^(i\s*am\s*(currently\s*)?(preparing|studying|appearing)\s*(for)?|preparing\s*for|i\s*want\s*(to\s*prepare\s*for)?|my\s*exam\s*is|exam\s*is)\s+/i,
            ""
          )
          .replace(/[.?!]+$/, "")
          .trim();
        if (strippedGoal.length >= 2) {
          const customLabel =
            /^(common|general|normal)$/i.test(strippedGoal)
              ? "Common Interview Practice"
              : strippedGoal.slice(0, 50);
          await startInterviewForExam("upsc", currentLang, customLabel);
          return;
        }
        await askExamPromptSynchronized(currentLang, loc.examUnrecognized);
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
        setActiveQuestion(null);
        activeQuestionRef.current = null;
        setPendingStatusText(
          `Panel is reviewing your answer and preparing Question ${updatedTurns.length + 1}…`
        );
        try {
          const nextData = await fetchNextQuestion({
            exam: examRef.current,
            language: currentLang,
            history: updatedTurns,
            action: "next",
          });
          if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

          if (nextData.shouldEnd || !nextData.questionText) {
            setPendingStatusText(null);
            await finishAndEvaluate(updatedTurns, examRef.current, currentLang);
            return;
          }

          const nextQ: ActiveQuestionState = {
            questionNumber: updatedTurns.length + 1,
            text: nextData.questionText,
            topic: nextData.topic,
            isFollowUp: nextData.isFollowUp,
          };
          const nextPanelist = getPanelistForTopic(nextQ.topic);
          setPendingStatusText(
            `${nextPanelist.name} is getting ready to ask Question ${nextQ.questionNumber}…`
          );
          silenceStageRef.current = 0;

          await prefetchPanelSpeech(
            nextQ.text,
            currentLang,
            getTtsOptions(nextQ.topic)
          );
          if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;

          let revealed = false;
          const revealNextQ = () => {
            if (revealed) return;
            revealed = true;
            setPendingStatusText(null);
            setActiveQuestion(nextQ);
            activeQuestionRef.current = nextQ;
          };

          await speakAndListen(nextQ.text, currentLang, nextQ.topic, revealNextQ);
          if (
            !revealed &&
            isAliveRef.current &&
            runId === sessionRunIdRef.current
          ) {
            revealNextQ();
          }
        } catch {
          if (!isAliveRef.current || runId !== sessionRunIdRef.current) return;
          setPendingStatusText(null);
          setStatusNotice(
            "Unable to load the next panel question. You can finish now or retry."
          );
          setMicState("idle");
        }
      }
    },
    [
      askExamPromptSynchronized,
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

  const attachRmsMonitor = useCallback((stream: MediaStream | null) => {
    rmsMonitorCleanupRef.current?.();
    rmsMonitorCleanupRef.current = null;
    if (!stream || typeof window === "undefined") return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const samples = new Uint8Array(analyser.fftSize);
      const interval = setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i += 1) {
          const norm = (samples[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / samples.length);
        if (rms > 0.018) {
          hasSpeechDetectedRef.current = true;
          lastSpeechAtRef.current = Date.now();
        }
      }, 150);

      rmsMonitorCleanupRef.current = () => {
        clearInterval(interval);
        void ctx.close().catch(() => undefined);
      };
    } catch {
      // Ignore AudioContext RMS monitor failures
    }
  }, []);

  const finalizeListening = useCallback(
    async (interruptedForRamble = false) => {
      if (isFinalizingListenRef.current) return;
      isFinalizingListenRef.current = true;
      clearTimers();
      rmsMonitorCleanupRef.current?.();
      rmsMonitorCleanupRef.current = null;

      const elapsed = Math.max(
        1,
        Math.round((Date.now() - listeningStartedAtRef.current) / 1000)
      );

      const snapshot = sttControllerRef.current?.stop();
      setActiveMicStream(null);
      const keepWarm = phaseRef.current === "active";
      const clip = await (audioRecorderRef.current?.stop(keepWarm) ??
        Promise.resolve(null));

      const fallbackText = (
        latestPayloadRef.current.finalText ||
        latestPayloadRef.current.interimText ||
        snapshot?.finalText ||
        ""
      ).trim();
      const uncertainWords = latestPayloadRef.current.uncertainWords;
      const avgConfidence = latestPayloadRef.current.avgConfidence;

      let finalTranscript = fallbackText;
      let usedStt: SttProviderMode = "web_speech";

      const hasWispr = Boolean(
        customWisprKeyRef.current.trim() || capabilitiesRef.current.wisprConfigured
      );
      const hasGemini = Boolean(
        customGeminiKeyRef.current.trim() || capabilitiesRef.current.geminiConfigured
      );
      const hasServerStt = hasWispr || hasGemini;
      const wordCountSoFar = countWords(fallbackText);
      const shouldUseServerStt = Boolean(
        clip &&
          clip.blob.size > 1200 &&
          hasServerStt &&
          (sttModeRef.current === "wispr_flow" ||
            webSpeechFailedRef.current ||
            wordCountSoFar === 0 ||
            (avgConfidence < 0.7 && wordCountSoFar <= 6))
      );

      if (shouldUseServerStt && clip) {
        setMicState("processing");
        try {
          const useWisprWav = sttModeRef.current === "wispr_flow" && hasWispr;
          const payload = useWisprWav
            ? {
                audioBase64: await blobToWisprBase64Wav(clip.blob),
                mimeType: "audio/wav",
              }
            : await (async () => {
                const raw = await blobToBase64WithMime(clip.blob);
                return { audioBase64: raw.base64, mimeType: raw.mimeType };
              })();

          const res = await fetch("/api/stt", {
            method: "POST",
            headers: apiHeaders(),
            body: JSON.stringify({
              audioBase64: payload.audioBase64,
              mimeType: payload.mimeType,
              language: languageRef.current,
              exam: examRef.current,
              currentQuestion: activeQuestionRef.current?.text ?? "",
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              text?: string;
              provider?: string;
            };
            if (data.text?.trim()) {
              finalTranscript = data.text.trim();
              usedStt =
                data.provider === "wispr_flow" ? "wispr_flow" : "web_speech";
            }
          } else if (sttModeRef.current === "wispr_flow") {
            const errBody = (await res.json().catch(() => null)) as {
              message?: string;
            } | null;
            setStatusNotice(
              errBody?.message ||
                "Server STT request failed; using browser transcript if available."
            );
          }
        } catch {
          if (sttModeRef.current === "wispr_flow") {
            setStatusNotice(
              "Audio upload failed; using browser fallback if available."
            );
          }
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
    rmsMonitorCleanupRef.current?.();
    rmsMonitorCleanupRef.current = null;
    setMicError(null);
    setAutoplayBlocked(false);

    const currentStt = sttModeRef.current;
    const isCommandPhase =
      phaseRef.current === "setup_exam" || phaseRef.current === "completed";
    const canUseWebSpeech =
      currentStt === "web_speech" && isWebSpeechSttSupported();
    const hasServerStt = Boolean(
      customWisprKeyRef.current.trim() ||
        customGeminiKeyRef.current.trim() ||
        capabilitiesRef.current.wisprConfigured ||
        capabilitiesRef.current.geminiConfigured
    );

    if (!canUseWebSpeech && currentStt === "web_speech" && !hasServerStt) {
      setStatusNotice(LOCALES[languageRef.current].unsupportedBrowserNotice);
      setMicState("idle");
      return;
    }

    isFinalizingListenRef.current = false;
    webSpeechFailedRef.current = !canUseWebSpeech;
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

    let recordedStream: MediaStream | null = null;
    try {
      await audioRecorderRef.current?.start(phaseRef.current === "active");
      if (!isAliveRef.current || runId !== sessionRunIdRef.current) {
        audioRecorderRef.current?.abort();
        audioRecorderRef.current?.releaseStream();
        setMicState("idle");
        return;
      }
      recordedStream = audioRecorderRef.current?.getStream() ?? null;
      setActiveMicStream(recordedStream);
      attachRmsMonitor(recordedStream);
    } catch (err) {
      const errName = err instanceof Error ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicError(LOCALES[languageRef.current].micDeniedBody);
        setMicState("idle");
        return;
      }
      if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setMicError(
          "No microphone was found on this device. You can use the Type button below to answer in text."
        );
        setMicState("idle");
        return;
      }
      if (currentStt === "wispr_flow" || !canUseWebSpeech) {
        setMicError(LOCALES[languageRef.current].micDeniedBody);
        setMicState("idle");
        return;
      }
    }

    if (canUseWebSpeech) {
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
            rmsMonitorCleanupRef.current?.();
            audioRecorderRef.current?.abort();
            setMicError(LOCALES[languageRef.current].micDeniedBody);
            setMicState("idle");
            return;
          }
          if (code === "no_mic") {
            clearTimers();
            rmsMonitorCleanupRef.current?.();
            audioRecorderRef.current?.abort();
            setMicError(msg);
            setMicState("idle");
            return;
          }
          if (code === "network" || code === "aborted" || code === "unsupported") {
            webSpeechFailedRef.current = true;
            if (hasServerStt && recordedStream) {
              setStatusNotice(
                "Live captions unavailable here — recording audio for AI transcription when you finish."
              );
            } else if (code === "network") {
              setStatusNotice(LOCALES[languageRef.current].offlineNotice);
            }
          }
        },
        onEnd: () => {
          if (
            micStateRef.current === "listening" &&
            !isFinalizingListenRef.current &&
            !webSpeechFailedRef.current &&
            hasSpeechDetectedRef.current &&
            (isCommandPhase || autoSubmitRef.current)
          ) {
            void finalizeListening(false);
          }
        },
      });

      if (!started && !recordedStream) {
        audioRecorderRef.current?.abort();
        setMicState("idle");
        return;
      }
      if (!started) {
        webSpeechFailedRef.current = true;
      }
    }

    timerIntervalRef.current = setInterval(() => {
      if (micStateRef.current !== "listening") return;
      const now = Date.now();
      const secs = Math.floor((now - listeningStartedAtRef.current) / 1000);
      setElapsedSeconds(secs);

      if (phaseRef.current === "active") {
        // Gentle non-disruptive notice after 14s of silence (never interrupts/wipes mic)
        if (!hasSpeechDetectedRef.current && secs >= 14 && silenceStageRef.current === 0) {
          silenceStageRef.current = 1;
          setStatusNotice(
            "Take your time — speak whenever ready, or tap Rephrase / Type below."
          );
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
  }, [attachRmsMonitor, clearTimers, finalizeListening, stopAudioPlayback]);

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

      setSetupPromptText(null);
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
          await startInterviewForExam(resolvedExam, resolvedLang, "");
        } else {
          await askExamPromptSynchronized(
            resolvedLang,
            LOCALES[resolvedLang].welcomeAskExam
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
      bootStartedRef.current = false;
      haltRoomActivity(true);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("pagehide", handleRouteLeave);
      window.removeEventListener("beforeunload", handleRouteLeave);
      window.removeEventListener("popstate", handleRouteLeave);
    };
  }, [
    askExamPromptSynchronized,
    haltRoomActivity,
    searchParams,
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
  }, [phase, turns, activeQuestion, pendingStatusText, liveFinalText, liveInterimText, setupPromptText]);

  const handleMicOrbPress = useCallback(() => {
    unlockAudioPlayback();
    setAutoplayBlocked(false);
    if (micState === "processing") return;
    if (micState === "panel_speaking") {
      stopPanelSpeech();
      setMicState("idle");
      micStateRef.current = "idle";
      if (
        phase === "completed" ||
        phase === "setup_exam" ||
        (phase === "active" && activeQuestionRef.current)
      ) {
        setIsTypingMode(false);
        void startListening();
      }
      return;
    }
    if (micState === "listening") {
      void finalizeListening(false);
      return;
    }
    setIsTypingMode(false);
    void startListening();
  }, [finalizeListening, micState, phase, startListening]);

  const handleToggleTypingMode = useCallback(async () => {
    unlockAudioPlayback();
    if (micStateRef.current === "processing") return;

    if (isTypingMode) {
      setIsTypingMode(false);
      return;
    }

    let seedText = (
      latestPayloadRef.current.finalText ||
      latestPayloadRef.current.interimText ||
      ""
    ).trim();

    if (micStateRef.current === "listening") {
      clearTimers();
      rmsMonitorCleanupRef.current?.();
      rmsMonitorCleanupRef.current = null;
      const snap = sttControllerRef.current?.stop();
      setActiveMicStream(null);
      await (audioRecorderRef.current?.stop(true) ?? Promise.resolve(null));
      if (!seedText && snap?.finalText) {
        seedText = snap.finalText.trim();
      }
      setLiveFinalText("");
      setLiveInterimText("");
      setElapsedSeconds(0);
      setMicState("idle");
      micStateRef.current = "idle";
    } else if (micStateRef.current === "panel_speaking") {
      stopPanelSpeech();
      setMicState("idle");
      micStateRef.current = "idle";
    }

    if (seedText && !typedDraft.trim()) {
      setTypedDraft(seedText);
    }
    setIsTypingMode(true);
  }, [clearTimers, isTypingMode, typedDraft]);

  const handleSubmitTypedAnswer = useCallback(async () => {
    const cleaned = typedDraft.trim();
    if (!cleaned || micStateRef.current === "processing") return;
    unlockAudioPlayback();
    setIsTypingMode(false);
    setTypedDraft("");

    const words = countWords(cleaned);
    const approxSeconds = Math.max(4, Math.round((words / 130) * 60));
    await processCapturedUtterance(
      cleaned,
      [],
      1,
      approxSeconds,
      null,
      "web_speech",
      false
    );
  }, [processCapturedUtterance, typedDraft]);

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
                    {customExamLabel || locale.examNames[exam]} · Q
                    {activeQuestion.questionNumber}/{targetQuestions}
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

        {!webSpeechAvailable &&
          sttMode === "web_speech" &&
          !capabilities.geminiConfigured &&
          !capabilities.wisprConfigured &&
          !customGeminiKey.trim() &&
          !customWisprKey.trim() && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 backdrop-blur-md px-3.5 py-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
            <span>{locale.unsupportedBrowserNotice}</span>
          </div>
        )}

        {autoplayBlocked && phase === "active" && activeQuestion && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50/90 backdrop-blur-md px-3.5 py-2 text-xs text-amber-950">
            <span>
              Browser muted automatic audio — tap <strong>Play Q{activeQuestion.questionNumber}</strong> to hear the panelist, or tap the mic to answer.
            </span>
            <button
              type="button"
              onClick={() => {
                unlockAudioPlayback();
                setAutoplayBlocked(false);
                void speakAndListen(
                  activeQuestion.text,
                  language,
                  activeQuestion.topic
                );
              }}
              className="shrink-0 inline-flex items-center gap-1 rounded-full bg-stone-900 px-3 py-1 text-[11px] font-semibold text-amber-300 hover:bg-stone-800"
            >
              <Volume2 className="h-3 w-3" />
              Play Q{activeQuestion.questionNumber}
            </button>
          </div>
        )}

        {statusNotice && (
          <div className="flex items-center justify-between gap-2 rounded-xl liquid-glass px-3.5 py-2 text-xs text-stone-700">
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
          <div className="mx-auto w-full max-w-4xl flex-1 min-h-0 flex flex-col gap-2.5">
            {phase === "active" ? (
              <div className="shrink-0 flex flex-col gap-2">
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
                  <div className="rounded-xl liquid-glass px-3 py-1.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Turn
                    </p>
                    <p className="text-sm font-extrabold text-stone-900">
                      {activeQuestion?.questionNumber ?? turns.length} /{" "}
                      {targetQuestions}
                    </p>
                  </div>
                  <div className="rounded-xl liquid-glass px-3 py-1.5 text-center">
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
                  <div className="rounded-xl liquid-glass px-3 py-1.5 text-center">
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
                  pendingStatusText={pendingStatusText}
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
        className={`relative z-30 shrink-0 px-3 pb-2.5 sm:px-6 ${
          phase === "completed" ? "mt-auto pt-1" : "pt-1"
        }`}
      >
        <div className="mx-auto max-w-4xl rounded-3xl border liquid-glass-bar px-4 py-2">
          <div className="flex flex-col gap-1.5">
            {isTypingMode &&
              ((phase === "active" && activeQuestion) ||
                phase === "setup_exam") && (
              <div className="flex items-end gap-2 pb-1">
                <textarea
                  rows={2}
                  value={typedDraft}
                  onChange={(e) => setTypedDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmitTypedAnswer();
                    }
                  }}
                  placeholder={
                    phase === "setup_exam"
                      ? 'Type your exam name (e.g. "UPSC", "State PSC", "Bank PO", "SSC")…'
                      : "Type your interview response (Enter to submit)…"
                  }
                  className="flex-1 resize-none rounded-2xl border border-stone-300/80 bg-white/85 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  disabled={!typedDraft.trim() || micState === "processing"}
                  onClick={() => void handleSubmitTypedAnswer()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-stone-900 px-3.5 text-xs font-bold text-amber-300 hover:bg-stone-800 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTypingMode(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-2xl liquid-glass-subtle text-stone-600 hover:text-stone-900"
                  aria-label="Close typed answer box"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <AudioWaveform micState={micState} stream={activeMicStream} />
            <div className="flex items-center justify-between gap-2">
              <div className="w-24 sm:w-36 flex items-center justify-start gap-1">
                {phase === "active" && activeQuestion ? (
                  <>
                    <button
                      type="button"
                      disabled={micState === "processing"}
                      onClick={() => void handleRephraseCurrent()}
                      className="inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-white/70 disabled:opacity-50"
                      aria-label="Rephrase question"
                    >
                      <HelpCircle className="h-4 w-4" />
                      <span>Rephrase</span>
                    </button>
                    <button
                      type="button"
                      disabled={micState === "processing"}
                      onClick={() => void handleToggleTypingMode()}
                      className={`inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                        isTypingMode
                          ? "bg-amber-100/90 text-amber-900"
                          : "text-stone-700 hover:bg-white/70"
                      }`}
                      aria-label="Type response instead of speaking"
                    >
                      <Keyboard className="h-4 w-4" />
                      <span>Type</span>
                    </button>
                  </>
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
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !autoSubmitOnPause;
                        setAutoSubmitOnPause(next);
                        saveStudioPrefs({ autoSubmitOnPause: next });
                      }}
                      className={`inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-medium transition-colors ${
                        autoSubmitOnPause
                          ? "bg-amber-100/90 text-amber-900"
                          : "text-stone-600 hover:bg-white/70"
                      }`}
                      title="Toggle hands-free auto-send after 4.5s silence"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>{autoSubmitOnPause ? "Auto-send" : "Tap-send"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={micState === "processing"}
                      onClick={() => void handleToggleTypingMode()}
                      className={`inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                        isTypingMode
                          ? "bg-amber-100/90 text-amber-900"
                          : "text-stone-700 hover:bg-white/70"
                      }`}
                      aria-label="Type exam name instead of speaking"
                    >
                      <Keyboard className="h-4 w-4" />
                      <span>Type</span>
                    </button>
                  </>
                )}
              </div>

              <MicOrb
                micState={micState}
                hintText={micHintText}
                elapsedSeconds={elapsedSeconds}
                maxSeconds={MAX_ANSWER_SECONDS}
                onPress={handleMicOrbPress}
              />

              <div className="w-24 sm:w-36 flex justify-end">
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
