/**
 * Offline Hijri / Islamic Calendar utility aligned with Ahle Hadees (Qur'an & Sahih Sunnah).
 * Uses Intl Umm al-Qura calendar when supported by the JS runtime, with a pure-JS
 * tabular Islamic (Kuwaiti) fallback, plus a user-configurable Moon Sighting offset (-2..+2 days).
 *
 * Strictly includes ONLY dates established by the Qur'an and Sahih Hadith —
 * no non-authentic or sectarian observances.
 */

export const MOON_OFFSET_STORAGE_KEY = 'islamic_calendar_moon_offset_v1';

export const HIJRI_MONTHS = [
  { number: 1, name: 'Muharram', urdu: 'محرم الحرام', arabic: 'المحرّم' },
  { number: 2, name: 'Safar', urdu: 'صفر المظفر', arabic: 'صفر' },
  { number: 3, name: "Rabi' al-Awwal", urdu: 'ربیع الاول', arabic: 'ربيع الأول' },
  { number: 4, name: "Rabi' al-Thani", urdu: 'ربیع الثانی', arabic: 'ربيع الثاني' },
  { number: 5, name: 'Jumada al-Ula', urdu: 'جمادی الاولیٰ', arabic: 'جمادى الأولى' },
  { number: 6, name: 'Jumada al-Akhirah', urdu: 'جمادی الاخریٰ', arabic: 'جمادى الآخرة' },
  { number: 7, name: 'Rajab', urdu: 'رجب المرجب', arabic: 'رجب' },
  { number: 8, name: "Sha'ban", urdu: 'شعبان المعظم', arabic: 'شعبان' },
  { number: 9, name: 'Ramadan', urdu: 'رمضان المبارک', arabic: 'رمضان' },
  { number: 10, name: 'Shawwal', urdu: 'شوال المکرم', arabic: 'شوّال' },
  { number: 11, name: "Dhul-Qa'dah", urdu: 'ذوالقعدۃ', arabic: 'ذو القعدة' },
  { number: 12, name: 'Dhul-Hijjah', urdu: 'ذوالحجۃ', arabic: 'ذو الحجة' },
];

export const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Strictly Qur'an & Sahih Sunnah established Islamic dates (Ahle Hadees methodology).
 */
export const AHLE_HADEES_MAJOR_EVENTS = [
  {
    id: 'ramadan-start',
    month: 9,
    day: 1,
    title: 'Ramadan Begins',
    urduTitle: 'رمضان المبارک کا آغاز',
    category: 'Obligatory Fasting',
    color: '#0e4d29',
    icon: 'moon',
    reference: 'Surah Al-Baqarah 2:185',
    note: 'Mandatory fasting begins with moon sighting (Ru\'yat-e-Hilal). Take Sehri and hasten Iftar at sunset.',
    urduNote: 'رویتِ ہلال کے ساتھ فرض روزوں کا آغاز۔ سحری کھائیں اور غروبِ آفتاب پر فوراً افطار کریں۔',
  },
  {
    id: 'last-10-ramadan',
    month: 9,
    day: 21,
    title: 'Last 10 Nights & Laylat-ul-Qadr',
    urduTitle: 'آخری عشرہ اور شبِ قدر کی طاق راتیں',
    category: 'Sunnah Worship',
    color: '#8f680d',
    icon: 'sparkles',
    reference: 'Sahih al-Bukhari 2017',
    note: 'Seek Laylat-ul-Qadr in the odd nights (21, 23, 25, 27, 29 Ramadan). I\'tikaf is Sunnah.',
    urduNote: 'شبِ قدر کو ۲۱، ۲۳، ۲۵، ۲۷ اور ۲۹ رمضان کی طاق راتوں میں تلاش کریں۔ اعتکاف سنت ہے۔',
  },
  {
    id: 'eid-ul-fitr',
    month: 10,
    day: 1,
    title: 'Eid-ul-Fitr',
    urduTitle: 'عید الفطر',
    category: 'Eid',
    color: '#1b6b3c',
    icon: 'star',
    reference: 'Sahih al-Bukhari 952 • Muslim 1164',
    note: 'Pay Sadaqat-ul-Fitr before Eid prayer. Fasting on 1 Shawwal is prohibited. Six Sunnah fasts follow in Shawwal.',
    urduNote: 'نمازِ عید سے پہلے صدقۃ الفطر ادا کریں۔ یکم شوال کو روزہ حرام ہے۔ اس کے بعد شوال کے ۶ نفلی روزے سنت ہیں۔',
  },
  {
    id: 'dhul-hijjah-ten',
    month: 12,
    day: 1,
    title: 'First 10 Days of Dhul-Hijjah',
    urduTitle: 'ذوالحجہ کے ابتدائی ۱۰ دن',
    category: 'Blessed Days',
    color: '#145c33',
    icon: 'sunny',
    reference: 'Sahih al-Bukhari 969',
    note: 'No righteous deeds are more beloved to Allah than those done in these 10 days. Increase Takbeer & Dhikr.',
    urduNote: 'اللہ کے نزدیک ان دس دنوں سے زیادہ کسی اور دن کے نیک عمل محبوب نہیں۔ تکبیر اور ذکر کی کثرت کریں۔',
  },
  {
    id: 'day-of-arafah',
    month: 12,
    day: 9,
    title: 'Day of Arafah (Fasting)',
    urduTitle: 'یومِ عرفہ کا روزہ',
    category: 'Sunnah Fasting',
    color: '#b45309',
    icon: 'leaf',
    reference: 'Sahih Muslim 1162',
    note: 'For non-pilgrims, fasting on 9 Dhul-Hijjah expiates minor sins of the previous and coming year.',
    urduNote: 'غیر حاجیوں کے لیے ۹ ذوالحجہ کا روزہ گزشتہ اور آئندہ ایک سال کے صغیرہ گناہوں کا کفارہ ہے۔',
  },
  {
    id: 'eid-ul-adha',
    month: 12,
    day: 10,
    title: 'Eid-ul-Adha (Bakr Eid)',
    urduTitle: 'عید الاضحیٰ (بقر عید و قربانی)',
    category: 'Eid & Qurbani',
    color: '#0a3d1f',
    icon: 'gift',
    reference: 'Sahih al-Bukhari 968 • Muslim 1961',
    note: 'Eid prayer followed by Qurbani. Days of Tashreeq (11, 12, 13 Dhul-Hijjah) are days of eating, drinking, and Dhikr — no fasting.',
    urduNote: 'نمازِ عید کے بعد قربانی کریں۔ ایامِ تشریق (۱۱، ۱۲، ۱۳ ذوالحجہ) کھانے پینے اور ذکر کے دن ہیں، ان میں روزہ منع ہے۔',
  },
  {
    id: 'muharram-new-year',
    month: 1,
    day: 1,
    title: 'Muharram Begins (New Hijri Year)',
    urduTitle: 'محرم الحرام (نیا ہجری سال)',
    category: 'Sacred Month',
    color: '#1e3a5f',
    icon: 'calendar',
    reference: 'Surah At-Tawbah 9:36',
    note: 'Muharram is one of the four sacred months ("Allah\'s month"). No special bid\'ah rituals or celebrations are prescribed.',
    urduNote: 'محرم حرمت والے چار مہینوں میں سے ایک ہے۔ اس میں کسی بدعت یا خاص رسم کی کوئی شرعی اصل نہیں۔',
  },
  {
    id: 'ashura-fast',
    month: 1,
    day: 10,
    title: 'Day of Ashura (9 & 10 Muharram Fast)',
    urduTitle: 'یومِ عاشوراء (۹ اور ۱۰ محرم کا روزہ)',
    category: 'Sunnah Fasting',
    color: '#0f766e',
    icon: 'water',
    reference: 'Sahih Muslim 1134, 1162',
    note: 'Fast on 9 & 10 Muharram (or 10 & 11) in gratitude to Allah. Fasting 10th expiates minor sins of the past year. No mourning/taziya/matam.',
    urduNote: 'شکرِ الٰہی کے طور پر ۹ اور ۱۰ محرم کا روزہ رکھیں۔ ۱۰ محرم کا روزہ پچھلے سال کے صغیرہ گناہوں کا کفارہ ہے۔ ماتم یا تعزیہ جائز نہیں۔',
  },
];

export const RECURRING_SUNNAH_OBSERVANCES = [
  {
    id: 'ayyam-beed',
    title: 'Ayyam-ul-Beed (13th, 14th, 15th)',
    urduTitle: 'ایامِ بیض کے روزے (۱۳، ۱۴، ۱۵ تاریخ)',
    reference: 'Sahih al-Bukhari 1981',
    note: 'Fasting the three bright-moon days of every Hijri month.',
  },
  {
    id: 'mon-thu',
    title: 'Mondays & Thursdays Fasting',
    urduTitle: 'پیر اور جمعرات کے روزے',
    reference: 'Jami\' at-Tirmidhi 747',
    note: 'Deeds are presented to Allah on Mondays and Thursdays.',
  },
  {
    id: 'friday',
    title: 'Friday (Jumu\'ah)',
    urduTitle: 'یومِ جمعہ (سورۃ الکہف، درود و دعا)',
    reference: 'Sahih al-Bukhari 883, 935',
    note: 'Ghusl, early arrival to Masjid, Surah Al-Kahf, Salawat, and seeking the hour of acceptance.',
  },
];

function createUmmAlQuraFormatter() {
  try {
    const fmt = new Intl.DateTimeFormat('en-TN-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    // Smoke-test to ensure engine actually supports islamic-umalqura
    const parts = fmt.formatToParts(new Date('2026-12-17T12:00:00Z'));
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    const y = Number(parts.find((p) => p.type === 'year')?.value);
    if (m >= 1 && m <= 12 && y >= 1400 && y <= 1600) {
      return fmt;
    }
  } catch (_) {}
  return null;
}

const UMM_AL_QURA_FORMATTER = createUmmAlQuraFormatter();

/**
 * Pure-JS fallback: Tabular Islamic (Kuwaiti) calendar from Gregorian date.
 */
function gregorianToHijriFallback(date) {
  let day = date.getDate();
  let month = date.getMonth();
  let year = date.getFullYear();

  let m = month + 1;
  let y = year;
  if (m < 3) {
    y -= 1;
    m += 12;
  }
  let a = Math.floor(y / 100);
  let b = 2 - a + Math.floor(a / 4);
  if (y < 1583) b = 0;
  if (y === 1582) {
    if (m > 10) b = -10;
    if (m === 10) {
      b = 0;
      if (day > 4) b = -10;
    }
  }

  const jd =
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    b -
    1524;

  const epoch = 1948439.5;
  const shift1 = 8.01 / 60;
  let z = jd - epoch;
  const cyc = Math.floor(z / 10631);
  z -= 10631 * cyc;
  const j = Math.floor((z - shift1) / (10631 / 30));
  const hy = 30 * cyc + j;
  z -= Math.floor(j * (10631 / 30) + shift1);
  let hm = Math.floor((z + 28.5001) / 29.5);
  if (hm === 13) hm = 12;
  const hd = Math.floor(z - Math.floor(29.5001 * hm - 29));

  return {
    year: hy,
    month: hm,
    day: Math.max(1, Math.min(30, hd)),
  };
}

/**
 * Converts a local Gregorian Date to Hijri { year, month, day, monthName, monthUrdu, monthArabic }.
 * moonOffset shifts the Islamic date by -2..+2 days for local Ru'yat-e-Hilal matching.
 */
export function getHijriDate(date = new Date(), moonOffset = 0) {
  const safeOffset = Number.isFinite(Number(moonOffset))
    ? Math.max(-2, Math.min(2, Math.round(Number(moonOffset))))
    : 0;

  // Use noon local time to avoid DST / midnight boundary shifts
  const adjusted = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + safeOffset,
    12,
    0,
    0
  );

  let hijri = null;
  if (UMM_AL_QURA_FORMATTER) {
    try {
      const parts = UMM_AL_QURA_FORMATTER.formatToParts(adjusted);
      const day = parseInt(parts.find((p) => p.type === 'day')?.value, 10);
      const month = parseInt(parts.find((p) => p.type === 'month')?.value, 10);
      const year = parseInt(parts.find((p) => p.type === 'year')?.value, 10);
      if (day >= 1 && day <= 30 && month >= 1 && month <= 12 && year >= 1300) {
        hijri = { year, month, day };
      }
    } catch (_) {}
  }

  if (!hijri) {
    hijri = gregorianToHijriFallback(adjusted);
  }

  const meta = HIJRI_MONTHS[hijri.month - 1] || HIJRI_MONTHS[0];
  return {
    year: hijri.year,
    month: hijri.month,
    day: hijri.day,
    monthName: meta.name,
    monthUrdu: meta.urdu,
    monthArabic: meta.arabic,
    isRamadan: hijri.month === 9,
  };
}

export function formatHijriDate(hijri) {
  if (!hijri) return '';
  return `${hijri.day} ${hijri.monthName} ${hijri.year} AH`;
}

export function formatHijriDateUrdu(hijri) {
  if (!hijri) return '';
  return `${hijri.day} ${hijri.monthUrdu} ${hijri.year} ھ`;
}

export function formatGregorianShort(date) {
  if (!(date instanceof Date)) return '';
  const d = date.getDate();
  const m = GREGORIAN_MONTHS[date.getMonth()]?.slice(0, 3) || '';
  const y = date.getFullYear();
  return `${d} ${m} ${y}`;
}

/**
 * Finds the next occurrence of a target Hijri (month, day) on or after `startDate`.
 * Scans day-by-day up to 400 days (fast: <1ms) so it stays 100% consistent with getHijriDate & moonOffset.
 */
export function findNextHijriEventDate(targetMonth, targetDay, startDate = new Date(), moonOffset = 0) {
  const base = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 12, 0, 0);
  for (let offsetDays = 0; offsetDays <= 400; offsetDays++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays, 12, 0, 0);
    const h = getHijriDate(candidate, moonOffset);
    if (h.month === targetMonth && h.day === targetDay) {
      return { date: candidate, hijri: h, daysUntil: offsetDays };
    }
  }
  return null;
}

/**
 * Returns all Ahle Hadees major events sorted chronologically from `startDate`.
 */
export function getUpcomingAhleHadeesEvents(startDate = new Date(), moonOffset = 0) {
  return AHLE_HADEES_MAJOR_EVENTS.map((ev) => {
    const next = findNextHijriEventDate(ev.month, ev.day, startDate, moonOffset);
    return {
      ...ev,
      nextDate: next?.date || null,
      nextHijri: next?.hijri || null,
      daysUntil: next?.daysUntil ?? 999,
    };
  }).sort((a, b) => a.daysUntil - b.daysUntil);
}

/**
 * Builds a Gregorian month grid enriched with Hijri dates and notable Ahle Hadees markers.
 */
export function buildMonthCalendarGrid(gregYear, gregMonth, moonOffset = 0) {
  const firstDayOfMonth = new Date(gregYear, gregMonth, 1, 12, 0, 0);
  const startWeekday = firstDayOfMonth.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(gregYear, gregMonth + 1, 0).getDate();

  const today = new Date();
  const isSameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const cells = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push({ empty: true, key: `empty-${i}` });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(gregYear, gregMonth, d, 12, 0, 0);
    const hijri = getHijriDate(date, moonOffset);
    const event = AHLE_HADEES_MAJOR_EVENTS.find(
      (ev) => ev.month === hijri.month && ev.day === hijri.day
    );
    const isAyyamBeed = hijri.day === 13 || hijri.day === 14 || hijri.day === 15;
    cells.push({
      empty: false,
      key: `${gregYear}-${gregMonth}-${d}`,
      gregDay: d,
      date,
      hijri,
      isToday: isSameDay(date, today),
      isRamadan: hijri.month === 9,
      isEid: (hijri.month === 10 && hijri.day === 1) || (hijri.month === 12 && hijri.day === 10),
      isAshura: hijri.month === 1 && (hijri.day === 9 || hijri.day === 10),
      isArafah: hijri.month === 12 && hijri.day === 9,
      isAyyamBeed,
      isFriday: date.getDay() === 5,
      event: event || null,
    });
  }

  return cells;
}

/**
 * Generates all 29/30 days of the upcoming or current Ramadan for the Sehri/Iftar timetable.
 */
export function getRamadanDatesList(startDate = new Date(), moonOffset = 0) {
  const todayHijri = getHijriDate(startDate, moonOffset);
  let ramadanStart;

  if (todayHijri.month === 9) {
    // Go back to 1 Ramadan of current Ramadan
    ramadanStart = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() - (todayHijri.day - 1),
      12,
      0,
      0
    );
  } else {
    const next = findNextHijriEventDate(9, 1, startDate, moonOffset);
    ramadanStart = next?.date || startDate;
  }

  const list = [];
  for (let i = 0; i < 30; i++) {
    const date = new Date(
      ramadanStart.getFullYear(),
      ramadanStart.getMonth(),
      ramadanStart.getDate() + i,
      12,
      0,
      0
    );
    const hijri = getHijriDate(date, moonOffset);
    if (hijri.month !== 9) break;
    list.push({ date, hijri, rozaNumber: hijri.day });
  }
  return list;
}
