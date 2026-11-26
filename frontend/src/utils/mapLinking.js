import { Linking, Platform } from 'react-native';
import Toast from 'react-native-toast-message';

/**
 * Extracts a direct http(s) or geo URL if pasted inside an address string.
 */
function extractMapUrl(text) {
  if (!text) return null;
  const match = text.match(/(https?:\/\/\S+|geo:\S+)/i);
  return match ? match[1] : null;
}

/**
 * Builds a clean search query from masjid address and name without duplicating text.
 */
export function buildMapQuery(address, masjidName) {
  const cleanAddress = (address || '').trim();
  const cleanName = (masjidName || '').trim();

  if (!cleanAddress) return cleanName;
  if (!cleanName) return cleanAddress;

  const lowerAddr = cleanAddress.toLowerCase();
  const lowerName = cleanName.toLowerCase();
  if (lowerAddr.includes(lowerName)) return cleanAddress;
  if (lowerName.includes(lowerAddr)) return cleanName;

  return `${cleanName}, ${cleanAddress}`;
}

/**
 * Opens the masjid location in Google Maps or the device's default maps app.
 * Falls back to masjidName when address is empty, supports pasted Maps URLs,
 * and falls back to Android geo: URIs if an HTTPS maps URL cannot be launched.
 */
export async function openMasjidLocation({ address, masjidName, onError } = {}) {
  const cleanAddress = (address || '').trim();
  const cleanName = (masjidName || '').trim();

  if (!cleanAddress && !cleanName) {
    const message = 'No address or masjid name available for location.';
    if (onError) onError('Location not found', message);
    else Toast.show({ type: 'error', text1: 'Location not found', text2: message });
    return;
  }

  const directUrl = extractMapUrl(cleanAddress);
  const query = buildMapQuery(cleanAddress, cleanName);
  const mapsUrl =
    directUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(mapsUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    await Linking.openURL(mapsUrl);
  } catch {
    if (Platform.OS === 'android' && query) {
      try {
        await Linking.openURL(`geo:0,0?q=${encodeURIComponent(query)}`);
        return;
      } catch {
        // Fall through to error notification below
      }
    }

    const errorMessage = 'Could not open maps application.';
    if (onError) onError('Error', errorMessage);
    else Toast.show({ type: 'error', text1: 'Error', text2: errorMessage });
  }
}
