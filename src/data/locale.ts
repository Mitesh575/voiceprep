import type { ExamType, LanguageCode, TopicCategory } from "@/types/interview";

export interface LocaleStrings {
  code: LanguageCode;
  bcp47: string;
  wisprIso: string;
  nativeLabel: string;
  shortLabel: string;
  tagline: string;
  tapToStartHint: string;
  tapToStopHint: string;
  tapToSelectExamHint: string;
  listeningLabel: string;
  speakingLabel: string;
  processingLabel: string;
  welcomeAskExam: string;
  examUnrecognized: string;
  confirmExamStart: (examLabel: string, targetCount: number) => string;
  silenceTakeTime: string;
  silenceRephrase: string;
  noSpeechHeard: string;
  noisyRepeat: string;
  rambleInterrupt: string;
  endSessionIntro: string;
  noAnswersYet: string;
  replayingAnswers: string;
  noAudioRecorded: string;
  micDeniedTitle: string;
  micDeniedBody: string;
  offlineNotice: string;
  unsupportedBrowserNotice: string;
  sampleDisclaimer: string;
  examNames: Record<ExamType, string>;
  topicNames: Record<TopicCategory, string>;
}

export const LOCALES: Record<LanguageCode, LocaleStrings> = {
  en: {
    code: "en",
    bcp47: "en-IN",
    wisprIso: "en",
    nativeLabel: "English (India)",
    shortLabel: "EN",
    tagline: "Voice-first mock panel for public service interviews",
    tapToStartHint: 'Tap mic & say "Start interview"',
    tapToStopHint: "Tap mic when finished answering",
    tapToSelectExamHint: 'Say your exam (e.g. "UPSC", "State PSC", "Bank PO") or type below',
    listeningLabel: "Listening to your answer…",
    speakingLabel: "Panel is speaking… (tap to skip)",
    processingLabel: "Panel is reviewing your response…",
    welcomeAskExam:
      "Good morning and welcome to VoicePrep. Before we begin, which exam are you preparing for? You can say UPSC, State PSC, Bank PO, or any other exam.",
    examUnrecognized:
      "Sorry, I did not catch the exam name. Please say UPSC, State PSC, or Bank PO.",
    confirmExamStart: (examLabel, targetCount) =>
      `Got it, ${examLabel}. I will ask you ${targetCount} questions like a real interview panel, including follow-ups. Answer out loud. Ready? Let us begin.`,
    silenceTakeTime: "Take your time.",
    silenceRephrase: "Would you like me to rephrase the question?",
    noSpeechHeard:
      "I did not hear anything clearly. Tap the mic and speak whenever you are ready.",
    noisyRepeat:
      "Sorry, I did not catch that clearly. Could you repeat your answer?",
    rambleInterrupt: "Thank you, let us move on.",
    endSessionIntro:
      "That is the end of this mock session. Here is your feedback.",
    noAnswersYet:
      "Let us record at least one answer before generating your feedback report.",
    replayingAnswers: "Playing back your recorded answers from this session.",
    noAudioRecorded:
      "No audio recording was captured in this session. Please check microphone permissions.",
    micDeniedTitle: "Microphone access is needed",
    micDeniedBody:
      "Microphone access is needed for this app. Please allow microphone permission in your browser settings and tap Retry.",
    offlineNotice:
      "You appear to be offline. Local Practice Mode is still available if browser voice works, or reconnect for AI follow-ups.",
    unsupportedBrowserNotice:
      "Browser speech recognition works best in Chrome or Edge on desktop/Android. You can also connect a Wispr Flow API key in Settings.",
    sampleDisclaimer:
      "Sample practice questions & AI coaching only — not affiliated with UPSC, TNPSC, IBPS, or any official exam body.",
    examNames: {
      upsc: "UPSC Civil Services",
      state_psc: "State PSC",
      bank_po: "Bank PO",
    },
    topicNames: {
      background: "Personal Background",
      district_state: "District & State",
      current_affairs: "Current Affairs",
      situational_ethics: "Situational Dilemma",
      hobbies_motivation: "Motivation & Hobbies",
    },
  },
  hi: {
    code: "hi",
    bcp47: "hi-IN",
    wisprIso: "hi",
    nativeLabel: "हिन्दी",
    shortLabel: "हिं",
    tagline: "सरकारी सेवा साक्षात्कार के लिए वॉइस मॉक अभ्यास",
    tapToStartHint: 'माइक दबाएँ और बोलें "Interview shuru karo"',
    tapToStopHint: "उत्तर पूरा होने पर माइक दबाएँ",
    tapToSelectExamHint: 'अपनी परीक्षा बोलें (जैसे "UPSC", "State PSC", "Bank PO") या टाइप करें',
    listeningLabel: "आपका उत्तर सुना जा रहा है…",
    speakingLabel: "पैनल बोल रहा है… (आगे बढ़ने के लिए दबाएँ)",
    processingLabel: "पैनल आपके उत्तर की समीक्षा कर रहा है…",
    welcomeAskExam:
      "VoicePrep में आपका स्वागत है। शुरू करने से पहले बताएँ, आप किस परीक्षा की तैयारी कर रहे हैं — जैसे UPSC, State PSC, Bank PO, या कोई अन्य परीक्षा?",
    examUnrecognized:
      "क्षमा करें, परीक्षा का नाम स्पष्ट नहीं हुआ। कृपया UPSC, State PSC, या Bank PO बोलें।",
    confirmExamStart: (examLabel, targetCount) =>
      `ठीक है, ${examLabel}। मैं एक वास्तविक पैनल की तरह आपसे ${targetCount} प्रश्न और फॉलो-अप पूछूँगा। पूरे आत्मविश्वास से बोलकर उत्तर दें। चलिए शुरू करते हैं।`,
    silenceTakeTime: "कोई बात नहीं, थोड़ा समय लें।",
    silenceRephrase: "क्या आप चाहते हैं कि मैं प्रश्न को सरल शब्दों में दोहराऊँ?",
    noSpeechHeard:
      "कोई स्पष्ट आवाज़ नहीं मिली। जब आप तैयार हों तो माइक दबाकर बोलें।",
    noisyRepeat:
      "क्षमा करें, शोर के कारण स्पष्ट सुनाई नहीं दिया। कृपया अपना उत्तर दोहराएँ।",
    rambleInterrupt: "धन्यवाद, अब हम अगले प्रश्न पर चलते हैं।",
    endSessionIntro:
      "यह मॉक साक्षात्कार यहीं समाप्त होता है। अब आपका फीडबैक सुनें।",
    noAnswersYet:
      "फीडबैक रिपोर्ट बनाने से पहले कम से कम एक उत्तर बोलकर रिकॉर्ड करें।",
    replayingAnswers: "इस सत्र के आपके रिकॉर्ड किए गए उत्तर सुनाए जा रहे हैं।",
    noAudioRecorded:
      "इस सत्र में ऑडियो रिकॉर्ड नहीं हो सका। कृपया माइक्रोफ़ोन अनुमति जांचें।",
    micDeniedTitle: "माइक्रोफ़ोन की अनुमति आवश्यक है",
    micDeniedBody:
      "इस ऐप के लिए माइक्रोफ़ोन एक्सेस ज़रूरी है। कृपया ब्राउज़र सेटिंग्स में अनुमति दें और पुनः प्रयास करें।",
    offlineNotice:
      "इंटरनेट कनेक्शन उपलब्ध नहीं है। आप ऑफ़लाइन लोकल प्रैक्टिस मोड का उपयोग कर सकते हैं।",
    unsupportedBrowserNotice:
      "ब्राउज़र स्पीच रिकॉग्निशन Chrome या Edge पर सबसे अच्छा चलता है। आप सेटिंग्स में Wispr Flow API कुंजी भी जोड़ सकते हैं।",
    sampleDisclaimer:
      "केवल अभ्यास के लिए नमूना प्रश्न — UPSC, राज्य PSC या किसी आधिकारिक परीक्षा संस्था से संबद्ध नहीं।",
    examNames: {
      upsc: "UPSC सिविल सेवा",
      state_psc: "राज्य PSC",
      bank_po: "बैंक PO",
    },
    topicNames: {
      background: "व्यक्तिगत पृष्ठभूमि",
      district_state: "ज़िला एवं राज्य",
      current_affairs: "समसामयिक मुद्दे",
      situational_ethics: "परिस्थितिजन्य निर्णय",
      hobbies_motivation: "रुचि एवं प्रेरणा",
    },
  },
  ta: {
    code: "ta",
    bcp47: "ta-IN",
    wisprIso: "ta",
    nativeLabel: "தமிழ்",
    shortLabel: "தமி",
    tagline: "அரசுத் தேர்வு நேர்முகப் பயிற்சிக்கான குரல் தளம்",
    tapToStartHint: 'மைக்கைத் தட்டி "Start interview" அல்லது "Interview aarambikkavum" எனக் கூறவும்',
    tapToStopHint: "பதில் முடிந்ததும் மைக்கைத் தட்டவும்",
    tapToSelectExamHint: 'உங்கள் தேர்வைச் சொல்லுங்கள் (எ.கா. "UPSC", "TNPSC", "Bank PO")',
    listeningLabel: "உங்கள் பதில் கேட்கப்படுகிறது…",
    speakingLabel: "குழு பேசுகிறது… (தவிர்க்க தட்டவும்)",
    processingLabel: "குழு உங்கள் பதிலை ஆய்வு செய்கிறது…",
    welcomeAskExam:
      "VoicePrep-க்கு வரவேற்கிறோம். தொடங்குவதற்கு முன், நீங்கள் எந்தத் தேர்வுக்குத் தயாராகிறீர்கள் — UPSC, State PSC, Bank PO, அல்லது வேறு தேர்வா?",
    examUnrecognized:
      "மன்னிக்கவும், தேர்வு பெயர் தெளிவாகக் கேட்கவில்லை. தயவுசெய்து UPSC, State PSC, அல்லது Bank PO எனக் கூறவும்.",
    confirmExamStart: (examLabel, targetCount) =>
      `சரி, ${examLabel}. உண்மையான நேர்முகக் குழு போல ${targetCount} கேள்விகளும் தொடர் கேள்விகளும் கேட்பேன். தெளிவாகப் பதில் சொல்லுங்கள். தொடங்கலாமா?`,
    silenceTakeTime: "பரவாயில்லை, சற்று நேரம் எடுத்துக்கொள்ளுங்கள்.",
    silenceRephrase: "கேள்வியை இன்னும் எளிமையாக மீண்டும் சொல்லட்டுமா?",
    noSpeechHeard:
      "குரல் தெளிவாகக் கேட்கவில்லை. தயாராக இருக்கும்போது மைக்கைத் தட்டிப் பேசவும்.",
    noisyRepeat:
      "மன்னிக்கவும், பின்னணி சத்தத்தால் தெளிவாகக் கேட்கவில்லை. உங்கள் பதிலை மீண்டும் கூற முடியுமா?",
    rambleInterrupt: "நன்றி, அடுத்த கேள்விக்குச் செல்லலாம்.",
    endSessionIntro:
      "இந்த மாதிரி நேர்முகப் பயிற்சி முடிவடைந்தது. இதோ உங்கள் மதிப்பீடு.",
    noAnswersYet:
      "மதிப்பீடு பெற குறைந்தது ஒரு பதிலையாவது பதிவு செய்யவும்.",
    replayingAnswers: "இந்த அமர்வில் நீங்கள் பதிவு செய்த பதில்கள் ஒலிபரப்பப்படுகின்றன.",
    noAudioRecorded:
      "இந்த அமர்வில் ஒலிப்பதிவு செய்ய முடியவில்லை. மைக்ரோஃபோன் அனுமதியைச் சரிபார்க்கவும்.",
    micDeniedTitle: "மைக்ரோஃபோன் அனுமதி தேவை",
    micDeniedBody:
      "இந்த செயலியைப் பயன்படுத்த மைக்ரோஃபோன் அனுமதி அவசியம். உலாவி அமைப்புகளில் அனுமதி அளித்து மீண்டும் முயற்சிக்கவும்.",
    offlineNotice:
      "இணைய இணைப்பு இல்லை. ஆஃப்லைன் பயிற்சி முறையில் தொடர்ந்து பயிற்சி செய்யலாம்.",
    unsupportedBrowserNotice:
      "Chrome அல்லது Edge உலாவியில் குரல் அறிதல் சிறப்பாகச் செயல்படும். அமைப்புகளில் Wispr Flow API விசையையும் சேர்க்கலாம்.",
    sampleDisclaimer:
      "மாதிரி பயிற்சி கேள்விகள் மட்டுமே — UPSC, TNPSC, IBPS அல்லது எந்த அரசு அமைப்புடனும் தொடர்புடையது அல்ல.",
    examNames: {
      upsc: "UPSC குடிமைப் பணி",
      state_psc: "மாநில PSC (TNPSC)",
      bank_po: "வங்கி PO",
    },
    topicNames: {
      background: "தனிப்பட்ட பின்னணி",
      district_state: "மாவட்டம் மற்றும் மாநிலம்",
      current_affairs: "நடப்பு நிகழ்வுகள்",
      situational_ethics: "சூழ்நிலை முடிவு",
      hobbies_motivation: "ஆர்வம் மற்றும் நோக்கம்",
    },
  },
};
