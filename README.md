# VoicePrep — Voice-First Mock Interview Coach for Bharat

**Live App:** https://voiceprep-coach.vercel.app

VoicePrep helps candidates preparing for **UPSC**, **State PSC** (e.g., TNPSC, MPPSC, UPPCS), **Bank PO**, and other competitive/public interviews practise answering an interview panel aloud in **English (India)**, **Hindi**, or **Tamil**.

> **Zero-Key Quickstart:** VoicePrep starts and runs end-to-end **without any secret keys** using Browser Web Speech API (STT/TTS) and an adaptive Built-in Local Panel & Answer-Reconstruction Engine. Optional keys unlock **Sarvam AI `bulbul:v3`** Indian voices, **Google Gemini** dynamic follow-ups & audio STT fallback, and **Wispr Flow** 16 kHz WAV transcription.

---

## Start with One Command (Docker)

```bash
docker compose up --build
```

Then open **`http://localhost:3000`** in **Google Chrome** or **Microsoft Edge** and allow microphone permission when prompted.

*(Or run directly with Docker CLI:)*
```bash
docker build -t voiceprep . && docker run -p 3000:3000 voiceprep
```

---

## Run Locally Without Docker (Zero Secret Keys Needed)

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`**.

---

## Key Capabilities & Workflow

1. **Aligned Setup Studio (`/`):** Switch **EN / हिं / தமிழ்**, add optional DAF context tags (stream, degree, district), review the **4-Point Clarity Guide**, run a quick **Test Audio** speaker chime + live mic check, choose **2, 5, 6, or 8 questions** in Settings, and tap **Enter Room →** or the microphone to say **`"Start interview"`** (or click an exam preset card).
2. **Dedicated Live Interview Room (`/interview`):** When entering without a preset exam, the Chair greets you aloud and asks which exam or role you are preparing for (`UPSC`, `State PSC`, `Bank PO`, `SSC`, or `Common`), opens with a common background question, and tailors subsequent rounds to your stated exam. Each prompt reveals in sync as the panelist starts speaking, with **Rephrase**, **Type** fallback, **Repeat**, live WPM/filler telemetry, **120s** max turn cap, and dotted-underline tap-to-fix.
3. **Same-Page Spoken & Visual Coaching Report (`/interview`):** Automatically speaks a coaching summary aloud and displays Filler breakdown, **120–150 WPM Pace Gauge**, Structure, Clarity & Grammar scores, tailored **Priority Tip**, and **How to Talk & Sound More Confident**.
4. **Side-by-Side Answer Reconstruction:** Compares **What You Told** (+ audio replay + specific grammar fixes) right beside **You Could Say Like This** — reconstructed strictly from the candidate's own spoken details — with **"Hear Ideal Answer"** audio and reusable **"If Someone Asks Like This…"** answering rules.
5. **Local Progress History:** Saves session trends locally in browser `localStorage`.

---

## Tech Stack & Architecture

- **Frontend:** Next.js 16 (App Router, `standalone` Docker output), React 19, TypeScript, Tailwind CSS
- **Speech-to-Text (Pluggable + Automatic Fallback):**
  - **Browser Web Speech API:** Live interim captions (`en-IN`, `hi-IN`, `ta-IN`) with word-confidence tagging.
  - **Wispr Flow & Gemini Audio STT (`POST /api/stt`):** Uses Wispr Flow 16 kHz WAV (`WISPR_API_KEY`) when configured, or falls back automatically to **Gemini 2.5 Flash** audio transcription (`GEMINI_API_KEY`) if Web Speech fails or returns empty across browsers.
- **Text-to-Speech (3-Tier Waterfall):**
  - **Sarvam AI `bulbul:v3` (`SARVAM_API_KEY`, optional):** Natural Indian panelist voices (`shubh`, `shreya`, `ratan`) across `en-IN`, `hi-IN`, and `ta-IN`.
  - **Gemini Neural TTS (`GEMINI_API_KEY`, optional):** `gemini-2.5-flash-preview-tts` fallback (`Charon`, `Kore`, `Puck`).
  - **Browser `speechSynthesis` ($0 Default):** Runs offline with zero keys.
- **Interview & Answer-Reconstruction Engine (`/api/interview`, `/api/feedback`):**
  - Uses **Google Gemini** (`gemini-2.5-flash`) when configured, and falls back per-turn to **Local Adaptive Panel + Candidate-Answer Reconstruction** with zero API keys required.

### Optional Environment Variables

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Add any optional keys (never commit `.env.local`):
   ```env
   GEMINI_API_KEY=your_gemini_key_here
   GEMINI_MODEL=gemini-2.5-flash
   SARVAM_API_KEY=your_sarvam_key_here
   WISPR_API_KEY=your_wispr_flow_key_here
   ```
   Keys can also be entered temporarily inside the in-app **Settings** modal for a single browser tab.

---

## Caveats & Sample Content Notice

- Sample question banks in `src/data/question-banks.ts` are generic practice prompts created for training and are **not affiliated with or endorsed by UPSC, TNPSC, IBPS, or any official examination board**.
- Browser Web Speech API accuracy in Tamil, Hindi, and mixed-language speech varies by device/browser; Wispr Flow STT (`WISPR_API_KEY`) is recommended when available for stronger regional accent and code-switching accuracy.
- Verified background figure: in UPSC Civil Services 2025 (official PIB release), **2,736** candidates reached the Personality Test stage and **958** were recommended (~35%); final selection combines Mains (**1,750 marks**) and Personality Test (**275 marks**).
