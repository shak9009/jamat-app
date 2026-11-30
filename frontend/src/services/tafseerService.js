import AsyncStorage from '@react-native-async-storage/async-storage';
import { transliterateUrduToRoman } from '../utils/romanTransliterator';

export const TAFSEER_EDITIONS = [
  {
    id: 'en-tafisr-ibn-kathir',
    label: 'English',
    title: 'Tafsir Ibn Kathir (English)',
    ttsLang: 'en',
    isRTL: false,
  },
  {
    id: 'roman-tafsir-ibn-e-kaseer',
    label: 'Roman English',
    title: 'Tafseer Ibn Kaseer (Roman English)',
    sourceSlug: 'ur-tafseer-ibn-e-kaseer',
    ttsLang: 'ur',
    isRTL: false,
  },
  {
    id: 'ur-tafseer-ibn-e-kaseer',
    label: 'اردو',
    title: 'تفسیر ابن کثیر (Urdu)',
    ttsLang: 'ur',
    isRTL: true,
  },
  {
    id: 'ar-tafsir-ibn-kathir',
    label: 'العربية',
    title: 'تفسير ابن كثير (Arabic)',
    ttsLang: 'ar',
    isRTL: true,
  },
];

export const DEFAULT_TAFSEER_ID = 'en-tafisr-ibn-kathir';
export const TAFSEER_EDITION_STORAGE_KEY = 'quran_tafseer_edition_v1';

const TTS_REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  Referer: 'https://translate.google.com/',
};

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
 * Supports Roman English by transliterating the authentic Urdu Ibn Kathir edition.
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

  if (slug === 'roman-tafsir-ibn-e-kaseer') {
    const urduText = await fetchAyahTafseer(s, a, 'ur-tafseer-ibn-e-kaseer');
    if (!urduText) return '';
    const romanText = transliterateUrduToRoman(urduText);
    if (romanText) {
      try {
        await AsyncStorage.setItem(cacheKey, romanText);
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

/**
 * Splits long Tafseer commentary into short <=170-character spoken segments
 * along natural sentence/clause boundaries for seamless MP3 TTS playback.
 */
export function splitTafseerIntoAudioChunks(rawText, maxLen = 170) {
  if (!rawText || typeof rawText !== 'string') return [];

  const normalized = rawText
    .replace(/\uFDFA/g, ' ')
    .replace(/[\u0611\u0612\u0613]/g, ' ')
    .replace(/[•٭\*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[\.\!\?۔؟\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks = [];
  let current = '';

  const pushPiece = (piece) => {
    if (!piece) return;
    if (current && current.length + 1 + piece.length <= maxLen) {
      current = `${current} ${piece}`;
      return;
    }
    if (current) {
      chunks.push(current);
      current = '';
    }
    if (piece.length <= maxLen) {
      current = piece;
      return;
    }

    // Split overly long sentences by clauses or words
    const subParts = piece.split(/(?<=[,;؛،:])\s+/);
    for (const sub of subParts) {
      if (sub.length <= maxLen) {
        if (current && current.length + 1 + sub.length <= maxLen) {
          current = `${current} ${sub}`;
        } else {
          if (current) chunks.push(current);
          current = sub;
        }
      } else {
        const words = sub.split(/\s+/);
        for (const w of words) {
          if (!w) continue;
          if (current && current.length + 1 + w.length <= maxLen) {
            current = `${current} ${w}`;
          } else {
            if (current) chunks.push(current);
            current = w.slice(0, maxLen);
          }
        }
      }
    }
  };

  for (const s of sentences) {
    pushPiece(s);
  }
  if (current) chunks.push(current);

  return chunks;
}

/**
 * Builds an expo-audio compatible MP3 source object (with mobile User-Agent headers)
 * for a single Tafseer spoken chunk.
 */
export function getTafseerChunkAudioSource(chunkText, ttsLang = 'en') {
  if (!chunkText) return null;
  const safeLang = encodeURIComponent(ttsLang || 'en');
  const safeQuery = encodeURIComponent(chunkText);
  return {
    uri: `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${safeLang}&q=${safeQuery}`,
    headers: TTS_REQUEST_HEADERS,
  };
}

/**
 * Resolves the spoken text, TTS language, and playable MP3 chunk list for an Ayah's Tafseer.
 * When Roman English is active, speaks using the underlying Urdu text & 'ur' voice for natural pronunciation.
 */
export async function prepareTafseerAudioSession(
  surahNumber,
  ayahNumber,
  editionSlug = DEFAULT_TAFSEER_ID,
  displayedText = ''
) {
  const edition =
    TAFSEER_EDITIONS.find((e) => e.id === editionSlug) || TAFSEER_EDITIONS[0];

  let speechText = displayedText;
  if (edition.sourceSlug) {
    const sourceText = await fetchAyahTafseer(surahNumber, ayahNumber, edition.sourceSlug);
    if (sourceText) speechText = sourceText;
  }

  const chunks = splitTafseerIntoAudioChunks(speechText);
  return {
    ttsLang: edition.ttsLang || 'en',
    chunks,
    sources: chunks.map((c) => getTafseerChunkAudioSource(c, edition.ttsLang || 'en')),
  };
}
