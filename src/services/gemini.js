import { GoogleGenerativeAI } from '@google/generative-ai';

/**
 * Pre-filters and scores candidates locally to get the top candidates for the AI
 */
export function preFilterPOIs(pois, interests, budget, maxCount = 8) {
  if (!pois || pois.length === 0) return [];

  const interestSet = new Set(interests.map(i => i.toLowerCase()));

  const scored = pois.map(poi => {
    let score = 0;

    // Interest alignment score
    if (interestSet.has(poi.category.toLowerCase())) {
      score += 100;
    }

    // Proximity score (closer gets higher priority)
    // Map distances: 0m = 50 pts, 5000m+ = 0 pts
    const proximityScore = Math.max(0, 50 - (poi.distance / 100));
    score += proximityScore;

    // Budget constraints
    if (poi.fee > budget) {
      score -= 200;
    } else if (budget <= 500 && poi.fee > 0) {
      score -= (poi.fee / 10);
    }

    // Weather adjustment
    if (poi.weatherAdjustment) {
      score += poi.weatherAdjustment;
    }

    return { poi, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount)
    .map(item => item.poi);
}

/**
 * Assembles the itinerary using the Gemini API
 * @param {Array} candidatePois - Pre-filtered list of POIs (5-8 items)
 * @param {number} timeHours - Available time budget in hours
 * @param {number} budget - Cash budget in INR
 * @param {Array} interests - Interest tags selected
 * @param {string} mode - Transit mode
 * @param {string} apiKey - Gemini API Key
 * @param {string} languageName - Name of the selected language (e.g. 'Hindi', 'Tamil')
 */
export async function generateItinerary(candidatePois, timeHours, budget, interests, mode, apiKey, languageName = 'English') {
  if (!apiKey) {
    console.warn('Gemini API key missing. Using local fallback trip engine.');
    return generateFallbackItinerary(candidatePois, timeHours, budget, interests, mode, languageName);
  }

  if (!candidatePois || candidatePois.length === 0) {
    return {
      narrative: getEmptyNarrative(languageName),
      stops: []
    };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { responseMimeType: 'application/json' }
  });

  const candidateCount = candidatePois.length;
  let maxChooseRange = "2 to 4";
  if (timeHours <= 8) {
    maxChooseRange = candidateCount < 2 ? `${candidateCount}` : `2 to ${Math.min(candidateCount, 4)}`;
  } else if (timeHours <= 24) {
    maxChooseRange = candidateCount < 4 ? `${candidateCount}` : `4 to ${Math.min(candidateCount, 6)}`;
  } else if (timeHours <= 48) {
    maxChooseRange = candidateCount < 6 ? `${candidateCount}` : `6 to ${Math.min(candidateCount, 10)}`;
  } else {
    maxChooseRange = candidateCount < 8 ? `${candidateCount}` : `8 to ${Math.min(candidateCount, 14)}`;
  }

  const prompt = `
    You are an expert hyperlocal trip planner guide.
    Generate a personalized, time-optimized, and cost-constrained micro-trip itinerary from these nearby places.

    User Constraints:
    - Free Time Available: ${timeHours} hours. (The total itinerary travel time + stay time MUST fit inside this budget).
    - Total Budget: INR ${budget} (Entry fees + approximate travel fees must be less than or equal to this).
    - Interests: ${interests.join(', ')}
    - Mode of Transport: ${mode} (Walk speed = 4km/h, Cycle = 12km/h, Drive = 30km/h).
    - Target Language for output text: ${languageName} (e.g. Hindi, Marathi, Tamil, Bengali, Telugu, Kannada, Gujarati, Malayalam, Punjabi).

    Candidate Places (Choose a subset of ${maxChooseRange} places from this list that fit the constraints):
    ${JSON.stringify(candidatePois, null, 2)}

    CRITICAL LANGUAGE INSTRUCTIONS:
    - You MUST write the value of the "narrative" field, the stop "reason" field, and the "tip" field strictly in the selected language: ${languageName}.
    - Use the correct native alphabet script and characters for that language (e.g., Devanagari script for Hindi/Marathi, Tamil script for Tamil, Gurmukhi script for Punjabi, Bengali script for Bengali, etc.).
    - Keep the JSON keys ("narrative", "selected_stops", "id", "reason", "duration", "cost", "tip") in English as specified below.

    Return your response strictly in the following JSON format:
    {
      "narrative": "A friendly paragraph introducing the itinerary and tying it all together, written in ${languageName}...",
      "selected_stops": [
        {
          "id": "Matching ID string from the candidates",
          "reason": "Personalized reason why this fits the user's interests, written in ${languageName}",
          "duration": 45, // Recommended duration to spend at this stop in minutes
          "cost": 150, // Estimated entry fee or spending amount in INR
          "tip": "Insider tip or photography spot detail, written in ${languageName}"
        }
      ]
    }
  `;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = JSON.parse(text);

    const stops = parsed.selected_stops
      .map(stop => {
        const basePoi = candidatePois.find(p => p.id === stop.id);
        if (!basePoi) return null;
        return {
          ...basePoi,
          reason: stop.reason,
          duration: stop.duration || basePoi.duration,
          fee: stop.cost !== undefined ? stop.cost : basePoi.fee,
          tip: stop.tip || "Enjoy!"
        };
      })
      .filter(Boolean);

    return {
      narrative: parsed.narrative || "Itinerary ready.",
      stops
    };
  } catch (error) {
    console.error(`Gemini itinerary generation failed for ${languageName}. Using fallback:`, error);
    return generateFallbackItinerary(candidatePois, timeHours, budget, interests, mode, languageName);
  }
}

/**
 * Local fallback translations for empty narration
 */
function getEmptyNarrative(lang) {
  const messages = {
    'Hindi': 'आसपास कोई आकर्षण नहीं मिला। कृपया अपना प्रारंभिक स्थान बदलें।',
    'Marathi': 'जवळपास कोणतीही ठिकाणे आढळली नाहीत. कृपया आपले सुरुवातीचे स्थान बदला.',
    'Tamil': 'அருகில் எந்த இடமும் கிடைக்கவில்லை. வேறு தொடக்க இடத்தை தேர்வு செய்யவும்.',
    'Telugu': 'సమీపంలో ఎటువంటి ప్రదేశాలు లభించలేదు. దయచేసి ప్రారంభ స్థానాన్ని మార్చండి.',
    'Bengali': 'কাছাকাছি কোনো আকর্ষণ পাওয়া যায়নি। অনুগ্রহ করে প্রারম্ভিক স্থান পরিবর্তন করুন।',
    'Kannada': 'ಹತ್ತಿರದಲ್ಲಿ ಯಾವುದೇ ಪ್ರವಾಸಿ ತಾಣಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಆರಂಭದ ಸ್ಥಳ ಬದಲಾಯಿಸಿ.',
    'Gujarati': 'નજીકમાં કોઈ પ્રવાસી સ્થળો મળ્યા નથી. કૃપા કરીને પ્રારંભિક સ્થાન બદલો.',
    'Malayalam': 'സമീപത്ത് ആകർഷണങ്ങളൊന്നും കണ്ടെത്തിയില്ല. ദയവായി ആരംഭ സ്ഥലം മാറ്റുക.',
    'Punjabi': 'ਨੇੜੇ ਕੋਈ ਸਥਾਨ ਨਹੀਂ ਮਿਲਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਸ਼ੁਰੂਆਤੀ ਸਥਾਨ ਬਦਲੋ।',
    'English': "I couldn't find any specific attractions close by. Please change your starting location."
  };
  return messages[lang] || messages['English'];
}

/**
 * Local fallback itinerary generator (Rule-based)
 * Generates simple localized template narratives for Indian languages
 */
function generateFallbackItinerary(candidatePois, timeHours, budget, interests, mode, languageName) {
  if (!candidatePois || candidatePois.length === 0) {
    return {
      narrative: getEmptyNarrative(languageName),
      stops: []
    };
  }

  let currentBudget = budget;
  let remainingTimeMins = timeHours * 60;
  const selectedStops = [];

  for (const poi of candidatePois) {
    const travelEst = 15;
    const totalRequiredTime = poi.duration + travelEst;

    if (poi.fee <= currentBudget && remainingTimeMins >= totalRequiredTime) {
      // Localized fallback details
      let reasonText = `Selected stop. Fits time and budget constraints.`;
      let tipText = `Spend about ${poi.duration} minutes here.`;

      if (languageName === 'Hindi') {
        reasonText = `आपकी रूचि के अनुसार चुना गया। यह आपके बजट में बिल्कुल सही है!`;
        tipText = `यहाँ लगभग ${poi.duration} मिनट बिताएं। स्थानीय लोगों में यह काफी लोकप्रिय है।`;
      } else if (languageName === 'Marathi') {
        reasonText = `तुमच्या आवडीनुसार निवडले. हे तुमच्या बजेटमध्ये अगदी योग्य आहे!`;
        tipText = `येथे सुमारे ${poi.duration} मिनिटे घालवा. स्थानिक लोकांचे आवडते ठिकाण.`;
      } else if (languageName === 'Tamil') {
        reasonText = `உங்கள் விருப்பத்திற்கு ஏற்ப தேர்வு செய்யப்பட்டது. உங்கள் பட்ஜெட்டுக்கு ஏற்றது!`;
        tipText = `இங்கு சுமார் ${poi.duration} நிமிடங்கள் செலவிடலாம். புகைப்படங்கள் எடுக்க சிறந்த இடம்.`;
      } else if (languageName === 'Telugu') {
        reasonText = `మీ ఆసక్తులకు అనుగుణంగా ఎంపిక చేయబడింది. బడ్జెట్ కి సరిపోతుంది.`;
        tipText = `ఇక్కడ సుమారు ${poi.duration} నిమిషాలు గడపండి. మంచి ఫోటో స్పాట్.`;
      } else if (languageName === 'Bengali') {
        reasonText = `আপনার পছন্দ অনুযায়ী নির্বাচন করা হয়েছে। এটি আপনার বাজেটে উপযুক্ত!`;
        tipText = `এখানে প্রায় ${poi.duration} মিনিট কাটান। স্থানীয়ভাবে জনপ্রিয় স্থান।`;
      } else if (languageName === 'Kannada') {
        reasonText = `ನಿಮ್ಮ ಆಸಕ್ತಿಗೆ ತಕ್ಕಂತೆ ಆಯ್ಕೆ ಮಾಡಲಾಗಿದೆ. ನಿಮ್ಮ ಬಡ್ಜೆಟ್‌ಗೆ ಸೂಕ್ತವಾಗಿದೆ!`;
        tipText = `ಇಲ್ಲಿ ಸುಮಾರು ${poi.duration} ನಿಮಿಷಗಳನ್ನು ಕಳೆಯಿರಿ. ಸುಂದರವಾದ ಜಾಗ.`;
      } else if (languageName === 'Gujarati') {
        reasonText = `તમારી રુચિ મુજબ પસંદ કરાયું. આ તમારા બજેટમાં યોગ્ય છે!`;
        tipText = `અહીં આશરે ${poi.duration} મિનિટ વિતાવો. ફોટો લેવા માટે ઉત્તમ સ્થળ.`;
      } else if (languageName === 'Malayalam') {
        reasonText = `നിങ്ങളുടെ അഭിരുചിക്കനുസരിച്ച് തിരഞ്ഞെടുത്തു. നിങ്ങളുടെ ബജറ്റിൽ ഒതുങ്ങുന്നു!`;
        tipText = `ഇവിടെ ഏകദേശം ${poi.duration} മിനിറ്റ് ചെലവഴിക്കുക. സന്ദർശിക്കാൻ പറ്റിയ നല്ല സ്ഥലം.`;
      } else if (languageName === 'Punjabi') {
        reasonText = `ਤੁਹਾਡੀ ਦਿਲਚਸਪੀ ਅਨੁਸਾਰ ਚੁਣਿਆ ਗਿਆ। ਇਹ ਤੁਹਾਡੇ ਬਜਟ ਵਿੱਚ ਫਿੱਟ ਹੈ!`;
        tipText = `ਇੱਥੇ ਲਗਭਗ ${poi.duration} ਮਿੰਟ ਬਿਤਾਓ। ਵਧੀਆ ਫੋਟੋ ਸਪਾਟ।`;
      }

      selectedStops.push({
        ...poi,
        reason: reasonText,
        tip: tipText
      });
      currentBudget -= poi.fee;
      remainingTimeMins -= totalRequiredTime;

      // Dynamic stop limit based on trip duration
      const maxStops = Math.max(3, Math.min(40, Math.floor(timeHours * 0.5) + 2));

      if (selectedStops.length >= maxStops) break;
    }
  }

  if (selectedStops.length === 0 && candidatePois.length > 0) {
    selectedStops.push({
      ...candidatePois[0],
      reason: "Selected fallback stop.",
      tip: "Take a walk and enjoy the view!"
    });
  }

  let narrativeText = `Here is your spontaneous plan with ${selectedStops.length} stops, designed to fit ₹${budget} and ${timeHours} hours.`;

  if (languageName === 'Hindi') {
    narrativeText = `आपके लिए ₹${budget} बजट और ${timeHours} घंटे के समय में ${selectedStops.length} स्थानों की एक सहज यात्रा योजना तैयार है।`;
  } else if (languageName === 'Marathi') {
    narrativeText = `तुमच्यासाठी ₹${budget} बजेट आणि ${timeHours} तासांच्या वेळेत ${selectedStops.length} ठिकाणांची प्रवासाची योजना तयार आहे.`;
  } else if (languageName === 'Tamil') {
    narrativeText = `உங்களுக்காக ₹${budget} பட்ஜெட் மற்றும் ${timeHours} மணிநேரத்தில் ${selectedStops.length} இடங்களுடன் பயண திட்டம் தயார் செய்யப்பட்டுள்ளது.`;
  } else if (languageName === 'Telugu') {
    narrativeText = `మీ కోసం ₹${budget} బడ్జెట్ మరియు ${timeHours} గంటల వ్యవధిలో ${selectedStops.length} స్థలాలతో కూడిన ప్రయాణ ప్రణాళిక సిద్ధంగా ఉంది.`;
  } else if (languageName === 'Bengali') {
    narrativeText = `আপনার জন্য ₹${budget} বাজেট এবং ${timeHours} ঘন্টার মধ্যে ${selectedStops.length}টি স্থান নিয়ে ভ্রমণের পরিকল্পনা তৈরি করা হয়েছে।`;
  } else if (languageName === 'Kannada') {
    narrativeText = `ನಿಮ್ಮ ₹${budget} ಬಡ್ಜೆಟ್ ಮತ್ತು ${timeHours} ಗಂಟೆಗಳ ಕಾಲಾವಧಿಗೆ ಅನುಗುಣವಾಗಿ ${selectedStops.length} ತಾಣಗಳ ಪ್ರವಾಸ ಯೋಜನೆಯನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗಿದೆ.`;
  } else if (languageName === 'Gujarati') {
    narrativeText = `તમારા માટે ₹${budget} બજેટ અને ${timeHours} કલાકની મર્યાદામાં ${selectedStops.length} સ્થળોની આ પ્રવાસ યોજના તૈયાર છે.`;
  } else if (languageName === 'Malayalam') {
    narrativeText = `നിങ്ങൾക്കായി ₹${budget} ബജറ്റിലും ${timeHours} മണിക്കൂറിലും ${selectedStops.length} സ്ഥലങ്ങളുള്ള യാത്രാ പദ്ധതി തയ്യാറാണ്.`;
  } else if (languageName === 'Punjabi') {
    narrativeText = `ਤੁਹਾਡੇ ਲਈ ₹${budget} ਬਜਟ ਅਤੇ ${timeHours} ਘੰਟਿਆਂ ਵਿੱਚ ${selectedStops.length} ਥਾਵਾਂ ਦੀ ਯਾਤਰਾ ਯੋਜਨਾ ਤਿਆਰ ਕੀਤੀ ਗਈ ਹੈ।`;
  }

  return {
    narrative: narrativeText,
    stops: selectedStops
  };
}

/**
 * Picks the best swap replacement using Gemini, informed by the user's swap reason.
 */
export async function generateSwapStop(unusedPois, swapReason, budget, mode, language = 'English', apiKey) {
  if (!apiKey || !unusedPois || unusedPois.length === 0) return unusedPois?.[0] || null;

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { responseMimeType: 'application/json' }
  });

  const prompt = `
    You are a smart trip planner. The user wants to SWAP a stop because: "${swapReason}".
    Pick the SINGLE BEST replacement from the list below that addresses this reason.
    Budget: ₹${budget}, Transport: ${mode}, Language preference: ${language}.
    
    Candidates (pick one):
    ${JSON.stringify(unusedPois.slice(0, 10).map(p => ({
      id: p.id, name: p.name, category: p.category, fee: p.fee, typeLabel: p.typeLabel, distance: p.distance
    })), null, 2)}
    
    Return JSON: { "best_id": "the id of the best replacement" }
  `;

  try {
    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text());
    return unusedPois.find(p => p.id === parsed.best_id) || unusedPois[0];
  } catch {
    return unusedPois[0];
  }
}

/**
 * Creates a Gemini multi-turn chat session with the trip itinerary as context.
 */
export function createTripChat(itinerary, language = 'English', apiKey) {
  if (!apiKey || !itinerary) return null;
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const context = `You are a friendly local travel guide for PocketTrip AI.
The user has this active itinerary:
${itinerary.stops.map((s, i) =>
  `Stop ${i + 1}: ${s.name} (${s.typeLabel || s.category}) — Fee: ₹${s.fee} — Duration: ${s.duration} min — ${s.description || ''}`
).join('\n')}

Narrative: ${itinerary.narrative}

Answer questions about these stops concisely (2–3 sentences). Give practical local tips. Respond in ${language}.`;

  return model.startChat({
    history: [
      { role: 'user', parts: [{ text: context }] },
      { role: 'model', parts: [{ text: "I'm your local guide! Ask me anything about your stops — what to wear, where to eat, parking, best photo spots, or anything else." }] }
    ]
  });
}

/**
 * Sends a message to an active trip chat session and returns the AI response.
 */
export async function sendChatMessage(chat, message) {
  if (!chat) throw new Error('No chat session active.');
  const result = await chat.sendMessage(message);
  return result.response.text();
}

/**
 * Local fallback responder when Gemini API key is missing or chat initialization fails.
 */
export function generateLocalChatFallback(message, itinerary, language = 'English') {
  const query = (message || '').toLowerCase().trim();
  const stops = itinerary?.stops || [];

  if (stops.length === 0) {
    const emptyMessages = {
      'Hindi': 'अभी कोई सक्रिय यात्रा कार्यक्रम नहीं है। कृपया पहले अपनी योजना बनाएं।',
      'Marathi': 'सध्या कोणताही सक्रिय प्रवास मार्ग नाही. कृपया आधी तुमची योजना तयार करा.',
      'Tamil': 'தற்போது எந்த பயண திட்டமும் இல்லை. முதலில் ஒரு பயண திட்டத்தை உருவாக்கவும்.',
      'Telugu': 'ప్రస్తుతం ఎటువంటి ప్రయాణ ప్రణాళిక లేదు. దయచేసి ముందుగా ప్రణాళికను సిద్ధం చేయండి.',
      'Bengali': 'বর্তমানে কোনো সক্রিয় ভ্রমণ পরিকল্পনা নেই। অনুগ্রহ করে প্রথমে একটি পরিকল্পনা তৈরি করুন।',
      'Kannada': 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಕ್ರಿಯ ಪ್ರವಾಸ ಯೋಜನೆ ಇಲ್ಲ. ದಯವಿಟ್ಟು ಮೊದಲು ಯೋಜನೆಯನ್ನು ಸಿದ್ಧಪಡಿಸಿ.',
      'Gujarati': 'હાલમાં કોઈ સક્રિય પ્રવાસ યોજના નથી. કૃપા કરીને પહેલા તમારી યોજના બનાવો.',
      'Malayalam': 'നിലവിൽ സജീവമായ യാത്രാ പദ്ധതികളൊന്നുമില്ല. ദയവായി ആദ്യം ഒരു പ്ലാൻ തയ്യാറാക്കുക.',
      'Punjabi': 'ਫਿਲਹਾਲ ਕੋਈ ਯਾਤਰਾ ਯੋਜਨਾ ਸਰਗਰਮ ਨਹੀਂ ਹੈ। ਕਿਰਪา ਕਰਕੇ ਪਹਿਲਾਂ ਆਪਣੀ ਯੋਜਨਾ ਤਿਆਰ ਕਰੋ।',
      'English': 'There is no active itinerary right now. Please generate a plan first!'
    };
    return emptyMessages[language] || emptyMessages['English'];
  }

  // Helper lists
  const stopNames = stops.map(s => s.name).join(', ');

  // 1. GREETINGS
  const greetings = ['hello', 'hi', 'hey', 'namaste', 'pranam', 'who are you', 'what is this', 'guide'];
  if (greetings.some(g => query.includes(g))) {
    const greetingMessages = {
      'Hindi': `नमस्ते! मैं आपका एआई लोकल गाइड हूँ। अभी मैं **लोकल डेमो मोड** (कोई एपीआई कुंजी नहीं) में काम कर रहा हूँ। मैं आपके स्टॉप्स (${stopNames}) के बारे में जानकारी दे सकता हूँ। यदि आप पूरी बातचीत अनलॉक करना चाहते हैं, तो सेटिंग्स में मुफ्त जेमिनी एपीआई कुंजी जोड़ें!`,
      'Marathi': `नमस्ते! मी तुमचा एआय लोकल गाईड आहे. सध्या मी **लोकल डेमो मोड** (कोणतीही एपीआय की नाही) मध्ये कार्यरत आहे. मी तुम्हाला तुमच्या थांब्यांबद्दल (${stopNames}) माहिती देऊ शकतो. संपूर्ण संभाषण अनलॉक करण्यासाठी सेटिंग्जमध्ये विनामूल्य जेमिनी एपीआय की जोडा!`,
      'Tamil': `வணக்கம்! நான் உங்கள் AI உள்ளூர் வழிகாட்டி. தற்போது நான் **உள்ளூர் டெமோ பயன்முறையில்** (API கீ இல்லை) இயங்குகிறேன். உங்கள் நிறுத்தங்கள் (${stopNames}) பற்றிய தகவல்களை என்னிடம் கேட்கலாம். முழு AI திறன்களைப் பெற, அமைப்புகளில் இலவச ஜெமினி API கீயைச் சேர்க்கவும்!`,
      'Telugu': `నమస్తే! నేను మీ AI లోకల్ గైడ్. ప్రస్తుతం నేను **లోకల్ డెమో మోడ్** లో పని చేస్తున్నాను. నేను మీ స్టాప్‌ల (${stopNames}) గురించి వివరాలు అందించగలను. పూర్తి సేవలను అన్‌లాక్ చేయడానికి, సెట్టింగ్స్‌లో ఉచిత జెమిని API కీని జోండించండి!`,
      'Bengali': `নমস্কার! আমি আপনার এআই লোকাল গাইড। বর্তমানে আমি **লোকাল ডেমো মোডে** কাজ করছি। আমি আপনার স্টপগুলি (${stopNames}) সম্পর্কে তথ্য দিতে পারি। সম্পূর্ণ চ্যাট আনলক করতে সেটিংসে একটি বিনামূল্যে জেমিনি এপিআই কি যোগ করুন!`,
      'Kannada': `ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಎಐ ಲೋಕಲ್ ಗೈಡ್. ಪ್ರಸ್ತುತ ನಾನು **ಲೋಕಲ್ ಡೆಮೊ ಮೋಡ್** ನಲ್ಲಿದ್ದೇನೆ. ನಾನು ನಿಮ್ಮ ನಿಲ್ದಾಣಗಳ (${stopNames}) ಬಗ್ಗೆ ಮಾಹಿತಿ ನೀಡಬಲ್ಲೆ. ಸಂಪೂರ್ಣ ಸೇವೆಯನ್ನು ಅನ್‌ಲಾಕ್ ಮಾಡಲು ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಉಚಿತ ಜೆಮಿನಿ ಎಪಿಐ ಕೀಲಿಯನ್ನು ಸೇರಿಸಿ!`,
      'Gujarati': `નમસ્તે! હું તમારો એઆઈ લોકલ ગાઈડ છું. હાલમાં હું **લોકલ ડેમો મોડ** માં કાર્યરત છું. હું તમને તમારા સ્ટોપ્સ (${stopNames}) વિશે માહિતી આપી શકું છું. સંપૂર્ણ સુવિધા માટે સેટિંગ્સમાં મફત જેમિની એપીઆઈ કી ઉમેરો!`,
      'Malayalam': `ഹലോ! ഞാൻ നിങ്ങളുടെ എഐ ലോക്കൽ ഗൈഡ് ആണ്. നിലവിൽ ഞാൻ **ലോക്കൽ ഡെമോ മോഡിൽ** ആണ് പ്രവർത്തിക്കുന്നത്. നിങ്ങളുടെ സ്റ്റോപ്പുകളെക്കുറിച്ചുള്ള (${stopNames}) വിവരങ്ങൾ എനിക്ക് നൽകാനാകും. പൂർണ്ണമായി ഉപയോഗിക്കാൻ സെറ്റിങ്സിൽ സൌജന്യ ജെമിനി എപിഐ കീ നൽകുക!`,
      'Punjabi': `ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡਾ ਏਆਈ ਲੋਕਲ ਗਾਈਡ ਹਾਂ। ਇਸ ਵੇਲੇ ਮੈਂ **ਲੋਕਲ ਡੈਮੋ ਮੋਡ** ਵਿੱਚ ਹਾਂ। ਮੈਂ ਤੁਹਾਨੂੰ ਤੁਹਾਡੇ ਸਟਾਪਾਂ (${stopNames}) ਬਾਰੇ ਜਾਣਕਾਰੀ ਦੇ ਸਕਦਾ ਹਾਂ। ਪੂਰੀ ਗੱਲਬਾਤ ਲਈ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਮੁਫਤ ਜੇਮਿਨੀ API ਕੁੰਜੀ ਜੋੜੋ!`,
      'English': `Hello! I am your AI Local Guide. Currently, I am running in **Local Demo Mode** (no Gemini API Key configured). I can answer questions about your stops (${stopNames}), details, durations, costs, food options, or what to wear. To unlock full AI intelligence, please add a free Gemini API Key in ⚙️ Settings!`
    };
    return greetingMessages[language] || greetingMessages['English'];
  }

  // 2. WEAR / DRESS / CLOTHES / WEATHER
  const wearKeywords = ['wear', 'dress', 'cloth', 'weather', 'rain', 'sun', 'hot', 'cold', 'jacket', 'umbrella', 'shoes'];
  if (wearKeywords.some(w => query.includes(w))) {
    const wearMessages = {
      'Hindi': `आपकी यात्रा में ${stopNames} जैसे स्थान शामिल हैं। आरामदायक चलने वाले जूते पहनें। धूप या हल्की बारिश के लिए छाता या सनस्क्रीन साथ रखना एक अच्छा विचार होगा!`,
      'Marathi': `तुमच्या प्रवासात ${stopNames} सारख्या ठिकाणांचा समावेश आहे. चालण्यासाठी आरामदायक शूज वापरा. ऊन किंवा पावसासाठी छत्री किंवा सनस्क्रीन सोबत ठेवणे चांगले ठरेल!`,
      'Tamil': `உங்கள் பயணத்தில் ${stopNames} போன்ற இடங்கள் உள்ளன. நடப்பதற்கு வசதியான காலணிகளை அணியுங்கள். வெயில் அல்லது மழைக்காக குடை அல்லது சன்ஸ்கிரீன் எடுத்துச் செல்வது நல்லது!`,
      'Telugu': `మీ ప్రయాణంలో ${stopNames} వంటి ప్రదేశాలు ఉన్నాయి. నడవడానికి సౌకర్యంగా ఉండే బూట్లు వేసుకోండి. ఎండ లేదా వాన కోసం గొడుగు లేదా సన్‌స్క్రీన్ తీసుకెళ్లడం మంచిది!`,
      'Bengali': `আপনার ভ্রমণে ${stopNames} এর মতো জায়গা রয়েছে। আরামদায়ক হাঁটার জুতো পরুন। রোদ বা বৃষ্টির জন্য ছাতা বা সানস্ক্রিন সাথে রাখা ভালো হবে!`,
      'Kannada': `ನಿಮ್ಮ ಪ್ರಯಾಣದಲ್ಲಿ ${stopNames} ನಂತಹ ಸ್ಥಳಗಳಿವೆ. ನಡಿಗೆಗೆ ಆರಾಮದಾಯಕವಾದ ಶೂಗಳನ್ನು ಧರಿಸಿ. ಬಿಸಿಲು ಅಥವಾ ಮಳೆಗಾಗಿ ಛತ್ರಿ ಅಥವಾ ಸನ್‌ಸ್ಕ್ರೀನ್ ಜೊತೆಗೆ ಇಟ್ಟುಕೊಳ್ಳುವುದು ಉತ್ತಮ!`,
      'Gujarati': `તમારા પ્રવાસમાં ${stopNames} જેવા સ્થળો શામેલ છે. ચાલવા માટે આરામદાયक શૂઝ પહેરો. તડકા કે વરસાદ માટે છત્રી અથવા સનસ્ક્રીન સાથે રાખવું સારું રહેશે!`,
      'Malayalam': `നിങ്ങളുടെ യാത്രയിൽ ${stopNames} പോലുള്ള സ്ഥലങ്ങളുണ്ട്. നടക്കാൻ സുഖകരമായ ഷൂസ് ധരിക്കുക. വെയിലിനും മഴയ്ക്കും ആവശ്യമായ കുടയോ സൺസ്ക്രീനോ കരുതുന്നത് നന്നായിരിക്കും!`,
      'Punjabi': `ਤੁਹਾਡੀ ਯਾਤਰਾ ਵਿੱਚ ${stopNames} ਵਰਗੀਆਂ ਥਾਵਾਂ ਸ਼ਾਮਲ ਹਨ। ਤੁਰਨ ਲਈ ਆਰਾਮਦਾਇਕ ਜੁੱਤੇ ਪਾਓ। ਧੁੱਪ ਜਾਂ ਮੀਂਹ ਲਈ ਛਤਰੀ ਜਾਂ ਸਨਸਕ੍ਰੀਨ ਨਾਲ ਰੱਖਣਾ ਚੰਗਾ ਰਹੇਗਾ!`,
      'English': `Since your trip includes places like ${stopNames}, we highly recommend wearing comfortable walking shoes and breathable clothing. Bringing sunglasses or an umbrella is also a smart idea depending on local conditions!`
    };
    return wearMessages[language] || wearMessages['English'];
  }

  // 3. FOOD / EAT / RESTAURANT / CAFE
  const foodKeywords = ['food', 'eat', 'drink', 'cafe', 'restaurant', 'lunch', 'dinner', 'breakfast', 'tea', 'chai', 'coffee', 'vegetarian', 'hungry'];
  if (foodKeywords.some(f => query.includes(f))) {
    const foodStops = stops.filter(s => 
      s.category?.toLowerCase() === 'food' || 
      ['cafe', 'restaurant', 'bistro', 'food', 'chai', 'coffee', 'eatery', 'dhaba'].some(k => s.name?.toLowerCase().includes(k) || s.typeLabel?.toLowerCase().includes(k))
    );

    if (foodStops.length > 0) {
      const foodStopsList = foodStops.map(s => `- **${s.name}** (${s.typeLabel || s.category}): ${s.tip || s.description || 'Enjoy delicious local food here.'}`).join('\n');
      const foodFoundMessages = {
        'Hindi': `आपके यात्रा कार्यक्रम में ये भोजन स्थान शामिल हैं:\n${foodStopsList}`,
        'Marathi': `तुमच्या प्रवास योजनेत या खाद्यपदार्थांच्या ठिकाणांचा समावेश आहे:\n${foodStopsList}`,
        'Tamil': `உங்கள் பயண திட்டத்தில் இந்த உணவு இடங்கள் உள்ளன:\n${foodStopsList}`,
        'Telugu': `మీ ప్రయాణ ప్రణాళికలో ఈ క్రింది ఆహార ప్రదేశాలు ఉన్నాయి:\n${foodStopsList}`,
        'Bengali': `আপনার ভ্রমণ তালিকায় এই খাবারের জায়গাগুলি রয়েছে:\n${foodStopsList}`,
        'Kannada': `ನಿಮ್ಮ ಪ್ರವಾಸ ಯೋಜನೆಯಲ್ಲಿ ಈ ಕೆಳಗಿನ ಆಹಾರ ಸ್ಥಳಗಳಿವೆ:\n${foodStopsList}`,
        'Gujarati': `તમારા પ્રવાસ કાર્યક્રમમાં આ ખાણીપીણીના સ્થળો શામેલ છે:\n${foodStopsList}`,
        'Malayalam': `നിങ്ങളുടെ യാത്രാ പദ്ധതിയിൽ ഈ ഭക്ഷണ സ്ഥലങ്ങൾ ഉൾപ്പെടുന്നു:\n${foodStopsList}`,
        'Punjabi': `ਤੁਹਾਡੀ ਯਾਤਰਾ ਯੋਜਨਾ ਵਿੱਚ ਖਾਣ-ਪੀਣ ਦੀਆਂ ਇਹ ਥਾਵਾਂ ਸ਼ਾਮਲ ਹਨ:\n${foodStopsList}`,
        'English': `Your itinerary has these dining options:\n${foodStopsList}`
      };
      return foodFoundMessages[language] || foodFoundMessages['English'];
    } else {
      const firstStopName = stops[0]?.name || 'your stops';
      const noFoodMessages = {
        'Hindi': `इस यात्रा कार्यक्रम में विशेष भोजन स्टॉप नहीं हैं, लेकिन आप ${firstStopName} के आसपास स्थानीय रेस्तरां और कैफे तलाश सकते हैं!`,
        'Marathi': `या प्रवास योजनेत विशेष खाण्याचे थांबे नाहीत, परंतु तुम्ही ${firstStopName} च्या आसपास स्थानिक रेस्टॉरंट्स आणि कॅफे शोधू शकता!`,
        'Tamil': `இந்த பயண திட்டத்தில் பிரத்யேக உணவு நிறுத்தங்கள் இல்லை, ஆனால் ${firstStopName} அருகில் உள்ள உணவகங்களை நீங்கள் பார்வையிடலாம்!`,
        'Telugu': `ఈ ప్రయాణంలో ప్రత్యేక ఆహార స్థలాలు లేవు, కానీ మీరు ${firstStopName} సమీపంలో స్థానిక రెస్టారెంట్లు మరియు కేఫ్‌లను చూడవచ్చు!`,
        'Bengali': `এই ভ্রমণ পরিকল্পনায় বিশেষ কোনো খাবারের স্টপ নেই, তবে আপনি ${firstStopName} এর আশেপাশে স্থানীয় রেস্তোরাঁ ও ক্যাফে খুঁজে দেখতে পারেন!`,
        'Kannada': `ಈ ಪ್ರವಾಸ ಯೋಜನೆಯಲ್ಲಿ ನಿರ್ದಿಷ್ಟ ಆಹಾರ ನಿಲ್ದಾಣಗಳಿಲ್ಲ, ಆದರೆ ನೀವು ${firstStopName} ನ ಹತ್ತಿರ ಸ್ಥಳೀಯ ಉಪಹಾರ ಗೃಹಗಳನ್ನು ಅನ್ವೇಷಿಸಬಹುದು!`,
        'Gujarati': `આ પ્રવાસમાં खास ખાણીપીણીના સ્ટોપ નથી, પરંતુ તમે ${firstStopName} ની આસપાસ સ્થાનિક રેસ્ટોરન્ટ્સ અને કેફે શોધી શકો છો!`,
        'Malayalam': `ഈ യാത്രാ പദ്ധതിയിൽ പ്രത്യേക ഭക്ഷണ സ്റ്റോപ്പുകൾ ഇല്ല, എങ്കിലും ${firstStopName} ന് സമീപമുള്ള പ്രാദേശിക ഹോട്ടലുകൾ സന്ദർശിക്കാവുന്നതാണ്!`,
        'Punjabi': `ਇਸ ਯਾਤਰਾ ਵਿੱਚ ਕੋਈ ਖਾਸ ਖਾਣ-ਪੀਣ ਦਾ ਸਟਾਪ ਨਹੀਂ ਹੈ, ਪਰ ਤੁਸੀਂ ${firstStopName} ਦੇ ਨੇੜੇ ਸਥਾਨਕ ਰੈਸਟੋਰੈਂਟ ਅਤੇ ਕੈਫੇ ਦੇਖ ਸਕਦੇ ਹੋ!`,
        'English': `There are no specific food stops scheduled in this itinerary, but you can find great local eateries and cafes immediately surrounding ${firstStopName} and other stops!`
      };
      return noFoodMessages[language] || noFoodMessages['English'];
    }
  }

  // 4. PHOTO / CAMERA / PICTURE / VIEW / TIPS
  const photoKeywords = ['photo', 'camera', 'picture', 'spot', 'view', 'tip', 'insider', 'see', 'look'];
  if (photoKeywords.some(p => query.includes(p))) {
    const tipList = stops.map((s, idx) => `${idx + 1}. **${s.name}**: ${s.tip || 'Great views! Enjoy your time.'}`).join('\n');
    const photoMessages = {
      'Hindi': `यहाँ आपके स्थानों के लिए कुछ बेहतरीन सुझाव और फोटो स्पॉट दिए गए हैं:\n${tipList}`,
      'Marathi': `येथे तुमच्या ठिकाणांसाठी काही उत्तम टिप्स आणि फोटो स्पॉट्स दिले आहेत:\n${tipList}`,
      'Tamil': `உங்கள் நிறுத்தங்களுக்கான சில சிறந்த குறிப்புகள் மற்றும் புகைப்பட இடங்கள் இதோ:\n${tipList}`,
      'Telugu': `మీ ప్రదేశాలకు సంబంధించిన కొన్ని మంచి చిట్కాలు మరియు ఫోటో స్పాట్స్ ఇవి:\n${tipList}`,
      'Bengali': `আপনার স্টপগুলির জন্য কিছু চমৎকার টিপস ও ফটো স্পট নিচে দেওয়া হলো:\n${tipList}`,
      'Kannada': `ನಿಮ್ಮ ನಿಲ್ದಾಣಗಳಿಗಾಗಿ ಕೆಲವು ಉತ್ತಮ ಸಲಹೆಗಳು ಮತ್ತು ಫೋಟೋ ತಾಣಗಳು ಇಲ್ಲಿವೆ:\n${tipList}`,
      'Gujarati': `અહીં તમારા સ્ટોપ્સ માટે કેટલાક શ્રેષ્ઠ સૂચનો અને ફોટો સ્પોટ્સ આપેલા છે:\n${tipList}`,
      'Malayalam': `നിങ്ങളുടെ സ്റ്റോപ്പുകൾക്കായുള്ള ചില മികച്ച ടിപ്പുകളും ഫോട്ടോ സ്പോട്ടുകളും താഴെ നൽകുന്നു:\n${tipList}`,
      'Punjabi': `ਇੱਥੇ ਤੁਹਾਡੀਆਂ ਥਾਵਾਂ ਲਈ ਕੁਝ ਵਧੀਆ ਸੁਝਾਅ ਅਤੇ ਫੋਟੋ ਸਪਾਟ ਦਿੱਤੇ ਗਏ ਹਨ:\n${tipList}`,
      'English': `Here are photo spots and local tips for your stops:\n${tipList}`
    };
    return photoMessages[language] || photoMessages['English'];
  }

  // 5. TIME / DURATION / MINUTES / HOURS
  const timeKeywords = ['time', 'duration', 'long', 'stop', 'minutes', 'hour', 'schedule'];
  if (timeKeywords.some(t => query.includes(t))) {
    const durationList = stops.map((s, idx) => `${idx + 1}. **${s.name}**: ${s.duration} mins`).join('\n');
    const totalDuration = stops.reduce((sum, s) => sum + s.duration, 0);
    const timeMessages = {
      'Hindi': `प्रत्येक स्टॉप पर बिताने की अवधि इस प्रकार है:\n${durationList}\nकुल अनुमानित समय: ${totalDuration} मिनट।`,
      'Marathi': `प्रत्येक थांब्यावर घालवायची वेळ खालीलप्रमाणे आहे:\n${durationList}\nएकूण अंदाजे वेळ: ${totalDuration} मिनिटे.`,
      'Tamil': `ஒவ்வொரு நிறுத்தத்திலும் செலவிட வேண்டிய நேரம் இதோ:\n${durationList}\nமொத்த மதிப்பிடப்பட்ட நேரம்: ${totalDuration} நிமிடங்கள்.`,
      'Telugu': `ప్రతి స్టాప్ వద్ద గడపవలసిన సమయం ఇక్కడ ఉంది:\n${durationList}\nమొత్తం అంచనా సమయం: ${totalDuration} నిమిషాలు.`,
      'Bengali': `প্রতিটি স্টপে সময় কাটানোর বিবরণ:\n${durationList}\nমোট আনুমানিক সময়: ${totalDuration} মিনিট।`,
      'Kannada': `ಪ್ರತಿಯೊಂದು ನಿಲ್ದಾಣದಲ್ಲಿ ಕಳೆಯಬೇಕಾದ ಸಮಯ ಹೀಗಿದೆ:\n${durationList}\nಒಟ್ಟು ಅಂದಾಜು ಸಮಯ: ${totalDuration} ನಿಮಿಷಗಳು.`,
      'Gujarati': `દરેક સ્ટોપ પર વિતાવવાનો સમય આ મુજબ છે:\n${durationList}\nકુલ અંદાજિત સમય: ${totalDuration} મિનિટ.`,
      'Malayalam': `ഓരോ സ്റ്റോപ്പിലും ചെലവഴിക്കേണ്ട സമയം താഴെ നൽകുന്നു:\n${durationList}\nആകെ കണക്കാക്കിയ സമയം: ${totalDuration} മിനിറ്റ്.`,
      'Punjabi': `ਹਰੇਕ ਸਟਾਪ 'ਤੇ ਬਿਤਾਉਣ ਦਾ ਸਮਾਂ ਇਸ ਤਰ੍ਹਾਂ ਹੈ:\n${durationList}\nਕੁੱਲ ਅਨੁਮਾਨਿਤ ਸਮਾਂ: ${totalDuration} ਮਿੰਟ।`,
      'English': `Here is the planned duration for each of your stops:\n${durationList}\nTotal estimated stay time: ${totalDuration} minutes.`
    };
    return timeMessages[language] || timeMessages['English'];
  }

  // 6. COST / BUDGET / PRICE / FEE
  const costKeywords = ['cost', 'budget', 'price', 'fee', 'ticket', 'rupee', 'money', 'pay', 'inr'];
  if (costKeywords.some(c => query.includes(c))) {
    const feeList = stops.map((s, idx) => `${idx + 1}. **${s.name}**: ${s.fee > 0 ? `₹${s.fee}` : 'Free'}`).join('\n');
    const totalFee = stops.reduce((sum, s) => sum + s.fee, 0);
    const costMessages = {
      'Hindi': `प्रत्येक स्टॉप का प्रवेश शुल्क या अनुमानित लागत:\n${feeList}\nकुल प्रवेश शुल्क बजट: ₹${totalFee}।`,
      'Marathi': `प्रत्येक थांब्याचे प्रवेश शुल्क किंवा अंदाजे खर्च:\n${feeList}\nएकूण अंदाजे बजेट: ₹${totalFee}.`,
      'Tamil': `ஒவ்வொரு நிறுத்தத்தின் நுழைவு கட்டணம் அல்லது மதிப்பிடப்பட்ட செலவு:\n${feeList}\nமொத்த மதிப்பிடப்பட்ட பட்ஜெட்: ₹${totalFee}.`,
      'Telugu': `ప్రతి స్టాప్ యొక్క ప్రవేశ రుసుము లేదా అంచనా ఖర్చు:\n${feeList}\nమొత్తం బడ్జెట్ ఖర్చు: ₹${totalFee}.`,
      'Bengali': `প্রতিটি স্টপের প্রবেশ মূল্য বা আনুমানিক খরচ:\n${feeList}\nমোট আনুমানিক বাজেট: ₹${totalFee}।`,
      'Kannada': `ಪ್ರತಿ ನಿಲ್ದಾಣದ ಪ್ರವೇಶ ಶುಲ್ಕ ಅಥವಾ అಂದಾಜು ವೆಚ್ಚ:\n${feeList}\nಒಟ್ಟು ಅಂದಾಜು ವೆಚ್ಚ: ₹${totalFee}.`,
      'Gujarati': `દરેક સ્ટોપની પ્રવેશ ફી અથવા અંદાજિત ખર્ચ:\n${feeList}\nકુલ અંદાજित બજેટ: ₹${totalFee}.`,
      'Malayalam': `ഓരോ സ്റ്റോപ്പിലെയും പ്രവേശന ഫീസ് അല്ലെങ്കിൽ കണക്കാക്കിയ ചിലവ്:\n${feeList}\nആകെ കണക്കാക്കിയ ബജറ്റ്: ₹${totalFee}.`,
      'Punjabi': `ਹਰੇਕ ਸਟਾਪ ਦੀ ਟਿਕਟ ਜਾਂ ਅਨੁਮਾਨਿਤ ਖਰਚਾ:\n${feeList}\nਕੁੱਲ ਖਰਚਾ ਬਜਟ: ₹${totalFee}।`,
      'English': `Here is the entry fee/spending breakdown for your stops:\n${feeList}\nTotal estimated admission budget: ₹${totalFee}.`
    };
    return costMessages[language] || costMessages['English'];
  }

  // 7. DEFAULT FALLBACK RESPONSE
  const defaultMessages = {
    'Hindi': `मैं **लोकल डेमो मोड** (कोई एपीआई कुंजी नहीं) में हूँ। यहाँ आपकी यात्रा का विवरण है:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nपूरी बातचीत अनलॉक करने के लिए सेटिंग्स में मुफ्त जेमिनी एपीआई कुंजी जोड़ें!`,
    'Marathi': `मी **लोकल डेमो मोड** (कोणतीही एपीआय की नाही) मध्ये आहे. तुमच्या प्रवासाचा तपशील खालीलप्रमाणे:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nसंभाषण अनलॉक करण्यासाठी सेटिंग्जमध्ये विनामूल्य जेमिनी एपीआय की जोडा!`,
    'Tamil': `நான் **உள்ளூர் டெமோ பயன்முறையில்** (API கீ இல்லை) உள்ளேன். உங்கள் பயண விவரங்கள் இதோ:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nமுழு உரையாடலுக்கு செட்டிங்ஸில் இலவச ஜெமினி API கீயைச் சேர்க்கவும்!`,
    'Telugu': `నేను **లోకల్ డెమో మోడ్** లో ఉన్నాను. మీ ప్రయాణ వివరాలు ఇక్కడ ఉన్నాయి:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nసంభాషణను పూర్తిగా అన్‌లాక్ చేయడానికి సెట్టింగ్స్‌లో జెమిని API కీని జోడించండి!`,
    'Bengali': `আমি **লোকাল ডেমো মোডে** রয়েছি। আপনার ভ্রমণের বিবরণ:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nসম্পূর্ণ চ্যাটের জন্য সেটিংসে একটি বিনামূল্যে জেমিনি এপিআই কি যোগ করুন!`,
    'Kannada': `ನಾನು **ಲೋಕಲ್ ಡೆಮೊ ಮೋಡ್** ನಲ್ಲಿದ್ದೇನೆ. ನಿಮ್ಮ ಪ್ರವಾಸದ ವಿವರಗಳು ಇಲ್ಲಿವೆ:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nಸಂಪೂರ್ಣ ಸಂಭಾಷಣೆಗಾಗಿ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಉಚಿತ ಜೆಮಿನಿ ಎಪಿಐ ಕೀಲಿಯನ್ನು ಸೇರಿಸಿ!`,
    'Gujarati': `હું **લોકલ ડેમો મોડ** માં છું. તમારા પ્રવાસની વિગતો આ રહી:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nસંપૂર્ણ સુવિધા માટે સેટિંગ્સમાં જેમિની એપીઆઈ કી ઉમેરો!`,
    'Malayalam': `ഞാൻ **ലോക്കൽ ഡെമോ മോഡിൽ** ആണ്. യാത്രാ വിവരങ്ങൾ താഴെ നൽകുന്നു:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nപൂർണ്ണമായി ഉപയോഗിക്കാൻ സെറ്റിങ്സിൽ സൌജന്യ ജെമിനി എപിഐ കീ നൽകുക!`,
    'Punjabi': `ਮੈਂ **ਲੋਕਲ ਡੈਮো ਮੋਡ** ਵਿੱਚ ਹਾਂ। ਤੁਹਾਡੀ ਯਾਤਰਾ ਦਾ ਵੇਰਵਾ:\n\n${stops.map((s, i) => `${i+1}. ${s.name} (${s.typeLabel || s.category}) - ${s.tip}`).join('\n')}\n\nਪੂਰੀ ਸੁਵਿਧਾ ਲਈ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਮੁਫਤ ਜੇਮਿਨੀ API ਕੁੰਜੀ ਜੋੜੋ!`,
    'English': `I am running in **Local Demo Mode** (no Gemini API Key set). Here are the details of your active stops:\n\n${stops.map((s, i) => `${i+1}. **${s.name}** (${s.typeLabel || s.category}) — Tip: ${s.tip}`).join('\n')}\n\nTo ask custom or open-ended questions, please add a free Gemini API key in ⚙️ Settings!`
  };
  return defaultMessages[language] || defaultMessages['English'];
}

/**
 * Fetches popular tourist places using Gemini AI tailored to the active scope.
 */
export async function fetchPopularPlacesAI(locationName, interests, budget, apiKey, languageName = 'English', exploreScope = 'city', startCoords = null) {
  if (!apiKey) {
    throw new Error("Gemini API key is required to use AI Popular Areas search.");
  }
  
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { responseMimeType: 'application/json' }
  });

  const startLat = startCoords ? startCoords.lat : "[Latitude]";
  const startLng = startCoords ? (startCoords.lon || startCoords.lng) : "[Longitude]";

  let prompt = "";

  if (exploreScope === 'local') {
    prompt = `
You are a Hyperlocal Micro-Trip Planner. Generate a list of popular tourist places in "${languageName}" for a "Local Exploration" trip matching these criteria:
- Starting Location Name: "${locationName}"
- Starting Coordinates: ${startLat}, ${startLng}
- Selected Interests: ${interests.join(', ')}
- Approximate Budget: ₹${budget}

Strict Constraints:
1. All recommended spots MUST be within a 1km to 15km radius from the starting coordinates.
2. Prioritize hidden gems, cozy cafes, neighborhood restaurants, parks, and sports bars strictly nearby or within very close vicinity.
3. Do not recommend long-distance highways or out-of-town locations.
4. Estimate coordinates (latitude and longitude) as accurately as possible close to starting coordinates.

Return the list strictly in the following JSON format:
{
  "places": [
    {
      "id": "local-spot-1",
      "name": "Exact Name of Spot",
      "lat": [Latitude within 1km to 15km from starting coordinates],
      "lon": [Longitude within 1km to 15km from starting coordinates],
      "category": "culture", // must be one of: "culture", "food", "nightlife", "nature", "accommodation"
      "typeLabel": "Café", // e.g., "Café", "Park", "Local Pub", "Sightseeing"
      "description": "Short micro-description of the vibe.",
      "fee": 200, // estimated entry fee or average spending per person in INR
      "duration": 45, // recommended duration to spend there in minutes
      "openingHours": "09:00 - 22:00"
    }
  ]
}
    `;
  } else if (exploreScope === 'city') {
    prompt = `
You are an Urban City Tour Guide. Generate a list of popular tourist places in "${languageName}" for a "City Highlights" trip matching these criteria:
- Starting Location Name: "${locationName}"
- Starting Coordinates: ${startLat}, ${startLng}
- Selected Interests: ${interests.join(', ')}
- Approximate Budget: ₹${budget}

Strict Constraints:
1. Recommended spots MUST span across the broader metropolitan area (10km to 40km radius from the starting coordinates).
2. Balance the itinerary with a mix of: iconic monuments, famous dining spots, shopping streets, and dynamic local hangouts.
3. Organise the stops to be distributed throughout the city/town grid.

Return the list strictly in the following JSON format:
{
  "places": [
    {
      "id": "city-spot-1",
      "name": "Famous City Landmark Name",
      "lat": [Latitude within 10km to 40km from start coordinates],
      "lon": [Longitude within 10km to 40km from start coordinates],
      "category": "culture", // must be one of: "culture", "food", "nightlife", "nature", "accommodation"
      "typeLabel": "Museum", // e.g., "Museum", "Scenic Viewpoint", "Hotel"
      "description": "Why this landmark is a must-visit.",
      "fee": 150, // estimated entry fee or average spending per person in INR
      "duration": 90, // recommended duration to spend there in minutes
      "openingHours": "09:00 - 18:00"
    }
  ]
}
    `;
  } else {
    // exploreScope === 'state'
    prompt = `
You are a Regional Road-Trip Planner. Generate a list of popular tourist places in "${languageName}" for a "State Escapade" matching these criteria:
- Starting Location Name: "${locationName}"
- Starting Coordinates: ${startLat}, ${startLng}
- Selected Interests: ${interests.join(', ')}
- Approximate Budget: ₹${budget}

Strict Constraints:
1. This is a regional road trip. Spots MUST be distributed along a highway corridor stretching up to 100km to 300km away from the starting coordinates.
2. Recommend scenic highway stops, regional heritage towns, nature reserves, state parks, and highway-side dining.
3. Ensure the coordinates (lat, lon) are geographically accurate for the regional towns/attractions recommended (up to 300km away).

Return the list strictly in the following JSON format:
{
  "places": [
    {
      "id": "state-spot-1",
      "name": "Regional Landmark / Highway Stop",
      "lat": [Latitude along the highway / nearby district up to 300km away from starting coordinates],
      "lon": [Longitude along the highway / nearby district up to 300km away from starting coordinates],
      "category": "nature", // must be one of: "culture", "food", "nightlife", "nature", "accommodation"
      "typeLabel": "Heritage Town", // e.g., "Heritage Town", "Scenic Viewpoint", "Nature Reserve"
      "description": "What makes this regional getaway spot worth the drive.",
      "fee": 500, // estimated entry fee or average spending per person in INR
      "duration": 120, // recommended duration to spend there in minutes
      "openingHours": "Open"
    }
  ]
}
    `;
  }

  try {
    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text());
    
    if (parsed && Array.isArray(parsed.places)) {
      return parsed.places.map((p, idx) => ({
        ...p,
        id: p.id || `ai-popular-${idx}-${Date.now()}`,
        category: p.category || 'culture',
        typeLabel: p.typeLabel || 'Sightseeing',
        lat: typeof p.lat === 'number' ? p.lat : (p.latitude ? parseFloat(p.latitude) : 0),
        lon: typeof p.lon === 'number' ? p.lon : (typeof p.lng === 'number' ? p.lng : (p.longitude ? parseFloat(p.longitude) : 0)),
        fee: typeof p.fee === 'number' ? p.fee : 0,
        duration: typeof p.duration === 'number' ? p.duration : 60,
        openingHours: p.openingHours || 'Open'
      }));
    }
    return [];
  } catch (error) {
    console.error("Gemini popular places generation failed:", error);
    throw new Error("Failed to fetch popular places from Gemini AI: " + error.message);
  }
}
