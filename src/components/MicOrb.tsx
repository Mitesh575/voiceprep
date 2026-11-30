"use client";

import { Loader2, Mic, Square, Volume2 } from "lucide-react";
import type { MicState } from "@/types/interview";

interface MicOrbProps {
  micState: MicState;
  hintText: string;
  elapsedSeconds: number;
  maxSeconds?: number;
  disabled?: boolean;
  onPress: () => void;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function MicOrb({
  micState,
  hintText,
  elapsedSeconds,
  maxSeconds = 120,
  disabled = false,
  onPress,
}: MicOrbProps) {
  const progress = Math.min(1, elapsedSeconds / maxSeconds);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const isNearLimit = elapsedSeconds >= maxSeconds - 15;

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div className="relative flex items-center justify-center">
        {micState === "listening" && (
          <>
            <span
              aria-hidden="true"
              className="absolute h-24 w-24 rounded-full bg-amber-500/30 animate-voice-ping"
            />
            <span
              aria-hidden="true"
              className="absolute h-24 w-24 rounded-full bg-amber-500/20 animate-pulse"
            />
          </>
        )}

        {micState === "panel_speaking" && (
          <span
            aria-hidden="true"
            className="absolute h-24 w-24 rounded-full bg-indigo-500/20 animate-pulse"
          />
        )}

        {micState === "listening" && elapsedSeconds > 0 && (
          <svg
            aria-hidden="true"
            className="absolute -rotate-90 size-[98px] pointer-events-none"
            viewBox="0 0 104 104"
          >
            <circle
              cx="52"
              cy="52"
              r={radius}
              fill="none"
              stroke="rgba(226, 232, 240, 0.8)"
              strokeWidth="4"
            />
            <circle
              cx="52"
              cy="52"
              r={radius}
              fill="none"
              stroke={isNearLimit ? "#dc2626" : "#d97706"}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-300"
            />
          </svg>
        )}

        <button
          type="button"
          onClick={onPress}
          disabled={disabled || micState === "processing"}
          aria-label={hintText}
          className={`relative z-10 flex size-[76px] items-center justify-center rounded-full shadow-lg ring-4 ring-white/85 transition-all duration-200 active:scale-95 focus:outline-none focus-visible:ring-amber-400 ${
            micState === "listening"
              ? "bg-amber-600 text-white shadow-amber-600/35 hover:bg-amber-700"
              : micState === "panel_speaking"
                ? "bg-indigo-700 text-white shadow-indigo-700/30 hover:bg-indigo-800"
                : micState === "processing"
                  ? "bg-slate-700 text-slate-200 cursor-wait"
                  : "bg-slate-900 text-amber-400 shadow-slate-900/25 hover:bg-slate-800"
          } disabled:opacity-60`}
        >
          {micState === "listening" ? (
            <Square className="h-6 w-6 fill-current" />
          ) : micState === "panel_speaking" ? (
            <Volume2 className="h-7 w-7" />
          ) : micState === "processing" ? (
            <Loader2 className="h-7 w-7 animate-spin" />
          ) : (
            <Mic className="h-8 w-8" />
          )}
        </button>
      </div>

      <div className="flex flex-col items-center text-center min-h-9">
        <p className="text-xs font-medium text-slate-700 max-w-[260px] leading-snug">
          {hintText}
        </p>
        {micState === "listening" && (
          <span
            className={`mt-0.5 font-mono text-[11px] font-semibold ${
              isNearLimit ? "text-red-600" : "text-amber-700"
            }`}
          >
            {formatTimer(elapsedSeconds)} / {formatTimer(maxSeconds)}
          </span>
        )}
      </div>
    </div>
  );
}
