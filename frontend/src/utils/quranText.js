/**
 * Sanitizes Quranic Arabic text for accurate rendering across mobile fonts.
 *
 * - Removes U+06ED (small low meem) and U+06E2 (small high meem isolated), which
 *   King-Fahd/Tanzil datasets emit as iqlab markers and render as stray "م" in many fonts.
 * - Unconditionally strips QPC/vendor PUA codepoints (U+E000..U+F8FF) that cause stray symbols.
 * - Removes zero-width/directional control characters and re-attaches floating waqf signs
 *   (e.g. U+0615, U+06D6..U+06DC) so they never appear as standalone symbols mid-line.
 * - Normalizes missing codepoints cleanly depending on active font.
 */
export function sanitizeQuranText(text, options = {}) {
  if (!text || typeof text !== 'string') return '';
  const { normalizeSukun = false, normalizeNastaleeq = true } = options;

  let out = text
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/[\u06E2\u06ED]/g, '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/[\u2002\u2003\u2009\u00A0]/g, ' ')
    .replace(/\s+([\u0615\u06D6-\u06DC])/g, '$1');

  if (normalizeNastaleeq) {
    out = out
      .replace(/\u08F0/g, '\u064B')
      .replace(/\u08F1/g, '\u064C')
      .replace(/\u08F2/g, '\u064D')
      .replace(/\u065C/g, '');
  }

  if (normalizeSukun) {
    out = out
      .replace(/\u06E1/g, '\u0652')
      .replace(/\u06AA/g, '\u0643');
  }

  return out.replace(/ {2,}/g, ' ').trim();
}

/**
 * Canonical 15 Sajdah Tilawah (Prostration) Ayahs in the Holy Quran ("surah:ayah").
 */
export const SAJDAH_AYAH_KEYS = new Set([
  '7:206',
  '13:15',
  '16:50',
  '17:109',
  '19:58',
  '22:18',
  '22:77',
  '25:60',
  '27:26',
  '32:15',
  '38:24',
  '41:38',
  '53:62',
  '84:21',
  '96:19',
]);

export function isSajdahAyah(surahNumber, ayahNumber) {
  const s = Number(surahNumber);
  const a = Number(ayahNumber);
  if (!s || !a) return false;
  return SAJDAH_AYAH_KEYS.has(`${s}:${a}`);
}
