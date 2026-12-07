import { getFileCacheItem, setOfflineDataItem } from './fileCacheService';

const MEMORY_AYAH_WORDS_CACHE = new Map();

function normalizeArabicWord(str) {
  return String(str || '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0615\u0640]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .trim();
}

async function fetchJsonSafe(url, timeoutMs = 10000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Fetches & permanently caches all word-by-word English + Urdu translations for a Quran Ayah.
 */
export async function fetchAyahWordTranslations(surahNumber, ayahNumber) {
  const s = parseInt(surahNumber, 10) || 1;
  const a = parseInt(ayahNumber, 10) || 1;
  const memKey = `${s}:${a}`;
  if (MEMORY_AYAH_WORDS_CACHE.has(memKey)) {
    return MEMORY_AYAH_WORDS_CACHE.get(memKey);
  }

  const cacheKey = `quran_wbw_ayah_${s}_${a}_v1`;
  try {
    const cached = await getFileCacheItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        MEMORY_AYAH_WORDS_CACHE.set(memKey, parsed);
        return parsed;
      }
    }
  } catch (_) {}

  const [enJson, urJson] = await Promise.all([
    fetchJsonSafe(
      `https://api.quran.com/api/v4/verses/by_key/${s}:${a}?words=true&word_fields=text_indopak,text_uthmani&language=en`
    ),
    fetchJsonSafe(
      `https://api.quran.com/api/v4/verses/by_key/${s}:${a}?words=true&language=ur`
    ),
  ]);

  const enRaw = Array.isArray(enJson?.verse?.words) ? enJson.verse.words : [];
  const urRaw = Array.isArray(urJson?.verse?.words) ? urJson.verse.words : [];
  if (enRaw.length === 0 && urRaw.length === 0) return [];

  const enFiltered = enRaw.filter((w) => w.char_type_name !== 'end');
  const urFiltered = urRaw.filter((w) => w.char_type_name !== 'end');
  const maxLen = Math.max(enFiltered.length, urFiltered.length);
  const words = [];

  for (let i = 0; i < maxLen; i += 1) {
    const ew = enFiltered[i] || {};
    const uw = urFiltered[i] || {};
    words.push({
      position: ew.position || uw.position || i + 1,
      arabic: ew.text_indopak || ew.text_uthmani || ew.text || uw.text || '',
      normalized: normalizeArabicWord(
        ew.text_indopak || ew.text_uthmani || ew.text || uw.text || ''
      ),
      english: String(ew.translation?.text || '').trim(),
      urdu: String(uw.translation?.text || '').trim(),
      transliteration: String(ew.transliteration?.text || uw.transliteration?.text || '').trim(),
    });
  }

  if (words.length > 0) {
    MEMORY_AYAH_WORDS_CACHE.set(memKey, words);
    setOfflineDataItem(cacheKey, JSON.stringify(words)).catch(() => {});
  }
  return words;
}

/**
 * Resolves exact English & Urdu translation for a tapped word in any Ayah.
 */
export async function lookupTappedWordMeaning({
  surahNumber,
  ayahNumber,
  wordIndex = 0,
  wordText = '',
}) {
  const words = await fetchAyahWordTranslations(surahNumber, ayahNumber);
  if (!words.length) {
    return {
      arabic: wordText,
      english: '',
      urdu: '',
      transliteration: '',
      offlineUnavailable: true,
    };
  }

  const targetNorm = normalizeArabicWord(wordText);
  const byIdx = words[wordIndex];

  if (byIdx && (!targetNorm || byIdx.normalized === targetNorm)) {
    return byIdx;
  }

  // Fallback fuzzy index proximity if spacing tokens shifted slightly between editions
  if (targetNorm) {
    let best = null;
    let bestDist = 999;
    words.forEach((w, idx) => {
      if (
        w.normalized === targetNorm ||
        (w.normalized && (w.normalized.includes(targetNorm) || targetNorm.includes(w.normalized)))
      ) {
        const dist = Math.abs(idx - wordIndex);
        if (dist < bestDist) {
          best = w;
          bestDist = dist;
        }
      }
    });
    if (best) return best;
  }

  return byIdx || words[0];
}
