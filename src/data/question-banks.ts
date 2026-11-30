import type { ExamType, LanguageCode, TopicCategory } from "@/types/interview";

export interface SampleQuestionItem {
  id: string;
  topic: TopicCategory;
  question: Record<LanguageCode, string>;
  rephrased: Record<LanguageCode, string>;
  defaultFollowUp: Record<LanguageCode, string>;
}

/**
 * Sample practice question bank — explicitly generic/sample content,
 * NOT claimed as official UPSC, TNPSC, or Bank PO board questions.
 */
export const SAMPLE_QUESTION_BANKS: Record<ExamType, SampleQuestionItem[]> = {
  upsc: [
    {
      id: "upsc-bg-1",
      topic: "background",
      question: {
        en: "Tell me briefly about your educational background and why you want to join the civil services.",
        hi: "अपनी शैक्षणिक पृष्ठभूमि के बारे में संक्षेप में बताएँ और आप सिविल सेवा में क्यों आना चाहते हैं?",
        ta: "உங்கள் கல்விப் பின்னணியைப் பற்றியும், குடிமைப் பணியில் ஏன் சேர விரும்புகிறீர்கள் என்பதையும் சுருக்கமாகக் கூறவும்.",
      },
      rephrased: {
        en: "In short, what did you study, and what motivated you to choose civil services?",
        hi: "संक्षेप में बताएँ कि आपने क्या पढ़ाई की है और सिविल सेवा चुनने की मुख्य प्रेरणा क्या रही?",
        ta: "சுருக்கமாக, நீங்கள் என்ன படித்தீர்கள், இந்தப் பணியைத் தேர்ந்தெடுக்கக் காரணம் என்ன?",
      },
      defaultFollowUp: {
        en: "What specific skill from your academic degree do you think will help you most as an administrator?",
        hi: "आपकी पढ़ाई का कौन-सा एक कौशल प्रशासन में आपके सबसे ज़्यादा काम आएगा?",
        ta: "உங்கள் படிப்பில் கற்ற எந்தத் திறன் நிர்வாகப் பணியில் உங்களுக்கு மிகவும் உதவும் என நினைக்கிறீர்கள்?",
      },
    },
    {
      id: "upsc-dist-1",
      topic: "district_state",
      question: {
        en: "Describe your home district and highlight one pressing development challenge it currently faces.",
        hi: "अपने गृह ज़िले के बारे में बताएँ और वहाँ की एक बड़ी विकास चुनौती को रेखांकित करें।",
        ta: "உங்கள் சொந்த மாவட்டத்தைப் பற்றி விவரித்து, அங்குள்ள ஒரு முக்கிய வளர்ச்சிச் சவாலைக் குறிப்பிடவும்.",
      },
      rephrased: {
        en: "Which district are you from, and what is one local issue you would prioritize improving?",
        hi: "आप किस ज़िले से हैं, और वहाँ की कौन-सी एक समस्या को आप सबसे पहले सुधारना चाहेंगे?",
        ta: "நீங்கள் எந்த மாவட்டத்தைச் சேர்ந்தவர், அங்கு உடனடியாகத் தீர்க்க வேண்டிய ஒரு பிரச்சனை என்ன?",
      },
      defaultFollowUp: {
        en: "If you were posted there as a young officer with limited funds, what first step would you take in 90 days?",
        hi: "यदि सीमित बजट के साथ आपको वहाँ तैनात किया जाए, तो पहले 90 दिनों में आपका पहला कदम क्या होगा?",
        ta: "குறைந்த நிதியுடன் நீங்கள் அங்கு அதிகாரியாக நியமிக்கப்பட்டால், முதல் 90 நாட்களில் என்ன நடவடிக்கை எடுப்பீர்கள்?",
      },
    },
    {
      id: "upsc-ca-1",
      topic: "current_affairs",
      question: {
        en: "Rapid digital payments and AI tools are expanding in India. How can rural citizens benefit without getting excluded?",
        hi: "भारत में डिजिटल भुगतान और एआई तेज़ी से बढ़ रहे हैं। ग्रामीण नागरिक बिना पीछे छूटे इनका लाभ कैसे उठा सकते हैं?",
        ta: "இந்தியாவில் டிஜிட்டல் பணப் பரிவர்த்தனையும் AI தொழில்நுட்பமும் வளர்ந்து வருகின்றன. கிராமப்புற மக்கள் விடுபடாமல் பலன் பெற என்ன செய்யலாம்?",
      },
      rephrased: {
        en: "How do we make digital government services easy and safe for people in small towns and villages?",
        hi: "छोटे शहरों और गाँवों के लोगों के लिए डिजिटल सरकारी सेवाओं को आसान और सुरक्षित कैसे बनाया जाए?",
        ta: "சிறிய நகரங்கள் மற்றும் கிராம மக்களுக்கு டிஜிட்டல் சேவைகளை எளிதாகவும் பாதுகாப்பாகவும் எப்படி வழங்குவது?",
      },
      defaultFollowUp: {
        en: "What should happen when a citizen faces a network failure or biometric mismatch at a welfare centre?",
        hi: "यदि किसी कल्याण केंद्र पर नेटवर्क खराब हो या बायोमेट्रिक मिलान न हो, तो वैकल्पिक व्यवस्था क्या होनी चाहिए?",
        ta: "நலத்திட்ட மையத்தில் இணையம் செயல்படாதபோதோ கைரேகை பொருந்தாதபோதோ என்ன மாற்று ஏற்பாடு இருக்க வேண்டும்?",
      },
    },
    {
      id: "upsc-eth-1",
      topic: "situational_ethics",
      question: {
        en: "Suppose you discover a local contractor used substandard material in a school building, and a senior asks you to quietly overlook it. How will you respond?",
        hi: "मान लीजिए आपको पता चलता है कि एक स्कूल भवन में घटिया सामग्री लगी है और एक वरिष्ठ अधिकारी इसे नज़रअंदाज़ करने को कहते हैं। आप क्या करेंगे?",
        ta: "ஒரு பள்ளி கட்டிடத்தில் தரமற்ற பொருட்கள் பயன்படுத்தப்பட்டதை நீங்கள் கண்டறிகிறீர்கள்; மேலதிகாரி அதைக் கண்டுகொள்ள வேண்டாம் என்கிறார். உங்கள் முடிவு என்ன?",
      },
      rephrased: {
        en: "If pressured by a senior to approve unsafe construction at a public school, how would you handle it?",
        hi: "यदि किसी सरकारी स्कूल के असुरक्षित निर्माण को मंज़ूरी देने का दबाव हो, तो आप स्थिति को कैसे संभालेंगे?",
        ta: "தரமற்ற பள்ளி கட்டிடத்திற்கு ஒப்புதல் அளிக்க அழுத்தம் வந்தால், அதை எப்படிச் சமாளிப்பீர்கள்?",
      },
      defaultFollowUp: {
        en: "How would you document your decision while keeping the children safe without delaying the school opening unnecessarily?",
        hi: "बच्चों की सुरक्षा सुनिश्चित करते हुए आप अपने निर्णय को लिखित रूप में कैसे दर्ज करेंगे?",
        ta: "மாணவர்களின் பாதுகாப்பை உறுதிசெய்து, உங்கள் முடிவை எப்படி அதிகாரப்பூர்வமாகப் பதிவு செய்வீர்கள்?",
      },
    },
    {
      id: "upsc-hob-1",
      topic: "hobbies_motivation",
      question: {
        en: "What do you do outside exam preparation to stay balanced, and what has it taught you about teamwork or patience?",
        hi: "परीक्षा की तैयारी के अलावा संतुलन बनाए रखने के लिए आप क्या करते हैं, और इससे आपने धैर्य या टीमवर्क के बारे में क्या सीखा?",
        ta: "தேர்வு தயாரிப்பைத் தாண்டி மன அமைதிக்காக நீங்கள் என்ன செய்கிறீர்கள்? அதிலிருந்து பொறுமை அல்லது குழு மனப்பான்மை பற்றி என்ன கற்றீர்கள்?",
      },
      rephrased: {
        en: "Tell me about one hobby or daily habit of yours and one life lesson you learned from it.",
        hi: "अपनी किसी एक रुचि या आदत के बारे में बताएँ और उससे सीखी एक बात साझा करें।",
        ta: "உங்கள் பொழுதுபோக்கு ஒன்றைக் கூறி, அதிலிருந்து கற்றுக்கொண்ட ஒரு பாடத்தைச் சொல்லுங்கள்.",
      },
      defaultFollowUp: {
        en: "How has that mindset helped you recover after setbacks during preparation?",
        hi: "तैयारी के दौरान आई असफलताओं से उबरने में इस सोच ने आपकी कैसे मदद की?",
        ta: "தயாரிப்பு காலத்தில் ஏற்பட்ட சறுக்கல்களிலிருந்து மீண்டு வர அது எப்படி உதவியது?",
      },
    },
  ],
  state_psc: [
    {
      id: "psc-bg-1",
      topic: "background",
      question: {
        en: "Introduce yourself and tell us why serving in your state administration appeals to you.",
        hi: "अपना परिचय दें और बताएँ कि आप अपने राज्य प्रशासन में सेवा क्यों करना चाहते हैं?",
        ta: "உங்களைப் பற்றி அறிமுகப்படுத்தி, மாநில நிர்வாகத்தில் பணியாற்ற ஏன் விரும்புகிறீர்கள் எனக் கூறவும்.",
      },
      rephrased: {
        en: "Tell us about your family and education, and why you chose State PSC.",
        hi: "अपने परिवार और शिक्षा के बारे में बताएँ, और आपने राज्य लोक सेवा परीक्षा क्यों चुनी?",
        ta: "உங்கள் குடும்பம் மற்றும் கல்வி பற்றிச் சொல்லி, மாநில PSC தேர்வை ஏன் தேர்ந்தெடுத்தீர்கள் எனக் கூறவும்.",
      },
      defaultFollowUp: {
        en: "How does working closely at the taluk or block level motivate you differently from corporate jobs?",
        hi: "तहसील या ब्लॉक स्तर पर सीधे जनता के बीच काम करना आपको कॉर्पोरेट नौकरी से अलग कैसे प्रेरित करता है?",
        ta: "வட்டம் அல்லது ஊராட்சி அளவில் மக்களோடு இணைந்து பணியாற்றுவது உங்களுக்கு எவ்வாறு ஊக்கம் தருகிறது?",
      },
    },
    {
      id: "psc-dist-1",
      topic: "district_state",
      question: {
        en: "What is the backbone of your district's local economy, and what support do farmers or small traders need most there?",
        hi: "आपके ज़िले की स्थानीय अर्थव्यवस्था का मुख्य आधार क्या है, और वहाँ के किसानों या छोटे व्यापारियों को किस सहायता की सबसे अधिक ज़रूरत है?",
        ta: "உங்கள் மாவட்டத்தின் பொருளாதாரத்திற்கு முதுகெலும்பு எது? அங்குள்ள விவசாயிகள் அல்லது சிறு வணிகர்களுக்கு மிக அவசியமான உதவி என்ன?",
      },
      rephrased: {
        en: "How do most families earn a living in your hometown, and what bottleneck slows them down?",
        hi: "आपके शहर या गाँव में ज़्यादातर परिवार आजीविका कैसे कमाते हैं, और उनकी मुख्य बाधा क्या है?",
        ta: "உங்கள் ஊரில் பெரும்பாலான குடும்பங்களின் வாழ்வாதாரம் என்ன, அவர்களின் முக்கியத் தடை என்ன?",
      },
      defaultFollowUp: {
        en: "Can local cooperatives or state skill centres solve part of that problem within existing budgets?",
        hi: "क्या स्थानीय सहकारी समितियाँ या कौशल केंद्र मौजूदा बजट में इस समस्या का कुछ हिस्सा हल कर सकते हैं?",
        ta: "உள்ளூர் கூட்டுறவு சங்கங்கள் அல்லது திறன் மேம்பாட்டு மையங்கள் மூலம் இந்தப் பிரச்சனையைக் குறைக்க முடியுமா?",
      },
    },
    {
      id: "psc-ca-1",
      topic: "current_affairs",
      question: {
        en: "Urban water scarcity and erratic monsoons affect many states. What practical local water conservation measure works best?",
        hi: "अनियमित मानसून और जल संकट कई राज्यों को प्रभावित कर रहे हैं। स्थानीय स्तर पर जल संरक्षण का कौन-सा व्यावहारिक उपाय सबसे प्रभावी है?",
        ta: "பருவமழை மாற்றமும் குடிநீர் தட்டுப்பாடும் பல மாநிலங்களைப் பாதிக்கின்றன. உள்ளூர் அளவில் நடைமுறைக்கு ஏற்ற நீர் சேமிப்பு முறை எது?",
      },
      rephrased: {
        en: "How should local bodies prepare villages and towns for summer water shortages?",
        hi: "गर्मियों में पानी की कमी से निपटने के लिए स्थानीय निकायों को क्या तैयारी करनी चाहिए?",
        ta: "கோடைக்கால குடிநீர் தட்டுப்பாட்டைத் தவிர்க்க உள்ளாட்சி அமைப்புகள் என்ன முன்னெச்சரிக்கை எடுக்க வேண்டும்?",
      },
      defaultFollowUp: {
        en: "How would you encourage residents and panchayats to maintain tanks and rainwater harvesting structures after construction?",
        hi: "निर्माण के बाद तालाबों और वर्षा जल संचयन ढाँचों के रखरखाव में आप पंचायत और नागरिकों को कैसे जोड़ेंगे?",
        ta: "கட்டப்பட்ட நீர்நிலைகளையும் மழைநீர் சேகரிப்பு அமைப்புகளையும் மக்கள் தொடர்ந்து பராமரிக்க என்ன செய்வீர்கள்?",
      },
    },
    {
      id: "psc-eth-1",
      topic: "situational_ethics",
      question: {
        en: "During a public grievance day, an elderly citizen lacks a required document for pension due to a spelling error. How do you assist them?",
        hi: "जनसुनवाई के दौरान एक बुज़ुर्ग नागरिक के पास स्पेलिंग की गलती के कारण पेंशन का सही दस्तावेज़ नहीं है। आप उनकी मदद कैसे करेंगे?",
        ta: "மக்கள் குறைதீர் முகாமில், எழுத்துப் பிழை காரணமாக ஒரு முதியவரிடம் ஓய்வூதிய ஆவணம் சரியாக இல்லை. அவருக்கு எப்படி உதவுவீர்கள்?",
      },
      rephrased: {
        en: "If a genuine beneficiary has a minor paperwork mismatch, how do you balance rules with empathy?",
        hi: "यदि किसी पात्र व्यक्ति के कागज़ात में छोटी-सी त्रुटि हो, तो आप नियम और संवेदनशीलता के बीच संतुलन कैसे बनाएँगे?",
        ta: "உண்மையான பயனாளியின் ஆவணத்தில் சிறிய பிழை இருந்தால், விதிமுறைகளையும் மனிதநேயத்தையும் எப்படிச் சமநிலைப்படுத்துவீர்கள்?",
      },
      defaultFollowUp: {
        en: "What systemic change would prevent dozens of villagers from facing the same clerical error again?",
        hi: "भविष्य में अन्य ग्रामीणों को इसी क्लर्कियल गलती से बचाने के लिए आप क्या व्यवस्थागत सुधार करेंगे?",
        ta: "மற்ற கிராம மக்களுக்கும் இதே போன்ற பிழை வராமல் தடுக்க அலுவலக முறையில் என்ன மாற்றம் கொண்டுவருவீர்கள்?",
      },
    },
    {
      id: "psc-hob-1",
      topic: "hobbies_motivation",
      question: {
        en: "What keeps you motivated when preparing in a home environment with few peers around?",
        hi: "घर पर रहकर बिना बड़े कोचिंग माहौल के तैयारी करते समय आपको क्या प्रेरित रखता है?",
        ta: "பெரிய பயிற்சி மையங்கள் இல்லாமல் வீட்டிலிருந்தே படிக்கும்போது உங்களைத் தொடர்ந்து ஊக்கப்படுத்துவது எது?",
      },
      rephrased: {
        en: "How do you manage self-discipline and stress while studying from home?",
        hi: "घर से पढ़ाई करते समय आप अनुशासन और तनाव को कैसे संभालते हैं?",
        ta: "வீட்டிலிருந்து படிக்கும்போது நேர மேலாண்மையையும் மன அழுத்தத்தையும் எப்படிக் கையாளுகிறீர்கள்?",
      },
      defaultFollowUp: {
        en: "What advice would you give a younger student from your town starting preparation next year?",
        hi: "आपके शहर के किसी छोटे छात्र को, जो अगले साल तैयारी शुरू कर रहा है, आप क्या सलाह देंगे?",
        ta: "உங்கள் ஊரில் அடுத்த ஆண்டு தேர்வுக்குத் தயாராகத் தொடங்கும் இளைய மாணவருக்கு நீங்கள் என்ன அறிவுரை கூறுவீர்கள்?",
      },
    },
  ],
  bank_po: [
    {
      id: "bank-bg-1",
      topic: "background",
      question: {
        en: "Tell us about yourself and why you see a long-term career as a Probationary Officer in a public sector bank.",
        hi: "अपने बारे में बताएँ और आप सार्वजनिक क्षेत्र के बैंक में प्रोबेशनरी ऑफिसर के रूप में करियर क्यों बनाना चाहते हैं?",
        ta: "உங்களைப் பற்றி அறிமுகப்படுத்தி, பொதுத்துறை வங்கியில் PO பணியை ஏன் நீண்ட காலப் பணியாகத் தேர்ந்தெடுக்கிறீர்கள் எனக் கூறவும்.",
      },
      rephrased: {
        en: "What drew you toward banking, and why do you think you fit a branch officer role?",
        hi: "बैंकिंग क्षेत्र की ओर आपका रुझान कैसे हुआ, और आप ब्रांच ऑफिसर की भूमिका के लिए क्यों उपयुक्त हैं?",
        ta: "வங்கித் துறையை நோக்கி உங்களை ஈர்த்தது எது, கிளை அதிகாரி பணிக்கு நீங்கள் ஏன் பொருத்தமானவர்?",
      },
      defaultFollowUp: {
        en: "Public sector banking involves regular transfers and rural postings. How prepared are you for that?",
        hi: "सरकारी बैंकों में समय-समय पर तबादले और ग्रामीण शाखाओं में तैनाती होती है। आप इसके लिए कितने तैयार हैं?",
        ta: "பொதுத்துறை வங்கிகளில் இடமாற்றமும் கிராமப்புற கிளைப் பணியும் உண்டு. அதற்கு நீங்கள் எவ்வளவு தயாராக உள்ளீர்கள்?",
      },
    },
    {
      id: "bank-dist-1",
      topic: "district_state",
      question: {
        en: "In small towns and villages, why do many small shopkeepers still hesitate to take formal bank loans?",
        hi: "छोटे शहरों और गाँवों में कई छोटे दुकानदार आज भी बैंक से औपचारिक ऋण लेने में क्यों हिचकिचाते हैं?",
        ta: "சிறிய நகரங்களிலும் கிராமங்களிலும் பல சிறு வியாபாரிகள் இன்னும் வங்கிக் கடன் வாங்கத் தயங்குவது ஏன்?",
      },
      rephrased: {
        en: "What stops small rural borrowers from approaching banks instead of local moneylenders?",
        hi: "छोटे ग्रामीण उधारकर्ता स्थानीय साहूकारों के बजाय बैंक आने से क्यों कतराते हैं?",
        ta: "கிராமப்புறச் சிறு தொழில் செய்வோர் வங்கிகளை அணுகாமல் தனியார் கடன் கொடுப்பவர்களிடம் செல்வது ஏன்?",
      },
      defaultFollowUp: {
        en: "As a branch officer, how would you explain loan documentation simply to a first-time borrower?",
        hi: "एक शाखा अधिकारी के रूप में, पहली बार ऋण लेने वाले व्यक्ति को आप दस्तावेज़ सरल भाषा में कैसे समझाएँगे?",
        ta: "கிளை அதிகாரியாக, முதல் முறையாகக் கடன் கேட்கும் ஒருவருக்கு ஆவண நடைமுறைகளை எளிமையாக எப்படி விளக்குவீர்கள்?",
      },
    },
    {
      id: "bank-ca-1",
      topic: "current_affairs",
      question: {
        en: "Digital fraud and UPI scams are increasing alongside financial inclusion. How can banks protect first-time rural customers?",
        hi: "वित्तीय समावेशन के साथ डिजिटल और यूपीआई धोखाधड़ी भी बढ़ रही है। बैंक नए ग्रामीण ग्राहकों को कैसे सुरक्षित रख सकते हैं?",
        ta: "டிஜிட்டல் வங்கி சேவை வளரும் அதே வேளையில் UPI மோசடிகளும் அதிகரிக்கின்றன. புதிய கிராமப்புற வாடிக்கையாளர்களை வங்கிகள் எவ்வாறு பாதுகாக்கலாம்?",
      },
      rephrased: {
        en: "What practical steps should a local bank branch take to prevent cyber fraud among senior citizens and new users?",
        hi: "वरिष्ठ नागरिकों और नए ग्राहकों को साइबर ठगी से बचाने के लिए एक बैंक शाखा को क्या व्यावहारिक कदम उठाने चाहिए?",
        ta: "முதியவர்கள் மற்றும் புதிய வாடிக்கையாளர்களை இணைய மோசடியிலிருந்து காக்க வங்கிக் கிளை என்ன செய்ய வேண்டும்?",
      },
      defaultFollowUp: {
        en: "What would you advise a panicked customer who walks into your branch five minutes after sharing an OTP?",
        hi: "यदि कोई घबराया हुआ ग्राहक ओटीपी साझा करने के पाँच मिनट बाद आपकी शाखा में आता है, तो आप तुरंत क्या करेंगे?",
        ta: "OTP பகிர்ந்த ஐந்து நிமிடங்களில் பதற்றத்துடன் கிளைக்கு வரும் வாடிக்கையாளருக்கு உடனடியாக என்ன வழிகாட்டுவீர்கள்?",
      },
    },
    {
      id: "bank-eth-1",
      topic: "situational_ethics",
      question: {
        en: "It is closing hour and the branch is crowded. An angry customer shouts at your clerk over a delayed passbook update. How do you step in?",
        hi: "बैंक बंद होने का समय है और भीड़ बहुत है। पासबुक अपडेट में देरी पर एक नाराज़ ग्राहक आपके क्लर्क पर चिल्ला रहा है। आप स्थिति कैसे संभालेंगे?",
        ta: "வங்கி மூடும் நேரத்தில் கூட்ட நெரிசல் உள்ளது. பாஸ்புக் பதிவில் தாமதம் ஆனதால் ஒரு வாடிக்கையாளர் ஊழியரிடம் கோபமாகப் பேசுகிறார். நீங்கள் என்ன செய்வீர்கள்?",
      },
      rephrased: {
        en: "How would you calm down an upset customer at a busy bank counter while supporting your staff?",
        hi: "व्यस्त काउंटर पर एक नाराज़ ग्राहक को शांत करते हुए आप अपने स्टाफ का सहयोग कैसे करेंगे?",
        ta: "பரபரப்பான வங்கி கவுண்டரில் கோபமான வாடிக்கையாளரைச் சமாதானப்படுத்தி, ஊழியரையும் எப்படி ஆதரிப்பீர்கள்?",
      },
      defaultFollowUp: {
        en: "How do you keep your team's morale steady during high-pressure audit or target weeks?",
        hi: "ऑडिट या लक्ष्य पूरा करने वाले दबावपूर्ण सप्ताहों में आप अपनी टीम का मनोबल कैसे बनाए रखेंगे?",
        ta: "மாத இறுதி அல்லது தணிக்கை போன்ற அழுத்தமான நாட்களில் உங்கள் குழுவின் மன உறுதியை எப்படிப் பேணுவீர்கள்?",
      },
    },
    {
      id: "bank-hob-1",
      topic: "hobbies_motivation",
      question: {
        en: "What personal quality makes you trustworthy with public money, and what habit reflects that quality?",
        hi: "आपका कौन-सा व्यक्तिगत गुण आपको जनता के धन की ज़िम्मेदारी के लिए विश्वसनीय बनाता है?",
        ta: "மக்களின் பணத்தைக் கையாளும் பொறுப்புக்கு உங்களை நம்பகமானவராக மாற்றும் தனிப்பட்ட குணம் எது?",
      },
      rephrased: {
        en: "Tell us about one strength of yours that builds customer trust, and one area you are working to improve.",
        hi: "अपनी एक ऐसी ताकत बताएँ जो ग्राहकों का भरोसा जीतती है, और एक क्षेत्र जिसमें आप सुधार कर रहे हैं।",
        ta: "வாடிக்கையாளர் நம்பிக்கையைப் பெறும் உங்கள் ஒரு பலத்தையும், நீங்கள் மேம்படுத்த முயலும் ஒரு பகுதியையும் கூறவும்.",
      },
      defaultFollowUp: {
        en: "How do you verify your own work when speed and accuracy are both demanded?",
        hi: "जब तेज़ी और सटीकता दोनों ज़रूरी हों, तो आप अपने काम की जाँच कैसे करते हैं?",
        ta: "வேகமும் துல்லியமும் இரண்டும் தேவைப்படும்போது உங்கள் வேலையை எவ்வாறு சரிபார்க்கிறீர்கள்?",
      },
    },
  ],
};

/**
 * Keyword-triggered contextual follow-ups for zero-key Local Fallback mode
 * so follow-up questions react genuinely to what the candidate spoke.
 */
export interface KeywordFollowUpRule {
  keywords: string[];
  followUp: Record<LanguageCode, string>;
}

export const KEYWORD_FOLLOWUP_RULES: KeywordFollowUpRule[] = [
  {
    keywords: [
      "agriculture",
      "farmer",
      "farmers",
      "farming",
      "crop",
      "kisan",
      "खेती",
      "किसान",
      "कृषि",
      "விவசாய",
      "உழவர்",
    ],
    followUp: {
      en: "You mentioned farming and agriculture — what is one practical policy or market change that would directly raise small farmers' income?",
      hi: "आपने खेती और किसानों का ज़िक्र किया — छोटे किसानों की आय सीधे बढ़ाने के लिए आप किस एक व्यावहारिक नीतिगत बदलाव का सुझाव देंगे?",
      ta: "நீங்கள் விவசாயத்தைப் பற்றிக் குறிப்பிட்டீர்கள் — சிறு விவசாயிகளின் வருமானத்தை நேரடியாக உயர்த்த ஒரு நடைமுறை மாற்றமாக எதைப் பரிந்துரைப்பீர்கள்?",
    },
  },
  {
    keywords: [
      "education",
      "school",
      "college",
      "teacher",
      "student",
      "स्कूल",
      "शिक्षा",
      "छात्र",
      "பள்ளி",
      "கல்வி",
      "மாணவர்",
    ],
    followUp: {
      en: "You brought up education — beyond buildings and devices, how can government schools improve spoken confidence and foundational learning?",
      hi: "आपने शिक्षा का उल्लेख किया — इमारतों और उपकरणों से आगे बढ़कर सरकारी स्कूलों में बोलने का आत्मविश्वास और बुनियादी सीख कैसे सुधारी जा सकती है?",
      ta: "நீங்கள் கல்வியைப் பற்றிக் கூறினீர்கள் — கட்டிடங்களைத் தாண்டி அரசுப் பள்ளிகளில் மாணவர்களின் பேச்சுத் திறனையும் அடிப்படைக் கல்வியையும் எப்படி மேம்படுத்துவது?",
    },
  },
  {
    keywords: [
      "water",
      "rain",
      "flood",
      "drought",
      "river",
      "पानी",
      "जल",
      "बाढ़",
      "सूखा",
      "தண்ணீர்",
      "குடிநீர்",
      "மழை",
    ],
    followUp: {
      en: "Since you highlighted water issues, how should district authorities balance immediate tanker relief with long-term groundwater recharge?",
      hi: "आपने जल समस्या का ज़िक्र किया — प्रशासन को तत्काल राहत और दीर्घकालिक भूजल पुनर्भरण के बीच संतुलन कैसे बनाना चाहिए?",
      ta: "நீங்கள் தண்ணீர் பிரச்சனையைச் சுட்டிக்காட்டினீர்கள் — உடனடி குடிநீர் வழங்கலுக்கும் நீண்டகால நிலத்தடி நீர் சேமிப்புக்கும் இடையே நிர்வாகம் எவ்வாறு சமநிலைப்படுத்த வேண்டும்?",
    },
  },
  {
    keywords: [
      "women",
      "girl",
      "shg",
      "self help",
      "safety",
      "महिला",
      "लड़की",
      "பெண்",
      "மகளிர்",
    ],
    followUp: {
      en: "You mentioned women's participation — what local barrier most limits women from accessing formal employment or credit in smaller towns?",
      hi: "आपने महिलाओं की भागीदारी की बात की — छोटे शहरों में महिलाओं को रोज़गार या ऋण मिलने में सबसे बड़ी स्थानीय बाधा क्या है?",
      ta: "நீங்கள் பெண்கள் பங்கேற்பைப் பற்றிக் குறிப்பிட்டீர்கள் — சிறிய நகரங்களில் பெண்கள் வேலைவாய்ப்பு அல்லது வங்கிக் கடன் பெறுவதில் உள்ள முக்கியத் தடை என்ன?",
    },
  },
  {
    keywords: [
      "digital",
      "internet",
      "ai",
      "technology",
      "upi",
      "phone",
      "डिजिटल",
      "इंटरनेट",
      "तकनीक",
      "டிஜிட்டல்",
      "இணையம்",
      "தொழில்நுட்ப",
    ],
    followUp: {
      en: "You spoke about technology — what happens to citizens with low digital literacy or older feature phones when services go online-first?",
      hi: "आपने तकनीक का ज़िक्र किया — जब सेवाएँ ऑनलाइन हो जाती हैं, तो कम डिजिटल साक्षरता वाले नागरिकों के लिए ऑफ़लाइन सहायता कैसे सुनिश्चित होगी?",
      ta: "நீங்கள் தொழில்நுட்பத்தைப் பற்றிக் கூறினீர்கள் — சேவைகள் ஆன்லைனுக்குச் செல்லும்போது, டிஜிட்டல் அறிவு குறைந்த குடிமக்களுக்கு மாற்று உதவி எவ்வாறு வழங்கப்பட வேண்டும்?",
    },
  },
  {
    keywords: [
      "corruption",
      "bribe",
      "transparency",
      "honest",
      "pressure",
      "भ्रष्टाचार",
      "ईमानदार",
      "दबाव",
      "ஊழல்",
      "நேர்மை",
      "அழுத்தம்",
    ],
    followUp: {
      en: "Transparency is easy to state in theory, harder under pressure — how do you protect junior staff who report irregularities honestly?",
      hi: "सिद्धांत में पारदर्शिता आसान है पर दबाव में कठिन — जो कनिष्ठ कर्मचारी ईमानदारी से गड़बड़ी की रिपोर्ट करें, आप उनकी सुरक्षा कैसे करेंगे?",
      ta: "நேர்மை என்பது கொள்கையில் எளிது, அழுத்தத்தில் கடினம் — முறைகேடுகளைச் சுட்டிக்காட்டும் கீழ்நிலை ஊழியர்களை நீங்கள் எவ்வாறு பாதுகாப்பீர்கள்?",
    },
  },
];
