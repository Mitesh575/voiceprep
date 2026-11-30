"use client";

import type { LanguageCode, UncertainWord } from "@/types/interview";
import { LOCALES } from "@/data/locale";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSttSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export type SttErrorCode =
  | "mic_denied"
  | "no_mic"
  | "network"
  | "unsupported"
  | "aborted"
  | "unknown";

export interface SttResultPayload {
  finalText: string;
  interimText: string;
  uncertainWords: UncertainWord[];
  avgConfidence: number;
}

/**
 * Ranks available browser SpeechSynthesis voices so natural neural/online
 * voices are preferred over robotic legacy local OS voices.
 */
function scoreVoice(voice: SpeechSynthesisVoice, bcp47: string): number {
  const vLang = voice.lang.toLowerCase();
  const target = bcp47.toLowerCase();
  const base = target.split("-")[0];
  const name = voice.name.toLowerCase();

  if (vLang !== target && !vLang.startsWith(base)) {
    return -1;
  }

  let score = vLang === target ? 50 : 20;

  // Strongly prefer neural / online / Google voices
  if (/(online.*natural|natural|neural)/i.test(name)) score += 120;
  else if (/google/i.test(name)) score += 95;
  else if (!voice.localService) score += 60;

  // Slightly deprioritize older flat Windows SAPI voices when better options exist
  if (/(david|zira|mark|ravi|heera|kalpana|valluvar)/i.test(name) && voice.localService) {
    score -= 25;
  }

  return score;
}

function pickPanelVoice(
  voices: SpeechSynthesisVoice[],
  bcp47: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const score = scoreVoice(voice, bcp47);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return best;
}

export interface SpeakResult {
  played: boolean;
  stopped: boolean;
  autoplayBlocked: boolean;
}

const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

let activeSpeakCancel: (() => void) | null = null;
let activeTtsAudio: HTMLAudioElement | null = null;
let activeTtsAbort: AbortController | null = null;
let sharedAudioPlayer: HTMLAudioElement | null = null;
let speechEpoch = 0;
const neuralAudioCache = new Map<string, string>();
const inFlightTtsRequests = new Map<string, Promise<string | null>>();

/**
 * Call inside a user click/tap (e.g. clicking "Start mock room" or mic button)
 * so Chrome/Safari/Edge preserve audio autoplay permission across SPA navigation.
 */
export function unlockAudioPlayback(): void {
  if (typeof window === "undefined") return;
  try {
    if (!sharedAudioPlayer) {
      sharedAudioPlayer = new Audio();
    }
    if (!sharedAudioPlayer.src || sharedAudioPlayer.paused) {
      sharedAudioPlayer.src = SILENT_WAV_DATA_URI;
      sharedAudioPlayer.volume = 0;
      void sharedAudioPlayer
        .play()
        .then(() => {
          if (sharedAudioPlayer && sharedAudioPlayer.src === SILENT_WAV_DATA_URI) {
            sharedAudioPlayer.pause();
            sharedAudioPlayer.volume = 1;
          }
        })
        .catch(() => {
          if (sharedAudioPlayer) sharedAudioPlayer.volume = 1;
        });
    }
  } catch {
    // Ignore unlock failures
  }
}

export function stopPanelSpeech(): void {
  speechEpoch += 1;
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio.currentTime = 0;
    activeTtsAudio = null;
  }
  if (activeSpeakCancel) {
    activeSpeakCancel();
    activeSpeakCancel = null;
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

async function playAudioUrl(
  url: string,
  epoch: number,
  onPlaybackStart?: () => void
): Promise<{ ok: boolean; stopped: boolean; autoplayBlocked: boolean }> {
  if (epoch !== speechEpoch) {
    return { ok: true, stopped: true, autoplayBlocked: false };
  }

  return new Promise((resolve) => {
    let settled = false;
    let startedNotified = false;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const notifyStart = () => {
      if (startedNotified) return;
      startedNotified = true;
      onPlaybackStart?.();
    };

    const audio = sharedAudioPlayer ?? new Audio();
    sharedAudioPlayer = audio;
    audio.volume = 1;
    audio.src = url;
    activeTtsAudio = audio;

    const finish = (
      ok: boolean,
      stopped: boolean,
      autoplayBlocked: boolean
    ) => {
      if (settled) return;
      settled = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      audio.onended = null;
      audio.onerror = null;
      audio.onloadedmetadata = null;
      if (activeTtsAudio === audio) {
        activeTtsAudio = null;
      }
      activeSpeakCancel = null;
      resolve({ ok, stopped, autoplayBlocked });
    };

    activeSpeakCancel = () => {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek reset error before metadata
      }
      finish(true, true, false);
    };

    const scheduleMaxTimeout = (ms: number) => {
      if (safetyTimer) clearTimeout(safetyTimer);
      safetyTimer = setTimeout(() => {
        audio.pause();
        finish(true, false, false);
      }, ms);
    };

    scheduleMaxTimeout(35000);
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        scheduleMaxTimeout(Math.ceil((audio.duration + 3) * 1000));
      }
    };

    audio.onended = () => finish(true, false, false);
    audio.onerror = () => finish(false, epoch !== speechEpoch, false);
    audio
      .play()
      .then(() => {
        if (epoch !== speechEpoch) {
          audio.pause();
          try {
            audio.currentTime = 0;
          } catch {
            // Ignore seek reset
          }
          finish(true, true, false);
          return;
        }
        notifyStart();
      })
      .catch((err: unknown) => {
        const isAutoplayBlocked =
          err instanceof DOMException
            ? err.name === "NotAllowedError"
            : err instanceof Error && err.name === "NotAllowedError";
        if (isAutoplayBlocked) {
          notifyStart();
        }
        finish(false, epoch !== speechEpoch, isAutoplayBlocked);
      });
  });
}

async function fetchNeuralAudioUrl(
  text: string,
  language: LanguageCode,
  options?: {
    geminiKey?: string;
    sarvamKey?: string;
    voiceName?: string;
    sarvamSpeaker?: string;
  },
  abortSignal?: AbortSignal
): Promise<string | null> {
  if (!text.trim()) return null;
  if (abortSignal?.aborted) return null;
  const voice = options?.voiceName || "Charon";
  const sarvamSpeaker = options?.sarvamSpeaker || "shubh";
  const cacheKey = `${language}::${sarvamSpeaker}::${voice}::${text}`;

  const cachedUrl = neuralAudioCache.get(cacheKey);
  if (cachedUrl) return cachedUrl;

  const existingPromise = inFlightTtsRequests.get(cacheKey);
  if (existingPromise) return existingPromise;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  const onExternalAbort = () => controller.abort();
  abortSignal?.addEventListener("abort", onExternalAbort, { once: true });

  const requestPromise = (async () => {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (options?.geminiKey?.trim()) {
        headers["x-gemini-key"] = options.geminiKey.trim();
      }
      if (options?.sarvamKey?.trim()) {
        headers["x-sarvam-key"] = options.sarvamKey.trim();
      }

      const res = await fetch("/api/tts", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text,
          language,
          voiceName: voice,
          sarvamSpeaker,
        }),
        signal: controller.signal,
      });

      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob || blob.size < 100) return null;

      const url = URL.createObjectURL(blob);
      neuralAudioCache.set(cacheKey, url);
      return url;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
      abortSignal?.removeEventListener("abort", onExternalAbort);
      inFlightTtsRequests.delete(cacheKey);
    }
  })();

  inFlightTtsRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

export async function prefetchPanelSpeech(
  text: string,
  language: LanguageCode,
  options?: {
    tryNeuralTts?: boolean;
    geminiKey?: string;
    sarvamKey?: string;
    voiceName?: string;
    sarvamSpeaker?: string;
  }
): Promise<void> {
  if (!options?.tryNeuralTts || !text.trim()) return;
  await fetchNeuralAudioUrl(text, language, options);
}

async function tryNeuralServerTts(
  text: string,
  language: LanguageCode,
  options: {
    geminiKey?: string;
    sarvamKey?: string;
    voiceName?: string;
    sarvamSpeaker?: string;
    onPlaybackStart?: () => void;
  } | undefined,
  epoch: number,
  abortSignal: AbortSignal
): Promise<{ handled: boolean; stopped: boolean; autoplayBlocked: boolean }> {
  const url = await fetchNeuralAudioUrl(text, language, options, abortSignal);
  if (epoch !== speechEpoch) {
    return { handled: true, stopped: true, autoplayBlocked: false };
  }
  if (!url) {
    return { handled: false, stopped: false, autoplayBlocked: false };
  }
  const res = await playAudioUrl(url, epoch, options?.onPlaybackStart);
  return {
    handled: res.ok || res.autoplayBlocked,
    stopped: res.stopped,
    autoplayBlocked: res.autoplayBlocked,
  };
}

export async function speakAsPanel(
  text: string,
  language: LanguageCode,
  options?: {
    tryNeuralTts?: boolean;
    geminiKey?: string;
    sarvamKey?: string;
    voiceName?: string;
    sarvamSpeaker?: string;
    onPlaybackStart?: () => void;
  }
): Promise<SpeakResult> {
  if (!text.trim()) {
    options?.onPlaybackStart?.();
    return { played: true, stopped: false, autoplayBlocked: false };
  }

  stopPanelSpeech();
  const myEpoch = speechEpoch;
  const controller = new AbortController();
  activeTtsAbort = controller;

  if (options?.tryNeuralTts) {
    const neuralRes = await tryNeuralServerTts(
      text,
      language,
      options,
      myEpoch,
      controller.signal
    );
    if (activeTtsAbort === controller) {
      activeTtsAbort = null;
    }
    if (neuralRes.stopped || myEpoch !== speechEpoch) {
      return { played: false, stopped: true, autoplayBlocked: false };
    }
    if (neuralRes.autoplayBlocked) {
      return { played: false, stopped: false, autoplayBlocked: true };
    }
    if (neuralRes.handled) {
      return { played: true, stopped: false, autoplayBlocked: false };
    }
  } else if (activeTtsAbort === controller) {
    activeTtsAbort = null;
  }

  if (myEpoch !== speechEpoch || !isSpeechSynthesisSupported()) {
    if (myEpoch === speechEpoch) {
      options?.onPlaybackStart?.();
    }
    return {
      played: false,
      stopped: myEpoch !== speechEpoch,
      autoplayBlocked: false,
    };
  }

  const bcp47 = LOCALES[language].bcp47;
  const synth = window.speechSynthesis;

  // Ensure voices are loaded before speaking on Chrome/Android
  let voices = synth.getVoices();
  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 400);
      synth.onvoiceschanged = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    if (myEpoch !== speechEpoch) {
      return { played: false, stopped: true, autoplayBlocked: false };
    }
    voices = synth.getVoices();
  }

  if (myEpoch !== speechEpoch) {
    return { played: false, stopped: true, autoplayBlocked: false };
  }

  return new Promise<SpeakResult>((resolve) => {
    let settled = false;
    let startedNotified = false;
    let livenessTimer: ReturnType<typeof setInterval> | null = null;
    let maxTimeout: ReturnType<typeof setTimeout> | null = null;
    let sawSpeaking = false;

    const notifyStart = () => {
      if (startedNotified) return;
      startedNotified = true;
      options?.onPlaybackStart?.();
    };

    const finish = (result: SpeakResult) => {
      if (settled) return;
      settled = true;
      if (livenessTimer) clearInterval(livenessTimer);
      if (maxTimeout) clearTimeout(maxTimeout);
      activeSpeakCancel = null;
      resolve(result);
    };

    activeSpeakCancel = () =>
      finish({ played: false, stopped: true, autoplayBlocked: false });

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = bcp47;
    // Keep pitch at 1.0 and rate natural so OS SAPI voices don't distort
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    const chosenVoice = pickPanelVoice(voices, bcp47);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }

    const startedAt = Date.now();
    // Safety fallback timeout in case mobile Chrome hangs onend
    const wordEstimate = Math.max(4, text.split(/\s+/).length);
    maxTimeout = setTimeout(
      () => finish({ played: sawSpeaking, stopped: false, autoplayBlocked: false }),
      Math.max(8000, wordEstimate * 650)
    );

    // If browser silently blocks or drops SpeechSynthesis without firing onend/onerror,
    // recover within ~1.4s instead of freezing the UI for 15+ seconds.
    livenessTimer = setInterval(() => {
      if (synth.speaking || synth.pending) {
        sawSpeaking = true;
        notifyStart();
        return;
      }
      if (Date.now() - startedAt > 1400) {
        notifyStart();
        finish({
          played: sawSpeaking,
          stopped: false,
          autoplayBlocked: !sawSpeaking,
        });
      }
    }, 400);

    utterance.onstart = () => {
      sawSpeaking = true;
      notifyStart();
    };
    utterance.onend = () =>
      finish({ played: true, stopped: false, autoplayBlocked: false });
    utterance.onerror = (ev) => {
      notifyStart();
      finish({
        played: false,
        stopped: ev.error === "interrupted" || ev.error === "canceled",
        autoplayBlocked: ev.error === "not-allowed",
      });
    };

    try {
      synth.speak(utterance);
    } catch {
      notifyStart();
      finish({ played: false, stopped: false, autoplayBlocked: true });
    }
  });
}

export class WebSpeechSttController {
  private recognition: SpeechRecognitionLike | null = null;
  private isStoppingManually = false;
  private keepAliveTimer: ReturnType<typeof setTimeout> | null = null;
  private finalSegments: { text: string; confidence: number }[] = [];
  private latestInterim = "";
  private consecutiveErrors = 0;

  start(options: {
    language: LanguageCode;
    keepAlive?: boolean;
    onUpdate: (payload: SttResultPayload) => void;
    onError: (code: SttErrorCode, message: string) => void;
    onEnd: (finalPayload: SttResultPayload) => void;
  }): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      options.onError(
        "unsupported",
        "Web Speech recognition is not supported in this browser."
      );
      return false;
    }

    this.abort();
    this.isStoppingManually = false;
    this.finalSegments = [];
    this.latestInterim = "";
    this.consecutiveErrors = 0;

    const buildPayload = (): SttResultPayload => {
      const words: UncertainWord[] = [];
      let globalWordIdx = 0;
      let confidenceSum = 0;
      let confidenceCount = 0;

      const joinedFinal = this.finalSegments
        .map((seg) => {
          const segWords = seg.text.trim().split(/\s+/).filter(Boolean);
          if (seg.confidence > 0) {
            confidenceSum += seg.confidence;
            confidenceCount += 1;
          }
          for (const w of segWords) {
            if (seg.confidence > 0 && seg.confidence < 0.78) {
              words.push({
                word: w,
                confidence: Number(seg.confidence.toFixed(2)),
                index: globalWordIdx,
              });
            }
            globalWordIdx += 1;
          }
          return seg.text.trim();
        })
        .filter(Boolean)
        .join(" ");

      return {
        finalText: joinedFinal,
        interimText: this.latestInterim.trim(),
        uncertainWords: words,
        avgConfidence:
          confidenceCount > 0 ? confidenceSum / confidenceCount : 1,
      };
    };

    const spawnInstance = (): boolean => {
      const rec = new Ctor();
      rec.lang = LOCALES[options.language].bcp47;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        this.consecutiveErrors = 0;
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const alt = result[0];
          if (!alt) continue;
          if (result.isFinal) {
            this.finalSegments.push({
              text: alt.transcript,
              confidence: typeof alt.confidence === "number" ? alt.confidence : 1,
            });
          } else {
            interim += `${alt.transcript} `;
          }
        }
        this.latestInterim = interim;
        options.onUpdate(buildPayload());
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const err = event.error;
        if (err === "no-speech") {
          return;
        }
        if (err === "aborted") {
          if (!this.isStoppingManually) {
            this.consecutiveErrors += 1;
            if (this.consecutiveErrors >= 2) {
              this.isStoppingManually = true;
            }
            options.onError("aborted", "Listening was interrupted.");
          }
          return;
        }
        if (err === "not-allowed" || err === "service-not-allowed") {
          this.isStoppingManually = true;
          options.onError("mic_denied", "Microphone access denied.");
          return;
        }
        if (err === "audio-capture") {
          this.isStoppingManually = true;
          options.onError("no_mic", "No microphone hardware was detected.");
          return;
        }
        if (err === "network") {
          this.isStoppingManually = true;
          options.onError("network", "Speech recognition network error.");
          return;
        }
        this.consecutiveErrors += 1;
        if (this.consecutiveErrors >= 2) {
          this.isStoppingManually = true;
        }
        options.onError("unknown", event.message || `Speech error: ${err}`);
      };

      rec.onend = () => {
        this.recognition = null;

        // If Chrome fires onend spontaneously mid-answer while keepAlive is active,
        // preserve captured segments and seamlessly restart recognition.
        if (options.keepAlive && !this.isStoppingManually) {
          if (this.latestInterim.trim()) {
            this.finalSegments.push({
              text: this.latestInterim.trim(),
              confidence: 0.9,
            });
            this.latestInterim = "";
            options.onUpdate(buildPayload());
          }
          this.keepAliveTimer = setTimeout(() => {
            if (!this.isStoppingManually && !spawnInstance()) {
              this.keepAliveTimer = setTimeout(() => {
                if (!this.isStoppingManually) {
                  spawnInstance();
                }
              }, 250);
            }
          }, 80);
          return;
        }

        const payload = buildPayload();
        if (!payload.finalText && payload.interimText) {
          payload.finalText = payload.interimText;
          payload.interimText = "";
        }
        options.onEnd(payload);
      };

      try {
        this.recognition = rec;
        rec.start();
        return true;
      } catch {
        this.recognition = null;
        return false;
      }
    };

    const ok = spawnInstance();
    if (!ok) {
      options.onError("unknown", "Could not start microphone recognition.");
    }
    return ok;
  }

  stop(): SttResultPayload {
    this.isStoppingManually = true;
    if (this.keepAliveTimer) {
      clearTimeout(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    const finalText = this.finalSegments
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join(" ");
    const snapshot: SttResultPayload = {
      finalText: finalText || this.latestInterim.trim(),
      interimText: "",
      uncertainWords: [],
      avgConfidence: 1,
    };
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    return snapshot;
  }

  abort(): void {
    this.isStoppingManually = true;
    if (this.keepAliveTimer) {
      clearTimeout(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // Ignore abort errors
      }
      this.recognition = null;
    }
  }
}
