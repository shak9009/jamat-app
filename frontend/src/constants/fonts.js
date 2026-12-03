/**
 * Quran and Arabic typography constants.
 * Registered in App.js via expo-font useFonts hook.
 */

export const QURAN_FONTS = [
  {
    id: 'IndoPak-Nastaleeq',
    name: 'Indo-Pak Nastaleeq (WBW)',
    fontFamily: 'IndoPak-Nastaleeq',
  },
  {
    id: 'IndoPak-DigitalKhatt',
    name: 'Indo-Pak Digital Khatt',
    fontFamily: 'IndoPak-DigitalKhatt',
  },
  {
    id: 'Amiri-Regular',
    name: 'Uthmani (Amiri Classic)',
    fontFamily: 'Amiri-Regular',
  },
];

export const DEFAULT_QURAN_FONT = 'IndoPak-Nastaleeq';
export const URDU_FONT_FAMILY = 'JameelNooriNastaleeq';

export const QURAN_SCRIPT_TYPES = [
  { id: 'indopak', name: 'Indo-Pak Script', defaultFont: 'IndoPak-Nastaleeq' },
  { id: 'uthmani', name: 'Uthmani Script', defaultFont: 'Amiri-Regular' },
];

export const DEFAULT_QURAN_SCRIPT = 'indopak';
export const QURAN_SCRIPT_STORAGE_KEY = 'quran_script_type_v1';
export const ROMAN_ENGLISH_STORAGE_KEY = 'quran_roman_english_enabled_v1';

/**
 * Calligraphic Surah Name GSUB ligature fonts.
 * - ArabQuranIslamic140-K7n4W.ttf: expects ASCII digits "1".."114" (DFLT/liga).
 * - ArabQuranIslamic140-vnmnZ.ttf: expects Arabic-Indic digits "١".."١١٤" (arab/liga).
 */
export const SURAH_CALLIGRAPHY_FONTS = [
  {
    id: 'ArabQuranIslamic140-K7n4W',
    name: 'Style 1 (K7n4W)',
    fontFamily: 'ArabQuranIslamic140-K7n4W',
    useArabicDigits: false,
  },
  {
    id: 'ArabQuranIslamic140-vnmnZ',
    name: 'Style 2 (vnmnZ)',
    fontFamily: 'ArabQuranIslamic140-vnmnZ',
    useArabicDigits: true,
  },
];

export const DEFAULT_SURAH_CALLIGRAPHY_FONT = 'ArabQuranIslamic140-K7n4W';
export const SURAH_CALLIGRAPHY_STORAGE_KEY = 'quran_surah_calligraphy_font';

export function toArabicDigits(num) {
  if (num === null || num === undefined) return '';
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num).replace(/\d/g, (d) => digits[d]);
}

/**
 * Returns the exact fontFamily and ligature trigger string ("1".."114" or "١".."١١٤")
 * required by ArabQuranIslamic140-K7n4W / ArabQuranIslamic140-vnmnZ to render the Surah name glyph.
 */
export function getSurahCalligraphyProps(surahNumber, fontId = DEFAULT_SURAH_CALLIGRAPHY_FONT) {
  const num = parseInt(surahNumber, 10);
  const validNum = !isNaN(num) && num >= 1 && num <= 114 ? num : 1;
  const selected =
    SURAH_CALLIGRAPHY_FONTS.find((f) => f.id === fontId) || SURAH_CALLIGRAPHY_FONTS[0];

  return {
    fontFamily: selected.fontFamily,
    text: selected.useArabicDigits ? toArabicDigits(validNum) : String(validNum),
  };
}
