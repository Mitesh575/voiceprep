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

let activeSpeakCancel: (() => void) | null = null;
let activeTtsAudio: HTMLAudioElement | null = null;
let activeTtsAbort: AbortController | null = null;
let speechEpoch = 0;
const neuralAudioCache = new Map<string, string>();
const inFlightTtsRequests = new Map<string, Promise<string | null>>();

export function stopPanelSpeech(): void {
  speechEpoch += 1;
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio.currentTime = 0;
    activeTtsAudio.removeAttribute("src");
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

async function playAudioUrl(url: string, epoch: number): Promise<boolean> {
  if (epoch !== speechEpoch) return true;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      activeTtsAudio = null;
      activeSpeakCancel = null;
      resolve(ok);
    };

    const audio = new Audio(url);
    activeTtsAudio = audio;
    activeSpeakCancel = () => {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute("src");
      finish(true);
    };

    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio
      .play()
      .then(() => {
        if (epoch !== speechEpoch) {
          audio.pause();
          audio.currentTime = 0;
          finish(true);
        }
      })
      .catch(() => finish(epoch !== speechEpoch));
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
  } | undefined,
  epoch: number,
  abortSignal: AbortSignal
): Promise<boolean> {
  const url = await fetchNeuralAudioUrl(text, language, options, abortSignal);
  if (epoch !== speechEpoch) return true;
  if (!url) return false;
  return playAudioUrl(url, epoch);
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
  }
): Promise<void> {
  if (!text.trim()) {
    return;
  }

  stopPanelSpeech();
  const myEpoch = speechEpoch;
  const controller = new AbortController();
  activeTtsAbort = controller;

  if (options?.tryNeuralTts) {
    const handled = await tryNeuralServerTts(
      text,
      language,
      options,
      myEpoch,
      controller.signal
    );
    if (activeTtsAbort === controller) {
      activeTtsAbort = null;
    }
    if (handled || myEpoch !== speechEpoch) return;
  } else if (activeTtsAbort === controller) {
    activeTtsAbort = null;
  }

  if (myEpoch !== speechEpoch || !isSpeechSynthesisSupported()) {
    return;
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
    if (myEpoch !== speechEpoch) return;
    voices = synth.getVoices();
  }

  if (myEpoch !== speechEpoch) return;

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      activeSpeakCancel = null;
      resolve();
    };

    activeSpeakCancel = finish;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = bcp47;
    // Keep pitch at 1.0 and rate natural so OS SAPI voices don't distort
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    const chosenVoice = pickPanelVoice(voices, bcp47);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }

    // Safety fallback timeout in case mobile Chrome hangs onend
    const wordEstimate = Math.max(4, text.split(/\s+/).length);
    const maxTimeout = setTimeout(finish, Math.max(8000, wordEstimate * 650));

    utterance.onend = () => {
      clearTimeout(maxTimeout);
      finish();
    };
    utterance.onerror = () => {
      clearTimeout(maxTimeout);
      finish();
    };

    try {
      synth.speak(utterance);
    } catch {
      clearTimeout(maxTimeout);
      finish();
    }
  });
}

export class WebSpeechSttController {
  private recognition: SpeechRecognitionLike | null = null;
  private isStoppingManually = false;
  private keepAliveTimer: ReturnType<typeof setTimeout> | null = null;
  private finalSegments: { text: string; confidence: number }[] = [];
  private latestInterim = "";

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
          options.onError("network", "Speech recognition network error.");
          return;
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
