import React, { useState, useEffect } from 'react';
import { Settings, X, Key, Info } from 'lucide-react';
import './SettingsModal.css';

/**
 * Helper to fetch stored keys (checking localStorage and then Vite env variables)
 */
export function getStoredApiKeys() {
  const gemini = localStorage.getItem('pocket_trip_gemini_key') || import.meta.env.VITE_GEMINI_API_KEY || '';
  const weather = localStorage.getItem('pocket_trip_weather_key') || import.meta.env.VITE_OPENWEATHER_API_KEY || '';
  return { gemini, weather };
}

export default function SettingsModal({ isOpen, onClose, onSave }) {
  const [geminiKey, setGeminiKey] = useState('');
  const [weatherKey, setWeatherKey] = useState('');

  useEffect(() => {
    if (isOpen) {
      const keys = getStoredApiKeys();
      setGeminiKey(keys.gemini);
      setWeatherKey(keys.weather);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = () => {
    localStorage.setItem('pocket_trip_gemini_key', geminiKey.trim());
    localStorage.setItem('pocket_trip_weather_key', weatherKey.trim());
    onSave({ gemini: geminiKey.trim(), weather: weatherKey.trim() });
    onClose();
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div className="modal-header">
          <h3>
            <Settings size={20} />
            API Key Configuration
          </h3>
          <button className="modal-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <p className="card-desc" style={{ marginBottom: '0.5rem' }}>
            Configure your API keys below to enable smart routing, weather awareness, and AI narration.
          </p>

          <div className="form-group">
            <label className="form-label">
              Gemini API Key
              <a 
                href="https://aistudio.google.com/" 
                target="_blank" 
                rel="noreferrer" 
                style={{ color: 'var(--accent-primary)', fontSize: '0.75rem', textDecoration: 'none' }}
              >
                Get Key &rarr;
              </a>
            </label>
            <div className="search-wrapper">
              <input
                type="password"
                className="input-with-icon"
                placeholder="Enter Gemini API Key"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                style={{ paddingLeft: '2.5rem' }}
              />
              <Key size={16} className="search-icon" />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">
              OpenWeather API Key
              <a 
                href="https://openweathermap.org/api" 
                target="_blank" 
                rel="noreferrer" 
                style={{ color: 'var(--accent-primary)', fontSize: '0.75rem', textDecoration: 'none' }}
              >
                Get Key &rarr;
              </a>
            </label>
            <div className="search-wrapper">
              <input
                type="password"
                className="input-with-icon"
                placeholder="Enter OpenWeather API Key"
                value={weatherKey}
                onChange={(e) => setWeatherKey(e.target.value)}
                style={{ paddingLeft: '2.5rem' }}
              />
              <Key size={16} className="search-icon" />
            </div>
          </div>

          <div className="narrative-card" style={{ background: 'rgba(245, 158, 11, 0.05)', borderColor: 'rgba(245, 158, 11, 0.2)' }}>
            <span className="narrative-title" style={{ color: 'var(--accent-amber)' }}>
              <Info size={14} />
              Key Storage Note
            </span>
            <p className="narrative-text" style={{ color: 'var(--color-text-secondary)', fontSize: '0.75rem' }}>
              These keys are stored safely on your local device (in localStorage) and are sent directly to Google/OpenWeather. No server-side databases are used.
            </p>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave}>Save Keys</button>
        </div>
      </div>
    </div>
  );
}
