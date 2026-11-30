"use client";

import { KeyRound, Settings2, X } from "lucide-react";
import type {
  CapabilitiesStatus,
  SttProviderMode,
} from "@/types/interview";

interface SettingsModalProps {
  isOpen: boolean;
  capabilities: CapabilitiesStatus;
  sttMode: SttProviderMode;
  targetQuestions: number;
  autoSubmitOnPause: boolean;
  customGeminiKey: string;
  customWisprKey: string;
  customSarvamKey: string;
  onChangeSttMode: (mode: SttProviderMode) => void;
  onChangeTargetQuestions: (count: number) => void;
  onToggleAutoSubmit: (enabled: boolean) => void;
  onSaveKeys: (geminiKey: string, wisprKey: string, sarvamKey: string) => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  capabilities,
  sttMode,
  targetQuestions,
  autoSubmitOnPause,
  customGeminiKey,
  customWisprKey,
  customSarvamKey,
  onChangeSttMode,
  onChangeTargetQuestions,
  onToggleAutoSubmit,
  onSaveKeys,
  onClose,
}: SettingsModalProps) {
  if (!isOpen) return null;

  const hasGemini =
    capabilities.geminiConfigured || Boolean(customGeminiKey.trim());
  const hasWispr =
    capabilities.wisprConfigured || Boolean(customWisprKey.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Session Settings"
    >
      <div className="w-full max-w-md max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white/82 backdrop-blur-2xl shadow-xl border border-white/80 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-slate-800" />
            <h2 className="text-base font-bold text-slate-900">
              Interview & Engine Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Questions per Session
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[2, 5, 6, 8].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangeTargetQuestions(count)}
                  className={`rounded-xl py-2 text-xs sm:text-sm font-semibold border transition-colors ${
                    targetQuestions === count
                      ? "bg-slate-900 text-amber-400 border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {count} Questions
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
            <div>
              <p className="font-semibold text-slate-900">
                Hands-Free Auto-Finish
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically submit your answer after 4.5s of silence once you
                start speaking. (Off = tap mic when done.)
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoSubmitOnPause}
              onChange={(e) => onToggleAutoSubmit(e.target.checked)}
              className="mt-1 h-5 w-5 accent-amber-600 cursor-pointer"
              aria-label="Enable hands-free auto finish"
            />
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Speech-to-Text Engine
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onChangeSttMode("web_speech")}
                className={`rounded-xl p-3 text-left border transition-colors ${
                  sttMode === "web_speech"
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    Browser Web Speech API
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Zero-Key Default
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Live streaming transcript in Chrome/Edge with no API key.
                </p>
              </button>

              <button
                type="button"
                onClick={() => hasWispr && onChangeSttMode("wispr_flow")}
                disabled={!hasWispr}
                className={`rounded-xl p-3 text-left border transition-colors ${
                  sttMode === "wispr_flow"
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                } disabled:opacity-55 disabled:cursor-not-allowed`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    Wispr Flow Voice Interface API
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      hasWispr
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {hasWispr ? "Ready" : "Needs Key"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Captures 16 kHz mono WAV and transcribes via Wispr Flow API
                  with Indian exam context.
                </p>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
              <KeyRound className="h-3.5 w-3.5" />
              Optional API Keys (This Browser Tab Only)
            </div>
            <p className="text-xs text-slate-500 leading-snug">
              Not required — VoicePrep runs out-of-the-box without keys using
              Local Practice Engine ({hasGemini ? "Gemini active" : "Fallback active"}).
            </p>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">
                Gemini API Key{" "}
                {capabilities.geminiConfigured && "(Configured on server)"}
              </span>
              <input
                type="password"
                value={customGeminiKey}
                onChange={(e) =>
                  onSaveKeys(e.target.value, customWisprKey, customSarvamKey)
                }
                placeholder="Optional AIza... key"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">
                Sarvam AI API Key{" "}
                {capabilities.sarvamConfigured && "(Configured on server)"}
              </span>
              <input
                type="password"
                value={customSarvamKey}
                onChange={(e) =>
                  onSaveKeys(customGeminiKey, customWisprKey, e.target.value)
                }
                placeholder="Optional sk_... key for Indian Bulbul v3 voice"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-700">
                Wispr Flow API Key{" "}
                {capabilities.wisprConfigured && "(Configured on server)"}
              </span>
              <input
                type="password"
                value={customWisprKey}
                onChange={(e) =>
                  onSaveKeys(customGeminiKey, e.target.value, customSarvamKey)
                }
                placeholder="Optional Wispr key"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
