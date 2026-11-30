"use client";

import { BarChart3, Trash2, X } from "lucide-react";
import { LOCALES } from "@/data/locale";
import type { SessionRecord } from "@/types/interview";

interface ProgressDrawerProps {
  isOpen: boolean;
  sessions: SessionRecord[];
  onClose: () => void;
  onClearHistory: () => void;
}

export function ProgressDrawer({
  isOpen,
  sessions,
  onClose,
  onClearHistory,
}: ProgressDrawerProps) {
  if (!isOpen) return null;

  const recentChronological = [...sessions].slice(0, 10).reverse();
  const avgScore =
    sessions.length > 0
      ? (
          sessions.reduce((sum, s) => sum + s.overallScore, 0) / sessions.length
        ).toFixed(1)
      : "—";
  const avgFillers =
    sessions.length > 0
      ? (
          sessions.reduce((sum, s) => sum + s.fillerCount, 0) / sessions.length
        ).toFixed(1)
      : "—";

  // SVG chart bounds
  const chartW = 320;
  const chartH = 120;
  const padX = 20;
  const padY = 16;

  const scorePoints = recentChronological.map((s, idx) => {
    const x =
      recentChronological.length === 1
        ? chartW / 2
        : padX +
          (idx / (recentChronological.length - 1)) * (chartW - padX * 2);
    const y =
      chartH - padY - ((s.overallScore - 1) / 9) * (chartH - padY * 2);
    return { x, y, s };
  });

  const maxFiller = Math.max(
    8,
    ...recentChronological.map((s) => s.fillerCount)
  );
  const fillerPoints = recentChronological.map((s, idx) => {
    const x =
      recentChronological.length === 1
        ? chartW / 2
        : padX +
          (idx / (recentChronological.length - 1)) * (chartW - padX * 2);
    const y =
      chartH - padY - (s.fillerCount / maxFiller) * (chartH - padY * 2);
    return { x, y, s };
  });

  const toPolyline = (pts: { x: number; y: number }[]) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Practice Progress"
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white/82 backdrop-blur-2xl shadow-xl border border-white/80 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Your Practice Progress
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close progress drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 text-center">
              <div className="text-xl font-extrabold text-slate-900">
                {sessions.length}
              </div>
              <div className="text-[11px] text-slate-500">Sessions</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 text-center">
              <div className="text-xl font-extrabold text-slate-900">
                {avgScore}
              </div>
              <div className="text-[11px] text-slate-500">Avg Score / 10</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200 text-center">
              <div className="text-xl font-extrabold text-slate-900">
                {avgFillers}
              </div>
              <div className="text-[11px] text-slate-500">Avg Fillers</div>
            </div>
          </div>

          {recentChronological.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">
                  Last {recentChronological.length} Sessions Trend
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-800 font-medium">
                    <span className="h-2 w-2 rounded-full bg-slate-900" /> Score
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                    <span className="h-2 w-2 rounded-full bg-amber-600" /> Fillers
                  </span>
                </div>
              </div>
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-32 overflow-visible"
                role="img"
                aria-label="Trend of overall score and filler count"
              >
                <line
                  x1={padX}
                  y1={chartH - padY}
                  x2={chartW - padX}
                  y2={chartH - padY}
                  stroke="#cbd5e1"
                  strokeWidth="1"
                />
                {scorePoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={toPolyline(scorePoints)}
                  />
                )}
                {fillerPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={toPolyline(fillerPoints)}
                  />
                )}
                {scorePoints.map((p, idx) => (
                  <circle
                    key={`sc-${idx}`}
                    cx={p.x}
                    cy={p.y}
                    r="4"
                    fill="#0f172a"
                  />
                ))}
                {fillerPoints.map((p, idx) => (
                  <circle
                    key={`fl-${idx}`}
                    cx={p.x}
                    cy={p.y}
                    r="3.5"
                    fill="#d97706"
                  />
                ))}
              </svg>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Complete your first mock interview to see score, filler word, and
              pace trends tracked locally on your device.
            </div>
          )}

          {sessions.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Saved Sessions (This Device)
                </h3>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-medium"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              </div>
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {LOCALES[s.language].examNames[s.exam]}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {LOCALES[s.language].shortLabel}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(s.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-amber-400">
                      {s.overallScore}/10
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-600">
                    <span>{s.questionCount} Qs</span>
                    <span>{s.averageWpm} WPM</span>
                    <span>{s.fillerCount} fillers</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 line-clamp-2">
                    Tip: {s.concreteTip}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
