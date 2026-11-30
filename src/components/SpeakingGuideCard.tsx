"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, Volume2 } from "lucide-react";
import type { LanguageCode } from "@/types/interview";

interface SpeakingGuideCardProps {
  language: LanguageCode;
  isSpeaking: boolean;
  onSpeakTip: (text: string) => void;
}

const GUIDE_COPY: Record<
  LanguageCode,
  {
    title: string;
    subtitle: string;
    listenLabel: string;
    spokenAudioTip: string;
    points: Array<{ label: string; detail: string }>;
  }
> = {
  en: {
    title: "How to Talk to the Panel (4-Point Clarity Guide)",
    subtitle: "Optional speaking framework before you start",
    listenLabel: "Hear 15s Guide",
    spokenAudioTip:
      "Here is how to sound clear in front of an interview panel. First, give your direct answer in the opening sentence. Second, support it with one real example. Third, pause silently for one second instead of saying um or basically. And fourth, speak calmly around 130 words per minute.",
    points: [
      {
        label: "1. Lead with your point",
        detail: "Answer directly in Sentence 1 before giving background.",
      },
      {
        label: "2. Give 1 real example",
        detail: "One district or practical example beats vague theory.",
      },
      {
        label: "3. Pause, don't fill",
        detail: "Take a 1-second silent breath instead of saying um or basically.",
      },
      {
        label: "4. Calm, balanced tone",
        detail: "Keep 120–150 WPM and stay respectful under follow-ups.",
      },
    ],
  },
  hi: {
    title: "पैनल से स्पष्ट कैसे बात करें (4-सूत्री गाइड)",
    subtitle: "शुरू करने से पहले बोलने की शैली के सुझाव",
    listenLabel: "15 सेकंड में सुनें",
    spokenAudioTip:
      "पैनल के सामने स्पष्ट बोलने के चार नियम हैं। पहला, अपने पहले वाक्य में सीधा उत्तर दें। दूसरा, अपनी बात के साथ एक वास्तविक उदाहरण जोड़ें। तीसरा, अम या मतलब बोलने की जगह एक सेकंड शांत विराम लें। और चौथा, शांत व विनम्र स्वर में बोलें।",
    points: [
      {
        label: "1. पहले मुख्य उत्तर दें",
        detail: "पृष्ठभूमि से पहले पहले ही वाक्य में मुख्य बात कहें।",
      },
      {
        label: "2. एक ठोस उदाहरण",
        detail: "किताबी परिभाषा से बेहतर एक ज़मीनी उदाहरण दें।",
      },
      {
        label: "3. विराम लें, फिलर नहीं",
        detail: "'अम' या 'मतलब' के बजाय 1 सेकंड चुप रहकर सोचें।",
      },
      {
        label: "4. शांत और विनम्र स्वर",
        detail: "120–150 WPM की गति रखें और फॉलो-अप पर सहज रहें।",
      },
    ],
  },
  ta: {
    title: "நேர்முகக் குழுவிடம் தெளிவாகப் பேசுவது எப்படி (4 விதிகள்)",
    subtitle: "தொடங்கும் முன் பேசும் முறைக்கான வழிகாட்டி",
    listenLabel: "15 வினாடி வழிகாட்டி",
    spokenAudioTip:
      "நேர்முகக் குழுவிடம் தெளிவாகப் பேச நான்கு வழிகள் உள்ளன. முதலாவது, முதல் வாக்கியத்திலேயே நேரடிப் பதிலைச் சொல்லுங்கள். இரண்டாவது, ஒரு நடைமுறை உதாரணம் கொடுங்கள். மூன்றாவது, அதாவது அல்லது உம் என்பதற்குப் பதிலாக ஒரு நொடி அமைதியாக நிறுத்துங்கள். நான்காவது, அமைதியான குரலில் பேசுங்கள்.",
    points: [
      {
        label: "1. நேரடிப் பதில் முதலில்",
        detail: "முதல் வாக்கியத்திலேயே மையக் கருத்தைக் கூறுங்கள்.",
      },
      {
        label: "2. ஒரு நடைமுறை உதாரணம்",
        detail: "பொதுவான கருத்தை விட ஒரு மாவட்ட உதாரணம் சிறந்தது.",
      },
      {
        label: "3. இடைச்சொல் தவிர்க்கவும்",
        detail: "'அதாவது' அல்லது 'um' என்பதற்குப் பதிலாக 1 நொடி நிறுத்தவும்.",
      },
      {
        label: "4. அமைதியான சீரான குரல்",
        detail: "நிமிடத்திற்கு 120–150 சொற்கள் வேகத்தில் மரியாதையாகப் பேசவும்.",
      },
    ],
  },
};

export function SpeakingGuideCard({
  language,
  isSpeaking,
  onSpeakTip,
}: SpeakingGuideCardProps) {
  const [expanded, setExpanded] = useState(false);
  const copy = GUIDE_COPY[language];

  return (
    <div className="h-full rounded-2xl liquid-glass p-4 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex flex-1 items-center gap-2.5 text-left"
          aria-expanded={expanded}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {copy.title}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {copy.subtitle}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isSpeaking}
            onClick={() => onSpeakTip(copy.spokenAudioTip)}
            className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-400 hover:bg-slate-800 disabled:opacity-50"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{copy.listenLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-full p-1 text-slate-500 hover:bg-white/70"
            aria-label={expanded ? "Collapse guide" : "Expand guide"}
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-slate-200/70">
          {copy.points.map((pt) => (
            <div
              key={pt.label}
              className="rounded-xl liquid-glass-subtle p-2.5"
            >
              <p className="text-xs font-bold text-slate-900">{pt.label}</p>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                {pt.detail}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-slate-200/60">
          {copy.points.map((pt) => (
            <button
              key={pt.label}
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-xl liquid-glass-subtle px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-700 hover:bg-white/90 truncate"
            >
              {pt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
