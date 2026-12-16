/**
 * Qibla Direction calculations, offline city presets, and location helpers.
 * Pure JS — works on Android, iOS, Web, and OTA updates with zero extra native modules.
 */

export const KAABA_COORDS = {
  latitude: 21.422487,
  longitude: 39.826206,
};

export const QIBLA_LOCATION_STORAGE_KEY = 'qibla_saved_location_v1';
export const QIBLA_HEADING_STORAGE_KEY = 'qibla_manual_heading_v1';

export const DEFAULT_QIBLA_LOCATION = {
  name: 'Kurnool, Andhra Pradesh',
  latitude: 15.8281,
  longitude: 78.0373,
  source: 'default',
};

export const PRESET_CITIES = [
  { name: 'Kurnool, Andhra Pradesh', latitude: 15.8281, longitude: 78.0373 },
  { name: 'Nandyal, Andhra Pradesh', latitude: 15.4777, longitude: 78.4836 },
  { name: 'Adoni, Andhra Pradesh', latitude: 15.6279, longitude: 77.275 },
  { name: 'Yemmiganur, Andhra Pradesh', latitude: 15.7711, longitude: 77.4793 },
  { name: 'Kadapa, Andhra Pradesh', latitude: 14.4673, longitude: 78.8242 },
  { name: 'Anantapur, Andhra Pradesh', latitude: 14.6819, longitude: 77.6006 },
  { name: 'Hyderabad, Telangana', latitude: 17.385, longitude: 78.4867 },
  { name: 'Vijayawada, Andhra Pradesh', latitude: 16.5062, longitude: 80.648 },
  { name: 'Guntur, Andhra Pradesh', latitude: 16.3067, longitude: 80.4365 },
  { name: 'Tirupati, Andhra Pradesh', latitude: 13.6288, longitude: 79.4192 },
  { name: 'Visakhapatnam, Andhra Pradesh', latitude: 17.6868, longitude: 83.2185 },
  { name: 'Bengaluru, Karnataka', latitude: 12.9716, longitude: 77.5946 },
  { name: 'Chennai, Tamil Nadu', latitude: 13.0827, longitude: 80.2707 },
  { name: 'Mumbai, Maharashtra', latitude: 19.076, longitude: 72.8777 },
  { name: 'Pune, Maharashtra', latitude: 18.5204, longitude: 73.8567 },
  { name: 'Delhi, India', latitude: 28.6139, longitude: 77.209 },
  { name: 'Lucknow, Uttar Pradesh', latitude: 26.8467, longitude: 80.9462 },
  { name: 'Bhopal, Madhya Pradesh', latitude: 23.2599, longitude: 77.4126 },
  { name: 'Ahmedabad, Gujarat', latitude: 23.0225, longitude: 72.5714 },
  { name: 'Kolkata, West Bengal', latitude: 22.5726, longitude: 88.3639 },
  { name: 'Jaipur, Rajasthan', latitude: 26.9124, longitude: 75.7873 },
  { name: 'Patna, Bihar', latitude: 25.5941, longitude: 85.1376 },
  { name: 'Srinagar, Jammu & Kashmir', latitude: 34.0837, longitude: 74.7973 },
  { name: 'Makkah, Saudi Arabia', latitude: 21.4225, longitude: 39.8262 },
  { name: 'Madinah, Saudi Arabia', latitude: 24.4672, longitude: 39.6111 },
  { name: 'Riyadh, Saudi Arabia', latitude: 24.7136, longitude: 46.6753 },
  { name: 'Jeddah, Saudi Arabia', latitude: 21.4858, longitude: 39.1925 },
  { name: 'Dubai, UAE', latitude: 25.2048, longitude: 55.2708 },
  { name: 'Doha, Qatar', latitude: 25.2854, longitude: 51.531 },
  { name: 'London, UK', latitude: 51.5072, longitude: -0.1276 },
];

const CARDINALS = [
  { code: 'N', english: 'North', urdu: 'شمال' },
  { code: 'NNE', english: 'North-North-East', urdu: 'شمال-شمال-مشرق' },
  { code: 'NE', english: 'North-East', urdu: 'شمال-مشرق' },
  { code: 'ENE', english: 'East-North-East', urdu: 'مشرق-شمال-مشرق' },
  { code: 'E', english: 'East', urdu: 'مشرق' },
  { code: 'ESE', english: 'East-South-East', urdu: 'مشرق-جنوب-مشرق' },
  { code: 'SE', english: 'South-East', urdu: 'جنوب-مشرق' },
  { code: 'SSE', english: 'South-South-East', urdu: 'جنوب-جنوب-مشرق' },
  { code: 'S', english: 'South', urdu: 'جنوب' },
  { code: 'SSW', english: 'South-South-West', urdu: 'جنوب-جنوب-مغرب' },
  { code: 'SW', english: 'South-West', urdu: 'جنوب-مغرب' },
  { code: 'WSW', english: 'West-South-West', urdu: 'مغرب-جنوب-مغرب' },
  { code: 'W', english: 'West', urdu: 'مغرب' },
  { code: 'WNW', english: 'West-North-West', urdu: 'مغرب-شمال-مغرب' },
  { code: 'NW', english: 'North-West', urdu: 'شمال-مغرب' },
  { code: 'NNW', english: 'North-North-West', urdu: 'شمال-شمال-مغرب' },
];

const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function normalizeAngle(deg) {
  const value = Number(deg);
  if (!Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}

/**
 * Signed shortest turn angle from current heading to target bearing (-180..+180).
 * Positive = turn right (clockwise), Negative = turn left (counter-clockwise).
 */
export function getShortestAngleDelta(fromDeg, toDegTarget) {
  let diff = normalizeAngle(toDegTarget) - normalizeAngle(fromDeg);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Great-circle initial azimuth bearing (0..360° clockwise from True North) toward the Kaaba.
 */
export function calculateQiblaBearing(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 0;

  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_COORDS.latitude);
  const deltaLambda = toRad(KAABA_COORDS.longitude - lon);

  const y = Math.sin(deltaLambda);
  const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(deltaLambda);

  return normalizeAngle(toDeg(Math.atan2(y, x)));
}

/**
 * Haversine great-circle distance to the Holy Kaaba in kilometers.
 */
export function calculateDistanceToKaabaKm(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 0;

  const R = 6371; // Earth mean radius (km)
  const dLat = toRad(KAABA_COORDS.latitude - lat);
  const dLon = toRad(KAABA_COORDS.longitude - lon);
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_COORDS.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function getCardinalDirection(bearingDeg) {
  const normalized = normalizeAngle(bearingDeg);
  const idx = Math.round(normalized / 22.5) % 16;
  return CARDINALS[idx] || CARDINALS[0];
}

function isValidCoords(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Approximate city detection over HTTPS (no native GPS permission required).
 */
export async function fetchIpLocation() {
  const providers = [
    async () => {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json');
      if (!res.ok) throw new Error('GeoJS request failed');
      const data = await res.json();
      const latitude = parseFloat(data.latitude);
      const longitude = parseFloat(data.longitude);
      if (!isValidCoords(latitude, longitude)) throw new Error('Invalid coordinates');
      const label = [data.city, data.region, data.country].filter(Boolean).join(', ');
      return {
        name: label || 'Detected Location',
        latitude,
        longitude,
        source: 'ip',
      };
    },
    async () => {
      const res = await fetch('https://ipwho.is/');
      if (!res.ok) throw new Error('ipwho request failed');
      const data = await res.json();
      if (data?.success === false) throw new Error('ipwho lookup failed');
      const latitude = Number(data.latitude);
      const longitude = Number(data.longitude);
      if (!isValidCoords(latitude, longitude)) throw new Error('Invalid coordinates');
      const label = [data.city, data.region, data.country].filter(Boolean).join(', ');
      return {
        name: label || 'Detected Location',
        latitude,
        longitude,
        source: 'ip',
      };
    },
  ];

  for (const provider of providers) {
    try {
      return await provider();
    } catch (_) {
      // Try next fallback provider
    }
  }
  throw new Error('Could not auto-detect location. Please choose a city manually.');
}

/**
 * Free OpenStreetMap Nominatim city search (HTTPS, no API key required).
 */
export async function searchCitiesByName(query) {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) return [];

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&addressdetails=0&q=${encodeURIComponent(
    trimmed
  )}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'JamaitApp/1.0 (Qibla Finder)',
    },
  });
  if (!res.ok) {
    throw new Error('City search failed. Please try again.');
  }
  const rows = await res.json();
  if (!Array.isArray(rows)) return [];

  return rows
    .map((item) => {
      const latitude = parseFloat(item?.lat);
      const longitude = parseFloat(item?.lon);
      if (!isValidCoords(latitude, longitude)) return null;
      const parts = String(item?.display_name || '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const shortName = parts.slice(0, 3).join(', ') || item.display_name;
      return {
        name: shortName,
        latitude,
        longitude,
        source: 'search',
      };
    })
    .filter(Boolean);
}

export function formatCoords(lat, lon) {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
}
