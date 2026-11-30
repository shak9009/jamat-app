/**
 * Sanitizes Quranic Arabic text for accurate rendering across mobile fonts.
 *
 * - Removes U+06ED (small low meem) and U+06E2 (small high meem isolated), which
 *   King-Fahd/Tanzil Uthmani and IndoPak datasets emit as tanween/iqlab codes
 *   and which render as stray letter "م" glyphs in standard Arabic/system fonts.
 * - Removes zero-width and directional control characters (U+200B, U+2002, U+200F, U+FEFF)
 *   that detach combining waqf signs from base Arabic letters.
 * - Optionally normalizes Indo-Pak sukun (U+06E1 -> U+0652) and strips PUA glyphs
 *   when using fonts that do not include Nastaleeq PUA/sukun codepoints.
 */
export function sanitizeQuranText(text, options = {}) {
  if (!text || typeof text !== 'string') return '';
  const { normalizeSukun = false, stripPua = false } = options;

  let out = text
    .replace(/[\u06E2\u06ED]/g, '')
    .replace(/[\u200B\u2002\u200F\uFEFF]/g, '');

  if (normalizeSukun) {
    out = out.replace(/\u06E1/g, '\u0652');
  }
  if (stripPua) {
    out = out.replace(/[\uE000-\uF8FF]/g, '');
  }

  return out.replace(/ {2,}/g, ' ').trim();
}
