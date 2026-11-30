import AsyncStorage from '@react-native-async-storage/async-storage';

export const HIFZ_MISTAKES_STORAGE_KEY = 'quran_hifz_mistakes_v1';

const EMPTY_MISTAKES = { words: {}, ayahs: {}, manualCount: 0 };

export function makeWordMistakeKey(surahNumber, ayahNumber, wordIndex) {
  return `${surahNumber}:${ayahNumber}:${wordIndex}`;
}

export function makeAyahMistakeKey(surahNumber, ayahNumber) {
  return `${surahNumber}:${ayahNumber}`;
}

function normalizeState(parsed) {
  return {
    words: parsed?.words && typeof parsed.words === 'object' ? parsed.words : {},
    ayahs: parsed?.ayahs && typeof parsed.ayahs === 'object' ? parsed.ayahs : {},
    manualCount: Math.max(0, parseInt(parsed?.manualCount, 10) || 0),
  };
}

export async function loadHifzMistakes() {
  try {
    const raw = await AsyncStorage.getItem(HIFZ_MISTAKES_STORAGE_KEY);
    if (!raw) return { ...EMPTY_MISTAKES, words: {}, ayahs: {} };
    return normalizeState(JSON.parse(raw));
  } catch (_) {
    return { ...EMPTY_MISTAKES, words: {}, ayahs: {} };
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

  const base = normalizeState(currentState);
  const key = makeWordMistakeKey(s, a, w);
  const nextWords = { ...base.words };

  if (nextWords[key]) {
    delete nextWords[key];
  } else {
    nextWords[key] = {
      surahNumber: s,
      ayahNumber: a,
      wordIndex: w,
      wordText,
      pageNumber,
      count: 1,
      markedAt: new Date().toISOString(),
    };
  }

  const nextState = { ...base, words: nextWords };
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

  const base = normalizeState(currentState);
  const key = makeAyahMistakeKey(s, a);
  const nextAyahs = { ...base.ayahs };

  if (nextAyahs[key]) {
    delete nextAyahs[key];
  } else {
    nextAyahs[key] = {
      surahNumber: s,
      ayahNumber: a,
      pageNumber,
      count: 1,
      markedAt: new Date().toISOString(),
    };
  }

  const nextState = { ...base, ayahs: nextAyahs };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function adjustMistakeCount(
  currentState = EMPTY_MISTAKES,
  type,
  key,
  delta
) {
  const base = normalizeState(currentState);
  const bucket = type === 'ayah' ? { ...base.ayahs } : { ...base.words };
  const entry = bucket[key];
  if (!entry) return base;

  const nextCount = (Number(entry.count) || 1) + delta;
  if (nextCount <= 0) {
    delete bucket[key];
  } else {
    bucket[key] = {
      ...entry,
      count: nextCount,
      markedAt: new Date().toISOString(),
    };
  }

  const nextState =
    type === 'ayah' ? { ...base, ayahs: bucket } : { ...base, words: bucket };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function adjustManualMistakeCount(
  currentState = EMPTY_MISTAKES,
  delta = 1
) {
  const base = normalizeState(currentState);
  const nextManual = Math.max(0, (base.manualCount || 0) + delta);
  const nextState = { ...base, manualCount: nextManual };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function clearSurahMistakes(currentState = EMPTY_MISTAKES, surahNumber) {
  const s = Number(surahNumber);
  const base = normalizeState(currentState);
  const nextWords = {};
  const nextAyahs = {};

  Object.entries(base.words).forEach(([k, v]) => {
    if (Number(v?.surahNumber) !== s) nextWords[k] = v;
  });
  Object.entries(base.ayahs).forEach(([k, v]) => {
    if (Number(v?.surahNumber) !== s) nextAyahs[k] = v;
  });

  const nextState = { ...base, words: nextWords, ayahs: nextAyahs };
  await persistHifzMistakes(nextState);
  return nextState;
}

export async function clearAllHifzMistakes() {
  const nextState = { words: {}, ayahs: {}, manualCount: 0 };
  await persistHifzMistakes(nextState);
  return nextState;
}

export function getSurahMistakeCount(state, surahNumber) {
  const s = Number(surahNumber);
  let count = 0;
  Object.values(state?.words || {}).forEach((v) => {
    if (Number(v?.surahNumber) === s) count += Number(v?.count) || 1;
  });
  Object.values(state?.ayahs || {}).forEach((v) => {
    if (Number(v?.surahNumber) === s) count += Number(v?.count) || 1;
  });
  return count;
}

export function getPageMistakeCount(state, pageNumber) {
  const p = Number(pageNumber);
  if (!p) return 0;
  let count = 0;
  Object.values(state?.words || {}).forEach((v) => {
    if (Number(v?.pageNumber) === p) count += Number(v?.count) || 1;
  });
  Object.values(state?.ayahs || {}).forEach((v) => {
    if (Number(v?.pageNumber) === p) count += Number(v?.count) || 1;
  });
  return count;
}

export function getMistakeBreakdown(state) {
  let wordMistakes = 0;
  let ayahMistakes = 0;
  Object.values(state?.words || {}).forEach((v) => {
    wordMistakes += Number(v?.count) || 1;
  });
  Object.values(state?.ayahs || {}).forEach((v) => {
    ayahMistakes += Number(v?.count) || 1;
  });
  const manualCount = Math.max(0, parseInt(state?.manualCount, 10) || 0);
  return {
    wordMistakes,
    ayahMistakes,
    manualCount,
    total: wordMistakes + ayahMistakes + manualCount,
  };
}

export function getTotalMistakeCount(state) {
  return getMistakeBreakdown(state).total;
}

export function getAllMistakesList(state, filterSurahNumber = null) {
  const items = [];
  Object.entries(state?.words || {}).forEach(([key, v]) => {
    if (filterSurahNumber && Number(v?.surahNumber) !== Number(filterSurahNumber)) return;
    items.push({
      type: 'word',
      key,
      surahNumber: v.surahNumber,
      ayahNumber: v.ayahNumber,
      wordIndex: v.wordIndex,
      wordText: v.wordText || '',
      pageNumber: v.pageNumber || null,
      count: Number(v.count) || 1,
      markedAt: v.markedAt || '',
    });
  });
  Object.entries(state?.ayahs || {}).forEach(([key, v]) => {
    if (filterSurahNumber && Number(v?.surahNumber) !== Number(filterSurahNumber)) return;
    items.push({
      type: 'ayah',
      key,
      surahNumber: v.surahNumber,
      ayahNumber: v.ayahNumber,
      wordText: '',
      pageNumber: v.pageNumber || null,
      count: Number(v.count) || 1,
      markedAt: v.markedAt || '',
    });
  });
  items.sort((a, b) => {
    if (a.surahNumber !== b.surahNumber) return a.surahNumber - b.surahNumber;
    if (a.ayahNumber !== b.ayahNumber) return a.ayahNumber - b.ayahNumber;
    return (a.wordIndex ?? -1) - (b.wordIndex ?? -1);
  });
  return items;
}
