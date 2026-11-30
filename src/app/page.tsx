"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Headphones,
  MessageSquareWarning,
  MicOff,
  Settings2,
  Sparkles,
  TrendingUp,
  UserCheck,
  Volume2,
  WifiOff,
} from "lucide-react";
import { AudioWaveform } from "@/components/AudioWaveform";
import { BackdropLayer } from "@/components/BackdropLayer";
import { MicOrb } from "@/components/MicOrb";
import { PanelBoardStrip } from "@/components/PanelBoardStrip";
import { ProgressDrawer } from "@/components/ProgressDrawer";
import { SettingsModal } from "@/components/SettingsModal";
import { SpeakingGuideCard } from "@/components/SpeakingGuideCard";
import { LOCALES } from "@/data/locale";
import { AnswerAudioRecorder } from "@/lib/audio-wav";
import { clearSessions, loadSessions } from "@/lib/session-store";
import {
  isWebSpeechSttSupported,
  speakAsPanel,
  stopPanelSpeech,
  unlockAudioPlayback,
  WebSpeechSttController,
  type SttErrorCode,
  type SttResultPayload,
} from "@/lib/speech";
import { loadStudioPrefs, saveStudioPrefs } from "@/lib/studio-prefs";
import { parseVoiceCommand } from "@/lib/voice-commands";
import type {
  CapabilitiesStatus,
  ExamType,
  LanguageCode,
  MicState,
  SessionRecord,
  SttProviderMode,
} from "@/types/interview";

export default function HomePage() {
  const router = useRouter();

  const [language, setLanguage] = useState<LanguageCode>("en");
  const [micState, setMicState] = useState<MicState>("idle");
  const [candidateProfile, setCandidateProfile] = useState("");

  // Capabilities & settings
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

  // UI & status
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [isProgressOpen, setIsProgressOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [webSpeechAvailable, setWebSpeechAvailable] = useState(true);
  const [activeMicStream, setActiveMicStream] = useState<MediaStream | null>(
    null
  );
  const [heardPreview, setHeardPreview] = useState("");
  const [audioCheckState, setAudioCheckState] = useState<
    "idle" | "checking" | "ready" | "error"
  >("idle");
  const [audioCheckLevel, setAudioCheckLevel] = useState(0);
  const [audioCheckMessage, setAudioCheckMessage] = useState<string | null>(
    null
  );

  // Refs for callbacks
  const languageRef = useRef(language);
  const micStateRef = useRef(micState);
  const sttModeRef = useRef(sttMode);
  const capabilitiesRef = useRef(capabilities);
  const customGeminiKeyRef = useRef(customGeminiKey);
  const customWisprKeyRef = useRef(customWisprKey);
  const customSarvamKeyRef = useRef(customSarvamKey);
  const candidateProfileRef = useRef(candidateProfile);
  const targetQuestionsRef = useRef(targetQuestions);
  const autoSubmitRef = useRef(autoSubmitOnPause);

  useEffect(() => {
    languageRef.current = language;
    micStateRef.current = micState;
    sttModeRef.current = sttMode;
    capabilitiesRef.current = capabilities;
    customGeminiKeyRef.current = customGeminiKey;
    customWisprKeyRef.current = customWisprKey;
    customSarvamKeyRef.current = customSarvamKey;
    candidateProfileRef.current = candidateProfile;
    targetQuestionsRef.current = targetQuestions;
    autoSubmitRef.current = autoSubmitOnPause;
  }, [
    language,
    micState,
    sttMode,
    capabilities,
    customGeminiKey,
    customWisprKey,
    customSarvamKey,
    candidateProfile,
    targetQuestions,
    autoSubmitOnPause,
  ]);

  const sttControllerRef = useRef<WebSpeechSttController | null>(null);
  const audioRecorderRef = useRef<AnswerAudioRecorder | null>(null);
  const latestPayloadRef = useRef<SttResultPayload>({
    finalText: "",
    interimText: "",
    uncertainWords: [],
    avgConfidence: 1,
  });
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFinalizingRef = useRef(false);
  const audioCheckCleanupRef = useRef<(() => void) | null>(null);

  const locale = LOCALES[language];

  const stopAudioTest = useCallback((resetStatus = false) => {
    audioCheckCleanupRef.current?.();
    audioCheckCleanupRef.current = null;
    setActiveMicStream(null);
    setAudioCheckLevel(0);
    if (resetStatus) {
      setAudioCheckState("idle");
      setAudioCheckMessage(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    sttControllerRef.current = new WebSpeechSttController();
    audioRecorderRef.current = new AnswerAudioRecorder();

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const prefs = loadStudioPrefs();
      setLanguage(prefs.language);
      setCandidateProfile(prefs.candidateProfile);
      setTargetQuestions(prefs.targetQuestions);
      setAutoSubmitOnPause(prefs.autoSubmitOnPause);
      setCustomGeminiKey(prefs.customGeminiKey);
      setCustomWisprKey(prefs.customWisprKey);
      setCustomSarvamKey(prefs.customSarvamKey);
      setSttMode(prefs.customWisprKey ? "wispr_flow" : prefs.sttMode);

      setSessions(loadSessions());
      setWebSpeechAvailable(isWebSpeechSttSupported());
      setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);
    });

    fetch("/api/capabilities")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CapabilitiesStatus | null) => {
        if (!data || cancelled) return;
        setCapabilities(data);
        if (data.wisprConfigured) {
          setSttMode("wispr_flow");
        }
      })
      .catch(() => undefined);

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      cancelled = true;
      if (autoStopTimerRef.current) clearTimeout(autoStopTimerRef.current);
      audioCheckCleanupRef.current?.();
      audioCheckCleanupRef.current = null;
      stopPanelSpeech();
      sttControllerRef.current?.abort();
      audioRecorderRef.current?.abort();
      audioRecorderRef.current?.releaseStream();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const persistPrefsAndGo = useCallback(
    (chosenExam?: ExamType, chosenLang?: LanguageCode) => {
      stopAudioTest(false);
      unlockAudioPlayback();
      stopPanelSpeech();
      sttControllerRef.current?.abort();
      audioRecorderRef.current?.abort();
      audioRecorderRef.current?.releaseStream();
      const nextLang = chosenLang ?? languageRef.current;
      saveStudioPrefs({
        language: nextLang,
        exam: chosenExam ?? "upsc",
        candidateProfile: candidateProfileRef.current,
        targetQuestions: targetQuestionsRef.current,
        autoSubmitOnPause: autoSubmitRef.current,
        sttMode: sttModeRef.current,
        customGeminiKey: customGeminiKeyRef.current,
        customWisprKey: customWisprKeyRef.current,
        customSarvamKey: customSarvamKeyRef.current,
      });

      const params = new URLSearchParams({
        autostart: "1",
        lang: nextLang,
      });
      if (chosenExam) {
        params.set("exam", chosenExam);
      }
      router.push(`/interview?${params.toString()}`);
    },
    [router, stopAudioTest]
  );

  const runAudioMicCheck = useCallback(async () => {
    if (audioCheckState === "checking") {
      stopAudioTest(true);
      return;
    }

    if (micStateRef.current === "listening") return;
    stopPanelSpeech();
    unlockAudioPlayback();
    setMicError(null);
    setAudioCheckState("checking");
    setAudioCheckLevel(0);
    setAudioCheckMessage("Playing speaker chime & listening — say a word…");

    // 1. Play pleasant 2-note Web Audio speaker chime immediately
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const chimeCtx = new AudioCtx();
        const now = chimeCtx.currentTime;
        const playTone = (freq: number, start: number, dur: number) => {
          const osc = chimeCtx.createOscillator();
          const gain = chimeCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + start);
          gain.gain.setValueAtTime(0.001, now + start);
          gain.gain.exponentialRampToValueAtTime(0.11, now + start + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
          osc.connect(gain);
          gain.connect(chimeCtx.destination);
          osc.start(now + start);
          osc.stop(now + start + dur);
        };
        playTone(523.25, 0, 0.16);
        playTone(659.25, 0.14, 0.22);
        setTimeout(() => void chimeCtx.close().catch(() => undefined), 700);
      }
    } catch {
      // Ignore chime errors; continue with mic check
    }

    // 2. Capture live microphone permission + RMS meter for 3.5 seconds
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setAudioCheckState("error");
      setAudioCheckMessage("Microphone API unavailable in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      setActiveMicStream(stream);
      let peakRms = 0;
      let meterCtx: AudioContext | null = null;
      let pollId: ReturnType<typeof setInterval> | null = null;
      let doneTimer: ReturnType<typeof setTimeout> | null = null;

      const finishCheck = (passed: boolean) => {
        if (pollId) clearInterval(pollId);
        if (doneTimer) clearTimeout(doneTimer);
        for (const t of stream.getTracks()) {
          t.stop();
        }
        if (meterCtx) void meterCtx.close().catch(() => undefined);
        audioCheckCleanupRef.current = null;
        setActiveMicStream(null);
        setAudioCheckLevel(0);
        setAudioCheckState(passed ? "ready" : "error");
        setAudioCheckMessage(
          passed
            ? "Speaker & mic working — you are ready to start."
            : "Mic connected, but very low input. Speak closer or check OS mic level."
        );
      };

      audioCheckCleanupRef.current = () => {
        if (pollId) clearInterval(pollId);
        if (doneTimer) clearTimeout(doneTimer);
        for (const t of stream.getTracks()) {
          t.stop();
        }
        if (meterCtx) void meterCtx.close().catch(() => undefined);
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        meterCtx = new AudioCtx();
        const source = meterCtx.createMediaStreamSource(stream);
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);

        pollId = setInterval(() => {
          analyser.getByteTimeDomainData(samples);
          let sumSq = 0;
          for (let i = 0; i < samples.length; i += 1) {
            const norm = (samples[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / samples.length);
          if (rms > peakRms) peakRms = rms;
          const pct = Math.min(100, Math.round(rms * 420));
          setAudioCheckLevel(pct);
          if (rms > 0.025) {
            setAudioCheckMessage("Voice detected cleanly — completing check…");
          }
        }, 120);
      }

      doneTimer = setTimeout(() => {
        finishCheck(peakRms > 0.008 || stream.getAudioTracks().length > 0);
      }, 3200);
    } catch (err) {
      const errName = err instanceof Error ? err.name : "";
      setAudioCheckState("error");
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicError(LOCALES[languageRef.current].micDeniedBody);
        setAudioCheckMessage("Microphone permission denied in browser.");
      } else {
        setAudioCheckMessage(
          "No microphone detected — you can still use Type Answer inside the room."
        );
      }
    }
  }, [audioCheckState, stopAudioTest]);

  const speakTip = useCallback(async (text: string) => {
    const customGemKey = customGeminiKeyRef.current.trim();
    const customSarvKey = customSarvamKeyRef.current.trim();
    const canUseNeuralTts =
      capabilitiesRef.current.sarvamConfigured ||
      capabilitiesRef.current.geminiConfigured ||
      Boolean(customSarvKey) ||
      Boolean(customGemKey);

    setMicState("panel_speaking");
    await speakAsPanel(text, languageRef.current, {
      tryNeuralTts: canUseNeuralTts,
      geminiKey: customGemKey || undefined,
      sarvamKey: customSarvKey || undefined,
      voiceName: "Charon",
      sarvamSpeaker: "shubh",
    });
    if (micStateRef.current === "panel_speaking") {
      setMicState("idle");
    }
  }, []);

  const finalizeLaunchCommand = useCallback(async () => {
    if (isFinalizingRef.current) return;
    isFinalizingRef.current = true;
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }

    const snapshot = sttControllerRef.current?.stop();
    await audioRecorderRef.current?.stop(false);
    setActiveMicStream(null);
    setMicState("idle");
    setHeardPreview("");
    isFinalizingRef.current = false;

    const spoken = (
      latestPayloadRef.current.finalText ||
      latestPayloadRef.current.interimText ||
      snapshot?.finalText ||
      ""
    ).trim();

    if (!spoken) {
      await speakTip(LOCALES[languageRef.current].noSpeechHeard);
      return;
    }

    const cmd = parseVoiceCommand(spoken, { phase: "idle" });
    if (cmd.type === "switch_language") {
      setLanguage(cmd.language);
      saveStudioPrefs({ language: cmd.language });
      persistPrefsAndGo(undefined, cmd.language);
      return;
    }
    if (cmd.type === "start_interview") {
      persistPrefsAndGo(cmd.exam, cmd.language ?? languageRef.current);
      return;
    }
    persistPrefsAndGo(undefined, languageRef.current);
  }, [persistPrefsAndGo, speakTip]);

  const startVoiceLaunch = useCallback(async () => {
    if (micStateRef.current === "listening") return;
    stopAudioTest(false);
    stopPanelSpeech();
    setMicError(null);

    if (sttModeRef.current === "web_speech" && !isWebSpeechSttSupported()) {
      setStatusNotice(LOCALES[languageRef.current].unsupportedBrowserNotice);
      return;
    }

    isFinalizingRef.current = false;
    latestPayloadRef.current = {
      finalText: "",
      interimText: "",
      uncertainWords: [],
      avgConfidence: 1,
    };
    setHeardPreview("");
    setMicState("listening");

    try {
      await audioRecorderRef.current?.start(false);
      setActiveMicStream(audioRecorderRef.current?.getStream() ?? null);
    } catch (err) {
      const errName = err instanceof Error ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicError(LOCALES[languageRef.current].micDeniedBody);
        setMicState("idle");
        return;
      }
    }

    if (sttModeRef.current === "web_speech") {
      const ok = sttControllerRef.current?.start({
        language: languageRef.current,
        onUpdate: (payload) => {
          latestPayloadRef.current = payload;
          const text = (payload.finalText || payload.interimText).trim();
          setHeardPreview(text);
          if (text) {
            if (autoStopTimerRef.current) clearTimeout(autoStopTimerRef.current);
            const quick = parseVoiceCommand(text, { phase: "idle" });
            const delayMs =
              payload.finalText && quick.type !== "answer" ? 500 : 1100;
            autoStopTimerRef.current = setTimeout(() => {
              if (micStateRef.current === "listening") {
                void finalizeLaunchCommand();
              }
            }, delayMs);
          }
        },
        onError: (code: SttErrorCode, msg: string) => {
          if (code === "mic_denied") {
            audioRecorderRef.current?.abort();
            setMicError(LOCALES[languageRef.current].micDeniedBody);
            setMicState("idle");
          } else if (code === "no_mic") {
            audioRecorderRef.current?.abort();
            setMicError(msg);
            setMicState("idle");
          }
        },
        onEnd: () => {
          if (
            micStateRef.current === "listening" &&
            !isFinalizingRef.current
          ) {
            void finalizeLaunchCommand();
          }
        },
      });
      if (!ok) {
        audioRecorderRef.current?.abort();
        setMicState("idle");
      }
    }
  }, [finalizeLaunchCommand, stopAudioTest]);

  const handleMicOrbPress = useCallback(() => {
    unlockAudioPlayback();
    if (micState === "panel_speaking") {
      stopPanelSpeech();
      setMicState("idle");
      return;
    }
    if (micState === "listening") {
      void finalizeLaunchCommand();
      return;
    }
    void startVoiceLaunch();
  }, [finalizeLaunchCommand, micState, startVoiceLaunch]);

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
      if (wisprKey.trim() || capabilities.wisprConfigured) {
        setSttMode("wispr_flow");
      } else {
        setSttMode("web_speech");
      }
    },
    [capabilities.wisprConfigured]
  );

  const micHintText = useMemo(() => {
    if (micState === "listening") {
      return heardPreview ? `"${heardPreview}"` : locale.listeningLabel;
    }
    if (micState === "panel_speaking") return locale.speakingLabel;
    return locale.tapToStartHint;
  }, [heardPreview, locale, micState]);

  const isGeminiReady =
    capabilities.geminiConfigured || Boolean(customGeminiKey.trim());
  const isSarvamReady =
    capabilities.sarvamConfigured || Boolean(customSarvamKey.trim());

  return (
    <div className="relative isolate min-h-dvh flex flex-col bg-transparent text-stone-900">
      <BackdropLayer />

      {/* Sticky Floating Header */}
      <header className="sticky top-0 z-30 px-3 pt-2.5 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 rounded-2xl border liquid-glass-bar px-3.5 sm:px-5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-stone-900 text-amber-400 font-bold text-sm shadow-xs">
              VP
            </div>
            <div className="min-w-0">
              <span className="font-bold tracking-tight text-stone-900 text-sm sm:text-base">
                VoicePrep
              </span>
              <p className="text-[10px] text-stone-500 hidden sm:block truncate">
                {isGeminiReady
                  ? "Gemini AI Panel"
                  : "Local Practice Mode (Zero-Key)"}{" "}
                ·{" "}
                {isSarvamReady
                  ? "Sarvam Indian TTS"
                  : isGeminiReady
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
                  onClick={() => {
                    setLanguage(code);
                    saveStudioPrefs({ language: code });
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                    language === code
                      ? "bg-stone-900 text-amber-400 shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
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
              {(isGeminiReady ||
                isSarvamReady ||
                capabilities.wisprConfigured ||
                customWisprKey) && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Aligned Setup Studio */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-3 sm:px-6 pt-3.5 pb-4 flex flex-col gap-3.5">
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
                    void startVoiceLaunch();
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

        {/* Row 1: Equal-height Hero + Exam Cards | 3-Member Panel + DAF Context */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 flex">
            <div className="w-full rounded-3xl liquid-glass p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/90 px-3 py-1 text-[11px] font-bold text-amber-900 border border-amber-200/80">
                    <Sparkles className="h-3.5 w-3.5" />
                    Voice-First Mock Panel · {locale.nativeLabel}
                  </div>
                  <span className="rounded-full liquid-glass-subtle px-2.5 py-1 text-[11px] font-semibold text-stone-700">
                    {targetQuestions} Questions · Detailed Report
                  </span>
                </div>

                <h1 className="text-2xl sm:text-[30px] font-extrabold tracking-tight text-stone-900 leading-[1.16]">
                  Practise answering a real panel aloud before interview day.
                </h1>
                <p className="mt-2.5 text-sm text-stone-600 leading-relaxed">
                  {locale.tagline}. Tap the microphone below and say{" "}
                  <span className="font-semibold text-stone-900">
                    &ldquo;Start interview&rdquo;
                  </span>{" "}
                  to enter the live interview room — or select an exam below.
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(["upsc", "state_psc", "bank_po"] as ExamType[]).map(
                    (examKey) => (
                      <button
                        key={examKey}
                        type="button"
                        onClick={() => persistPrefsAndGo(examKey, language)}
                        className="group flex items-center justify-between rounded-2xl liquid-glass-subtle px-3.5 py-3 text-left transition-all hover:bg-white/90 hover:shadow-sm active:scale-[0.99]"
                      >
                        <div>
                          <p className="text-xs font-bold text-stone-900">
                            {locale.examNames[examKey]}
                          </p>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            Start mock room
                          </p>
                        </div>
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 transition-transform group-hover:scale-110" />
                      </button>
                    )
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-semibold text-stone-500 mr-1">
                    Try saying:
                  </span>
                  {[
                    '"Start interview"',
                    '"Interview shuru karo"',
                    '"UPSC in Hindi"',
                    '"TNPSC"',
                    '"Bank PO"',
                  ].map((phrase) => (
                    <span
                      key={phrase}
                      className="rounded-full bg-stone-900/5 border border-stone-300/70 px-2.5 py-0.5 font-mono text-[11px] text-stone-700"
                    >
                      {phrase}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <PanelBoardStrip
              coveredTopics={[]}
              micState={micState}
              language={language}
              compact
            />

            <div className="flex-1 rounded-2xl liquid-glass p-4 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-700">
                    <UserCheck className="h-4 w-4 text-amber-600" />
                    Optional DAF Context
                  </div>
                  <span className="text-[10px] font-medium text-stone-500">
                    Skip for voice-only
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-snug mb-2.5">
                  Pick a background tag or enter your degree/district so the
                  panel personalizes questions.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Engineering",
                    "Agriculture",
                    "Arts & Humanities",
                    "Commerce",
                    "Working Professional",
                  ].map((tag) => {
                    const active = candidateProfile.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          const next = candidateProfile === tag ? "" : tag;
                          setCandidateProfile(next);
                          saveStudioPrefs({ candidateProfile: next });
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? "bg-stone-900 text-amber-400"
                            : "liquid-glass-subtle text-stone-700 hover:bg-white/90"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                value={candidateProfile}
                onChange={(e) => {
                  setCandidateProfile(e.target.value);
                  saveStudioPrefs({ candidateProfile: e.target.value });
                }}
                placeholder="Optional: e.g. B.Sc Agriculture, Varanasi"
                className="rounded-xl border border-stone-300/80 bg-white/80 px-3 py-2 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                aria-label="Optional background or district"
              />
            </div>
          </div>
        </div>

        {/* Row 2: Equal-height Speaking Guide | Coaching & Progress Snapshot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 flex">
            <div className="w-full h-full">
              <SpeakingGuideCard
                language={language}
                isSpeaking={micState === "panel_speaking"}
                onSpeakTip={(txt) => void speakTip(txt)}
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-2xl liquid-glass p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-700">
                  <TrendingUp className="h-4 w-4 text-emerald-700" />
                  Coaching &amp; Progress
                </div>
                <button
                  type="button"
                  onClick={() => setIsProgressOpen(true)}
                  className="text-[11px] font-semibold text-amber-800 hover:underline"
                >
                  View History ({sessions.length})
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl liquid-glass-subtle p-2.5">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-stone-800">
                    <MessageSquareWarning className="h-3.5 w-3.5 text-amber-600" />
                    Grammar &amp; Fillers
                  </div>
                  <p className="text-[10px] text-stone-500 mt-0.5">
                    Per-answer fixes + EN/HI/TA
                  </p>
                </div>
                <div className="rounded-xl liquid-glass-subtle p-2.5">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-stone-800">
                    <Activity className="h-3.5 w-3.5 text-indigo-600" />
                    120–150 WPM Gauge
                  </div>
                  <p className="text-[10px] text-stone-500 mt-0.5">
                    Spoken &amp; visual report
                  </p>
                </div>
              </div>

              <div className="rounded-xl liquid-glass-subtle px-3 py-2 flex items-center justify-between text-xs">
                {sessions.length > 0 ? (
                  <>
                    <span className="text-stone-600">
                      Latest:{" "}
                      <strong className="text-stone-900">
                        {(LOCALES[sessions[0].language] ?? LOCALES.en)
                          .examNames[sessions[0].exam] ?? sessions[0].exam}
                      </strong>
                    </span>
                    <span className="rounded-full bg-stone-900 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                      {sessions[0].overallScore}/10 · {sessions[0].fillerCount}{" "}
                      fillers
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-stone-600">
                    Complete your first mock to unlock session trend charts.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto flex flex-wrap items-center justify-center gap-2">
          <p className="inline-flex items-center gap-1.5 rounded-full liquid-glass-amber px-3.5 py-1.5 text-center text-[11px] font-semibold text-amber-950">
            <Headphones className="h-3.5 w-3.5 text-amber-800 shrink-0" />
            <span>
              Use headphones for better experience — prevents speaker echo and improves voice pickup.
            </span>
          </p>
          <p className="rounded-full liquid-glass px-4 py-1.5 text-center text-[11px] font-medium text-stone-600">
            {locale.sampleDisclaimer}
          </p>
        </div>
      </main>

      {/* Bottom Voice Launch Dock (cleanly anchored in-flow below cards so nothing ever overlaps) */}
      <footer className="relative z-20 mt-auto px-3 pt-1 pb-4 sm:px-6">
        <div className="mx-auto max-w-4xl rounded-3xl border liquid-glass-bar px-4 py-2.5">
          <div className="flex flex-col gap-1.5">
            {audioCheckMessage && (
              <div
                className={`mx-auto inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium ${
                  audioCheckState === "ready"
                    ? "bg-emerald-100/90 text-emerald-900 border border-emerald-300/70"
                    : audioCheckState === "error"
                      ? "bg-amber-100/90 text-amber-900 border border-amber-300/70"
                      : "bg-stone-900/90 text-amber-300"
                }`}
              >
                {audioCheckState === "ready" && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                )}
                <span>{audioCheckMessage}</span>
                {audioCheckState === "checking" && (
                  <span className="font-mono text-[10px] text-amber-200">
                    {audioCheckLevel}%
                  </span>
                )}
              </div>
            )}

            <AudioWaveform
              micState={audioCheckState === "checking" ? "listening" : micState}
              stream={activeMicStream}
            />
            <div className="flex items-center justify-between gap-2">
              <div className="w-28 sm:w-44 flex items-center justify-start gap-1">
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
                  <span className="whitespace-nowrap">
                    {autoSubmitOnPause ? "Auto-send" : "Tap-send"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void runAudioMicCheck()}
                  className={`inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-medium transition-colors ${
                    audioCheckState === "checking"
                      ? "bg-amber-100/90 text-amber-900"
                      : audioCheckState === "ready"
                        ? "bg-emerald-100/80 text-emerald-900"
                        : "text-stone-600 hover:bg-white/70"
                  }`}
                  title="Test speaker chime & live microphone input before starting"
                >
                  <Headphones className="h-4 w-4" />
                  <span className="whitespace-nowrap">
                    {audioCheckState === "checking"
                      ? "Testing…"
                      : audioCheckState === "ready"
                        ? "Audio OK"
                        : "Test Audio"}
                  </span>
                </button>
              </div>

              <MicOrb
                micState={micState}
                hintText={micHintText}
                elapsedSeconds={0}
                onPress={handleMicOrbPress}
              />

              <div className="w-28 sm:w-44 flex justify-end">
                <button
                  type="button"
                  onClick={() => persistPrefsAndGo(undefined, language)}
                  className="whitespace-nowrap inline-flex items-center gap-1 rounded-full bg-stone-900/5 hover:bg-stone-900/10 px-3 py-1.5 text-[11px] font-semibold text-stone-700"
                >
                  <span>Enter Room</span>
                  <span aria-hidden="true">→</span>
                </button>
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
