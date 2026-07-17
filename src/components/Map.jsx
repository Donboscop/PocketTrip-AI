import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import './Map.css';

// Bearing between two lat/lon points
const calcBearing = (lat1, lon1, lat2, lon2) => {
  const toR = d => d * Math.PI / 180;
  const dLon = toR(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toR(lat2));
  const x = Math.cos(toR(lat1)) * Math.sin(toR(lat2)) - Math.sin(toR(lat1)) * Math.cos(toR(lat2)) * Math.cos(dLon);
  return Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
};

const fmtDist = m => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;

const calcDistM = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const toR = d => d * Math.PI / 180;
  const dLat = toR(lat2 - lat1), dLon = toR(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getDayForStopIndex = (index, totalStops, timeBudget) => {
  if (!timeBudget || timeBudget <= 24) return null;
  const numDays = Math.max(2, Math.ceil(timeBudget / 24));
  const stopsPerDay = Math.max(1, Math.ceil(totalStops / numDays));
  const day = Math.floor(index / stopsPerDay) + 1;
  return Math.min(day, numDays);
};

export default function Map({
  startCoords,
  stops,
  routeGeometry,
  liveCoords,
  addStopMode,
  onAddCustomStop,
  activeNavStopIndex,
  theme,
  activeDay = 'all',
  timeBudgetHours
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const routeLineRef = useRef(null);
  const liveMarkerRef = useRef(null);
  const tileLayerRef = useRef(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const initialLat = startCoords ? startCoords.lat : 20.5937;
    const initialLon = startCoords ? startCoords.lon : 78.9629;
    const initialZoom = startCoords ? 14 : 5;

    const map = L.map(mapContainerRef.current, { zoomControl: false }).setView([initialLat, initialLon], initialZoom);

    const tiles = L.tileLayer(
      theme === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
      {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 20
      }
    ).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);
    tileLayerRef.current = tiles;

    return () => {
      if (liveMarkerRef.current && mapRef.current) mapRef.current.removeLayer(liveMarkerRef.current);
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  }, []);

  // Sync tiles when theme changes
  useEffect(() => {
    if (tileLayerRef.current) {
      const url = theme === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
      tileLayerRef.current.setUrl(url);
    }
  }, [theme]);

  // Add-stop mode click handler
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e) => {
      if (addStopMode && onAddCustomStop) {
        onAddCustomStop({ lat: e.latlng.lat, lon: e.latlng.lng });
      }
    };
    map.on('click', handler);
    return () => map.off('click', handler);
  }, [addStopMode, onAddCustomStop]);

  // Update Markers and Routes
  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    if (routeLineRef.current) { map.removeLayer(routeLineRef.current); routeLineRef.current = null; }

    const bounds = [];

    // Start Marker
    if (startCoords) {
      const startPoint = [startCoords.lat, startCoords.lon];
      if (activeDay === 'all' || activeDay === 1) {
        bounds.push(startPoint);
      }
      const startIcon = L.divIcon({ className: 'custom-pin start-pin', html: `<div class="pin-circle">📍</div>`, iconSize: [28, 28], iconAnchor: [14, 28] });
      L.marker(startPoint, { icon: startIcon }).bindPopup('<b>Starting Position</b>').addTo(layerGroup);
    }

    // Stop Markers
    if (stops && stops.length > 0) {
      stops.forEach((stop, index) => {
        const stopPoint = [stop.lat, stop.lon];
        const stopDay = getDayForStopIndex(index, stops.length, timeBudgetHours);
        const isStopInActiveDay = activeDay === 'all' || stopDay === null || stopDay === activeDay;

        if (isStopInActiveDay) {
          bounds.push(stopPoint);
        }

        const isNavActive = activeNavStopIndex === index;
        const pinEmoji = stop.isCustom ? '📌' : (index + 1).toString();
        const markerOpacity = isStopInActiveDay ? 1.0 : 0.35;

        const stopIcon = L.divIcon({
          className: `custom-pin${isNavActive ? ' nav-active-pin' : ''}`,
          html: `<div class="pin-circle${isNavActive ? ' pin-circle--active' : ''}" style="opacity: ${markerOpacity}; transition: opacity 0.3s ease;">${pinEmoji}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 28]
        });

        const popupContent = `
          <div style="font-family: sans-serif; color: #1e293b; min-width: 180px; max-width: 220px; overflow: hidden; border-radius: 8px;">
            ${stop.imageUrl ? `<img src="${stop.imageUrl}" alt="${stop.name}" style="width: 100%; height: 95px; object-fit: cover; border-radius: 6px 6px 0 0; display: block; margin-bottom: 8px;" />` : ''}
            <div style="padding: 0 4px 4px 4px;">
              <b style="font-size: 0.95rem; display: block; margin-bottom: 2px; color: #1e293b;">${stop.name}</b>
              <span style="font-size: 0.75rem; color: #64748b; display: block; margin-bottom: 6px;">Stop #${index + 1} &bull; ${stop.typeLabel}</span>
              <div style="font-size: 0.8rem; color: #0d9488; font-weight: 700; display: flex; justify-content: space-between;">
                <span>Fee: ₹${stop.fee}</span>
                <span>Stay: ${stop.duration}m</span>
              </div>
            </div>
          </div>
        `;

        L.marker(stopPoint, { icon: stopIcon, opacity: markerOpacity }).bindPopup(popupContent, { maxWidth: 240 }).addTo(layerGroup);
      });
    }

    // Route Geometry
    if (routeGeometry && routeGeometry.coordinates) {
      const latLons = routeGeometry.coordinates.map(c => [c[1], c[0]]);
      const lineOpacity = activeDay === 'all' ? 0.85 : 0.45;
      const polyline = L.polyline(latLons, { color: '#14b8a6', weight: 4, opacity: lineOpacity, dashArray: '2, 6', lineJoin: 'round' }).addTo(map);
      routeLineRef.current = polyline;
      if (latLons.length > 0 && activeDay === 'all') {
        setTimeout(() => {
          map.invalidateSize();
          map.fitBounds(polyline.getBounds(), { padding: [50, 50] });
        }, 100);
        return;
      }
    }

    if (bounds.length > 0) {
      setTimeout(() => {
        map.invalidateSize();
        map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
      }, 100);
    }
  }, [startCoords, stops, routeGeometry, activeNavStopIndex, activeDay, timeBudgetHours]);

  // Live GPS tracking
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (liveCoords) {
      const point = [liveCoords.lat, liveCoords.lon];
      if (liveMarkerRef.current) {
        liveMarkerRef.current.setLatLng(point);
      } else {
        const gpsIcon = L.divIcon({ className: 'gps-marker', html: '<div class="gps-dot"></div><div class="gps-ring"></div>', iconSize: [32, 32], iconAnchor: [16, 16] });
        liveMarkerRef.current = L.marker(point, { icon: gpsIcon }).bindPopup('<b>Live GPS Location</b>').addTo(map);
      }
      map.panTo(point, { animate: true });
    } else {
      if (liveMarkerRef.current) { map.removeLayer(liveMarkerRef.current); liveMarkerRef.current = null; }
    }
  }, [liveCoords]);

  // Nav HUD data
  const navStop = stops && activeNavStopIndex != null ? stops[activeNavStopIndex] : null;
  const origin = liveCoords || startCoords;
  const navDist = navStop && origin ? calcDistM(origin.lat, origin.lon, navStop.lat, navStop.lon) : null;
  const navBearing = navStop && origin ? calcBearing(origin.lat, origin.lon, navStop.lat, navStop.lon) : 0;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={mapContainerRef}
        className="map-container"
        style={{ width: '100%', height: '100%', cursor: addStopMode ? 'crosshair' : 'grab' }}
      />

      {/* Add Stop Hint */}
      {addStopMode && (
        <div className="add-stop-hint">
          📍 Click anywhere on the map to add a custom stop
        </div>
      )}

      {/* Turn-by-Turn Nav HUD */}
      {navStop && navDist !== null && (
        <div className="nav-hud">
          <div
            className="nav-hud-arrow"
            style={{ transform: `rotate(${navBearing}deg)` }}
          >
            ➤
          </div>
          <div className="nav-hud-info">
            <div className="nav-hud-stop">{navStop.name}</div>
            <div className="nav-hud-dist">{fmtDist(navDist)} away</div>
          </div>
          <div className="nav-hud-bearing">{navBearing}°</div>
        </div>
      )}
    </div>
  );
}
