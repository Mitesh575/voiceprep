"use client";

import { useEffect, useRef, useState } from "react";
import type { MicState } from "@/types/interview";

interface AudioWaveformProps {
  micState: MicState;
  stream: MediaStream | null;
}

const BAR_COUNT = 20;
const IDLE_HEIGHTS = [
  18, 28, 22, 36, 48, 30, 56, 68, 44, 78, 62, 42, 66, 52, 34, 46, 28, 36, 22,
  18,
];

export function AudioWaveform({ micState, stream }: AudioWaveformProps) {
  const [levels, setLevels] = useState<number[]>(IDLE_HEIGHTS);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (micState === "listening" && stream) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      let ctx: AudioContext | null = null;
      let cancelled = false;

      try {
        ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          const next: number[] = [];
          for (let i = 0; i < BAR_COUNT; i += 1) {
            const binIndex = Math.min(data.length - 1, Math.floor((i / BAR_COUNT) * 18));
            const raw = data[binIndex] ?? 0;
            const pct = Math.max(16, Math.min(100, Math.round((raw / 210) * 100)));
            next.push(pct);
          }
          setLevels(next);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Ignore audio visualizer errors and keep fallback bars
      }

      return () => {
        cancelled = true;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (ctx) void ctx.close().catch(() => undefined);
      };
    }

    if (micState === "panel_speaking" || micState === "listening") {
      const timer = setInterval(() => {
        setLevels(
          Array.from({ length: BAR_COUNT }, (_, idx) => {
            const centerBoost = 1 - Math.abs(idx - BAR_COUNT / 2) / (BAR_COUNT / 2);
            return Math.round(20 + Math.random() * 68 * (0.45 + centerBoost * 0.65));
          })
        );
      }, 130);
      return () => clearInterval(timer);
    }

    const resetTimer = setTimeout(() => setLevels(IDLE_HEIGHTS), 0);
    return () => clearTimeout(resetTimer);
  }, [micState, stream]);

  const activeColor =
    micState === "listening"
      ? "bg-amber-600"
      : micState === "panel_speaking"
        ? "bg-indigo-600"
        : "bg-slate-400/50";

  return (
    <div
      aria-hidden="true"
      className="flex h-7 items-center justify-center gap-[3px]"
    >
      {levels.map((height, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full transition-all duration-100 ${activeColor}`}
          style={{
            height: `${micState === "idle" ? Math.max(20, height * 0.45) : height}%`,
          }}
        />
      ))}
    </div>
  );
}
