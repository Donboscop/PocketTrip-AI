import React, { useState, useEffect } from 'react';
import { X, History, MapPin, Clock, DollarSign, Trash2, RotateCcw } from 'lucide-react';
import './TripHistory.css';

const STORAGE_KEY = 'pocket_trip_history';

export function getSavedTrips() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}

export function saveTrip(tripData) {
  const trips = getSavedTrips();
  const entry = {
    id: Date.now().toString(),
    savedAt: new Date().toISOString(),
    locationName: tripData.locationName || 'Trip',
    stops: tripData.itinerary?.stops?.length || 0,
    totalCost: tripData.itinerary?.stops?.reduce((a, s) => a + (s.fee || 0), 0) || 0,
    timeBudget: tripData.lastParams?.time || 0,
    mode: tripData.lastParams?.mode || 'walk',
    data: tripData
  };
  const updated = [entry, ...trips].slice(0, 10);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function deleteTrip(id) {
  const trips = getSavedTrips().filter(t => t.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
  return trips;
}

const MODE_EMOJI = { walk: '🚶', cycle: '🚴', bike: '🏍️', car: '🚗', drive: '🚗' };

export default function TripHistory({ isOpen, onClose, onLoadTrip }) {
  const [trips, setTrips] = useState([]);

  useEffect(() => {
    if (isOpen) setTrips(getSavedTrips());
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="history-overlay" onClick={onClose}>
      <div className="history-panel" onClick={e => e.stopPropagation()}>
        <div className="history-header">
          <div className="history-title">
            <History size={18} />
            <span>Saved Trips</span>
          </div>
          <button className="modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="history-body">
          {trips.length === 0 ? (
            <div className="history-empty">
              <span style={{ fontSize: '2.5rem' }}>🗺️</span>
              <p style={{ fontWeight: 600 }}>No saved trips yet</p>
              <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>
                Generate an itinerary and hit <strong>Save</strong> to store it here.
              </p>
            </div>
          ) : (
            trips.map(trip => (
              <div key={trip.id} className="history-card">
                <div className="history-card-top">
                  <div className="history-card-name">
                    <span>{MODE_EMOJI[trip.mode] || '🗺️'}</span>
                    <span>{trip.locationName?.split(',')[0] || 'Trip'}</span>
                  </div>
                  <span className="history-card-date">
                    {new Date(trip.savedAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="history-card-stats">
                  <span><MapPin size={11} /> {trip.stops} stops</span>
                  <span><Clock size={11} /> {trip.timeBudget}h</span>
                  <span><DollarSign size={11} /> ₹{trip.totalCost.toLocaleString()}</span>
                </div>
                <div className="history-card-actions">
                  <button className="history-load-btn" onClick={() => { onLoadTrip(trip.data); onClose(); }}>
                    <RotateCcw size={13} /> Load Trip
                  </button>
                  <button className="history-delete-btn" onClick={() => setTrips(deleteTrip(trip.id))} title="Delete">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
