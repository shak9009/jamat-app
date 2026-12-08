import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFileCacheItem, setOfflineDataItem } from './fileCacheService';
import { quranAudioService } from './quranAudioService';

const MEMORY_AYAH_WORDS_CACHE = new Map();
export const WORD_AUTO_VOICE_STORAGE_KEY = 'quran_word_auto_voice_v1';

let activeVoiceSeqId = 0;
let activeVoiceUnsub = null;
const voiceStateListeners = new Set();
let currentVoiceState = { mode: null, playing: false, loading: false };

function setVoiceState(next) {
  currentVoiceState = next;
  voiceStateListeners.forEach((cb) => {
    try {
      cb(currentVoiceState);
    } catch (_) {}
  });
}

export function subscribeWordVoiceState(cb) {
  voiceStateListeners.add(cb);
  try {
    cb(currentVoiceState);
  } catch (_) {}
  return () => voiceStateListeners.delete(cb);
}

export function stopWordVoice() {
  activeVoiceSeqId += 1;
  if (typeof activeVoiceUnsub === 'function') {
    try {
      activeVoiceUnsub();
    } catch (_) {}
    activeVoiceUnsub = null;
  }
  setVoiceState({ mode: null, playing: false, loading: false });
}

export async function getWordAutoVoiceEnabled() {
  try {
    const val = await AsyncStorage.getItem(WORD_AUTO_VOICE_STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch (_) {
    return true;
  }
}

export async function setWordAutoVoiceEnabled(enabled) {
  try {
    await AsyncStorage.setItem(WORD_AUTO_VOICE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch (_) {}
  return Boolean(enabled);
}

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/\[([^\]]*)\]/g, ' $1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getTranslationTtsUrl(text, lang = 'en') {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return null;
  return `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
    cleaned.slice(0, 190)
  )}&tl=${encodeURIComponent(lang)}&client=tw-ob`;
}

export function getAyahEnglishAudioUrl(surahNumber, ayahNumber) {
  const s = String(parseInt(surahNumber, 10) || 1).padStart(3, '0');
  const a = String(parseInt(ayahNumber, 10) || 1).padStart(3, '0');
  return `https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/${s}${a}.mp3`;
}

export async function playWordVoice({ wordData, mode = 'auto' }) {
  if (!wordData) return;

  stopWordVoice();
  const seqId = activeVoiceSeqId;

  const wordUrl = wordData.audioUrl || getTranslationTtsUrl(wordData.arabic, 'ar');
  const englishUrl = getTranslationTtsUrl(wordData.english, 'en');
  const romanUrl = getTranslationTtsUrl(wordData.transliteration, 'en');
  const urduUrl = getTranslationTtsUrl(wordData.urdu, 'ur');

  const steps = [];
  if (mode === 'word') {
    if (wordUrl) steps.push({ url: wordUrl, label: 'word' });
  } else if (mode === 'english') {
    if (englishUrl) steps.push({ url: englishUrl, label: 'english' });
  } else if (mode === 'roman') {
    if (romanUrl) steps.push({ url: romanUrl, label: 'roman' });
    else if (englishUrl) steps.push({ url: englishUrl, label: 'english' });
  } else if (mode === 'urdu') {
    if (urduUrl) steps.push({ url: urduUrl, label: 'urdu' });
  } else {
    // 'auto': speak Arabic word pronunciation followed by English meaning (or Roman fallback)
    if (wordUrl) steps.push({ url: wordUrl, label: 'word' });
    if (englishUrl) steps.push({ url: englishUrl, label: 'english' });
    else if (romanUrl) steps.push({ url: romanUrl, label: 'roman' });
  }

  if (steps.length === 0) return;

  let stepIndex = 0;

  const playStep = async (idx) => {
    if (activeVoiceSeqId !== seqId || idx >= steps.length) {
      if (activeVoiceSeqId === seqId) stopWordVoice();
      return;
    }
    const step = steps[idx];
    setVoiceState({ mode: step.label, playing: false, loading: true });
    await quranAudioService.play(step.url, {
      type: 'word_voice',
      wordSeqId: seqId,
      wordStep: idx,
      voiceMode: step.label,
      surahNumber: wordData.surahNumber,
      ayahNumber: wordData.ayahNumber,
    });
  };

  activeVoiceUnsub = quranAudioService.subscribeStatus((status) => {
    if (activeVoiceSeqId !== seqId) return;
    if (!status || status.metadata?.type !== 'word_voice' || status.metadata?.wordSeqId !== seqId) {
      return;
    }
    setVoiceState({
      mode: status.metadata?.voiceMode || steps[stepIndex]?.label || null,
      playing: Boolean(status.isPlaying),
      loading: Boolean(status.isBuffering),
    });
    if (status.isEnded) {
      stepIndex += 1;
      if (stepIndex < steps.length) {
        playStep(stepIndex);
      } else {
        stopWordVoice();
      }
    }
  });

  await playStep(0);
}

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

  const cacheKey = `quran_wbw_ayah_${s}_${a}_v2`;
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
    const rawAudioUrl = ew.audio_url || uw.audio_url || '';
    const fullAudioUrl = rawAudioUrl
      ? rawAudioUrl.startsWith('http')
        ? rawAudioUrl
        : `https://audio.qurancdn.com/${rawAudioUrl.replace(/^\/+/, '')}`
      : null;
    words.push({
      position: ew.position || uw.position || i + 1,
      arabic: ew.text_indopak || ew.text_uthmani || ew.text || uw.text || '',
      normalized: normalizeArabicWord(
        ew.text_indopak || ew.text_uthmani || ew.text || uw.text || ''
      ),
      english: String(ew.translation?.text || '').trim(),
      urdu: String(uw.translation?.text || '').trim(),
      transliteration: String(ew.transliteration?.text || uw.transliteration?.text || '').trim(),
      audioUrl: fullAudioUrl,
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
