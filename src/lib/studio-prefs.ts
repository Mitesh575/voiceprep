"use client";

import type { ExamType, LanguageCode, SttProviderMode } from "@/types/interview";

export interface StudioPrefs {
  language: LanguageCode;
  exam: ExamType;
  candidateProfile: string;
  targetQuestions: number;
  autoSubmitOnPause: boolean;
  sttMode: SttProviderMode;
  customGeminiKey: string;
  customWisprKey: string;
  customSarvamKey: string;
}

const PREFS_KEY = "vp_studio_prefs_v1";

export const DEFAULT_STUDIO_PREFS: StudioPrefs = {
  language: "en",
  exam: "upsc",
  candidateProfile: "",
  targetQuestions: 6,
  autoSubmitOnPause: false,
  sttMode: "web_speech",
  customGeminiKey: "",
  customWisprKey: "",
  customSarvamKey: "",
};

export function loadStudioPrefs(): StudioPrefs {
  if (typeof window === "undefined") return DEFAULT_STUDIO_PREFS;
  try {
    const raw = window.sessionStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<StudioPrefs>) : {};
    return {
      ...DEFAULT_STUDIO_PREFS,
      ...parsed,
      customGeminiKey:
        parsed.customGeminiKey ??
        window.sessionStorage.getItem("vp_gemini_key") ??
        "",
      customWisprKey:
        parsed.customWisprKey ??
        window.sessionStorage.getItem("vp_wispr_key") ??
        "",
      customSarvamKey:
        parsed.customSarvamKey ??
        window.sessionStorage.getItem("vp_sarvam_key") ??
        "",
    };
  } catch {
    return DEFAULT_STUDIO_PREFS;
  }
}

export function saveStudioPrefs(partial: Partial<StudioPrefs>): StudioPrefs {
  const merged: StudioPrefs = {
    ...loadStudioPrefs(),
    ...partial,
  };
  if (typeof window === "undefined") return merged;
  try {
    window.sessionStorage.setItem(PREFS_KEY, JSON.stringify(merged));
    window.sessionStorage.setItem("vp_gemini_key", merged.customGeminiKey);
    window.sessionStorage.setItem("vp_wispr_key", merged.customWisprKey);
    window.sessionStorage.setItem("vp_sarvam_key", merged.customSarvamKey);
  } catch {
    // Ignore storage restrictions
  }
  return merged;
}
