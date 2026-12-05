import { getFileCacheItem, setFileCacheItem } from './fileCacheService';
import { transliterateUrduToRoman } from '../utils/romanTransliterator';

export const TAFSEER_EDITIONS = [
  {
    id: 'ur-tafsir-as-saadi-urdu',
    label: 'Taiseer-ur-Rahman (اردو)',
    title: 'Tafseer Taiseer-ur-Rahman (Urdu)',
    headerTitle: 'Tafseer Taiseer-ur-Rahman',
    isRTL: true,
    isUrdu: true,
  },
  {
    id: 'roman-tafsir-taiseer-ur-rahman',
    label: 'Taiseer-ur-Rahman (Roman)',
    title: 'Tafseer Taiseer-ur-Rahman (Roman English)',
    headerTitle: 'Tafseer Taiseer-ur-Rahman',
    sourceSlug: 'ur-tafsir-as-saadi-urdu',
    isRTL: false,
  },
  {
    id: 'en-tafisr-ibn-kathir',
    label: 'Ibn Kathir (EN)',
    title: 'Tafsir Ibn Kathir (English)',
    headerTitle: 'Tafseer Ibn Kathir',
    quranComId: 169,
    isRTL: false,
  },
  {
    id: 'roman-tafsir-ibn-e-kaseer',
    label: 'Ibn Kathir (Roman)',
    title: 'Tafseer Ibn Kaseer (Roman English)',
    headerTitle: 'Tafseer Ibn Kathir',
    sourceSlug: 'ur-tafseer-ibn-e-kaseer',
    isRTL: false,
  },
  {
    id: 'ur-tafseer-ibn-e-kaseer',
    label: 'Ibn Kathir (اردو)',
    title: 'تفسیر ابن کثیر (Urdu)',
    headerTitle: 'Tafseer Ibn Kathir',
    isRTL: true,
    isUrdu: true,
  },
  {
    id: 'ar-tafsir-ibn-kathir',
    label: 'Ibn Kathir (العربية)',
    title: 'تفسير ابن كثير (Arabic)',
    headerTitle: 'Tafseer Ibn Kathir',
    quranComId: 14,
    isRTL: true,
    isArabic: true,
  },
];

export const DEFAULT_TAFSEER_ID = 'en-tafisr-ibn-kathir';
export const TAFSEER_EDITION_STORAGE_KEY = 'quran_tafseer_edition_v1';

/**
 * Strips basic HTML tags from Tafsir API responses into clean readable paragraphs.
 */
export function formatTafseerText(raw) {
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
 * Fetches Ayah Tafseer (Ibn Kathir or Taiseer-ur-Rahman) with offline & file caching.
 * Any edition with a `sourceSlug` is dynamically transliterated from Urdu to Roman English.
 */
export async function fetchAyahTafseer(
  surahNumber,
  ayahNumber,
  editionSlug = DEFAULT_TAFSEER_ID
) {
  const s = parseInt(surahNumber, 10) || 1;
  const a = parseInt(ayahNumber, 10) || 1;
  const slug = editionSlug || DEFAULT_TAFSEER_ID;
  const edition = TAFSEER_EDITIONS.find((e) => e.id === slug);
  const cacheKey = `quran_tafseer_${slug}_${s}_${a}_v1`;

  try {
    const cached = await getFileCacheItem(cacheKey);
    if (cached) {
      return cached;
    }
  } catch (_) {}

  // Check full-Surah offline pack (stored per-Surah for fast 114-file offline access)
  const targetLookupSlug = edition?.sourceSlug || slug;
  try {
    const surahPackRaw = await getFileCacheItem(`quran_tafseer_surah_${targetLookupSlug}_${s}_v1`);
    if (surahPackRaw) {
      const surahMap = JSON.parse(surahPackRaw);
      const entryText = surahMap?.[String(a)] || '';
      if (entryText) {
        if (edition?.sourceSlug) {
          const romanText = transliterateUrduToRoman(entryText);
          if (romanText) {
            setFileCacheItem(cacheKey, romanText).catch(() => {});
            return romanText;
          }
        }
        return entryText;
      }
    }
  } catch (_) {}

  if (edition?.sourceSlug) {
    const urduText = await fetchAyahTafseer(s, a, edition.sourceSlug);
    if (!urduText) return '';
    const romanText = transliterateUrduToRoman(urduText);
    if (romanText) {
      try {
        await setFileCacheItem(cacheKey, romanText);
      } catch (_) {}
    }
    return romanText;
  }

  try {
    const url = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@latest/tafsir/${slug}/${s}/${a}.json`;
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      const cleaned = formatTafseerText(json?.text || '');
      if (cleaned) {
        try {
          await setFileCacheItem(cacheKey, cleaned);
        } catch (_) {}
        return cleaned;
      }
    }
  } catch (_) {}

  // Fallback via Quran.com v4 Tafsir API when available for the edition
  if (edition?.quranComId) {
    try {
      const fallbackRes = await fetch(
        `https://api.quran.com/api/v4/tafsirs/${edition.quranComId}/by_ayah/${s}:${a}`
      );
      if (fallbackRes.ok) {
        const fbJson = await fallbackRes.json();
        const cleaned = formatTafseerText(fbJson?.tafsir?.text || '');
        if (cleaned) {
          try {
            await setFileCacheItem(cacheKey, cleaned);
          } catch (_) {}
          return cleaned;
        }
      }
    } catch (_) {}
  }

  return '';
}
