/**
 * Service to call Open Source Routing Machine (OSRM) API
 */
import { calculateDistance } from './geo';

const OSRM_BASE = 'https://router.project-osrm.org/route/v1';

/**
 * Gets the route between a sequence of coordinates
 * @param {Array} coords - Array of {lat, lon} objects
 * @param {string} mode - 'walk', 'cycle', 'drive'
 * @returns {Promise<Object>} Route data containing duration (seconds), distance (meters), legs array, and geometry (GeoJSON)
 */
export async function getRoute(coords, mode) {
  if (coords.length < 2) {
    return { duration: 0, distance: 0, legs: [], geometry: null };
  }

  const profiles = {
    walk: 'walking',
    cycle: 'cycling',
    bike: 'driving',
    car: 'driving',
    drive: 'driving'
  };
  const profile = profiles[mode] || 'walking';

  // Format: lon,lat;lon,lat;lon,lat
  const coordString = coords.map(c => `${c.lon},${c.lat}`).join(';');
  const url = `${OSRM_BASE}/${profile}/${coordString}?overview=full&geometries=geojson`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`OSRM API error: ${response.statusText}`);
    }
    const data = await response.json();

    if (!data.routes || data.routes.length === 0) {
      throw new Error('No routes returned from OSRM');
    }

    const route = data.routes[0];

    // Bike uses 'driving' profile but motorcycles are slower in cities — apply correction
    const speedCorrection = (mode === 'bike') ? 1.35 : 1.0;

    return {
      duration: route.duration * speedCorrection,
      distance: route.distance,
      legs: (route.legs || []).map(leg => ({
        ...leg,
        duration: leg.duration * speedCorrection
      })),
      geometry: route.geometry
    };
  } catch (error) {
    console.error('OSRM Routing failed. Falling back to straight-line estimation.', error);
    return getFallbackRoute(coords, mode);
  }
}

/**
 * Estimates routes and transit times using Haversine calculation
 * when the OSRM server is offline or rate-limiting.
 */
function getFallbackRoute(coords, mode) {
  const speeds = {
    walk: 1.1,  // ~4 km/h
    cycle: 3.3, // ~12 km/h
    bike: 6.1,  // ~22 km/h
    car: 8.3,   // ~30 km/h
    drive: 8.3  // ~30 km/h
  };
  const speed = speeds[mode] || 1.1;
  
  let totalDistance = 0;
  const legs = [];

  for (let i = 0; i < coords.length - 1; i++) {
    const legDistance = calculateDistance(
      coords[i].lat,
      coords[i].lon,
      coords[i+1].lat,
      coords[i+1].lon
    );
    totalDistance += legDistance;
    legs.push({
      distance: legDistance,
      duration: legDistance / speed
    });
  }

  const totalDuration = totalDistance / speed;

  const geometry = {
    type: 'LineString',
    coordinates: coords.map(c => [c.lon, c.lat])
  };

  return {
    duration: totalDuration,
    distance: totalDistance,
    legs,
    geometry
  };
}

