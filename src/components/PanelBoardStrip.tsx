"use client";

import { Briefcase, Landmark, Scale, Volume2 } from "lucide-react";
import { LOCALES } from "@/data/locale";
import type { LanguageCode, MicState, TopicCategory } from "@/types/interview";

export interface PanelMemberInfo {
  id: "chair" | "policy" | "ethics";
  name: string;
  role: string;
  voiceName: "Charon" | "Kore" | "Puck";
  sarvamSpeaker: "shubh" | "shreya" | "ratan";
  topics: TopicCategory[];
}

export const PANEL_MEMBERS: PanelMemberInfo[] = [
  {
    id: "chair",
    name: "Dr. A. Sharma",
    role: "Board Chair · Background",
    voiceName: "Charon",
    sarvamSpeaker: "shubh",
    topics: ["background", "hobbies_motivation"],
  },
  {
    id: "policy",
    name: "Ms. M. Nair",
    role: "Member · Affairs & District",
    voiceName: "Kore",
    sarvamSpeaker: "shreya",
    topics: ["district_state", "current_affairs"],
  },
  {
    id: "ethics",
    name: "Shri R. Verma",
    role: "Member · Ethics & Dilemmas",
    voiceName: "Puck",
    sarvamSpeaker: "ratan",
    topics: ["situational_ethics"],
  },
];

export function getPanelistForTopic(topic?: TopicCategory): PanelMemberInfo {
  if (!topic) return PANEL_MEMBERS[0];
  return (
    PANEL_MEMBERS.find((m) => m.topics.includes(topic)) ?? PANEL_MEMBERS[0]
  );
}

interface PanelBoardStripProps {
  activeTopic?: TopicCategory;
  coveredTopics: TopicCategory[];
  micState: MicState;
  language: LanguageCode;
  compact?: boolean;
}

const ALL_TOPICS: TopicCategory[] = [
  "background",
  "district_state",
  "current_affairs",
  "situational_ethics",
  "hobbies_motivation",
];

export function PanelBoardStrip({
  activeTopic,
  coveredTopics,
  micState,
  language,
  compact = false,
}: PanelBoardStripProps) {
  const activePanelist = getPanelistForTopic(activeTopic);
  const locale = LOCALES[language];

  const iconFor = (id: PanelMemberInfo["id"]) => {
    if (id === "chair") return <Landmark className="h-4 w-4" />;
    if (id === "policy") return <Briefcase className="h-4 w-4" />;
    return <Scale className="h-4 w-4" />;
  };

  return (
    <div
      className={`rounded-2xl liquid-glass flex flex-col ${
        compact ? "p-2.5 gap-2" : "p-3.5 gap-3"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          3-Member Mock Interview Board
        </span>
        {!compact && (
          <span className="text-[11px] font-medium text-slate-500">
            Distinct voices per topic
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {PANEL_MEMBERS.map((member) => {
          const isCurrent = activeTopic
            ? member.id === activePanelist.id
            : member.id === "chair";
          const isSpeakingNow = isCurrent && micState === "panel_speaking";

          return (
            <div
              key={member.id}
              className={`relative rounded-xl transition-all border ${
                compact ? "p-2" : "p-2.5"
              } ${
                isSpeakingNow
                  ? "bg-slate-900 text-white border-amber-400 shadow-md"
                  : isCurrent && activeTopic
                    ? "bg-slate-900/90 text-white border-slate-700"
                    : "liquid-glass-subtle text-slate-800"
              }`}
            >
              <div
                className={`flex items-center justify-between gap-1 ${
                  compact ? "mb-1" : "mb-1.5"
                }`}
              >
                <div
                  className={`flex items-center justify-center rounded-lg ${
                    compact ? "h-6 w-6" : "h-7 w-7"
                  } ${
                    isCurrent && (activeTopic || isSpeakingNow)
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-slate-900/10 text-slate-700"
                  }`}
                >
                  {iconFor(member.id)}
                </div>
                {isSpeakingNow && (
                  <Volume2 className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                )}
              </div>
              <p className="text-xs font-bold truncate">{member.name}</p>
              <p
                className={`text-[10px] leading-tight mt-0.5 truncate ${
                  isCurrent && (activeTopic || isSpeakingNow)
                    ? "text-slate-300"
                    : "text-slate-500"
                }`}
              >
                {member.role}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {ALL_TOPICS.map((topic) => {
          const isCovered = coveredTopics.includes(topic);
          const isActive = activeTopic === topic;
          return (
            <span
              key={topic}
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                isActive
                  ? "bg-amber-600 text-white"
                  : isCovered
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    : "bg-white/70 text-slate-500 border border-slate-200/80"
              }`}
            >
              {locale.topicNames[topic]}
            </span>
          );
        })}
      </div>
    </div>
  );
}
