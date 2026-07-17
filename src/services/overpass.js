/**
 * Service to query OpenStreetMap POIs using Overpass API
 */
import { calculateDistance } from './geo';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter'
];

// Curated high-aesthetic Unsplash images for categories
const CATEGORY_IMAGES = {
  food: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=400&auto=format&fit=crop&q=60',       // Cozy cafe
  culture: 'https://images.unsplash.com/photo-1566121318599-563b71f92e47?w=400&auto=format&fit=crop&q=60',    // Historic stone archway
  nature: '/india_nature.png',     // Indian nature viewpoint asset
  accommodation: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400&auto=format&fit=crop&q=60', // Hotel lobby/room
  nightlife: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=400&auto=format&fit=crop&q=60', // Pub/bar scene
  other: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=400&auto=format&fit=crop&q=60'       // Shop storefront
};

/**
 * Calculates search radius in meters based on transport mode and free time.
 *
 * Base (walk) formula: radius_km = (3 × hours) − 1
 *   → 1 hr  = 2 km
 *   → 2 hr  = 5 km
 *   → 3 hr  = 8 km   ← anchor point
 *   → 4 hr  = 11 km
 *   → 5 hr  = 14 km
 *   → 6 hr  = 17 km
 *   → 8 hr  = 23 km
 *   → 12 hr = 35 km
 *
 * Faster modes multiply the base radius by their speed factor.
 */
export function calculateRadius(mode, timeHours) {
  // Base radius for walking: 3km per hour, anchored at 3hr = 8km
  const baseKm = Math.max(2, (3 * timeHours) - 1);

  // Mode multipliers — how much farther you can reach vs. walking
  const modeMultiplier = {
    walk:  1.0,
    cycle: 2.2,
    bike:  4.0,
    car:   6.5,
    drive: 6.5
  };

  const multiplier = modeMultiplier[mode] || 1.0;
  const radiusMeters = baseKm * multiplier * 1000;

  // Per-mode caps (in meters) to prevent absurd radii on long multi-day trips
  if (mode === 'walk')  return Math.min(12000,  Math.max(1000,  radiusMeters));
  if (mode === 'cycle') return Math.min(25000,  Math.max(2000,  radiusMeters));
  if (mode === 'bike')  return Math.min(60000,  Math.max(3000,  radiusMeters));
  return                       Math.min(100000, Math.max(5000,  radiusMeters));
}

/**
 * Fetch POIs within a radius around lat/lon
 */
export async function fetchNearbyPlaces(lat, lon, radius) {
  let attemptRadius = radius;
  
  for (let rAttempt = 0; rAttempt < 2; rAttempt++) {
    const query = `
      [out:json][timeout:10];
      (
        node["tourism"~"attraction|museum|viewpoint|gallery|theme_park"](around:${attemptRadius},${lat},${lon});
        way["tourism"~"attraction|museum|viewpoint|gallery|theme_park"](around:${attemptRadius},${lat},${lon});
        
        node["tourism"~"hotel|hostel|guest_house|motel"](around:${attemptRadius},${lat},${lon});
        way["tourism"~"hotel|hostel|guest_house|motel"](around:${attemptRadius},${lat},${lon});

        node["amenity"~"cafe|restaurant|pub|bar|ice_cream"](around:${attemptRadius},${lat},${lon});
        way["amenity"~"cafe|restaurant|pub|bar|ice_cream"](around:${attemptRadius},${lat},${lon});
        
        node["leisure"~"park|garden|nature_reserve"](around:${attemptRadius},${lat},${lon});
        way["leisure"~"park|garden|nature_reserve"](around:${attemptRadius},${lat},${lon});
        
        node["historic"~"monument|castle|ruins|archaeological_site"](around:${attemptRadius},${lat},${lon});
        way["historic"~"monument|castle|ruins|archaeological_site"](around:${attemptRadius},${lat},${lon});
      );
      out center;
    `;

    for (const url of OVERPASS_ENDPOINTS) {
      try {
        console.log(`Querying Overpass GET: radius=${attemptRadius}m, endpoint=${url}`);
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 11000);

        const response = await fetch(`${url}?data=${encodeURIComponent(query)}`, {
          method: 'GET',
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const parsed = parseOverpassElements(data.elements || [], lat, lon);
          if (parsed.length > 0) {
            return parsed;
          }
        }
        
        console.warn(`Overpass mirror ${url} failed with status: ${response.status}`);
      } catch (error) {
        console.warn(`Failed connection to mirror ${url}:`, error.message);
      }
    }
    
    attemptRadius = Math.round(attemptRadius / 2);
  }

  throw new Error("All public OpenStreetMap servers are currently overloaded.");
}

/**
 * Normalizes Overpass raw response into standard POI objects
 */
function parseOverpassElements(elements, centerLat, centerLon) {
  return elements
    .map(el => {
      const tags = el.tags || {};
      const name = tags.name || tags.official_name;
      if (!name) return null;

      const lat = el.lat || (el.center && el.center.lat);
      const lon = el.lon || (el.center && el.center.lon);
      if (!lat || !lon) return null;

      let category = 'other';
      let typeLabel = 'Attraction';
      
      if (tags.amenity === 'cafe' || tags.amenity === 'ice_cream') {
        category = 'food';
        typeLabel = 'Café';
      } else if (tags.amenity === 'restaurant') {
        category = 'food';
        typeLabel = 'Restaurant';
      } else if (tags.amenity === 'pub' || tags.amenity === 'bar') {
        category = 'nightlife';
        typeLabel = tags.amenity === 'pub' ? 'Local Pub' : 'Sports Bar / Lounge';
      } else if (tags.tourism === 'museum' || tags.tourism === 'gallery') {
        category = 'culture';
        typeLabel = 'Museum / Gallery';
      } else if (tags.tourism === 'attraction' || tags.historic) {
        category = 'culture';
        typeLabel = tags.historic ? 'Historical Site' : 'Sightseeing';
      } else if (tags.leisure === 'park' || tags.leisure === 'garden' || tags.leisure === 'nature_reserve' || tags.tourism === 'viewpoint') {
        category = 'nature';
        typeLabel = tags.leisure === 'park' ? 'Park' : tags.tourism === 'viewpoint' ? 'Scenic Viewpoint' : 'Nature';
      } else if (tags.tourism === 'hotel' || tags.tourism === 'hostel' || tags.tourism === 'guest_house' || tags.tourism === 'motel') {
        category = 'accommodation';
        typeLabel = tags.tourism === 'hostel' ? 'Hostel' : 'Hotel / Stay';
      }

      let feeEstimate = 0;
      if (category === 'culture') {
        feeEstimate = tags.fee === 'no' ? 0 : 150;
        if (tags.tourism === 'museum') feeEstimate = 100;
      } else if (category === 'food' || category === 'nightlife') {
        feeEstimate = 200;
      } else if (category === 'accommodation') {
        feeEstimate = 800;
      }
      
      let durationEstimate = 30;
      if (tags.tourism === 'museum' || tags.tourism === 'gallery') durationEstimate = 90;
      else if (category === 'food' || category === 'nightlife') durationEstimate = 45;
      else if (tags.leisure === 'park') durationEstimate = 40;
      else if (category === 'accommodation') durationEstimate = 60;

      const distance = calculateDistance(centerLat, centerLon, lat, lon);
      const imageUrl = CATEGORY_IMAGES[category] || CATEGORY_IMAGES.other;
      const website = tags.website || tags['contact:website'] || null;

      return {
        id: `${el.type}/${el.id}`,
        name,
        lat,
        lon,
        category,
        typeLabel,
        description: tags.description || `A local ${typeLabel.toLowerCase()} worth exploring.`,
        fee: feeEstimate,
        duration: durationEstimate,
        distance,
        openingHours: tags.opening_hours || 'Open',
        imageUrl,
        website
      };
    })
    .filter(Boolean);
}

