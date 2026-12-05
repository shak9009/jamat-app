/**
 * Verified Quran Reciters (Qaris) supporting both Verse-by-Verse and Full-Surah streaming.
 * All endpoints use official Quran.com / QuranicAudio / Islamic Network / EveryAyah CDNs.
 */

export const RECITER_STORAGE_KEY = 'quran_selected_reciter';
export const DEFAULT_RECITER_ID = 'alafasy';
export const URDU_AUDIO_TRANSLATION_ID = 'ur_jalandhari';
export const AUDIO_WITH_TRANSLATION_STORAGE_KEY = 'quran_audio_with_translation_v1';

const pad3 = (n) => String(parseInt(n, 10) || 1).padStart(3, '0');

export const QURAN_RECITERS = [
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    shortName: 'Alafasy',
    arabicName: 'مشاري راشد العفاسي',
    style: 'Murattal',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://verses.quran.com/Alafasy/mp3/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/${parseInt(surah, 10) || 1}.mp3`,
  },
  {
    id: URDU_AUDIO_TRANSLATION_ID,
    name: 'Fateh Muhammad Jalandhari (Urdu Audio)',
    shortName: 'Urdu (Jalandhari)',
    arabicName: 'اردو ترجمہ: فتح محمد جالندھری',
    style: 'Urdu Audio Translation',
    isTranslationAudio: true,
    getAyahUrl: (surah, ayahInSurah) =>
      `https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://archive.org/download/urdu-quran-fateh-mohammed-jalandari/${encodeURIComponent(
        `${pad3(surah)} Urdu Quran (www.alqurantranslation.com).mp3`
      )}`,
  },
  {
    id: 'sudais',
    name: 'Abdur-Rahman As-Sudais',
    shortName: 'As-Sudais',
    arabicName: 'عبد الرحمن السديس',
    style: 'Imam Al-Haram',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://verses.quran.com/Sudais/mp3/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/abdurrahmaan_as_sudais/murattal/${parseInt(surah, 10) || 1}.mp3`,
  },
  {
    id: 'shuraim',
    name: 'Saud Ash-Shuraim',
    shortName: 'Ash-Shuraim',
    arabicName: 'سعود الشريم',
    style: 'Imam Al-Haram',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://verses.quran.com/Shuraym/mp3/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/saud_ash-shuraym/murattal/${pad3(surah)}.mp3`,
  },
  {
    id: 'abdulbasit',
    name: 'Abdul Basit Abdul Samad',
    shortName: 'Abdul Basit',
    arabicName: 'عبد الباسط عبد الصمد',
    style: 'Murattal',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://verses.quran.com/AbdulBaset/Murattal/mp3/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/abdul_baset/murattal/${parseInt(surah, 10) || 1}.mp3`,
  },
  {
    id: 'mahermuaiqly',
    name: 'Maher Al-Muaiqly',
    shortName: 'Al-Muaiqly',
    arabicName: 'ماهر المعيقلي',
    style: 'Imam Al-Haram',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://everyayah.com/data/MaherAlMuaiqly128kbps/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/quran/maher_256/${pad3(surah)}.mp3`,
  },
  {
    id: 'ghamdi',
    name: 'Saad Al-Ghamdi',
    shortName: 'Al-Ghamdi',
    arabicName: 'سعد الغامدي',
    style: 'Murattal',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://everyayah.com/data/Ghamadi_40kbps/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/quran/sa3d_al-ghaamidi/complete/${pad3(surah)}.mp3`,
  },
  {
    id: 'dosari',
    name: 'Yasser Al-Dosari',
    shortName: 'Al-Dosari',
    arabicName: 'ياسر الدوسري',
    style: 'Imam Al-Haram',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/quran/yasser_ad-dussary/${pad3(surah)}.mp3`,
  },
  {
    id: 'husary',
    name: 'Mahmoud Khalil Al-Husary',
    shortName: 'Al-Husary',
    arabicName: 'محمود خليل الحصري',
    style: 'Tajweed / Hifz',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/khalil_al_husary/murattal/${parseInt(surah, 10) || 1}.mp3`,
  },
  {
    id: 'minshawi',
    name: 'Muhammad Siddiq Al-Minshawi',
    shortName: 'Al-Minshawi',
    arabicName: 'محمد صديق المنشاوي',
    style: 'Murattal',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://verses.quran.com/Minshawi/Murattal/mp3/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/siddiq_minshawi/murattal/${parseInt(surah, 10) || 1}.mp3`,
  },
  {
    id: 'shatri',
    name: 'Abu Bakr Al-Shatri',
    shortName: 'Al-Shatri',
    arabicName: 'أبو بكر الشاطري',
    style: 'Murattal',
    getAyahUrl: (surah, ayahInSurah) =>
      `https://verses.quran.com/Shatri/mp3/${pad3(surah)}${pad3(ayahInSurah)}.mp3`,
    getSurahUrl: (surah) =>
      `https://download.quranicaudio.com/qdc/abu_bakr_shatri/murattal/${parseInt(surah, 10) || 1}.mp3`,
  },
];

export function getReciterById(reciterId) {
  return QURAN_RECITERS.find((r) => r.id === reciterId) || QURAN_RECITERS[0];
}

export function getAyahAudioUrlForReciter(surahNumber, ayahInSurah, reciterId = DEFAULT_RECITER_ID) {
  const reciter = getReciterById(reciterId);
  return reciter.getAyahUrl(surahNumber, ayahInSurah);
}

export function getSurahAudioUrlForReciter(surahNumber, reciterId = DEFAULT_RECITER_ID) {
  const reciter = getReciterById(reciterId);
  return reciter.getSurahUrl(surahNumber);
}

export function getBismillahAudioUrlForReciter(reciterId = DEFAULT_RECITER_ID) {
  return getAyahAudioUrlForReciter(1, 1, reciterId);
}

export function getArabicQariId(reciterId = DEFAULT_RECITER_ID) {
  return reciterId && reciterId !== URDU_AUDIO_TRANSLATION_ID ? reciterId : DEFAULT_RECITER_ID;
}

export function getUrduTranslationAyahAudioUrl(surahNumber, ayahInSurah) {
  return `https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/${pad3(surahNumber)}${pad3(ayahInSurah)}.mp3`;
}
