import React, { useState } from 'react';
import { 
   ChevronUp, 
   ChevronDown, 
   Clock, 
   DollarSign, 
   Sparkles, 
   RefreshCw, 
   MapPin,
   TrendingUp,
   Navigation2,
   Route,
   Flame,
   Footprints,
   Share2
} from 'lucide-react';
import './Timeline.css';

// Time parsing helper
const parseStartTime = (timeStr) => {
  if (!timeStr) return { hours: 9, minutes: 0 };
  const [h, m] = timeStr.split(':').map(Number);
  return { hours: isNaN(h) ? 9 : h, minutes: isNaN(m) ? 0 : m };
};

// Time formatting helper
const formatTimeOfDay = (totalMinutes) => {
  const normalizedMins = totalMinutes % 1440;
  const hours24 = Math.floor(normalizedMins / 60);
  const mins = normalizedMins % 60;
  
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  const minsStr = String(mins).padStart(2, '0');
  
  return `${hours12}:${minsStr} ${ampm}`;
};

// Category emoji helper
const getCategoryEmoji = (category) => {
  switch (category) {
    case 'culture': return '🏛️';
    case 'food': return '🍕';
    case 'nightlife': return '🍺';
    case 'nature': return '🌳';
    case 'accommodation': return '🏨';
    default: return '📍';
  }
};

// Human meal windows — times when people normally eat
const MEAL_WINDOWS = [
  {
    key: 'breakfast',
    name: 'Breakfast Break',
    emoji: '🍳',
    icon: '🥐',
    startMin: 7 * 60,   // 7:00 AM
    endMin:   9 * 60,   // 9:00 AM
    duration: 30,
    suggestions: 'Idli, Dosa, Poha, Upma, Chai ☕',
    gradient: 'linear-gradient(135deg, rgba(251,191,36,0.12), rgba(245,158,11,0.06))',
    border: 'rgba(251, 191, 36, 0.35)',
    accent: '#f59e0b',
    label: 'Morning fuel before exploring!'
  },
  {
    key: 'lunch',
    name: 'Lunch Break',
    emoji: '🍽️',
    icon: '🍛',
    startMin: 12 * 60,  // 12:00 PM
    endMin:   14 * 60,  // 2:00 PM
    duration: 45,
    suggestions: 'Rice, Roti, Dal, Sabzi, Lassi 🥛',
    gradient: 'linear-gradient(135deg, rgba(16,185,129,0.12), rgba(5,150,105,0.06))',
    border: 'rgba(16, 185, 129, 0.35)',
    accent: '#10b981',
    label: 'Refuel for the afternoon ahead.'
  },
  {
    key: 'snack',
    name: 'Evening Snack',
    emoji: '☕',
    icon: '🧆',
    startMin: 16 * 60,  // 4:00 PM
    endMin:   17 * 60,  // 5:00 PM
    duration: 20,
    suggestions: 'Chai, Samosa, Vada, Biscuits, Juice 🍹',
    gradient: 'linear-gradient(135deg, rgba(139,92,246,0.12), rgba(124,58,237,0.06))',
    border: 'rgba(139, 92, 246, 0.35)',
    accent: '#8b5cf6',
    label: 'A quick tea-time recharge.'
  },
  {
    key: 'dinner',
    name: 'Dinner Break',
    emoji: '🌙',
    icon: '🍲',
    startMin: 19 * 60,  // 7:00 PM
    endMin:   21 * 60,  // 9:00 PM
    duration: 45,
    suggestions: 'Biryani, Paratha, Paneer, Naan, Kulfi 🍦',
    gradient: 'linear-gradient(135deg, rgba(239,68,68,0.10), rgba(220,38,38,0.04))',
    border: 'rgba(239, 68, 68, 0.30)',
    accent: '#ef4444',
    label: 'End the day with a satisfying meal.'
  },
];

const getDayForStopIndex = (index, totalStops, timeBudget) => {
  if (!timeBudget || timeBudget <= 24) return null;
  const numDays = Math.max(2, Math.ceil(timeBudget / 24));
  const stopsPerDay = Math.max(1, Math.ceil(totalStops / numDays));
  const day = Math.floor(index / stopsPerDay) + 1;
  return Math.min(day, numDays);
};

export default function Timeline({ 
  itinerary, 
  transitMode, 
  timeBudgetHours,
  language,
  travelTimes = [], 
  travelDistances = [],
  onSwapStop,
  t,
  liveCoords,
  startCoords,
  notificationMsg,
  startTime,
  currency = 'INR',
  onStartNav,
  activeNavStopIndex,
  activeDay = 'all',
  setActiveDay,
  budget
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [reviews, setReviews] = useState(() => {
    try {
      const saved = localStorage.getItem('pocket_trip_reviews');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  const [activeReviewStopId, setActiveReviewStopId] = useState(null);
  const [ratingInput, setRatingInput] = useState(0);
  const [commentInput, setCommentInput] = useState('');

  // Swap with reason
  const [swapTarget, setSwapTarget] = useState(null);
  const [swapReason, setSwapReason] = useState('');

  // Share toast
  const [shareToast, setShareToast] = useState(false);

  const handleSaveReview = (stopId) => {
    const updated = {
      ...reviews,
      [stopId]: { rating: ratingInput, comment: commentInput }
    };
    setReviews(updated);
    localStorage.setItem('pocket_trip_reviews', JSON.stringify(updated));
    setActiveReviewStopId(null);
  };

  const handleStartReview = (stopId) => {
    setActiveReviewStopId(stopId);
    const existing = reviews[stopId] || { rating: 0, comment: '' };
    setRatingInput(existing.rating);
    setCommentInput(existing.comment);
  };

  if (!itinerary || !itinerary.stops || itinerary.stops.length === 0) return null;

  const { stops, narrative } = itinerary;
  const totalStops = stops.length;
  const numDays = timeBudgetHours > 24 ? Math.max(2, Math.ceil(timeBudgetHours / 24)) : 1;

  // Pre-calculate stops with sequential schedule timings across the whole trip
  const { hours: startH, minutes: startM } = parseStartTime(startTime);
  const startTotalMinutes = startH * 60 + startM;
  let runningMinutes = startTotalMinutes;
  const shownMeals = new Set();

  const stopsWithSchedule = stops.map((stop, idx) => {
    const travelSeconds = travelTimes[idx];
    const travelMins = travelSeconds ? Math.round(travelSeconds / 60) : 15;
    const travelMeters = travelDistances[idx];
    
    const stopDay = getDayForStopIndex(idx, totalStops, timeBudgetHours);
    const prevStopDay = idx > 0 ? getDayForStopIndex(idx - 1, totalStops, timeBudgetHours) : null;
    const isNewDay = stopDay !== null && stopDay !== prevStopDay;

    if (isNewDay) {
      runningMinutes = 9 * 60; // Start next days fresh at 9:00 AM
      shownMeals.clear();
    }

    // Meal break detection before this stop
    const upcomingStopEnd = runningMinutes + travelMins + (stop.duration || 30);
    const mealsToInsert = MEAL_WINDOWS.filter(meal => {
      if (shownMeals.has(meal.key)) return false;
      return runningMinutes <= (meal.endMin + 30) && upcomingStopEnd >= (meal.startMin - 30);
    });
    mealsToInsert.forEach(meal => shownMeals.add(meal.key));

    const totalMealMins = mealsToInsert.reduce((s, m) => s + m.duration, 0);
    const travelStart = runningMinutes + totalMealMins;
    const travelEnd = travelStart + travelMins;
    const stopStart = travelEnd;
    const stopEnd = stopStart + (stop.duration || 30);

    // Update runningMinutes for next stop
    runningMinutes = stopEnd;

    return {
      ...stop,
      originalIndex: idx,
      day: stopDay,
      isNewDay,
      travelMins,
      travelMeters,
      travelStart,
      travelEnd,
      stopStart,
      stopEnd,
      mealsToInsert
    };
  });

  // Filter display stops by selected activeDay
  const displayStops = activeDay === 'all' 
    ? stopsWithSchedule 
    : stopsWithSchedule.filter(s => s.day === activeDay);

  // Calculate summaries based on display stops
  const displayStopsCount = displayStops.length;
  
  // Total visit time for display stops
  const totalVisitMins = displayStops.reduce((acc, stop) => acc + (stop.duration || 30), 0);
  
  // Total travel time for display stops
  const totalTravelMins = Math.round(
    displayStops.reduce((acc, stop) => acc + (travelTimes[stop.originalIndex] || 0), 0) / 60
  );
  
  const totalDurationMins = totalVisitMins + totalTravelMins;
  
  const formattedDuration = totalDurationMins >= 60 
    ? `${Math.floor(totalDurationMins / 60)}${t.hoursLabel || 'h'} ${totalDurationMins % 60}${t.minsLabel || 'm'}` 
    : `${totalDurationMins}${t.minsLabel || 'm'}`;

  const totalCost = displayStops.reduce((acc, stop) => acc + (stop.fee || 0), 0);
  const totalCostOverall = stops.reduce((acc, stop) => acc + (stop.fee || 0), 0);

  // Currency formatting
  const EXCHANGE_RATES = { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0094 };
  const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };
  const formatCost = (amountINR) => {
    if (amountINR === 0) return t.freeLabel || 'Free';
    const rate = EXCHANGE_RATES[currency] || 1;
    const sym = CURRENCY_SYMBOLS[currency] || '₹';
    const converted = amountINR * rate;
    return `${sym}${currency === 'INR' ? Math.round(converted).toLocaleString() : converted.toFixed(2)}`;
  };

  // Convert overall cost to budget currency
  const rate = EXCHANGE_RATES[currency] || 1;
  const totalCostOverallConverted = totalCostOverall * rate;

  // Share handler
  const handleShare = async (e) => {
    e.stopPropagation();
    const text = [
      `🗺️ PocketTrip AI Itinerary`,
      `📍 Location: ${stops[0]?.name || 'My Trip'}`,
      `🛑 ${totalStops} stops | ⏱ ${formattedDuration} | ${formatCost(totalCost)}`,
      '',
      ...stops.map((s, i) => `${i + 1}. ${s.name} (${s.typeLabel}) — ${formatCost(s.fee)}`),
      '',
      'Generated with PocketTrip AI 🧠'
    ].join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My PocketTrip Itinerary', text });
      } else {
        await navigator.clipboard.writeText(text);
        setShareToast(true);
        setTimeout(() => setShareToast(false), 2200);
      }
    } catch {}
  };

  // Total distance in meters for display stops
  const totalDistanceMeters = displayStops.reduce((acc, stop) => acc + (travelDistances[stop.originalIndex] || 0), 0);
  const formattedTotalDistance = totalDistanceMeters >= 1000
    ? `${(totalDistanceMeters / 1000).toFixed(1)} km`
    : `${Math.round(totalDistanceMeters)} m`;

  // Calorie estimation by mode (MET-based approximation per km)
  const caloriesPerKm = (() => {
    switch (transitMode) {
      case 'walk':  return 65;   // ~65 kcal/km walking
      case 'cycle': return 40;   // ~40 kcal/km cycling
      case 'bike':  return 8;    // minimal, engine powered
      case 'car':
      case 'drive': return 5;    // minimal, engine powered
      default:      return 65;
    }
  })();
  const distanceKm = totalDistanceMeters / 1000;
  const estimatedCalories = Math.round(distanceKm * caloriesPerKm);
  const isActiveMode = transitMode === 'walk' || transitMode === 'cycle';

  // Helper for localized transport emojis/text
  const getTransportLabel = (mode) => {
    switch (mode) {
      case 'walk': return { emoji: '🚶‍♂️', text: t.walk, googleMode: 'walking' };
      case 'cycle': return { emoji: '🚴‍♂️', text: t.cycle, googleMode: 'bicycling' };
      case 'bike': return { emoji: '🏍️', text: t.bike || 'Bike', googleMode: 'driving' };
      case 'car': return { emoji: '🚗', text: t.car || 'Car', googleMode: 'driving' };
      case 'drive': return { emoji: '🚗', text: t.drive, googleMode: 'driving' };
      default: return { emoji: '🚶‍♂️', text: t.walk, googleMode: 'walking' };
    }
  };

  const transport = getTransportLabel(transitMode);

  // Helper to format travel distances
  const formatDistance = (meters) => {
    if (!meters) return '';
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  };

  return (
    <div className={`itinerary-panel ${isCollapsed ? 'collapsed' : ''}`}>
      
      {/* Panel Header (Trigger Collapse) */}
      <div className="panel-header" onClick={() => setIsCollapsed(!isCollapsed)}>
        <div className="panel-title">
          {isCollapsed ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          <span>{t.itineraryTitle}</span>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          {/* Share Button */}
          <button
            className="share-btn"
            onClick={handleShare}
            title="Share or copy itinerary"
          >
            <Share2 size={13} />
            <span>Share</span>
            {shareToast && <span className="share-toast-badge">✓ Copied!</span>}
          </button>

          <div className="panel-summary">
            <div className="summary-item">
              <span>{t.stopsLabel}:</span>
              <span className="highlight">{displayStopsCount}</span>
            </div>
            <div className="summary-item">
              <Clock size={14} style={{ color: 'var(--accent-primary)' }} />
              <span>{t.timeLabel}:</span>
              <span className="highlight">{formattedDuration}</span>
            </div>
            <div className="summary-item">
              <DollarSign size={14} style={{ color: 'var(--accent-amber)' }} />
              <span>{t.costLabel}:</span>
              <span className="highlight">{formatCost(totalCost)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Trip Stats Summary Card ── */}
      <div className="trip-stats-card">
        <div className="trip-stats-header">
          <TrendingUp size={14} />
          <span>{activeDay === 'all' ? 'Overall Trip Summary' : `Day ${activeDay} Summary`}</span>
        </div>
        <div className="trip-stats-grid">
          <div className="stat-tile stat-tile--teal">
            <div className="stat-tile-icon"><MapPin size={16} /></div>
            <div className="stat-tile-value">{displayStopsCount}</div>
            <div className="stat-tile-label">Stops</div>
          </div>
          <div className="stat-tile stat-tile--violet">
            <div className="stat-tile-icon"><Clock size={16} /></div>
            <div className="stat-tile-value">{formattedDuration}</div>
            <div className="stat-tile-label">Duration</div>
          </div>
          <div className="stat-tile stat-tile--blue">
            <div className="stat-tile-icon"><Route size={16} /></div>
            <div className="stat-tile-value">{formattedTotalDistance}</div>
            <div className="stat-tile-label">Distance</div>
          </div>
          <div className="stat-tile stat-tile--amber">
            <div className="stat-tile-icon"><DollarSign size={16} /></div>
            <div className="stat-tile-value">{formatCost(totalCost)}</div>
            <div className="stat-tile-label">Cost</div>
          </div>
          <div className={`stat-tile ${isActiveMode ? 'stat-tile--rose' : 'stat-tile--muted'}`}>
            <div className="stat-tile-icon">
              {isActiveMode ? <Flame size={16} /> : <Footprints size={16} />}
            </div>
            <div className="stat-tile-value">~{estimatedCalories}</div>
            <div className="stat-tile-label">{isActiveMode ? 'kcal Burned' : 'kcal'}</div>
          </div>
        </div>

        {/* Cost Tracker (Budget vs Fees) */}
        {budget && budget > 0 && (
          <div className="budget-tracker-section">
            <div className="budget-tracker-labels">
              <span className="budget-tracker-title">💵 Budget Utilization</span>
              <span className={`budget-tracker-value ${totalCostOverallConverted > budget ? 'exceeded' : ''}`}>
                {formatCost(totalCostOverall)} / {formatCost(budget / rate)} ({Math.round((totalCostOverallConverted / budget) * 100)}%)
              </span>
            </div>
            <div className="budget-progress-bg">
              <div 
                className={`budget-progress-bar ${totalCostOverallConverted > budget ? 'exceeded' : ''}`}
                style={{ width: `${Math.min(100, (totalCostOverallConverted / budget) * 100)}%` }}
              />
            </div>
            {totalCostOverallConverted > budget && (
              <div className="budget-warning-message">
                ⚠️ Over budget by {formatCost(totalCostOverall - (budget / rate))}! Swap some stops for free attractions.
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Swap Reason Modal ── */}
      {swapTarget && (
        <div className="swap-reason-overlay" onClick={() => setSwapTarget(null)}>
          <div className="swap-reason-modal" onClick={e => e.stopPropagation()}>
            <h4>🔁 Why swap this stop?</h4>
            <div className="swap-reason-options">
              {[
                { v: 'too_expensive', l: '💸 Too expensive' },
                { v: 'already_visited', l: '✅ Already visited' },
                { v: 'too_far', l: '📍 Too far away' },
                { v: 'not_interested', l: '😐 Not interested' },
                { v: 'surprise_me', l: '🎲 Surprise me!' }
              ].map(({ v, l }) => (
                <button
                  key={v}
                  className={`swap-reason-option ${swapReason === v ? 'selected' : ''}`}
                  onClick={() => setSwapReason(v)}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="swap-reason-actions">
              <button onClick={() => setSwapTarget(null)}>Cancel</button>
              <button
                onClick={() => { onSwapStop(swapTarget, swapReason); setSwapTarget(null); setSwapReason(''); }}
                disabled={!swapReason}
              >
                Swap Stop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Panel Body */}
      <div className="panel-body">
        
        {/* Left Column: AI Narrative & Warning notifications */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          


          <div className="narrative-card">
            <h4 className="narrative-title">
              <Sparkles size={16} />
              {t.narrativeTitle}
            </h4>
            <p className="narrative-text">
              "{narrative}"
            </p>
          </div>
        </div>

        {/* Right Column: Timeline Checklist */}
        <div className="timeline-container">
          {numDays > 1 && (
            <div className="day-tabs-container">
              <button
                className={`day-tab-btn ${activeDay === 'all' ? 'active' : ''}`}
                onClick={() => setActiveDay('all')}
              >
                🌍 All Days
              </button>
              {Array.from({ length: numDays }, (_, i) => i + 1).map(day => (
                <button
                  key={day}
                  className={`day-tab-btn ${activeDay === day ? 'active' : ''}`}
                  onClick={() => setActiveDay(day)}
                >
                  📅 Day {day}
                </button>
              ))}
            </div>
          )}

          {(() => {
            return (
              <>
                {/* Start Point marker */}
                {(activeDay === 'all' || activeDay === 1) && (
                  <div className="timeline-item">
                    <div className="timeline-dot start" />
                    <div className="timeline-card" style={{ background: 'transparent', borderStyle: 'dashed' }}>
                      <div className="card-main">
                        <div className="card-title">
                          <MapPin size={16} style={{ color: 'var(--accent-secondary)' }} />
                          <span>{t.departurePoint}</span>
                        </div>
                        <div className="card-desc">
                          {t.departureDesc} &bull; {formatTimeOfDay(startTotalMinutes)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Iterate stops & travel intervals */}
                {displayStops.map((stop, displayIdx) => {
                  const index = stop.originalIndex;
                  
                  // Determine active origin for Google Maps directions
                  const activeOrigin = liveCoords || startCoords;
                  const googleMapsUrl = activeOrigin 
                    ? `https://www.google.com/maps/dir/?api=1&origin=${activeOrigin.lat},${activeOrigin.lon}&destination=${stop.lat},${stop.lon}&travelmode=${transport.googleMode}`
                    : `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lon}`;

                  const showDayHeader = activeDay === 'all' ? stop.isNewDay : (displayIdx === 0 && stop.day !== null);
                  const dayHeader = showDayHeader ? (
                    <div 
                      className="day-header"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.5rem 0',
                        borderBottom: '1px solid var(--border-color)',
                        margin: displayIdx === 0 ? '0 0 1rem 0' : '1.5rem 0 1rem 0',
                        width: '100%'
                      }}
                    >
                      <span style={{ fontSize: '1rem' }}>📅</span>
                      <span style={{
                        fontSize: '0.85rem',
                        fontWeight: '700',
                        color: 'var(--accent-primary)',
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase'
                      }}>
                        {language === 'hi' ? `दिन ${stop.day}` : language === 'mr' ? `दिवस ${stop.day}` : `Day ${stop.day}`}
                      </span>
                    </div>
                  ) : null;

                  return (
                    <React.Fragment key={stop.id}>
                      {dayHeader}

                      {/* ── Meal Break Cards ── */}
                      {stop.mealsToInsert.map((meal, mi) => {
                        const mealOffset = stop.mealsToInsert.slice(0, mi).reduce((s, m) => s + m.duration, 0);
                        const totalMealMins = stop.mealsToInsert.reduce((s, m) => s + m.duration, 0);
                        const mealStart = Math.max((stop.travelStart - totalMealMins) + mealOffset, meal.startMin);
                        const mealEnd   = mealStart + meal.duration;
                        return (
                          <div key={meal.key} style={{ margin: '0.6rem 0' }}>
                            {/* Meal connector line */}
                            <div className="transit-connector" style={{ color: meal.accent, borderColor: meal.border }}>
                              <span style={{ fontSize: '1rem' }}>{meal.emoji}</span>
                              <span style={{ fontWeight: '600', color: meal.accent }}>
                                {meal.name} • {meal.duration} {t.minsLabel} • {formatTimeOfDay(mealStart)} – {formatTimeOfDay(mealEnd)}
                              </span>
                            </div>
                            {/* Meal card */}
                            <div className="timeline-item">
                              <div className="timeline-dot" style={{
                                background: meal.accent,
                                boxShadow: `0 0 8px ${meal.accent}55`,
                                border: `2px solid ${meal.accent}`
                              }} />
                              <div className="timeline-card" style={{
                                background: meal.gradient,
                                borderColor: meal.border,
                                borderWidth: '1px',
                                borderStyle: 'solid',
                                borderRadius: '10px',
                                padding: '0.75rem 1rem'
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifycontent: 'space-between', gap: '0.5rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexGrow: 1 }}>
                                    <span style={{ fontSize: '1.6rem', lineHeight: 1 }}>{meal.icon}</span>
                                    <div>
                                      <div style={{
                                        fontSize: '0.82rem',
                                        fontWeight: '700',
                                        color: meal.accent,
                                        letterSpacing: '0.03em',
                                        marginBottom: '0.2rem'
                                      }}>
                                        {meal.name}
                                      </div>
                                      <div style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
                                        {meal.label}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{
                                    fontSize: '0.7rem',
                                    color: 'var(--color-text-muted)',
                                    textAlign: 'right',
                                    flexShrink: 0
                                  }}>
                                    <div style={{ fontWeight: '600', color: meal.accent }}>{meal.duration} min</div>
                                    <div>{formatTimeOfDay(mealStart)}</div>
                                  </div>
                                </div>
                                <div style={{
                                  marginTop: '0.5rem',
                                  paddingTop: '0.5rem',
                                  borderTop: `1px solid ${meal.border}`,
                                  fontSize: '0.72rem',
                                  color: 'var(--color-text-secondary)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}>
                                  <span>🍴</span>
                                  <span><b style={{ color: meal.accent }}>Suggested:</b> {meal.suggestions}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {/* ────────────────────── */}

                      {/* Travel Segment connecting to this stop */}
                      <div className="transit-connector">
                        <span>{transport.emoji}</span>
                        <span>
                          {transport.text} {stop.travelMins} {t.minsLabel} {stop.travelMeters ? `(${formatDistance(stop.travelMeters)})` : ''}
                          {' '} &bull; {formatTimeOfDay(stop.travelStart)} – {formatTimeOfDay(stop.travelEnd)}
                        </span>
                      </div>

                      {/* Destination Stop Card */}
                      <div className="timeline-item">
                        <div className="timeline-dot active" />
                        
                        <div className={`timeline-card${activeNavStopIndex === index ? ' timeline-card--nav-active' : ''}`}>
                          {/* Visual Photo Thumbnail */}
                          {stop.imageUrl && (
                            <img 
                              src={stop.imageUrl} 
                              alt={stop.name} 
                              style={{
                                width: '64px',
                                height: '64px',
                                objectFit: 'cover',
                                borderRadius: '6px',
                                marginRight: '0.75rem',
                                flexShrink: 0
                              }} 
                            />
                          )}

                          <div className="card-main" style={{ flexGrow: 1 }}>
                            <div className="card-title">
                              <span style={{ color: 'var(--accent-primary)', fontWeight: '700', marginRight: '0.25rem' }}>
                                {index + 1}.
                              </span>
                              <span>{getCategoryEmoji(stop.category)} {stop.name}</span>
                            </div>
                            
                            <div className="card-desc" style={{ marginBottom: '0.4rem' }}>
                              {stop.typeLabel} &bull; {stop.description}
                            </div>

                            {/* Display Website Link */}
                            {stop.website && (
                              <div style={{ marginBottom: '0.4rem' }}>
                                <a 
                                  href={stop.website} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  style={{ 
                                    fontSize: '0.75rem', 
                                    color: 'var(--accent-primary)', 
                                    textDecoration: 'none', 
                                    display: 'inline-flex', 
                                    alignItems: 'center', 
                                    gap: '0.25rem',
                                    fontWeight: '600'
                                  }}
                                >
                                  <span>🔗 Visit Website</span>
                                </a>
                              </div>
                            )}

                            {/* Display Tip */}
                            {stop.tip && (
                              <div className="card-desc" style={{ color: 'var(--accent-primary)', fontStyle: 'italic', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <TrendingUp size={12} />
                                <span><b>{t.tipPrefix}</b> {stop.tip}</span>
                              </div>
                            )}

                            {/* Metadata badges */}
                            <div className="card-meta">
                              <span className="meta-pill time" style={{ background: 'var(--accent-secondary-glow)', color: 'var(--color-text-primary)', fontWeight: '600' }}>
                                <Clock size={12} />
                                {formatTimeOfDay(stop.stopStart)} – {formatTimeOfDay(stop.stopEnd)} ({stop.duration} {t.minsLabel})
                              </span>
                              <span className="meta-pill cost">
                                <DollarSign size={12} />
                                {formatCost(stop.fee)}
                              </span>
                              {stop.isCustom && (
                                <span className="custom-stop-badge">📌 Custom</span>
                              )}
                            </div>

                            {/* Persistent Review System */}
                            <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255, 255, 255, 0.05)' }}>
                              {activeReviewStopId === stop.id ? (
                                /* Edit Review Form */
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Rating:</span>
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <button
                                        key={star}
                                        type="button"
                                        onClick={() => setRatingInput(star)}
                                        style={{
                                          background: 'none',
                                          border: 'none',
                                          cursor: 'pointer',
                                          fontSize: '1rem',
                                          color: star <= ratingInput ? 'var(--accent-amber)' : 'rgba(255, 255, 255, 0.15)',
                                          padding: '0 0.1rem',
                                          transition: 'transform 0.1s ease'
                                        }}
                                        onMouseEnter={(e) => e.target.style.transform = 'scale(1.2)'}
                                        onMouseLeave={(e) => e.target.style.transform = 'scale(1)'}
                                      >
                                        ★
                                      </button>
                                    ))}
                                  </div>
                                  <textarea
                                    value={commentInput}
                                    onChange={(e) => setCommentInput(e.target.value)}
                                    placeholder="Write a quick review..."
                                    rows={2}
                                    style={{
                                      width: '100%',
                                      background: 'var(--bg-surface)',
                                      border: '1px solid var(--border-color)',
                                      borderRadius: '4px',
                                      color: 'var(--color-text-primary)',
                                      fontSize: '0.75rem',
                                      padding: '0.35rem',
                                      resize: 'none',
                                      outline: 'none',
                                      fontFamily: 'inherit'
                                    }}
                                  />
                                  <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                                    <button
                                      type="button"
                                      onClick={() => setActiveReviewStopId(null)}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'var(--color-text-muted)',
                                        fontSize: '0.7rem',
                                        cursor: 'pointer',
                                        padding: '0.2rem 0.4rem'
                                      }}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveReview(stop.id)}
                                      style={{
                                        background: 'var(--accent-primary)',
                                        border: 'none',
                                        borderRadius: '3px',
                                        color: '#fff',
                                        fontSize: '0.7rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        padding: '0.2rem 0.5rem'
                                      }}
                                    >
                                      Save
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                /* Display Existing Review if present */
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  {reviews[stop.id] ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                        <span style={{ color: 'var(--accent-amber)', fontSize: '0.8rem', fontWeight: 'bold' }}>
                                          {'★'.repeat(reviews[stop.id].rating)}{'☆'.repeat(5 - reviews[stop.id].rating)}
                                        </span>
                                        <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>saved review</span>
                                      </div>
                                      {reviews[stop.id].comment && (
                                        <p style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', margin: 0, fontStyle: 'italic' }}>
                                          "{reviews[stop.id].comment}"
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>No review yet</span>
                                  )}
                                  <button
                                    onClick={() => handleStartReview(stop.id)}
                                    style={{
                                      background: 'transparent',
                                      border: '1px dashed var(--border-color)',
                                      borderRadius: '4px',
                                      color: 'var(--accent-primary)',
                                      fontSize: '0.7rem',
                                      padding: '0.2rem 0.4rem',
                                      cursor: 'pointer',
                                      transition: 'all 0.2s'
                                    }}
                                    onMouseEnter={(e) => e.target.style.background = 'rgba(20, 184, 166, 0.05)'}
                                    onMouseLeave={(e) => e.target.style.background = 'transparent'}
                                  >
                                    {reviews[stop.id] ? 'Edit' : '✏️ Add Review'}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="card-actions" style={{ marginLeft: '0.5rem' }}>
                            {/* Turn-by-Turn Navigate */}
                            {onStartNav && (
                              <button
                                className={`card-action-btn ${activeNavStopIndex === index ? 'nav-active-btn' : ''}`}
                                onClick={() => onStartNav(index)}
                                title={activeNavStopIndex === index ? 'Stop navigating' : 'Navigate to this stop'}
                              >
                                <Navigation2 size={14} style={{ color: activeNavStopIndex === index ? 'var(--accent-emerald)' : 'var(--accent-primary)', transform: 'rotate(45deg)' }} />
                              </button>
                            )}

                            {/* Google Maps Link */}
                            <a
                              href={googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="card-action-btn"
                              title="Open in Google Maps"
                              style={{ display: 'flex', textDecoration: 'none' }}
                            >
                              <Navigation2 size={14} style={{ color: 'var(--color-text-muted)', transform: 'rotate(45deg)' }} />
                            </a>

                            {/* Swap Stop */}
                            <button 
                              className="card-action-btn"
                              onClick={() => { setSwapTarget(stop.id); setSwapReason(''); }}
                              title={t.swapTooltip}
                            >
                              <RefreshCw size={14} />
                            </button>
                          </div>
                        </div>

                      </div>
                    </React.Fragment>
                  );
                })}
              </>
            );
          })()}
        </div>

      </div>
    </div>
  );
}
