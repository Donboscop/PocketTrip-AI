import React, { useState, useEffect, useRef } from 'react';
import { Search, Navigation, Landmark, Navigation2, Compass, DollarSign } from 'lucide-react';
import './Sidebar.css';

export default function Sidebar({
  onSubmit,
  isLoading,
  currentLocationName,
  setCurrentLocationName,
  onLocationChange,
  t,
  hasItinerary,
  exploreScope = 'local',
  setExploreScope,
  onClearTrip,
  language
}) {
  const [days, setDays] = useState(0); // default 0 days
  const [hours, setHours] = useState(3); // default 3 hours
  const [startTime, setStartTime] = useState(() => {
    const now = new Date();
    const hrs = String(now.getHours()).padStart(2, '0');
    const mins = String(now.getMinutes()).padStart(2, '0');
    return `${hrs}:${mins}`;
  });
  const [budget, setBudget] = useState(500); // default 500 INR
  const [currency, setCurrency] = useState('INR');
  const [mode, setMode] = useState('walk'); // default walk
  const [interests, setInterests] = useState(['culture', 'food', 'nightlife']); // default interests
  
  // Autocomplete state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  
  const dropdownRef = useRef(null);

  // Interest options translated from parent
  const interestsOptions = [
    { value: 'culture', label: t.cultureLabel },
    { value: 'food', label: t.foodLabel },
    { value: 'nightlife', label: t.nightlifeLabel || '🍺 Nightlife & Bars' },
    { value: 'nature', label: t.natureLabel },
    { value: 'accommodation', label: t.accommodationLabel || '🏨 Stays & Hostels' }
  ];

  // Handle exploreScope changes
  useEffect(() => {
    if (exploreScope === 'local') {
      setDays(0);
      setHours(prev => Math.min(6, prev || 3));
      setInterests(prev => prev.filter(i => i !== 'accommodation'));
    } else if (exploreScope === 'city') {
      setDays(1);
      setHours(0);
    } else if (exploreScope === 'state') {
      setDays(3);
      setHours(0);
    }
  }, [exploreScope]);

  useEffect(() => {
    if (currentLocationName) {
      setSearchQuery(currentLocationName);
    }
  }, [currentLocationName]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchQuery.length < 3 || searchQuery === currentLocationName) {
      setSuggestions([]);
      return;
    }

    const delay = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5`
        );
        if (res.ok) {
          const data = await res.json();
          setSuggestions(
            data.map(item => ({
              display_name: item.display_name,
              lat: parseFloat(item.lat),
              lon: parseFloat(item.lon)
            }))
          );
          setIsDropdownOpen(true);
        }
      } catch (err) {
        console.error('Error fetching suggestions:', err);
      }
    }, 450);

    return () => clearTimeout(delay);
  }, [searchQuery, currentLocationName]);

  const handleSelectSuggestion = (suggestion) => {
    setCurrentLocationName(suggestion.display_name);
    setSearchQuery(suggestion.display_name);
    setIsDropdownOpen(false);
    onLocationChange(suggestion.lat, suggestion.lon, suggestion.display_name);
  };

  const handleGPSDetect = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          let name = `My Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
          if (res.ok) {
            const data = await res.json();
            name = data.display_name || name;
          }
          setCurrentLocationName(name);
          setSearchQuery(name);
          onLocationChange(latitude, longitude, name);
        } catch (error) {
          console.error('Reverse geocode error:', error);
          const fallbackName = `Current Position (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
          setCurrentLocationName(fallbackName);
          setSearchQuery(fallbackName);
          onLocationChange(latitude, longitude, fallbackName);
        } finally {
          setIsLocating(false);
        }
      },
      (error) => {
        console.error('GPS Geolocation error:', error);
        alert('Could not detect location. Please type in a location manually.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const toggleInterest = (interest) => {
    if (interests.includes(interest)) {
      if (interests.length > 1) {
        setInterests(interests.filter(i => i !== interest));
      }
    } else {
      setInterests([...interests, interest]);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    const totalTime = (days * 24) + hours;
    if (totalTime < 1) return; // need at least 1 hour
    onSubmit({
      time: totalTime,
      budget,
      mode,
      interests,
      startTime,
      currency,
      exploreScope
    });
  };



  return (
    <aside className="sidebar">
      <form className="sidebar-content" onSubmit={handleFormSubmit}>

        {/* Planning Scope Segmented Control */}
        <div className="form-group">
          <label className="form-label">Planning Scope</label>
          <div className="scope-segmented-control">
            {[
              { id: 'local', label: '📍 Local', title: 'Neighborhood (Max 6h)' },
              { id: 'city', label: '🌆 City', title: 'Landmarks (Max 3d)' },
              { id: 'state', label: '🗺️ State', title: 'Statewide (Max 6d)' }
            ].map(item => (
              <button
                key={item.id}
                type="button"
                className={`scope-segment-btn ${exploreScope === item.id ? 'active' : ''}`}
                onClick={() => setExploreScope(item.id)}
                title={item.title}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        
        {/* Starting Point Search */}
        <div className="form-group" ref={dropdownRef}>
          <label className="form-label">{t.startPoint}</label>
          <div className="search-wrapper">
            <input
              type="text"
              className="input-with-icon"
              placeholder={t.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchQuery.length >= 3 && setIsDropdownOpen(true)}
            />
            <Search size={16} className="search-icon" />
            <button
              type="button"
              className="gps-btn"
              onClick={handleGPSDetect}
              disabled={isLocating}
              title="Use current location"
            >
              <Navigation size={16} className={isLocating ? 'spin' : ''} />
            </button>

            {isDropdownOpen && suggestions.length > 0 && (
              <div className="autocomplete-dropdown">
                {suggestions.map((suggestion, index) => (
                  <div
                    key={index}
                    className="autocomplete-item"
                    onClick={() => handleSelectSuggestion(suggestion)}
                  >
                    {suggestion.display_name}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Free Time — Days + Hours Picker */}
        <div className="form-group">
          <label className="form-label">
            <span>{t.timeBudget}</span>
          </label>
          <div className="time-picker-row">
            {/* Days Box */}
            <div className="time-picker-box">
              <span className="time-picker-label">
                <span className="tp-icon">📅</span> {t.daysLabel || 'Days'}
              </span>
              <input
                className="time-picker-input"
                type="number"
                min="0"
                value={days}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : parseInt(e.target.value);
                  if (isNaN(val)) return;
                  let maxDays = 6;
                  if (exploreScope === 'local') maxDays = 0;
                  else if (exploreScope === 'city') maxDays = 3;
                  else if (exploreScope === 'state') maxDays = 6;
                  setDays(Math.max(0, Math.min(maxDays, val)));
                }}
                onFocus={(e) => e.target.select()}
                disabled={exploreScope === 'local'}
              />
            </div>

            {/* Hours Box */}
            <div className="time-picker-box">
              <span className="time-picker-label">
                <span className="tp-icon">🕐</span> {t.hoursFullLabel || 'Hours'}
              </span>
              <input
                className="time-picker-input"
                type="number"
                min="0"
                max={exploreScope === 'local' ? 6 : 23}
                value={hours}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : parseInt(e.target.value);
                  if (isNaN(val)) return;
                  if (exploreScope === 'local') {
                    setHours(Math.max(0, Math.min(6, val)));
                  } else {
                    setHours(Math.max(0, Math.min(23, val)));
                  }
                }}
                onFocus={(e) => e.target.select()}
              />
              <span className="time-picker-hint">
                {exploreScope === 'local' ? 'max 6h' : 'max 23h'}
              </span>
            </div>
          </div>
          {/* Total summary pill */}
          {((days * 24) + hours) > 0 && (
            <div className="time-picker-total">
              ⏱ {days > 0 ? `${days} ${days === 1 ? 'day' : 'days'} ` : ''}{hours > 0 ? `${hours} ${t.hoursAbbr || 'hrs'} ` : ''}— {(days * 24) + hours}{t.hoursLabel || 'h'} total
            </div>
          )}
        </div>

        {/* Start Time Input */}
        <div className="form-group">
          <label className="form-label">
            <span>{t.startTimeLabel || "Start Time"}</span>
          </label>
          <div className="search-wrapper">
            <input
              type="time"
              className="input-with-icon"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              style={{
                paddingLeft: '2.5rem',
                fontFamily: 'inherit'
              }}
            />
            <span style={{
              position: 'absolute',
              left: '0.95rem',
              top: '0.75rem',
              fontSize: '1rem',
              color: 'var(--color-text-muted)',
              pointerEvents: 'none'
            }}>🕒</span>
          </div>
        </div>

        {/* Cash Budget Input (Numeric) + Currency Selector */}
        <div className="form-group">
          <label className="form-label">
            <span>{t.spendBudget}</span>
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <div className="search-wrapper" style={{ flex: 1 }}>
              <input
                type="number"
                className="input-with-icon"
                placeholder="Enter budget (e.g., 500)"
                value={budget}
                min="0"
                onChange={(e) => setBudget(Math.max(0, parseInt(e.target.value) || 0))}
              />
              <span style={{
                position: 'absolute',
                left: '0.95rem',
                top: '0.75rem',
                fontSize: '1rem',
                color: 'var(--color-text-muted)',
                pointerEvents: 'none',
                fontFamily: 'inherit',
                fontWeight: '500'
              }}>
                {{ INR: '₹', USD: '$', EUR: '€', GBP: '£' }[currency] || '₹'}
              </span>
            </div>
            <select
              className="currency-select"
              value={currency}
              onChange={e => setCurrency(e.target.value)}
              title="Currency"
            >
              <option value="INR">₹ INR</option>
              <option value="USD">$ USD</option>
              <option value="EUR">€ EUR</option>
              <option value="GBP">£ GBP</option>
            </select>
          </div>
        </div>

        {/* Transit Mode Grid */}
        <div className="form-group">
          <label className="form-label">{t.transportMode}</label>
          <div className="transit-grid">
            <button
              type="button"
              className={`transit-option ${mode === 'walk' ? 'selected' : ''}`}
              onClick={() => setMode('walk')}
            >
              <span style={{ fontSize: '1.25rem' }}>🚶‍♂️</span>
              <span>{t.walk}</span>
            </button>
            <button
              type="button"
              className={`transit-option ${mode === 'cycle' ? 'selected' : ''}`}
              onClick={() => setMode('cycle')}
            >
              <span style={{ fontSize: '1.25rem' }}>🚴‍♂️</span>
              <span>{t.cycle}</span>
            </button>
            <button
              type="button"
              className={`transit-option ${mode === 'bike' ? 'selected' : ''}`}
              onClick={() => setMode('bike')}
            >
              <span style={{ fontSize: '1.25rem' }}>🏍️</span>
              <span>{t.bike || 'Bike'}</span>
            </button>
            <button
              type="button"
              className={`transit-option ${mode === 'car' ? 'selected' : ''}`}
              onClick={() => setMode('car')}
            >
              <span style={{ fontSize: '1.25rem' }}>🚗</span>
              <span>{t.car || 'Car'}</span>
            </button>
          </div>
        </div>

        {/* Interest Tags */}
        <div className="form-group">
          <label className="form-label">{t.interests}</label>
          <div className="chips-grid">
            {interestsOptions
              .filter((opt) => exploreScope !== 'local' || opt.value !== 'accommodation')
              .map((opt) => (
                <span
                  key={opt.value}
                  className={`chip ${interests.includes(opt.value) ? 'selected' : ''}`}
                  onClick={() => toggleInterest(opt.value)}
                >
                  {opt.label}
                </span>
              ))}
          </div>
        </div>

        {/* Action Trigger */}
        {hasItinerary ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '1.25rem', width: '100%' }}>
            <button
              type="submit"
              className="action-btn"
              disabled={isLoading || !searchQuery || ((days * 24) + hours) < 1}
              style={{ width: '100%', marginTop: 0 }}
            >
              <span>{isLoading ? t.loadingBtn : (language === 'hi' ? 'पुनः उत्पन्न करें' : 'Regenerate Plan')}</span>
            </button>
            <button
              type="button"
              className="clear-trip-btn"
              onClick={onClearTrip}
            >
              <span>{language === 'hi' ? 'साफ करें' : 'Clear Plan'}</span>
            </button>
          </div>
        ) : (
          <button
            type="submit"
            className="action-btn"
            disabled={isLoading || !searchQuery || ((days * 24) + hours) < 1}
          >
            <Compass size={20} className={isLoading ? 'spinning-rapid' : ''} />
            {isLoading ? t.loadingBtn : t.generateBtn}
          </button>
        )}

      </form>
    </aside>
  );
}
