import AsyncStorage from '@react-native-async-storage/async-storage';

export const HIFZ_MISTAKES_STORAGE_KEY = 'quran_hifz_mistakes_v1';

const EMPTY_MISTAKES = { words: {}, ayahs: {} };

export function makeWordMistakeKey(surahNumber, ayahNumber, wordIndex) {
  return `${surahNumber}:${ayahNumber}:${wordIndex}`;
}

export function makeAyahMistakeKey(surahNumber, ayahNumber) {
  return `${surahNumber}:${ayahNumber}`;
}

export async function loadHifzMistakes() {
  try {
    const raw = await AsyncStorage.getItem(HIFZ_MISTAKES_STORAGE_KEY);
    if (!raw) return { words: {}, ayahs: {} };
    const parsed = JSON.parse(raw);
    return {
      words: parsed?.words && typeof parsed.words === 'object' ? parsed.words : {},
      ayahs: parsed?.ayahs && typeof parsed.ayahs === 'object' ? parsed.ayahs : {},
    };
  } catch (_) {
    return { words: {}, ayahs: {} };
  }
}

async function persistHifzMistakes(nextState) {
  try {
    await AsyncStorage.setItem(HIFZ_MISTAKES_STORAGE_KEY, JSON.stringify(nextState));
  } catch (_) {}
}

export async function toggleWordMistake(
  currentState = EMPTY_MISTAKES,
  { surahNumber, ayahNumber, wordIndex, wordText = '', pageNumber = null }
) {
  const s = Number(surahNumber);
  const a = Number(ayahNumber);
  const w = Number(wordIndex);
  if (!s || !a || isNaN(w)) return currentState;

  const key = makeWordMistakeKey(s, a, w);
  const nextWords = { ...(currentState?.words || {}) };

  if (nextWords[key]) {
    delete nextWords[key];
  } else {
    nextWords[key] = {
      surahNumber: s,
      ayahNumber: a,
      wordIndex: w,
      wordText,
      pageNumber,
      markedAt: new Date().toISOString(),
    };
  }

  const nextState = {
    words: nextWords,
    ayahs: { ...(currentState?.ayahs || {}) },
  };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function toggleAyahMistake(
  currentState = EMPTY_MISTAKES,
  { surahNumber, ayahNumber, pageNumber = null }
) {
  const s = Number(surahNumber);
  const a = Number(ayahNumber);
  if (!s || !a) return currentState;

  const key = makeAyahMistakeKey(s, a);
  const nextAyahs = { ...(currentState?.ayahs || {}) };

  if (nextAyahs[key]) {
    delete nextAyahs[key];
  } else {
    nextAyahs[key] = {
      surahNumber: s,
      ayahNumber: a,
      pageNumber,
      markedAt: new Date().toISOString(),
    };
  }

  const nextState = {
    words: { ...(currentState?.words || {}) },
    ayahs: nextAyahs,
  };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function clearSurahMistakes(currentState = EMPTY_MISTAKES, surahNumber) {
  const s = Number(surahNumber);
  const nextWords = {};
  const nextAyahs = {};

  Object.entries(currentState?.words || {}).forEach(([k, v]) => {
    if (Number(v?.surahNumber) !== s) nextWords[k] = v;
  });
  Object.entries(currentState?.ayahs || {}).forEach(([k, v]) => {
    if (Number(v?.surahNumber) !== s) nextAyahs[k] = v;
  });

  const nextState = { words: nextWords, ayahs: nextAyahs };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function clearAllHifzMistakes() {
  const nextState = { words: {}, ayahs: {} };
  await persistHifzMistakes(nextState);
  return nextState;
}

export function getSurahMistakeCount(state, surahNumber) {
  const s = Number(surahNumber);
  let count = 0;
  Object.values(state?.words || {}).forEach((v) => {
    if (Number(v?.surahNumber) === s) count += 1;
  });
  Object.values(state?.ayahs || {}).forEach((v) => {
    if (Number(v?.surahNumber) === s) count += 1;
  });
  return count;
}

export function getTotalMistakeCount(state) {
  return (
    Object.keys(state?.words || {}).length +
    Object.keys(state?.ayahs || {}).length
  );
}
