import AsyncStorage from '@react-native-async-storage/async-storage';

export const TAFSEER_EDITIONS = [
  {
    id: 'en-tafisr-ibn-kathir',
    label: 'English',
    title: 'Tafsir Ibn Kathir (English)',
    isRTL: false,
  },
  {
    id: 'ur-tafseer-ibn-e-kaseer',
    label: 'اردو',
    title: 'تفسیر ابن کثیر (Urdu)',
    isRTL: true,
  },
  {
    id: 'ar-tafsir-ibn-kathir',
    label: 'العربية',
    title: 'تفسير ابن كثير (Arabic)',
    isRTL: true,
  },
];

export const DEFAULT_TAFSEER_ID = 'en-tafisr-ibn-kathir';
export const TAFSEER_EDITION_STORAGE_KEY = 'quran_tafseer_edition_v1';

/**
 * Strips basic HTML tags from Tafsir API responses into clean readable paragraphs.
 */
function formatTafseerText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Fetches Tafseer Ibn Kathir for a given Surah:Ayah with local AsyncStorage caching.
 */
export async function fetchAyahTafseer(
  surahNumber,
  ayahNumber,
  editionSlug = DEFAULT_TAFSEER_ID
) {
  const s = parseInt(surahNumber, 10) || 1;
  const a = parseInt(ayahNumber, 10) || 1;
  const slug = editionSlug || DEFAULT_TAFSEER_ID;
  const cacheKey = `quran_tafseer_${slug}_${s}_${a}_v1`;

  try {
    const cached = await AsyncStorage.getItem(cacheKey);
    if (cached) {
      return cached;
    }
  } catch (_) {}

  try {
    const url = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@latest/tafsir/${slug}/${s}/${a}.json`;
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      const cleaned = formatTafseerText(json?.text || '');
      if (cleaned) {
        try {
          await AsyncStorage.setItem(cacheKey, cleaned);
        } catch (_) {}
        return cleaned;
      }
    }
  } catch (_) {}

  // Fallback for English Ibn Kathir via Quran.com v4 Tafsir API (ID 169)
  if (slug === 'en-tafisr-ibn-kathir') {
    try {
      const fallbackRes = await fetch(
        `https://api.quran.com/api/v4/tafsirs/169/by_ayah/${s}:${a}`
      );
      if (fallbackRes.ok) {
        const fbJson = await fallbackRes.json();
        const cleaned = formatTafseerText(fbJson?.tafsir?.text || '');
        if (cleaned) {
          try {
            await AsyncStorage.setItem(cacheKey, cleaned);
          } catch (_) {}
          return cleaned;
        }
      }
    } catch (_) {}
  }

  return '';
}
