import React, { useState, useEffect, useRef } from 'react';
import { Compass, Settings, AlertCircle, RefreshCw, Navigation, Sun, Moon, Save, History as HistoryIcon, PlusCircle } from 'lucide-react';
import './App.css';

// Services
import { calculateRadius, fetchNearbyPlaces } from './services/overpass';
import { fetchCurrentWeather } from './services/weather';
import { getRoute } from './services/osrm';
import { preFilterPOIs, generateItinerary, generateSwapStop, fetchPopularPlacesAI } from './services/gemini';
import { calculateDistance } from './services/geo';

// Components
import Sidebar from './components/Sidebar';
import Map from './components/Map';
import Timeline from './components/Timeline';
import SettingsModal, { getStoredApiKeys } from './components/SettingsModal';
import TripHistory, { saveTrip } from './components/TripHistory';
import ChatPanel from './components/ChatPanel';

// Supported Languages Definition
const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', native: 'मराठी' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ' }
];

// Localization Dictionary
const TRANSLATIONS = {
  en: {
    startPoint: "Starting Point",
    searchPlaceholder: "Search address or city...",
    timeBudget: "Free Time Budget",
    spendBudget: "Spend Budget",
    transportMode: "Transport Mode",
    walk: "Walk",
    cycle: "Cycle",
    bike: "Bike",
    car: "Car",
    drive: "Drive",
    interests: "Interests",
    cultureLabel: "🏛️ Sights & Culture",
    foodLabel: "🍕 Food & Dining",
    nightlifeLabel: "🍺 Nightlife & Bars",
    natureLabel: "🌳 Parks & Nature",
    accommodationLabel: "🏨 Stays & Hostels",
    generateBtn: "Generate Spontaneous Plan",
    loadingBtn: "Plotting Route...",
    itineraryTitle: "Your Spontaneous Itinerary",
    stopsLabel: "Stops",
    timeLabel: "Time",
    costLabel: "Cost",
    narrativeTitle: "AI Local Guide Narrative",
    departurePoint: "Departure Point",
    departureDesc: "Your detected starting location",
    tipPrefix: "Tip:",
    freeLabel: "Free",
    startTimeLabel: "Start Time",
    swapTooltip: "Swap Stop",
    hoursLabel: "h",
    minsLabel: "m",
    hoursAbbr: "hrs",
    daysLabel: "Days",
    daysAbbr: "d",
    hoursFullLabel: "Hours",
    trackMe: "Track Me",
    checkingWeather: "Checking weather conditions...",
    scanningSpots: "Scanning nearby spots...",
    rankingDestinations: "Ranking destinations...",
    optimizingRoutes: "Optimizing routes...",
    generatingNarrative: "Generating AI narrative...",
    swappingStop: "Swapping stop...",
    updatingNarrative: "Updating AI narrative..."
  },
  hi: {
    startPoint: "प्रस्थान बिंदु",
    searchPlaceholder: "पता या शहर खोजें...",
    timeBudget: "खाली समय का बजट",
    spendBudget: "खर्च का बजट",
    transportMode: "परिवहन का साधन",
    walk: "पैदल",
    cycle: "साइकिल",
    bike: "मोटरबाइक",
    car: "कार",
    drive: "गाड़ी",
    interests: "रुचियां",
    cultureLabel: "🏛️ दर्शन और संस्कृति",
    foodLabel: "🍕 भोजन और भोजन व्यवस्था",
    nightlifeLabel: "🍺 नाइटलाइफ़ और बार",
    natureLabel: "🌳 पार्क और प्रकृति",
    accommodationLabel: "🏨 ठहरने के स्थान",
    generateBtn: "यात्रा योजना बनाएं",
    loadingBtn: "मार्ग तैयार किया जा रहा है...",
    itineraryTitle: "आपकी सहज यात्रा सूची",
    stopsLabel: "स्थान",
    timeLabel: "समय",
    costLabel: "खर्च",
    narrativeTitle: "एआई स्थानीय गाइड वर्णन",
    departurePoint: "प्रस्थान स्थल",
    departureDesc: "आपका निर्धारित प्रारंभिक स्थान",
    tipPrefix: "सुझाव:",
    freeLabel: "मुफ़्त",
    startTimeLabel: "प्रस्थान समय",
    swapTooltip: "स्थान बदलें",
    hoursLabel: "घं",
    minsLabel: "मि",
    hoursAbbr: "घंटे",
    daysLabel: "दिन",
    daysAbbr: "दि",
    hoursFullLabel: "घंटे",
    trackMe: "ट्रैक करें",
    checkingWeather: "मौसम की स्थिति जांची जा रही है...",
    scanningSpots: "आसपास के स्थानों की खोज जारी है...",
    rankingDestinations: "स्थानों को श्रेणीबद्ध किया जा रहा है...",
    optimizingRoutes: "मार्ग अनुकूलित किया जा रहा है...",
    generatingNarrative: "एआई यात्रा वर्णन तैयार किया जा रहा है...",
    swappingStop: "स्थान बदला जा रहा है...",
    updatingNarrative: "एआई वर्णन अद्यतन किया जा रहा है..."
  },
  mr: {
    startPoint: "प्रस्थान बिंदू",
    searchPlaceholder: "पत्ता किंवा शहर शोधा...",
    timeBudget: "रिकाम्या वेळेचे बजेट",
    spendBudget: "खर्चाचे बजेट",
    transportMode: "प्रवासाचे साधन",
    walk: "चालणे",
    cycle: "सायकल",
    bike: "मोटरबाइक",
    car: "कार",
    drive: "गाडी",
    interests: "आवड",
    cultureLabel: "🏛️ दर्शन आणि संस्कृती",
    foodLabel: "🍕 अन्न आणि जेवण",
    nightlifeLabel: "🍺 नाईटलाईफ आणि बार",
    natureLabel: "🌳 उद्याने आणि निसर्ग",
    accommodationLabel: "🏨 राहण्याची ठिकाणे",
    generateBtn: "प्रवासाची योजना तयार करा",
    loadingBtn: "मार्ग शोधत आहे...",
    itineraryTitle: "तुमची प्रवासाची योजना",
    stopsLabel: "थांबे",
    timeLabel: "वेळ",
    costLabel: "खर्च",
    narrativeTitle: "एआय मार्गदर्शक माहिती",
    departurePoint: "प्रस्थान बिंदू",
    departureDesc: "तुमचे सुरुवातीचे स्थान",
    tipPrefix: "टीप:",
    freeLabel: "मोफत",
    startTimeLabel: "प्रस्थानाची वेळ",
    swapTooltip: "थांबा बदला",
    hoursLabel: "ता",
    minsLabel: "मि",
    hoursAbbr: "तास",
    daysLabel: "दिवस",
    daysAbbr: "दि",
    hoursFullLabel: "तास",
    trackMe: "ट्रॅक करा",
    checkingWeather: "हवामानाचा अंदाज घेतला जात आहे...",
    scanningSpots: "जवळपासची ठिकाणे शोधत आहे...",
    rankingDestinations: "ठिकाणे क्रमवारी लावली जात आहेत...",
    optimizingRoutes: "मार्ग सुधारत आहे...",
    generatingNarrative: "एआय माहिती तयार करत आहे...",
    swappingStop: "थांबा बदलत आहे...",
    updatingNarrative: "एआय माहिती अद्ययावत करत आहे..."
  },
  ta: {
    startPoint: "தொடக்க புள்ளி",
    searchPlaceholder: "முகவரி அல்லது நகரத்தைத் தேடுங்கள்...",
    timeBudget: "இலவச நேர பட்ஜெட்",
    spendBudget: "செலவு பட்ஜெட்",
    transportMode: "போக்குவரத்து முறை",
    walk: "நடை",
    cycle: "மிதிவண்டி",
    bike: "பைக்",
    car: "கார்",
    drive: "வண்டி",
    interests: "விருப்பங்கள்",
    cultureLabel: "🏛️ காட்சிகள் & பண்பாடு",
    foodLabel: "🍕 உணவு & உணவு முறை",
    nightlifeLabel: "🍺 இரவு வாழ்க்கை & பார்கள்",
    natureLabel: "🌳 பூங்காக்கள் & இயற்கை",
    accommodationLabel: "🏨 தங்கும் இடங்கள்",
    generateBtn: "பயண திட்டம் உருவாக்கு",
    loadingBtn: "பாதை கணக்கிடப்படுகிறது...",
    itineraryTitle: "உங்கள் பயண அட்டவணை",
    stopsLabel: "இடங்கள்",
    timeLabel: "நேரம்",
    costLabel: "செലவு",
    narrativeTitle: "ஏஐ உள்ளூர் வழிகாட்டி உரை",
    departurePoint: "புறப்படும் இடம்",
    departureDesc: "கண்டறியப்பட்ட புறப்படும் இடம்",
    tipPrefix: "குறிப்பு:",
    freeLabel: "இலவசம்",
    startTimeLabel: "புறப்படும் நேரம்",
    swapTooltip: "இடத்தை மாற்று",
    hoursLabel: "ம",
    minsLabel: "நி",
    hoursAbbr: "மணி",
    daysLabel: "நாட்கள்",
    daysAbbr: "நா",
    hoursFullLabel: "மணி நேரம்",
    trackMe: "தொடரவும்",
    checkingWeather: "வானிலை சரிபார்க்கப்படுகிறது...",
    scanningSpots: "அருகிலுள்ள இடங்கள் தேடப்படுகின்றன...",
    rankingDestinations: "இடங்கள் வரிசைப்படுத்தப்படுகின்றன...",
    optimizingRoutes: "பாதை மேம்படுத்தப்படுகிறது...",
    generatingNarrative: "AI பயண விவரம் உருவாக்கப்படுகிறது...",
    swappingStop: "இடம் மாற்றப்படுகிறது...",
    updatingNarrative: "AI பயண விவரம் புதுப்பிக்கப்படுகிறது..."
  },
  te: {
    startPoint: "ప్రారంభ స్థానం",
    searchPlaceholder: "చిరునామా లేదా నగరం కోసం వెతకండి...",
    timeBudget: "ఖాళీ సమయ బడ్జెట్",
    spendBudget: "ఖర్చు బడ్జెట్",
    transportMode: "ప్రయాణ సాధనం",
    walk: "నడక",
    cycle: "సైకిల్",
    bike: "బైక్",
    car: "కారు",
    drive: "కారు",
    interests: "ఆసక్తులు",
    cultureLabel: "🏛️ సంస్కృతి & వీక్షణలు",
    foodLabel: "🍕 ఆహారం & భోజనం",
    nightlifeLabel: "🍺 నైట్‌లైఫ్ & బార్స్",
    natureLabel: "🌳 ఉద్యానవనాలు & ప్రకృతి",
    accommodationLabel: "🏨 వసతి గృహాలు",
    generateBtn: "ప్రయాణ ప్రణాళికను సిద్ధం చేయి",
    loadingBtn: "మార్గం సిద్ధం అవుతోంది...",
    itineraryTitle: "మీ ప్రయాణ ప్రణాళిక",
    stopsLabel: "స్టాప్‌లు",
    timeLabel: "సమయం",
    costLabel: "ధర",
    narrativeTitle: "AI స్థానిక గైడ్ వివరణ",
    departurePoint: "ప్రారంభ స్థానం",
    departureDesc: "గుర్తించిన ప్రారంభ స్థానం",
    tipPrefix: "చిట్కా:",
    freeLabel: "ఉచితం",
    startTimeLabel: "ప్రారంభ సమయం",
    swapTooltip: "స్టాప్ మార్చండి",
    hoursLabel: "గం",
    minsLabel: "ని",
    hoursAbbr: "గంటలు",
    daysLabel: "రోజులు",
    daysAbbr: "రో",
    hoursFullLabel: "గంటలు",
    trackMe: "ట్రాక్ చేయి",
    checkingWeather: "వాతావరణ పరిస్థితులను తనిఖీ చేస్తోంది...",
    scanningSpots: "సమీప ప్రాంతాలను శోధిస్తోంది...",
    rankingDestinations: "ప్రదేశాలను వర్గీకరిస్తోంది...",
    optimizingRoutes: "మార్గాలను అనుకూలపరుస్తోంది...",
    generatingNarrative: "AI వివరణను సిద్ధం చేస్తోంది...",
    swappingStop: "ప్రదేశాన్ని మారుస్తోంది...",
    updatingNarrative: "AI వివరణను అప్‌డేట్ చేస్తోంది..."
  },
  bn: {
    startPoint: "প্রারম্ভিক স্থান",
    searchPlaceholder: "ঠিকানা বা শহর খুঁজুন...",
    timeBudget: "অবসর সময়ের বাজেট",
    spendBudget: "খরচ বাজেট",
    transportMode: "পরিবহন মোড",
    walk: "হাঁটা",
    cycle: "সাইকেল",
    bike: "বাইক",
    car: "গাড়ি",
    drive: "গাড়ি",
    interests: "পছন্দসমূহ",
    cultureLabel: "🏛️ সংস্কৃতি ও দর্শন",
    foodLabel: "🍕 খাবার ও ডাইনিং",
    nightlifeLabel: "🍺 নাইটলাইফ ও বার",
    natureLabel: "🌳 পার্ক ও প্রকৃতি",
    accommodationLabel: "🏨 থাকার জায়গা",
    generateBtn: "ভ্রমণ পরিকল্পনা তৈরি করুন",
    loadingBtn: "পথ নির্ধারণ করা হচ্ছে...",
    itineraryTitle: "আপনাদের ভ্রমণ পরিকল্পনা",
    stopsLabel: "স্থান",
    timeLabel: "সময়",
    costLabel: "ব্যয়",
    narrativeTitle: "এআই স্থানীয় গাইড বর্ণনা",
    departurePoint: "যাত্রার স্থান",
    departureDesc: "আপনার প্রারম্ভিক অবস্থান",
    tipPrefix: "পরামর্শ:",
    freeLabel: "বিনামূল্যে",
    startTimeLabel: "যাত্রার সময়",
    swapTooltip: "স্থান পরিবর্তন করুন",
    hoursLabel: "ঘণ্টা",
    minsLabel: "মি",
    hoursAbbr: "ঘণ্টা",
    daysLabel: "দিন",
    daysAbbr: "দি",
    hoursFullLabel: "ঘণ্টা",
    trackMe: "ট্রাক করুন",
    checkingWeather: "আবহাওয়া পরীক্ষা করা হচ্ছে...",
    scanningSpots: "কাছাকাছি স্থান খোঁজা হচ্ছে...",
    rankingDestinations: "স্থানগুলি মূল্যায়ন করা হচ্ছে...",
    optimizingRoutes: "পথ অপ্টিমাইজ করা হচ্ছে...",
    generatingNarrative: "AI বর্ণনা তৈরি করা হচ্ছে...",
    swappingStop: "স্থান পরিবর্তন করা হচ্ছে...",
    updatingNarrative: "AI বর্ণনা আপডেট করা হচ্ছে..."
  },
  kn: {
    startPoint: "ಆರಂಭಿಕ ಸ್ಥಳ",
    searchPlaceholder: "ವಿಳಾಸ ಅಥವಾ ನಗರವನ್ನು ಹುಡುಕಿ...",
    timeBudget: "ಉಚಿತ ಸಮಯದ ಬಡ್ಜೆಟ್",
    spendBudget: "ಖರ್ಚಿನ ಬಡ್ಜೆಟ್",
    transportMode: "ಸಾರಿಗೆ ವಿಧಾನ",
    walk: "ನಡಿಗೆ",
    cycle: "ಸೈಕಲ್",
    bike: "ಬೈಕ್",
    car: "ಕಾರು",
    drive: "ಡ್ರೈವ್",
    interests: "ಆಸಕ್ತಿಗಳು",
    cultureLabel: "🏛️ ಪ್ರವಾಸಿ ತಾಣ & ಸಂಸ್ಕೃತಿ",
    foodLabel: "🍕 ಆಹಾರ ಮತ್ತು ಊಟ",
    nightlifeLabel: "🍺 ನೈಟ್‌ಲೈಫ್ ಮತ್ತು ಬಾರ್‌ಗಳು",
    natureLabel: "🌳 ಉದ್ಯಾನವನ & ಪ್ರಕೃತಿ",
    accommodationLabel: "🏨 ವಸತಿ ಗೃಹಗಳು",
    generateBtn: "ಪ್ರವಾಸ ಯೋಜನೆ ಸಿದ್ಧಪಡಿಸಿ",
    loadingBtn: "ಮಾರ್ಗ ಸಿದ್ಧವಾಗುತ್ತಿದೆ...",
    itineraryTitle: "ನಿಮ್ಮ ಪ್ರವಾಸದ ವಿವರ",
    stopsLabel: "ತಾಣಗಳು",
    timeLabel: "ಸಮಯ",
    costLabel: "ವೆಚ್ಚ",
    narrativeTitle: "AI ಸ್ಥಳೀಯ ಮಾರ್ಗದರ್ಶಕ ವಿವರಣೆ",
    departurePoint: "ಆರಂಭದ ಸ್ಥಳ",
    departureDesc: "ನಿಮ್ಮ ಆರಂಭಿಕ ಸ್ಥಳ",
    tipPrefix: "ಸಲಹೆ:",
    freeLabel: "ಉಚಿತ",
    startTimeLabel: "ಪ್ರಾರಂಭದ ಸಮಯ",
    swapTooltip: "ತಾಣ ಬದಲಾಯಿಸಿ",
    hoursLabel: "ಗಂ",
    minsLabel: "ನಿ",
    hoursAbbr: "ಗಂಟೆ",
    daysLabel: "ದಿನಗಳು",
    daysAbbr: "ದಿ",
    hoursFullLabel: "ಗಂಟೆಗಳು",
    trackMe: "ಟ್ರಾಕ್ ಮಾಡಿ",
    checkingWeather: "ಹವಾಮಾನ ಪರಿಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...",
    scanningSpots: "ಹತ್ತಿರದ ಸ್ಥಳಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ...",
    rankingDestinations: "ಸ್ಥಳಗಳನ್ನು ಶ್ರೇಣೀಕರಿಸಲಾಗುತ್ತಿದೆ...",
    optimizingRoutes: "ಮಾರ್ಗವನ್ನು ಉತ್ತಮಗೊಳಿಸಲಾಗುತ್ತಿದೆ...",
    generatingNarrative: "AI ವಿವರಣೆಯನ್ನು ತಯಾರಿಸಲಾಗುತ್ತಿದೆ...",
    swappingStop: "ಸ್ಥಳವನ್ನು ಬದಲಾಯಿಸಲಾಗುತ್ತಿದೆ...",
    updatingNarrative: "AI ವಿವರಣೆಯನ್ನು ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ..."
  },
  gu: {
    startPoint: "પ્રારંભિક સ્થાન",
    searchPlaceholder: "સરનામું કે શહેર શોધો...",
    timeBudget: "ખાલી સમયનું બજેટ",
    spendBudget: "ખર્ચનું બજેટ",
    transportMode: "વાહન વ્યવહાર",
    walk: "પગપાળા",
    cycle: "સાયકલ",
    bike: "બાઇક",
    car: "કાર",
    drive: "ગાડી",
    interests: "રુચિઓ",
    cultureLabel: "🏛️ સંસ્કૃતિ અને જોવાલાયક સ્થળો",
    foodLabel: "🍕 ખોરાક અને ડાઇનિંગ",
    nightlifeLabel: "🍺 નાઇટલાઇફ અને બાર્સ",
    natureLabel: "🌳 બગીચા અને પ્રકૃતિ",
    accommodationLabel: "🏨 રહેવાની જગ્યા",
    generateBtn: "યોજના તૈયાર કરો",
    loadingBtn: "માર્ગ તૈયાર થઈ રહ્યો છે...",
    itineraryTitle: "તમારી પ્રવાસ યોજના",
    stopsLabel: "સ્થળો",
    timeLabel: "સમય",
    costLabel: "ખર્ચ",
    narrativeTitle: "AI સ્થાનિક માર્ગદર્શક વર્ણન",
    departurePoint: "પ્રસ્થાન સ્થળ",
    departureDesc: "તમારું પ્રારંભિક સ્થાન",
    tipPrefix: "ટીપ:",
    freeLabel: "મફત",
    startTimeLabel: "શરૂઆતનો સમય",
    swapTooltip: "સ્થળ બદલો",
    hoursLabel: "કલાક",
    minsLabel: "મિ",
    hoursAbbr: "કલાક",
    daysLabel: "દિવસ",
    daysAbbr: "દિ",
    hoursFullLabel: "કલાક",
    trackMe: "ટ્રેક કરો",
    checkingWeather: "હવામાનની સ્થિતિ તપાસી રહ્યા છીએ...",
    scanningSpots: "નજીકના સ્થળો શોધી રહ્યા છીએ...",
    rankingDestinations: "સ્થળોનું વર્ગીકરણ થઈ રહ્યું છે...",
    optimizingRoutes: "માર્ગ શ્રેષ્ઠ બનાવી રહ્યા છીએ...",
    generatingNarrative: "AI વર્ણન તૈયાર થઈ રહ્યું છે...",
    swappingStop: "સ્થળ બદલી રહ્યા છીએ...",
    updatingNarrative: "AI વર્ણન અપડેટ થઈ રહ્યું છે..."
  },
  ml: {
    startPoint: "ആരംഭ സ്ഥലം",
    searchPlaceholder: "വിലാസമോ നഗരമോ തിരയുക...",
    timeBudget: "ഫ്രീ ടൈം ബജറ്റ്",
    spendBudget: "ചെലവ് ബജറ്റ്",
    transportMode: "യാത്രാ മാർഗ്ഗം",
    walk: "നടത്തം",
    cycle: "സൈക്കിൾ",
    bike: "ബൈക്ക്",
    car: "കാർ",
    drive: "ഡ്രൈവിംഗ്",
    interests: "താല്പര്യങ്ങൾ",
    cultureLabel: "🏛️ സംസ്കാരവും കാഴ്ചകളും",
    foodLabel: "🍕 ഭക്ഷണവും ഡൈനിംഗും",
    nightlifeLabel: "🍺 നൈറ്റ് ലൈഫും ബാറുകളും",
    natureLabel: "🌳 പാർക്കുകളും പ്രകൃതിയും",
    accommodationLabel: "🏨 താമസ സൗകര്യങ്ങൾ",
    generateBtn: "യാത്രാ പ്ലാൻ തയ്യാറാക്കുക",
    loadingBtn: "വഴി കണക്കാക്കുന്നു...",
    itineraryTitle: "നിങ്ങളുടെ യാത്രാ പദ്ധതി",
    stopsLabel: "സ്റ്റോപ്പുകൾ",
    timeLabel: "സമയം",
    costLabel: "ചെലവ്",
    narrativeTitle: "AI ലോക്കൽ ഗൈഡ് വിവരണങ്ങൾ",
    departurePoint: "പുറപ്പെടുന്ന സ്ഥലം",
    departureDesc: "കണ്ടെത്തിയ തുടക്ക സ്ഥലം",
    tipPrefix: "ടിപ്പ്:",
    freeLabel: "സൗജന്യം",
    startTimeLabel: "തുടങ്ങുന്ന സമയം",
    swapTooltip: "സ്റ്റോപ്പ് മാറ്റുക",
    hoursLabel: "മ",
    minsLabel: "മി",
    hoursAbbr: "മണിക്കൂർ",
    daysLabel: "ദിവസങ്ങൾ",
    daysAbbr: "ദി",
    hoursFullLabel: "മണിക്കൂറുകൾ",
    trackMe: "ട്രാക്ക് ചെയ്യുക",
    checkingWeather: "കാലാവസ്ഥ പരിശോധിക്കുന്നു...",
    scanningSpots: "സമീപ സ്ഥലങ്ങൾ തിരയുന്നു...",
    rankingDestinations: "സ്ഥലങ്ങൾ തരംതിരിക്കുന്നു...",
    optimizingRoutes: "വഴികൾ ക്രമീകരിക്കുന്നു...",
    generatingNarrative: "AI വിവരണം തയ്യാറാക്കുന്നു...",
    swappingStop: "സ്ഥലം മാറ്റുന്നു...",
    updatingNarrative: "AI വിവരണം പുതുക്കുന്നു..."
  },
  pa: {
    startPoint: "ਸ਼ੁਰੂਆਤੀ ਸਥਾਨ",
    searchPlaceholder: "ਪਤਾ ਜਾਂ ਸਹਿਰ ਲੱਭੋ...",
    timeBudget: "ਵਿਹਲਾ ਸਮਾਂ ਬਜਟ",
    spendBudget: "ਖਰਚ ਬਜਟ",
    transportMode: "ਆਵਾਜਾਈ ਦਾ ਸਾਧਨ",
    walk: "ਪੈਦਲ",
    cycle: "ਸਾਈਕल",
    bike: "ਬਾਈਕ",
    car: "ਕਾਰ",
    drive: "ਗੱਡੀ",
    interests: "ਦਿਲਚਸਪੀਆਂ",
    cultureLabel: "🏛️ ਸੱਭਿਆਚਾਰ ਤੇ ਦਰਸ਼ਨ",
    foodLabel: "🍕 ਖਾਣਾ ਅਤੇ ਭੋਜਨ",
    nightlifeLabel: "🍺 ਨਾਈਟ ਲਾਈਫ ਅਤੇ ਬਾਰ",
    natureLabel: "🌳 ਪਾਰਕ ਤੇ ਕੁਦਰਤ",
    accommodationLabel: "🏨 ਰਹਿਣ ਦੀ ਜਗ੍ਹਾ",
    generateBtn: "ਯਾਤਰਾ ਯੋਜਨਾ ਤਿਆਰ ਕਰੋ",
    loadingBtn: "ਰੂਟ ਤਿਆਰ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ...",
    itineraryTitle: "ਤੁਹਾਡੀ ਯਾਤਰਾ ਯੋਜਨਾ",
    stopsLabel: "ਸਟਾਪ",
    timeLabel: "ਸਮਾਂ",
    costLabel: "ਖਰਚ",
    narrativeTitle: "AI ਸਥਾਨਕ ਗਾਈਡ ਦਾ ਵੇਰਵਾ",
    departurePoint: "ਰਵਾਨਗੀ ਸਥਾਨ",
    departureDesc: "ਤੁਹਾਡਾ ਸ਼ੁਰੂਆਤੀ ਸਥਾਨ",
    tipPrefix: "ਨੁਕਤਾ:",
    freeLabel: "ਮੁਫ਼ਤ",
    startTimeLabel: "ਸ਼ੁਰੂਆਤੀ ਸਮਾਂ",
    swapTooltip: "ਸਟਾਪ ਬਦਲੋ",
    hoursLabel: "ਘੰ",
    minsLabel: "ਮਿੰ",
    hoursAbbr: "ਘੰਟੇ",
    daysLabel: "ਦਿਨ",
    daysAbbr: "ਦਿ",
    hoursFullLabel: "ਘੰਟੇ",
    trackMe: "ਟਰੈਕ ਕਰੋ",
    checkingWeather: "ਮੌਸਮ ਦੀ ਜਾਂਚ ਕੀਤੀ ਜਾ ਰਹੀ ਹੈ...",
    scanningSpots: "ਨੇੜਲੀਆਂ ਥਾਵਾਂ ਦੀ ਖੋਜ ਜਾਰੀ ਹੈ...",
    rankingDestinations: "ਥਾਵਾਂ ਦੀ ਰੈਂਕਿੰਗ ਕੀਤੀ ਜਾ ਰਹੀ ਹੈ...",
    optimizingRoutes: "ਰੂਟ ਅਨੁਕੂਲਿਤ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ...",
    generatingNarrative: "AI ਯਾਤਰਾ ਵੇਰਵਾ ਤਿਆਰ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ...",
    swappingStop: "ਸਟਾਪ ਬਦਲਿਆ ਜਾ ਰਿਹਾ ਹੈ...",
    updatingNarrative: "AI ਵੇਰਵਾ ਅਪਡੇਟ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ..."
  }
};

function generateDynamicMockPois(lat, lon, timeHours, budget, cityPrefix, interests = []) {
  // Scale POI count: at least 6, scale with time, cap at 50 for multi-day
  const count = Math.max(6, Math.min(50, Math.floor(timeHours * 0.6) + 5));
  
  const categories = interests.length > 0 ? interests : ['culture', 'food', 'nature', 'accommodation', 'nightlife'];
  const typeLabels = {
    culture: ['Heritage Museum', 'Historic Temple', 'Art Gallery', 'Ancient Palace', 'Memorial Hall'],
    food: ['Café', 'Local Restaurant', 'Traditional Bistro', 'Street Food Plaza', 'Chai House'],
    nightlife: ['Sports Bar', 'Irish Pub', 'Dance Lounge', 'Cocktail Bar', 'Local Brewery'],
    nature: ['Botanical Garden', 'Scenic Lake', 'Eco Park', 'Forest Trail', 'Sunset Viewpoint'],
    accommodation: ['Grand Heritage Hotel', 'Backpackers Hostel', 'Sunny Guest House', 'Urban Motel', 'Cozy Stay']
  };
  // Per-typeLabel specific descriptions
  const typeLabelDescriptions = {
    'Heritage Museum': 'A captivating museum preserving centuries of local artifacts, royal portraits, and ancient manuscripts.',
    'Historic Temple': 'An ancient temple adorned with intricate stone carvings, serene courtyards, and a spiritual ambience.',
    'Art Gallery': 'A curated gallery showcasing contemporary and classical regional artworks by local and renowned artists.',
    'Ancient Palace': 'A majestic palace complex with grand halls, royal gardens, and fascinating heritage architecture.',
    'Memorial Hall': 'A solemn hall commemorating notable figures and pivotal moments in local history.',
    'Café': 'A cozy, artsy café serving specialty brews, fresh pastries, and light bites in a relaxed setting.',
    'Local Restaurant': 'A beloved neighborhood restaurant serving authentic home-style regional cuisine with bold flavors.',
    'Traditional Bistro': 'A charming bistro celebrating traditional recipes passed down through generations, warm and inviting.',
    'Street Food Plaza': 'A vibrant street food hub with dozens of stalls serving spicy chaats, kebabs, and local favorites.',
    'Chai House': 'A rustic tea house famous for its masala chai, filter coffee, and conversations over crispy snacks.',
    'Sports Bar': 'A lively sports bar featuring big screens, arcade games, pub snacks, and a great selection of drinks.',
    'Irish Pub': 'A warm, wood-paneled traditional pub with draught beers, hearty pub fare, and a friendly vibe.',
    'Dance Lounge': 'A modern lounge with chic lighting, upbeat music, signature cocktails, and a dance floor.',
    'Cocktail Bar': 'An intimate, dimly lit bar crafting creative artisanal cocktails and gourmet small plates.',
    'Local Brewery': 'A spacious craft brewery offering fresh house-made beers, brewery tours, and outdoor seating.',
    'Botanical Garden': 'A lush botanical garden home to rare plant species, fragrant flower beds, and tranquil walking paths.',
    'Scenic Lake': 'A serene lake surrounded by lush greenery — perfect for peaceful strolls, birdwatching, and photography.',
    'Eco Park': 'An eco-friendly park with bamboo trails, butterfly zones, and educational nature exhibits.',
    'Forest Trail': 'A shaded forest trail weaving through dense canopy, alive with birdsong, streams, and wildlife.',
    'Sunset Viewpoint': 'A breathtaking hilltop viewpoint offering panoramic golden-hour vistas over the city and landscape.',
    'Grand Heritage Hotel': 'A palatial heritage hotel blending colonial architecture with modern luxury and impeccable service.',
    'Backpackers Hostel': 'A lively social hostel popular with travelers, offering dormitory and private rooms at great value.',
    'Sunny Guest House': 'A friendly, family-run guesthouse with clean rooms, home-cooked breakfast, and helpful hosts.',
    'Urban Motel': 'A practical, well-located motel ideal for business and leisure travelers seeking comfort and value.',
    'Cozy Stay': 'A boutique homestay offering a personal touch, local character, and a welcoming neighborhood feel.'
  };

  // Per-typeLabel specific Unsplash images
  const typeLabelImages = {
    'Heritage Museum':  'https://images.unsplash.com/photo-1566121318599-563b71f92e47?w=400&auto=format&fit=crop&q=60',
    'Historic Temple':  'https://images.unsplash.com/photo-1514222134-b57cbb8ce073?w=400&auto=format&fit=crop&q=60',
    'Art Gallery':      'https://images.unsplash.com/photo-1460627390041-532a28402358?w=400&auto=format&fit=crop&q=60',
    'Ancient Palace':   'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?w=400&auto=format&fit=crop&q=60',
    'Memorial Hall':    'https://images.unsplash.com/photo-1503174971373-b1f69850bded?w=400&auto=format&fit=crop&q=60',
    'Café':             'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=400&auto=format&fit=crop&q=60',
    'Local Restaurant': 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&auto=format&fit=crop&q=60',
    'Traditional Bistro':'https://images.unsplash.com/photo-1498804103079-a6351b050096?w=400&auto=format&fit=crop&q=60',
    'Street Food Plaza':'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=400&auto=format&fit=crop&q=60',
    'Chai House':       'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=400&auto=format&fit=crop&q=60',
    'Sports Bar':       'https://images.unsplash.com/photo-1543007630-9710e4a00a20?w=400&auto=format&fit=crop&q=60',
    'Irish Pub':        'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=400&auto=format&fit=crop&q=60',
    'Dance Lounge':     'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=400&auto=format&fit=crop&q=60',
    'Cocktail Bar':     'https://images.unsplash.com/photo-1572116553723-19c02e8a20bc?w=400&auto=format&fit=crop&q=60',
    'Local Brewery':    'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?w=400&auto=format&fit=crop&q=60',
    'Botanical Garden': 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&auto=format&fit=crop&q=60',
    'Scenic Lake':      'https://images.unsplash.com/photo-1501854140801-50d01698950b?w=400&auto=format&fit=crop&q=60',
    'Eco Park':         'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&auto=format&fit=crop&q=60',
    'Forest Trail':     'https://images.unsplash.com/photo-1448375240586-882707db888b?w=400&auto=format&fit=crop&q=60',
    'Sunset Viewpoint': '/india_nature.png',
    'Grand Heritage Hotel':'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400&auto=format&fit=crop&q=60',
    'Backpackers Hostel':'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=400&auto=format&fit=crop&q=60',
    'Sunny Guest House':'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=400&auto=format&fit=crop&q=60',
    'Urban Motel':      'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=400&auto=format&fit=crop&q=60',
    'Cozy Stay':        'https://images.unsplash.com/photo-1615874959474-d609969a20ed?w=400&auto=format&fit=crop&q=60'
  };
 
  // Fallback images per category
  const categoryFallbackImages = {
    culture: 'https://images.unsplash.com/photo-1566121318599-563b71f92e47?w=400&auto=format&fit=crop&q=60',
    food: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=400&auto=format&fit=crop&q=60',
    nightlife: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=400&auto=format&fit=crop&q=60',
    nature: '/india_nature.png',
    accommodation: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400&auto=format&fit=crop&q=60'
  };
 
  const pois = [];
  for (let i = 1; i <= count; i++) {
    const cat = categories[(i - 1) % categories.length];
    const labels = typeLabels[cat];
    const typeLabel = labels[(i - 1) % labels.length];
    const desc = typeLabelDescriptions[typeLabel] || `A wonderful ${typeLabel.toLowerCase()} worth visiting.`;
    const imageUrl = typeLabelImages[typeLabel] || categoryFallbackImages[cat] || 'https://images.unsplash.com/photo-1566121318599-563b71f92e47?w=400&auto=format&fit=crop&q=60';
 
    // Arrange in a spiral-like layout around the starting point
    const angle = (i * 2.39996); // golden angle approximation for even packing
    const maxRadiusDegrees = 0.025; // roughly 2.5km
    const radiusScale = 0.2 + (i / count) * 0.8;
    const offsetLat = Math.sin(angle) * maxRadiusDegrees * radiusScale;
    const offsetLon = Math.cos(angle) * maxRadiusDegrees * radiusScale;
 
    // Fees: distribute based on overall budget and category
    let fee = 0;
    if (cat === 'culture') {
      const budgetCap = Math.max(50, Math.min(600, Math.floor(budget / 10)));
      fee = i % 3 === 0 ? 0 : Math.floor((1 + (i % 4)) * (budgetCap / 4));
    } else if (cat === 'food') {
      const budgetCap = Math.max(100, Math.min(500, Math.floor(budget / 8)));
      fee = Math.floor((1 + (i % 3)) * (budgetCap / 3));
    } else if (cat === 'nightlife') {
      const budgetCap = Math.max(100, Math.min(600, Math.floor(budget / 6)));
      fee = Math.floor((1 + (i % 3)) * (budgetCap / 3));
    } else if (cat === 'accommodation') {
      // Realistic accommodation fees: ₹500 - ₹3000 range
      const accomBase = Math.max(500, Math.min(3000, Math.floor(budget / 5)));
      fee = Math.floor(accomBase * (0.4 + (i % 3) * 0.3));
    }
 
    const website = (cat === 'accommodation' || cat === 'nightlife') ? `https://www.mock-venue-${i}.com` : null;

    // Use a name suffix letter that cycles (A, B, C ... Z, AA, AB...)
    const nameSuffix = i <= 26 ? String.fromCharCode(64 + i) : `${String.fromCharCode(64 + Math.ceil(i / 26))}${String.fromCharCode(64 + (i % 26 || 26))}`;
    pois.push({
      id: `node/${cityPrefix.toLowerCase().replace(/\s+/g, '-')}-mock-${i}`,
      name: `${typeLabel} ${nameSuffix}`,
      lat: lat + offsetLat,
      lon: lon + offsetLon,
      category: cat,
      typeLabel: typeLabel,
      description: desc,
      fee: fee,
      duration: 40 + (i % 3) * 20, // 40, 60, 80 mins
      distance: Math.round(2500 * radiusScale),
      openingHours: i % 2 === 0 ? "09:00 - 18:00" : "Open",
      imageUrl: imageUrl,
      website: website
    });
  }
  return pois;
}

export default function App() {
  // Localization state
  const [language, setLanguage] = useState('en');
  const t = TRANSLATIONS[language];

  // Coordinates and Location states
  const [startCoords, setStartCoords] = useState(null);
  const [currentLocationName, setCurrentLocationName] = useState('');
  
  // Live GPS tracking
  const [liveCoords, setLiveCoords] = useState(null);
  const [isTrackingActive, setIsTrackingActive] = useState(false);
  const watchIdRef = useRef(null);

  // Search state
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [notificationMsg, setNotificationMsg] = useState('');

  // Main data states
  const [weather, setWeather] = useState(null);
  const [allPois, setAllPois] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [itinerary, setItinerary] = useState(null);
  const [routeGeometry, setRouteGeometry] = useState(null);
  const [travelTimes, setTravelTimes] = useState([]);
  const [travelDistances, setTravelDistances] = useState([]);
  const [lastParams, setLastParams] = useState(null);

  // Settings & Keys
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [apiKeys, setApiKeys] = useState({ gemini: '', weather: '' });

  // ── New Feature State ──
  const [theme, setTheme] = useState(() => localStorage.getItem('pocket_trip_theme') || 'dark');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [addStopMode, setAddStopMode] = useState(false);
  const [activeNavStopIndex, setActiveNavStopIndex] = useState(null);
  const [saveTripToast, setSaveTripToast] = useState(false);
  const [exploreScope, setExploreScope] = useState('home');
  const [activeDay, setActiveDay] = useState('all');
  const [toastDismissed, setToastDismissed] = useState(false);

  useEffect(() => {
    if (notificationMsg) {
      setToastDismissed(false);
    }
  }, [notificationMsg]);

  // Load API keys on mount
  useEffect(() => {
    const keys = getStoredApiKeys();
    setApiKeys(keys);
    attemptDefaultLocation();

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('pocket_trip_theme', next);
  };

  const handleSaveTrip = () => {
    saveTrip({ itinerary, routeGeometry, travelTimes, travelDistances, lastParams, startCoords, locationName: currentLocationName });
    setSaveTripToast(true);
    setTimeout(() => setSaveTripToast(false), 2000);
  };

  const handleLoadTrip = (data) => {
    if (!data) return;
    setItinerary(data.itinerary || null);
    setRouteGeometry(data.routeGeometry || null);
    setTravelTimes(data.travelTimes || []);
    setTravelDistances(data.travelDistances || []);
    setLastParams(data.lastParams || null);
    setStartCoords(data.startCoords || null);
    setCurrentLocationName(data.locationName || '');
    setActiveNavStopIndex(null);
    setActiveDay('all');
  };

  const handleClearTrip = () => {
    setItinerary(null);
    setRouteGeometry(null);
    setTravelTimes([]);
    setTravelDistances([]);
    setActiveDay('all');
  };

  const handleStartNav = (index) => {
    setActiveNavStopIndex(prev => prev === index ? null : index);
  };

  const selectScope = (scope) => {
    setExploreScope(scope);
    setItinerary(null);
    setRouteGeometry(null);
    setActiveDay('all');
    setTimeout(() => {
      const inputEl = document.querySelector('.input-with-icon');
      if (inputEl) {
        inputEl.focus();
      }
    }, 100);
  };

  const handleNavigateScope = (scope) => {
    if (scope === 'home') {
      setExploreScope('home');
      setItinerary(null);
      setRouteGeometry(null);
    } else {
      selectScope(scope);
    }
  };

  const handleAddCustomStop = async ({ lat, lon }) => {
    setAddStopMode(false);
    let name = 'Custom Stop';
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = await res.json();
        name = data.address?.road || data.address?.suburb || data.display_name?.split(',')[0] || name;
      }
    } catch {}

    const customPoi = {
      id: `custom-${Date.now()}`,
      name,
      lat, lon,
      category: 'culture',
      typeLabel: 'Custom Stop',
      description: 'A custom stop you added manually.',
      fee: 0,
      duration: 30,
      distance: 0,
      openingHours: 'Open',
      imageUrl: null,
      isCustom: true
    };

    const newStops = [...(itinerary?.stops || []), customPoi];
    const optimized = optimizeStopSequence(startCoords, newStops);
    const coordSeq = [startCoords, ...optimized];

    try {
      const route = await getRoute(coordSeq, lastParams?.mode || 'walk');
      const ft = route.legs?.map(l => l.duration) || Array(optimized.length).fill(route.duration / Math.max(1, optimized.length));
      const fd = route.legs?.map(l => l.distance) || Array(optimized.length).fill(route.distance / Math.max(1, optimized.length));
      setItinerary(prev => ({ ...prev, stops: optimized }));
      setRouteGeometry(route.geometry);
      setTravelTimes(ft);
      setTravelDistances(fd);
    } catch {
      setItinerary(prev => ({ ...prev, stops: newStops }));
    }
  };

  const attemptDefaultLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          setStartCoords({ lat: latitude, lon: longitude });
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
            );
            if (res.ok) {
              const data = await res.json();
              setCurrentLocationName(data.display_name || `My Location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
            }
          } catch (e) {
            setCurrentLocationName(`Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
          }
        },
        () => {
          console.log("Geolocation prompt denied. Standing by for manual input.");
        }
      );
    }
  };

  const toggleTracking = () => {
    if (isTrackingActive) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setLiveCoords(null);
      setIsTrackingActive(false);
    } else {
      if (!navigator.geolocation) {
        alert('Geolocation is not supported by your browser');
        return;
      }

      setIsTrackingActive(true);

      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setLiveCoords({ lat: latitude, lon: longitude });
        },
        (error) => {
          console.error('GPS Watch Position error:', error);
          alert('GPS Tracking Error: ' + error.message);
          setIsTrackingActive(false);
          setLiveCoords(null);
          watchIdRef.current = null;
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 10000
        }
      );

      watchIdRef.current = watchId;
    }
  };

  const handleLocationChange = (lat, lon, displayName) => {
    setStartCoords({ lat, lon });
    setCurrentLocationName(displayName);
    setErrorMsg('');
  };


  const optimizeStopSequence = (start, stopList) => {
    if (stopList.length <= 1) return [...stopList];

    const unvisited = [...stopList];
    const ordered = [];
    let currentPoint = start;

    while (unvisited.length > 0) {
      let closestIdx = 0;
      let minDistance = Infinity;

      for (let i = 0; i < unvisited.length; i++) {
        const d = calculateDistance(
          currentPoint.lat,
          currentPoint.lon,
          unvisited[i].lat,
          unvisited[i].lon
        );
        if (d < minDistance) {
          minDistance = d;
          closestIdx = i;
        }
      }

      const nextStop = unvisited.splice(closestIdx, 1)[0];
      ordered.push(nextStop);
      currentPoint = { lat: nextStop.lat, lon: nextStop.lon };
    }

    return ordered;
  };

  const handleGenerateItinerary = async (params) => {
    if (!startCoords) {
      setErrorMsg('Please select a starting location first.');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    setNotificationMsg(''); 
    let { time, budget, mode, interests, exploreScope: activeScope = 'local' } = params;
    
    if (activeScope === 'local') {
      interests = interests.filter(i => i !== 'accommodation');
    }
    
    // For 12hr+ trips, ensure accommodation is included in selection
    if (time >= 12 && activeScope !== 'local') {
      if (!interests.includes('accommodation')) {
        interests = [...interests, 'accommodation'];
      }
    }

    setLastParams({ ...params, interests, exploreScope: activeScope });
    setItinerary(null);
    setRouteGeometry(null);
    setActiveDay('all');

    const selectedLanguageName = LANGUAGES.find(l => l.code === language)?.name || 'English';

    try {
      // 1. Fetch weather conditions
      setLoadingStatus(t.checkingWeather || 'Checking weather conditions...');
      const weatherData = await fetchCurrentWeather(startCoords.lat, startCoords.lon, apiKeys.weather);
      setWeather(weatherData);

      // 2. Fetch places based on scope (all powered by Gemini AI, with self-healing fallback)
      let rawPois = [];
      try {
        if (!apiKeys.gemini) {
          throw new Error("No API key configured.");
        }
        setLoadingStatus(language === 'en' ? `Scanning ${activeScope} areas with Gemini AI...` : `जेमिनी एआई के साथ ${activeScope} क्षेत्रों की खोज की जा रही है...`);
        rawPois = await fetchPopularPlacesAI(currentLocationName, interests, budget, apiKeys.gemini, selectedLanguageName, activeScope, startCoords);
      } catch (geminiErr) {
        console.warn("Gemini AI generation failed or key missing. Loading simulated fallback:", geminiErr);
        const cityPrefix = currentLocationName ? currentLocationName.split(',')[0].trim() : 'Local';
        rawPois = generateDynamicMockPois(startCoords.lat, startCoords.lon, time, budget, cityPrefix, interests);
        setNotificationMsg(
          language === 'en' 
            ? "⚠️ Demo mode (Gemini Key missing/error). Showing simulated trip."
            : "⚠️ डेमो मोड (जेमिनी कुंजी अनुपलब्ध/त्रुटि)। काल्पनिक यात्रा दिखाई जा रही है।"
        );
      }

      // Filter out accommodation for local
      if (activeScope === 'local') {
        rawPois = rawPois.filter(poi => poi.category !== 'accommodation');
      }

      rawPois = rawPois.map(poi => ({
        ...poi,
        distance: calculateDistance(startCoords.lat, startCoords.lon, poi.lat, poi.lon)
      }));
      setAllPois(rawPois);

      if (rawPois.length === 0) {
        throw new Error(language === 'en' 
          ? "No places of interest found within range. Try changing your transport or start point."
          : "आसपास कोई आकर्षण स्थल नहीं मिले। परिवहन का साधन या प्रारंभिक स्थान बदलकर देखें।");
      }

      // 3. Ranking & Weather check
      setLoadingStatus(t.rankingDestinations || 'Ranking destinations...');
      let adjustedPois = rawPois.map(poi => {
        let weatherAdjustment = 0;
        if (weatherData.isRaining) {
          if (poi.category === 'nature' || poi.typeLabel === 'Scenic Viewpoint') {
            weatherAdjustment = -150; 
          } else if (poi.category === 'culture' && poi.typeLabel.includes('Museum')) {
            weatherAdjustment = 50; 
          } else if (poi.category === 'food') {
            weatherAdjustment = 30; 
          }
        }
        return {
          ...poi,
          fee: poi.fee,
          weatherAdjustment
        };
      });

      // Filter by budget
      adjustedPois = adjustedPois.filter(poi => poi.fee <= budget);

      // Hard filter by selected interests/categories
      const interestSet = new Set(interests.map(i => i.toLowerCase()));
      adjustedPois = adjustedPois.filter(poi => interestSet.has(poi.category.toLowerCase()));

      if (adjustedPois.length === 0) {
        throw new Error(language === 'en' 
          ? `No nearby attractions match your selected interests within your budget of ₹${budget}. Try choosing more interests or raising it.`
          : `आपके चुने हुए बजट ₹${budget} में कोई भी आकर्षण स्थल आपकी पसंद के अनुसार नहीं मिला। कृपया अधिक रुचियां चुनें या बजट बढ़ाएं।`);
      }

      let maxCandidatesCount = 10;
      if (time > 12 && time <= 24) maxCandidatesCount = 15;
      else if (time > 24 && time <= 72) maxCandidatesCount = 25;
      else if (time > 72) maxCandidatesCount = 40;

      const filteredCandidates = preFilterPOIs(adjustedPois, interests, budget, maxCandidatesCount);
      setCandidates(filteredCandidates);

      // 3.5. Enforce cumulative budget — greedily select stops within budget
      let cumulativeCost = 0;
      const budgetFilteredCandidates = filteredCandidates.filter(poi => {
        if (cumulativeCost + poi.fee <= budget) {
          cumulativeCost += poi.fee;
          return true;
        }
        return false;
      });

      // 3.6. Rain warning for outdoor stops
      if (weatherData.isRaining) {
        const outdoorStops = budgetFilteredCandidates.filter(p => p.category === 'nature');
        if (outdoorStops.length > 0) {
          setNotificationMsg(prev => {
            const rainWarn = language === 'en'
              ? `🌧️ It's raining! ${outdoorStops.length} outdoor stop(s) may be affected.`
              : `🌧️ बारिश हो रही है! ${outdoorStops.length} बाहरी स्थान प्रभावित हो सकते हैं।`;
            return prev ? `${prev} ${rainWarn}` : rainWarn;
          });
        }
      }

      // 4. TSP routing & Time solver
      setLoadingStatus(t.optimizingRoutes || 'Optimizing routes...');
      
      // Dynamic stop cap based on trip duration
      let maxStopsToSchedule = Math.max(3, Math.min(40, Math.floor(time * 0.5) + 2));

      let stopsToSchedule = [...budgetFilteredCandidates].slice(0, maxStopsToSchedule); 
      let optimizedStops = [];
      let finalRoute = null;
      let finalTimes = [];
      let finalDistances = [];

      while (stopsToSchedule.length > 0) {
        optimizedStops = optimizeStopSequence(startCoords, stopsToSchedule);
        const coordSequence = [startCoords, ...optimizedStops];
        finalRoute = await getRoute(coordSequence, mode);

        const totalTravelSeconds = finalRoute.duration;
        const totalVisitMins = optimizedStops.reduce((acc, stop) => acc + stop.duration, 0);
        const totalTravelMins = totalTravelSeconds / 60;
        const totalTimeMins = totalTravelMins + totalVisitMins;

        if (totalTimeMins <= time * 60 || stopsToSchedule.length === 1) {
          if (finalRoute.legs && finalRoute.legs.length > 0) {
            finalTimes = finalRoute.legs.map(leg => leg.duration);
            finalDistances = finalRoute.legs.map(leg => leg.distance);
          } else {
            const segmentsCount = optimizedStops.length;
            finalTimes = Array(segmentsCount).fill(totalTravelSeconds / segmentsCount);
            finalDistances = Array(segmentsCount).fill(finalRoute.distance / segmentsCount);
          }
          break;
        }

        stopsToSchedule.pop();
      }

      if (optimizedStops.length === 0) {
        throw new Error("Unable to fit stops inside time constraints.");
      }

      // 5. Narrative Gen
      setLoadingStatus(t.generatingNarrative || 'Generating AI narrative...');
      const resultItinerary = await generateItinerary(
        optimizedStops,
        time,
        budget,
        interests,
        mode,
        apiKeys.gemini,
        selectedLanguageName
      );

      setItinerary(resultItinerary);
      setRouteGeometry(finalRoute.geometry);
      setTravelTimes(finalTimes);
      setTravelDistances(finalDistances);

    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwapStop = async (stopIdToSwap, swapReason = '') => {
    if (!lastParams || itinerary.stops.length === 0) return;

    setIsLoading(true);
    setLoadingStatus(t.swappingStop || 'Swapping stop...');

    const selectedLanguageName = LANGUAGES.find(l => l.code === language)?.name || 'English';

    try {
      const currentStops = [...itinerary.stops];
      const usedIds = new Set(currentStops.map(s => s.id));
      
      let unusedCandidates = allPois.filter(c => !usedIds.has(c.id));
      if (unusedCandidates.length === 0) {
        unusedCandidates = candidates.filter(c => !usedIds.has(c.id));
      }

      if (unusedCandidates.length === 0) {
        alert("No other nearby places fit your criteria to swap with!");
        setIsLoading(false);
        return;
      }

      // Use Gemini to pick best swap if reason provided
      let swapIn;
      if (swapReason && apiKeys.gemini) {
        swapIn = await generateSwapStop(unusedCandidates, swapReason, lastParams.budget, lastParams.mode, selectedLanguageName, apiKeys.gemini);
      } else {
        swapIn = unusedCandidates[0];
      }
      const targetIndex = currentStops.findIndex(s => s.id === stopIdToSwap);
      if (targetIndex !== -1) {
        currentStops[targetIndex] = swapIn;
      }

      let stopsToSchedule = [...currentStops];
      let optimizedStops = [];
      let finalRoute = null;
      let finalTimes = [];
      let finalDistances = [];

      while (stopsToSchedule.length > 0) {
        optimizedStops = optimizeStopSequence(startCoords, stopsToSchedule);
        const coordSequence = [startCoords, ...optimizedStops];
        finalRoute = await getRoute(coordSequence, lastParams.mode);

        const totalTravelSeconds = finalRoute.duration;
        const totalVisitMins = optimizedStops.reduce((acc, stop) => acc + stop.duration, 0);
        const totalTravelMins = totalTravelSeconds / 60;
        
        if ((totalTravelMins + totalVisitMins) <= lastParams.time * 60 || stopsToSchedule.length === 1) {
          if (finalRoute.legs && finalRoute.legs.length > 0) {
            finalTimes = finalRoute.legs.map(leg => leg.duration);
            finalDistances = finalRoute.legs.map(leg => leg.distance);
          } else {
            const segmentsCount = optimizedStops.length;
            finalTimes = Array(segmentsCount).fill(totalTravelSeconds / segmentsCount);
            finalDistances = Array(segmentsCount).fill(finalRoute.distance / segmentsCount);
          }
          break;
        }
        stopsToSchedule.pop();
      }

      setLoadingStatus(t.updatingNarrative || 'Updating AI narrative...');
      const resultItinerary = await generateItinerary(
        optimizedStops,
        lastParams.time,
        lastParams.budget,
        lastParams.interests,
        lastParams.mode,
        apiKeys.gemini,
        selectedLanguageName
      );

      setItinerary(resultItinerary);
      setRouteGeometry(finalRoute.geometry);
      setTravelTimes(finalTimes);
      setTravelDistances(finalDistances);

    } catch (err) {
      console.error(err);
      alert('Failed to swap stop: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveKeys = (newKeys) => {
    setApiKeys(newKeys);
  };

  return (
    <div className={`app-container scope-${exploreScope}`}>
      
      {/* Header Bar */}
      <header className="main-header">
        <div className="logo" onClick={() => handleNavigateScope('home')} style={{ cursor: 'pointer' }}>
          <Compass size={24} className={`logo-compass-icon ${isLoading ? 'spinning-rapid' : ''}`} />
          <span>PocketTrip AI</span>
        </div>

        {/* Center Navigation Tabs */}
        <nav className="header-nav-tabs">
          <button 
            className={`nav-tab-btn ${exploreScope === 'home' ? 'active' : ''}`}
            onClick={() => handleNavigateScope('home')}
          >
            🏠 Home
          </button>
          <button 
            className={`nav-tab-btn ${exploreScope === 'local' ? 'active' : ''}`}
            onClick={() => handleNavigateScope('local')}
          >
            📍 Local
          </button>
          <button 
            className={`nav-tab-btn ${exploreScope === 'city' ? 'active' : ''}`}
            onClick={() => handleNavigateScope('city')}
          >
            🌆 City
          </button>
          <button 
            className={`nav-tab-btn ${exploreScope === 'state' ? 'active' : ''}`}
            onClick={() => handleNavigateScope('state')}
          >
            🗺️ State
          </button>
        </nav>

        <div className="header-actions">

          {/* Save Trip (shown when itinerary is active) */}
          {itinerary && (
            <button className="save-trip-btn" onClick={handleSaveTrip} title="Save this trip">
              <Save size={14} />
              <span>Save</span>
              {saveTripToast && <span className="save-toast-pill">✓ Saved!</span>}
            </button>
          )}

          {/* Add Custom Stop toggle */}
          {itinerary && (
            <button
              className={`icon-btn ${addStopMode ? 'icon-btn--amber' : ''}`}
              onClick={() => setAddStopMode(s => !s)}
              title={addStopMode ? 'Cancel: click map to add stop' : 'Add a custom stop to the map'}
            >
              <PlusCircle size={18} />
            </button>
          )}

          {/* History */}
          <button className="icon-btn" onClick={() => setHistoryOpen(true)} title="Trip History">
            <HistoryIcon size={18} />
          </button>

          {/* Live GPS Tracker */}
          <button
            className={`track-btn ${isTrackingActive ? 'active' : ''}`}
            onClick={toggleTracking}
            title={t.trackMe}
          >
            <div className="track-status-dot" />
            <Navigation size={14} style={{ transform: 'rotate(45deg)' }} />
            <span>{t.trackMe}</span>
          </button>

          {/* Language Selector */}
          <select
            className="language-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANGUAGES.map(lang => (
              <option key={lang.code} value={lang.code}>{lang.native}</option>
            ))}
          </select>

          {/* Theme Toggle */}
          <button className="icon-btn" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {/* Settings */}
          <button className="icon-btn" onClick={() => setIsSettingsOpen(true)} title="Configure API Keys">
            <Settings size={18} />
          </button>
        </div>
      </header>

      {/* Main Layout Area */}
      <main className="main-content">
        
        {/* Sidebar Inputs (hidden on Home page) */}
        {exploreScope !== 'home' && (
          <Sidebar
            onSubmit={handleGenerateItinerary}
            isLoading={isLoading}
            currentLocationName={currentLocationName}
            setCurrentLocationName={setCurrentLocationName}
            onLocationChange={handleLocationChange}
            t={t}
            hasItinerary={!!itinerary}
            exploreScope={exploreScope}
            setExploreScope={setExploreScope}
            onClearTrip={handleClearTrip}
            language={language}
          />
        )}

        {/* Content View Grid */}
        <div className="content-area">
          {isLoading ? (
            /* Loading Screen overlay */
            <div className="init-screen loading-screen">
              <div className="init-loader">
                <div className="loader-icon-wrap">
                  <Compass size={48} className="loader-compass-spinning" />
                </div>
                <div className="loader-status">{loadingStatus}</div>
              </div>
            </div>
          ) : errorMsg ? (
            /* Error Display Screen */
            <div className="init-screen">
              <div className="init-icon-wrapper" style={{ borderColor: 'var(--accent-rose)', color: 'var(--accent-rose)' }}>
                <AlertCircle size={36} />
              </div>
              <h2 className="init-title">Failed</h2>
              <p className="init-subtitle" style={{ color: 'var(--accent-rose)' }}>{errorMsg}</p>
            </div>
          ) : exploreScope !== 'home' ? (
            /* Map and Itinerary/Placeholder view */
            <>
              <Map
                startCoords={startCoords}
                stops={itinerary ? itinerary.stops : []}
                routeGeometry={routeGeometry}
                liveCoords={liveCoords}
                addStopMode={addStopMode}
                onAddCustomStop={handleAddCustomStop}
                activeNavStopIndex={activeNavStopIndex}
                theme={theme}
                activeDay={activeDay}
                timeBudgetHours={lastParams?.time}
              />
              {itinerary ? (
                <Timeline
                  itinerary={itinerary}
                  transitMode={lastParams?.mode}
                  timeBudgetHours={lastParams?.time}
                  language={language}
                  travelTimes={travelTimes}
                  travelDistances={travelDistances}
                  onSwapStop={handleSwapStop}
                  t={t}
                  liveCoords={liveCoords}
                  startCoords={startCoords}
                  notificationMsg={notificationMsg}
                  startTime={lastParams?.startTime}
                  currency={lastParams?.currency || 'INR'}
                  onStartNav={handleStartNav}
                  activeNavStopIndex={activeNavStopIndex}
                  activeDay={activeDay}
                  setActiveDay={setActiveDay}
                  budget={lastParams?.budget}
                />
              ) : (
                <div className="timeline-placeholder-panel">
                  <div className="placeholder-content">
                    <Compass size={48} className="placeholder-icon logo-compass-icon" style={{ marginBottom: '1.25rem' }} />
                    <h2>
                      {exploreScope === 'local' && "📍 Local Exploration"}
                      {exploreScope === 'city' && "🌆 City Highlights"}
                      {exploreScope === 'state' && "🗺️ State Escapade"}
                    </h2>
                    <p style={{ margin: '0.75rem 0 1.5rem 0', lineHeight: 1.6, color: 'var(--color-text-secondary)', fontSize: '0.85rem' }}>
                      {exploreScope === 'local' && "Search a starting point to locate nearby neighborhood spots, parks, dining, and sports bars via Gemini AI (Max 6 hours)."}
                      {exploreScope === 'city' && "Search a starting point to plan a 1 to 3 days tour of popular local hotspots."}
                      {exploreScope === 'state' && "Search a starting point to design a 3 to 6 days regional highway and town trip."}
                    </p>
                    <div className="placeholder-arrow">
                      {startCoords ? (
                        language === 'en' 
                          ? "Starting location detected! Click Generate Spontaneous Plan below."
                          : "प्रारंभिक स्थान मिल गया! नीचे यात्रा योजना बनाएं पर क्लिक करें।"
                      ) : (
                        language === 'hi' 
                          ? "👈 प्रारंभ करने के लिए साइडबार में प्रस्थान बिंदु खोजें" 
                          : "👈 Search starting location in the sidebar to begin"
                      )}
                    </div>
                  </div>
                </div>
              )}
              {itinerary && (
                <ChatPanel
                  itinerary={itinerary}
                  apiKey={apiKeys.gemini}
                  language={LANGUAGES.find(l => l.code === language)?.name || 'English'}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                />
              )}
            </>
          ) : (
            /* Landing Screen — Nature Hero */
            <div className="init-screen nature-hero">

              {/* Floating nature background photos */}
              <div className="nature-bg-grid">
                <div className="nature-float-card f1">
                  <img src="https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=360&auto=format&fit=crop&q=80" alt="Misty forest" />
                </div>
                <div className="nature-float-card f2">
                  <img src="https://images.unsplash.com/photo-1501854140801-50d01698950b?w=360&auto=format&fit=crop&q=80" alt="Mountain lake" />
                </div>
                <div className="nature-float-card f3">
                  <img src="https://images.unsplash.com/photo-1448375240586-882707db888b?w=360&auto=format&fit=crop&q=80" alt="Autumn forest" />
                </div>
                <div className="nature-float-card f4">
                  <img src="https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?w=360&auto=format&fit=crop&q=80" alt="Tropical beach" />
                </div>
                <div className="nature-float-card f5">
                  <img src="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=360&auto=format&fit=crop&q=80" alt="Snow mountains" />
                </div>
                <div className="nature-float-card f6">
                  <img src="https://images.unsplash.com/photo-1518173946687-a4c8892bbd9f?w=360&auto=format&fit=crop&q=80" alt="Cherry blossoms" />
                </div>
              </div>

              {/* Animated particle dots */}
              <div className="particles-wrap">
                {Array.from({ length: 18 }).map((_, i) => (
                  <span key={i} className={`particle p${i % 6}`} style={{
                    left: `${(i * 37 + 11) % 100}%`,
                    animationDelay: `${(i * 0.4).toFixed(1)}s`,
                    animationDuration: `${4 + (i % 5)}s`
                  }} />
                ))}
              </div>

              {/* Overlay gradient vignette */}
              <div className="hero-vignette" />

              {/* Central Hero Content */}
              <div className="hero-content">
                <div className="hero-badge">
                  <span className="hero-badge-dot" />
                  AI-Powered spontaneous trip guide
                </div>

                <div className="init-icon-wrapper">
                  <Compass size={40} className="hero-compass-icon" />
                </div>

                <h1 className="init-title nature-title">
                  Choose Your Adventure<br />
                  <span className="gradient-word">Select Your Scope</span>
                </h1>

                <p className="init-subtitle">
                  Pick a planning scope below to start. Whether it is a quick local outing or a grand cross-country tour, AI will curate your perfect plan instantly.
                </p>

                {/* Scope Cards Grid */}
                <div className="scope-cards-grid">
                  {[
                    {
                      id: 'local',
                      title: 'Local Exploration',
                      icon: '📍',
                      limit: 'Max 6 Hours',
                      desc: 'Quick nearby sights, cafes, & sports bars. Zero stay planning.',
                      badge: 'Neighborhood Mode'
                    },
                    {
                      id: 'city',
                      title: 'City Highlights',
                      icon: '🌆',
                      limit: 'Max 3 Days',
                      desc: 'Deep city immersion, iconic sights, and popular dining & pubs.',
                      badge: 'City Tour'
                    },
                    {
                      id: 'state',
                      title: 'State Escapade',
                      icon: '🗺️',
                      limit: 'Max 6 Days',
                      desc: 'Regional road trips, highways, parks, and regional monuments.',
                      badge: 'Road Trip'
                    }
                  ].map((s) => (
                    <div 
                      key={s.id} 
                      className={`scope-card scope-card--${s.id} ${exploreScope === s.id ? 'active' : ''}`}
                      onClick={() => selectScope(s.id)}
                    >
                      <div className="scope-card-glow" />
                      <div className="scope-card-badge">{s.badge}</div>
                      <div className="scope-card-icon-wrap">{s.icon}</div>
                      <h3 className="scope-card-title">{s.title}</h3>
                      <p className="scope-card-desc">{s.desc}</p>
                      <div className="scope-card-limit">{s.limit}</div>
                    </div>
                  ))}
                </div>

                {!startCoords ? (
                  <div className="hero-cta-hint">
                    <span className="hero-pin-pulse" />
                    📍 Please search or select a starting location in the sidebar to begin
                  </div>
                ) : (
                  <div className="hero-cta-ready">
                    ✨ Starting location selected: <b>{currentLocationName.split(',')[0]}</b>. Click "Generate" in the sidebar!
                  </div>
                )}
              </div>

            </div>
          )}
        </div>

      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveKeys}
      />

      {/* Trip History Panel */}
      <TripHistory
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onLoadTrip={handleLoadTrip}
      />

      {/* Sleek Alert Toast for notificationMsg */}
      {notificationMsg && !toastDismissed && (
        <div className="demo-toast-alert glass">
          <div className="toast-content">
            <span className="toast-icon">⚠️</span>
            <span className="toast-text">{notificationMsg}</span>
          </div>
          <button className="toast-close-btn" onClick={() => setToastDismissed(true)}>×</button>
        </div>
      )}

    </div>
  );
}
