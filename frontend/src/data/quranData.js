import { getFileCacheItem, setFileCacheItem, setOfflineDataItem } from '../services/fileCacheService';
import {
  DEFAULT_RECITER_ID,
  getSurahAudioUrlForReciter,
  getAyahAudioUrlForReciter,
} from './quranReciters';
import { sanitizeQuranText } from '../utils/quranText';

async function fetchJsonWithTimeout(url, timeoutMs = 7500) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try {
        controller?.abort?.();
      } catch (_) {}
      reject(new Error(`Request timed out (${timeoutMs}ms)`));
    }, timeoutMs);
  });

  try {
    const fetchPromise = (async () => {
      const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    })();
    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function raceFirstFulfilled(promises) {
  return new Promise((resolve, reject) => {
    let rejectedCount = 0;
    let settled = false;
    const total = promises.length;
    if (total === 0) {
      reject(new Error('No requests to race'));
      return;
    }
    promises.forEach((p) => {
      Promise.resolve(p).then(
        (val) => {
          if (!settled) {
            settled = true;
            resolve(val);
          }
        },
        (err) => {
          rejectedCount += 1;
          if (!settled && rejectedCount >= total) {
            reject(err || new Error('All requests failed'));
          }
        }
      );
    });
  });
}

/**
 * Complete list of all 114 Surahs of the Holy Quran.
 * Audio is streamed from high-speed Quran CDNs across multiple popular Qaris.
 */
export const SURAHS_LIST = [
  { number: 1, name: 'الفَاتِحَة', englishName: 'Al-Fatihah', englishNameTranslation: 'The Opening', numberOfAyahs: 7, revelationType: 'Meccan' },
  { number: 2, name: 'البَقَرَة', englishName: 'Al-Baqarah', englishNameTranslation: 'The Cow', numberOfAyahs: 286, revelationType: 'Medinan' },
  { number: 3, name: 'آل عِمْرَان', englishName: 'Aal-Imran', englishNameTranslation: 'Family of Imran', numberOfAyahs: 200, revelationType: 'Medinan' },
  { number: 4, name: 'النِّسَاء', englishName: 'An-Nisa', englishNameTranslation: 'The Women', numberOfAyahs: 176, revelationType: 'Medinan' },
  { number: 5, name: 'المَائِدَة', englishName: 'Al-Maidah', englishNameTranslation: 'The Table Spread', numberOfAyahs: 120, revelationType: 'Medinan' },
  { number: 6, name: 'الأَنْعَام', englishName: 'Al-Anam', englishNameTranslation: 'The Cattle', numberOfAyahs: 165, revelationType: 'Meccan' },
  { number: 7, name: 'الأَعْرَاف', englishName: 'Al-Araf', englishNameTranslation: 'The Heights', numberOfAyahs: 206, revelationType: 'Meccan' },
  { number: 8, name: 'الأَنْفَال', englishName: 'Al-Anfal', englishNameTranslation: 'The Spoils of War', numberOfAyahs: 75, revelationType: 'Medinan' },
  { number: 9, name: 'التَّوْبَة', englishName: 'At-Tawbah', englishNameTranslation: 'The Repentance', numberOfAyahs: 129, revelationType: 'Medinan' },
  { number: 10, name: 'يُونُس', englishName: 'Yunus', englishNameTranslation: 'Jonah', numberOfAyahs: 109, revelationType: 'Meccan' },
  { number: 11, name: 'هُود', englishName: 'Hud', englishNameTranslation: 'Hud', numberOfAyahs: 123, revelationType: 'Meccan' },
  { number: 12, name: 'يُوسُف', englishName: 'Yusuf', englishNameTranslation: 'Joseph', numberOfAyahs: 111, revelationType: 'Meccan' },
  { number: 13, name: 'الرَّعْد', englishName: 'Ar-Rad', englishNameTranslation: 'The Thunder', numberOfAyahs: 43, revelationType: 'Medinan' },
  { number: 14, name: 'إِبْرَاهِيم', englishName: 'Ibrahim', englishNameTranslation: 'Abraham', numberOfAyahs: 52, revelationType: 'Meccan' },
  { number: 15, name: 'الحِجْر', englishName: 'Al-Hijr', englishNameTranslation: 'The Rocky Tract', numberOfAyahs: 99, revelationType: 'Meccan' },
  { number: 16, name: 'النَّحْل', englishName: 'An-Nahl', englishNameTranslation: 'The Bee', numberOfAyahs: 128, revelationType: 'Meccan' },
  { number: 17, name: 'الإِسْرَاء', englishName: 'Al-Isra', englishNameTranslation: 'The Night Journey', numberOfAyahs: 111, revelationType: 'Meccan' },
  { number: 18, name: 'الكَهْف', englishName: 'Al-Kahf', englishNameTranslation: 'The Cave', numberOfAyahs: 110, revelationType: 'Meccan' },
  { number: 19, name: 'مَرْيَم', englishName: 'Maryam', englishNameTranslation: 'Mary', numberOfAyahs: 98, revelationType: 'Meccan' },
  { number: 20, name: 'طه', englishName: 'Ta-Ha', englishNameTranslation: 'Ta-Ha', numberOfAyahs: 135, revelationType: 'Meccan' },
  { number: 21, name: 'الأَنْبِيَاء', englishName: 'Al-Anbiya', englishNameTranslation: 'The Prophets', numberOfAyahs: 112, revelationType: 'Meccan' },
  { number: 22, name: 'الحَجّ', englishName: 'Al-Hajj', englishNameTranslation: 'The Pilgrimage', numberOfAyahs: 78, revelationType: 'Medinan' },
  { number: 23, name: 'المُؤْمِنُون', englishName: 'Al-Muminun', englishNameTranslation: 'The Believers', numberOfAyahs: 118, revelationType: 'Meccan' },
  { number: 24, name: 'النُّور', englishName: 'An-Nur', englishNameTranslation: 'The Light', numberOfAyahs: 64, revelationType: 'Medinan' },
  { number: 25, name: 'الفُرْقَان', englishName: 'Al-Furqan', englishNameTranslation: 'The Criterion', numberOfAyahs: 77, revelationType: 'Meccan' },
  { number: 26, name: 'الشُّعَرَاء', englishName: 'Ash-Shuara', englishNameTranslation: 'The Poets', numberOfAyahs: 227, revelationType: 'Meccan' },
  { number: 27, name: 'النَّمْل', englishName: 'An-Naml', englishNameTranslation: 'The Ant', numberOfAyahs: 93, revelationType: 'Meccan' },
  { number: 28, name: 'القَصَص', englishName: 'Al-Qasas', englishNameTranslation: 'The Stories', numberOfAyahs: 88, revelationType: 'Meccan' },
  { number: 29, name: 'العَنْكَبُوت', englishName: 'Al-Ankabut', englishNameTranslation: 'The Spider', numberOfAyahs: 69, revelationType: 'Meccan' },
  { number: 30, name: 'الرُّوم', englishName: 'Ar-Rum', englishNameTranslation: 'The Romans', numberOfAyahs: 60, revelationType: 'Meccan' },
  { number: 31, name: 'لُقْمَان', englishName: 'Luqman', englishNameTranslation: 'Luqman', numberOfAyahs: 34, revelationType: 'Meccan' },
  { number: 32, name: 'السَّجْدَة', englishName: 'As-Sajdah', englishNameTranslation: 'The Prostration', numberOfAyahs: 30, revelationType: 'Meccan' },
  { number: 33, name: 'الأَحْزَاب', englishName: 'Al-Ahzab', englishNameTranslation: 'The Combined Forces', numberOfAyahs: 73, revelationType: 'Medinan' },
  { number: 34, name: 'سَبَأ', englishName: 'Saba', englishNameTranslation: 'Sheba', numberOfAyahs: 54, revelationType: 'Meccan' },
  { number: 35, name: 'فَاطِر', englishName: 'Fatir', englishNameTranslation: 'Originator', numberOfAyahs: 45, revelationType: 'Meccan' },
  { number: 36, name: 'يس', englishName: 'Ya-Sin', englishNameTranslation: 'Ya-Sin', numberOfAyahs: 83, revelationType: 'Meccan' },
  { number: 37, name: 'الصَّافَّات', englishName: 'As-Saffat', englishNameTranslation: 'Those who set the Ranks', numberOfAyahs: 182, revelationType: 'Meccan' },
  { number: 38, name: 'ص', englishName: 'Sad', englishNameTranslation: 'The Letter Sad', numberOfAyahs: 88, revelationType: 'Meccan' },
  { number: 39, name: 'الزُّمَر', englishName: 'Az-Zumar', englishNameTranslation: 'The Troops', numberOfAyahs: 75, revelationType: 'Meccan' },
  { number: 40, name: 'غَافِر', englishName: 'Ghafir', englishNameTranslation: 'The Forgiver', numberOfAyahs: 85, revelationType: 'Meccan' },
  { number: 41, name: 'فُصِّلَت', englishName: 'Fussilat', englishNameTranslation: 'Explained in Detail', numberOfAyahs: 54, revelationType: 'Meccan' },
  { number: 42, name: 'الشُّورَى', englishName: 'Ash-Shura', englishNameTranslation: 'The Consultation', numberOfAyahs: 53, revelationType: 'Meccan' },
  { number: 43, name: 'الزُّخْرُف', englishName: 'Az-Zukhruf', englishNameTranslation: 'The Ornaments of Gold', numberOfAyahs: 89, revelationType: 'Meccan' },
  { number: 44, name: 'الدُّخَان', englishName: 'Ad-Dukhan', englishNameTranslation: 'The Smoke', numberOfAyahs: 59, revelationType: 'Meccan' },
  { number: 45, name: 'الجَاثِيَة', englishName: 'Al-Jathiyah', englishNameTranslation: 'The Crouching', numberOfAyahs: 37, revelationType: 'Meccan' },
  { number: 46, name: 'الأَحْقَاف', englishName: 'Al-Ahqaf', englishNameTranslation: 'The Wind-Curved Sandhills', numberOfAyahs: 35, revelationType: 'Meccan' },
  { number: 47, name: 'مُحَمَّد', englishName: 'Muhammad', englishNameTranslation: 'Muhammad', numberOfAyahs: 38, revelationType: 'Medinan' },
  { number: 48, name: 'الفَتْح', englishName: 'Al-Fath', englishNameTranslation: 'The Victory', numberOfAyahs: 29, revelationType: 'Medinan' },
  { number: 49, name: 'الحُجُرَات', englishName: 'Al-Hujurat', englishNameTranslation: 'The Rooms', numberOfAyahs: 18, revelationType: 'Medinan' },
  { number: 50, name: 'ق', englishName: 'Qaf', englishNameTranslation: 'The Letter Qaf', numberOfAyahs: 45, revelationType: 'Meccan' },
  { number: 51, name: 'الذَّارِيَات', englishName: 'Adh-Dhariyat', englishNameTranslation: 'The Winnowing Winds', numberOfAyahs: 60, revelationType: 'Meccan' },
  { number: 52, name: 'الطُّور', englishName: 'At-Tur', englishNameTranslation: 'The Mount', numberOfAyahs: 49, revelationType: 'Meccan' },
  { number: 53, name: 'النَّجْم', englishName: 'An-Najm', englishNameTranslation: 'The Star', numberOfAyahs: 62, revelationType: 'Meccan' },
  { number: 54, name: 'القَمَر', englishName: 'Al-Qamar', englishNameTranslation: 'The Moon', numberOfAyahs: 55, revelationType: 'Meccan' },
  { number: 55, name: 'الرَّحْمَٰن', englishName: 'Ar-Rahman', englishNameTranslation: 'The Beneficent', numberOfAyahs: 78, revelationType: 'Medinan' },
  { number: 56, name: 'الوَاقِعَة', englishName: 'Al-Waqiah', englishNameTranslation: 'The Inevitable', numberOfAyahs: 96, revelationType: 'Meccan' },
  { number: 57, name: 'الحَدِيد', englishName: 'Al-Hadid', englishNameTranslation: 'The Iron', numberOfAyahs: 29, revelationType: 'Medinan' },
  { number: 58, name: 'المُجَادِلَة', englishName: 'Al-Mujadila', englishNameTranslation: 'The Pleading Woman', numberOfAyahs: 22, revelationType: 'Medinan' },
  { number: 59, name: 'الحَشْر', englishName: 'Al-Hashr', englishNameTranslation: 'The Exile', numberOfAyahs: 24, revelationType: 'Medinan' },
  { number: 60, name: 'المُمْتَحَنَة', englishName: 'Al-Mumtahanah', englishNameTranslation: 'She that is to be examined', numberOfAyahs: 13, revelationType: 'Medinan' },
  { number: 61, name: 'الصَّفّ', englishName: 'As-Saff', englishNameTranslation: 'The Ranks', numberOfAyahs: 14, revelationType: 'Medinan' },
  { number: 62, name: 'الجُمُعَة', englishName: 'Al-Jumuah', englishNameTranslation: 'The Congregation', numberOfAyahs: 11, revelationType: 'Medinan' },
  { number: 63, name: 'المُنَافِقُون', englishName: 'Al-Munafiqun', englishNameTranslation: 'The Hypocrites', numberOfAyahs: 11, revelationType: 'Medinan' },
  { number: 64, name: 'التَّغَابُن', englishName: 'At-Taghabun', englishNameTranslation: 'The Mutual Disillusion', numberOfAyahs: 18, revelationType: 'Medinan' },
  { number: 65, name: 'الطَّلَاق', englishName: 'At-Talaq', englishNameTranslation: 'The Divorce', numberOfAyahs: 12, revelationType: 'Medinan' },
  { number: 66, name: 'التَّحْرِيم', englishName: 'At-Tahrim', englishNameTranslation: 'The Prohibition', numberOfAyahs: 12, revelationType: 'Medinan' },
  { number: 67, name: 'المُلْك', englishName: 'Al-Mulk', englishNameTranslation: 'The Sovereignty', numberOfAyahs: 30, revelationType: 'Meccan' },
  { number: 68, name: 'القَلَم', englishName: 'Al-Qalam', englishNameTranslation: 'The Pen', numberOfAyahs: 52, revelationType: 'Meccan' },
  { number: 69, name: 'الحَاقَّة', englishName: 'Al-Haqqah', englishNameTranslation: 'The Reality', numberOfAyahs: 52, revelationType: 'Meccan' },
  { number: 70, name: 'المَعَارِج', englishName: 'Al-Maarij', englishNameTranslation: 'The Ascending Stairways', numberOfAyahs: 44, revelationType: 'Meccan' },
  { number: 71, name: 'نُوح', englishName: 'Nuh', englishNameTranslation: 'Noah', numberOfAyahs: 28, revelationType: 'Meccan' },
  { number: 72, name: 'الجِنّ', englishName: 'Al-Jinn', englishNameTranslation: 'The Jinn', numberOfAyahs: 28, revelationType: 'Meccan' },
  { number: 73, name: 'المُزَّمِّل', englishName: 'Al-Muzzammil', englishNameTranslation: 'The Enshrouded One', numberOfAyahs: 20, revelationType: 'Meccan' },
  { number: 74, name: 'المُدَّثِّر', englishName: 'Al-Muddaththir', englishNameTranslation: 'The Cloaked One', numberOfAyahs: 56, revelationType: 'Meccan' },
  { number: 75, name: 'القِيَامَة', englishName: 'Al-Qiyamah', englishNameTranslation: 'The Resurrection', numberOfAyahs: 40, revelationType: 'Meccan' },
  { number: 76, name: 'الإِنْسَان', englishName: 'Al-Insan', englishNameTranslation: 'The Man', numberOfAyahs: 31, revelationType: 'Medinan' },
  { number: 77, name: 'المُرْسَلَات', englishName: 'Al-Mursalat', englishNameTranslation: 'The Emissaries', numberOfAyahs: 50, revelationType: 'Meccan' },
  { number: 78, name: 'النَّبَأ', englishName: 'An-Naba', englishNameTranslation: 'The Tidings', numberOfAyahs: 40, revelationType: 'Meccan' },
  { number: 79, name: 'النَّازِعَات', englishName: 'An-Naziat', englishNameTranslation: 'Those who drag forth', numberOfAyahs: 46, revelationType: 'Meccan' },
  { number: 80, name: 'عَبَسَ', englishName: 'Abasa', englishNameTranslation: 'He Frowned', numberOfAyahs: 42, revelationType: 'Meccan' },
  { number: 81, name: 'التَّكْوِير', englishName: 'At-Takwir', englishNameTranslation: 'The Overthrowing', numberOfAyahs: 29, revelationType: 'Meccan' },
  { number: 82, name: 'الانْفِطَار', englishName: 'Al-Infitar', englishNameTranslation: 'The Cleaving', numberOfAyahs: 19, revelationType: 'Meccan' },
  { number: 83, name: 'المُطَفِّفِين', englishName: 'Al-Mutaffifin', englishNameTranslation: 'The Defrauding', numberOfAyahs: 36, revelationType: 'Meccan' },
  { number: 84, name: 'الانْشِقَاق', englishName: 'Al-Inshiqaq', englishNameTranslation: 'The Splitting Open', numberOfAyahs: 25, revelationType: 'Meccan' },
  { number: 85, name: 'البُرُوج', englishName: 'Al-Buruj', englishNameTranslation: 'The Mansions of the Stars', numberOfAyahs: 22, revelationType: 'Meccan' },
  { number: 86, name: 'الطَّارِق', englishName: 'At-Tariq', englishNameTranslation: 'The Nightcommer', numberOfAyahs: 17, revelationType: 'Meccan' },
  { number: 87, name: 'الأَعْلَى', englishName: 'Al-Ala', englishNameTranslation: 'The Most High', numberOfAyahs: 19, revelationType: 'Meccan' },
  { number: 88, name: 'الغَاشِيَة', englishName: 'Al-Ghashiyah', englishNameTranslation: 'The Overwhelming', numberOfAyahs: 26, revelationType: 'Meccan' },
  { number: 89, name: 'الفَجْر', englishName: 'Al-Fajr', englishNameTranslation: 'The Dawn', numberOfAyahs: 30, revelationType: 'Meccan' },
  { number: 90, name: 'البَلَد', englishName: 'Al-Balad', englishNameTranslation: 'The City', numberOfAyahs: 20, revelationType: 'Meccan' },
  { number: 91, name: 'الشَّمْس', englishName: 'Ash-Shams', englishNameTranslation: 'The Sun', numberOfAyahs: 15, revelationType: 'Meccan' },
  { number: 92, name: 'اللَّيْل', englishName: 'Al-Layl', englishNameTranslation: 'The Night', numberOfAyahs: 21, revelationType: 'Meccan' },
  { number: 93, name: 'الضُّحَى', englishName: 'Ad-Duha', englishNameTranslation: 'The Morning Hours', numberOfAyahs: 11, revelationType: 'Meccan' },
  { number: 94, name: 'الشَّرْح', englishName: 'Ash-Sharh', englishNameTranslation: 'The Relief', numberOfAyahs: 8, revelationType: 'Meccan' },
  { number: 95, name: 'التِّين', englishName: 'At-Tin', englishNameTranslation: 'The Fig', numberOfAyahs: 8, revelationType: 'Meccan' },
  { number: 96, name: 'العَلَق', englishName: 'Al-Alaq', englishNameTranslation: 'The Clot', numberOfAyahs: 19, revelationType: 'Meccan' },
  { number: 97, name: 'القَدْر', englishName: 'Al-Qadr', englishNameTranslation: 'The Power', numberOfAyahs: 5, revelationType: 'Meccan' },
  { number: 98, name: 'البَيِّنَة', englishName: 'Al-Bayyinah', englishNameTranslation: 'The Clear Proof', numberOfAyahs: 8, revelationType: 'Medinan' },
  { number: 99, name: 'الزَّلْزَلَة', englishName: 'Az-Zalzalah', englishNameTranslation: 'The Earthquake', numberOfAyahs: 8, revelationType: 'Medinan' },
  { number: 100, name: 'العَادِيَات', englishName: 'Al-Adiyat', englishNameTranslation: 'The Courser', numberOfAyahs: 11, revelationType: 'Meccan' },
  { number: 101, name: 'القَارِعَة', englishName: 'Al-Qariah', englishNameTranslation: 'The Calamity', numberOfAyahs: 11, revelationType: 'Meccan' },
  { number: 102, name: 'التَّكَاثُر', englishName: 'At-Takathur', englishNameTranslation: 'The Rivalry in World Increase', numberOfAyahs: 8, revelationType: 'Meccan' },
  { number: 103, name: 'العَصْر', englishName: 'Al-Asr', englishNameTranslation: 'The Declining Day', numberOfAyahs: 3, revelationType: 'Meccan' },
  { number: 104, name: 'الهُمَزَة', englishName: 'Al-Humazah', englishNameTranslation: 'The Traducer', numberOfAyahs: 9, revelationType: 'Meccan' },
  { number: 105, name: 'الفِيل', englishName: 'Al-Fil', englishNameTranslation: 'The Elephant', numberOfAyahs: 5, revelationType: 'Meccan' },
  { number: 106, name: 'قُرَيْش', englishName: 'Quraysh', englishNameTranslation: 'Quraysh', numberOfAyahs: 4, revelationType: 'Meccan' },
  { number: 107, name: 'المَاعُون', englishName: 'Al-Maun', englishNameTranslation: 'The Small Kindness', numberOfAyahs: 7, revelationType: 'Meccan' },
  { number: 108, name: 'الكَوْثَر', englishName: 'Al-Kawthar', englishNameTranslation: 'The Abundance', numberOfAyahs: 3, revelationType: 'Meccan' },
  { number: 109, name: 'الكَافِرُون', englishName: 'Al-Kafirun', englishNameTranslation: 'The Disbelievers', numberOfAyahs: 6, revelationType: 'Meccan' },
  { number: 110, name: 'النَّصْر', englishName: 'An-Nasr', englishNameTranslation: 'The Divine Support', numberOfAyahs: 3, revelationType: 'Medinan' },
  { number: 111, name: 'المَسَد', englishName: 'Al-Masad', englishNameTranslation: 'The Palm Fiber', numberOfAyahs: 5, revelationType: 'Meccan' },
  { number: 112, name: 'الإِخْلَاص', englishName: 'Al-Ikhlas', englishNameTranslation: 'The Sincerity', numberOfAyahs: 4, revelationType: 'Meccan' },
  { number: 113, name: 'الفَلَق', englishName: 'Al-Falaq', englishNameTranslation: 'The Daybreak', numberOfAyahs: 5, revelationType: 'Meccan' },
  { number: 114, name: 'النَّاس', englishName: 'An-Nas', englishNameTranslation: 'Mankind', numberOfAyahs: 6, revelationType: 'Meccan' },
];

/**
 * Get Audio Recitation URL for a Surah for the selected Qari (defaults to Alafasy).
 */
export function getSurahAudioUrl(surahNumber, reciterId = DEFAULT_RECITER_ID) {
  return getSurahAudioUrlForReciter(surahNumber, reciterId);
}

/**
 * Get Audio Recitation URL for a single Ayah for the selected Qari.
 */
export function getAyahAudioUrl(surahNumber, ayahInSurah, reciterId = DEFAULT_RECITER_ID) {
  return getAyahAudioUrlForReciter(surahNumber, ayahInSurah, reciterId);
}

/**
 * Pre-cached data for Surah Al-Fatihah so it works with zero delay/offline.
 */
export const PRELOADED_FATIHAH = {
  number: 1,
  name: 'سُورَةُ ٱلْفَاتِحَةِ',
  englishName: 'Al-Fatihah',
  englishNameTranslation: 'The Opening',
  revelationType: 'Meccan',
  numberOfAyahs: 7,
  ayahs: [
    { number: 1, numberInSurah: 1, text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', translation: 'In the name of Allah, the Entirely Merciful, the Especially Merciful.' },
    { number: 2, numberInSurah: 2, text: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', translation: '[All] praise is [due] to Allah, Lord of the worlds -' },
    { number: 3, numberInSurah: 3, text: 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', translation: 'The Entirely Merciful, the Especially Merciful,' },
    { number: 4, numberInSurah: 4, text: 'مَٰلِكِ يَوْمِ ٱلدِّينِ', translation: 'Sovereign of the Day of Recompense.' },
    { number: 5, numberInSurah: 5, text: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', translation: 'It is You we worship and You we ask for help.' },
    { number: 6, numberInSurah: 6, text: 'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ', translation: 'Guide us to the straight path -' },
    { number: 7, numberInSurah: 7, text: 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ', translation: 'The path of those upon whom You have bestowed favor, not of those who have evoked [Your] anger or of those who are astray.' },
  ],
};

/**
 * Clean Bismillah prefix from Ayah text.
 * In the Quran API, Bismillah is prepended to Ayah 1 of all Surahs except Surah 1 (where Bismillah is verse 1)
 * and Surah 9 (which has no Bismillah).
 */
export function cleanAyahText(text, surahNumber, ayahNumberInSurah) {
  if (!text) return '';
  const cleaned = sanitizeQuranText(text, { normalizeSukun: false, stripPua: false });
  if (Number(surahNumber) === 1) return cleaned; // In Al-Fatihah, Bismillah is verse 1
  if (Number(ayahNumberInSurah) !== 1) return cleaned; // Only Ayah 1 can have Bismillah prepended

  const words = cleaned.split(/\s+/);
  const strip = (w) => w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/[ٱإآ]/g, 'ا');
  if (words.length >= 4) {
    const w0 = strip(words[0]);
    const w1 = strip(words[1]);
    const w2 = strip(words[2]);
    const w3 = strip(words[3]);
    if (w0 === 'بسم' && (w1 === 'الله' || w1 === 'لله') && w2 === 'الرحمن' && w3 === 'الرحيم') {
      const remainder = words.slice(4).join(' ').trim();
      return remainder || cleaned;
    }
  }
  return cleaned;
}

/**
 * Weighted active word index calculation during audio recitation.
 * Strips combining diacritics for true consonant/madd cadence and compensates for MP3 lead-in/tail silence.
 */
export function getActiveWordIndex(words, currentTime, duration) {
  if (!duration || duration <= 0 || !words || words.length === 0) return -1;

  // Compensate for brief lead-in and trailing silence in Ayah MP3 files
  const leadIn = duration > 1.8 ? 0.18 : 0;
  const tailOut = duration > 1.8 ? 0.35 : 0;
  const effectiveDuration = Math.max(0.4, duration - leadIn - tailOut);
  const adjustedTime = Math.max(0, currentTime - leadIn);
  const progress = Math.min(1, adjustedTime / effectiveDuration);

  const weights = words.map((w) => {
    const base = w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
    const maddCount = (w.match(/[اويىآٰٓ]/g) || []).length;
    return Math.max(1.5, base.length + maddCount * 0.5);
  });

  const totalWeight = weights.reduce((acc, weight) => acc + weight, 0);
  let accumulated = 0;
  const target = progress * totalWeight;
  for (let i = 0; i < words.length; i++) {
    accumulated += weights[i];
    if (accumulated >= target) return i;
  }
  return words.length - 1;
}

/**
 * Available Quran translations & transliteration editions (verified AlQuran Cloud IDs).
 */
export const QURAN_TRANSLATIONS = [
  { id: 'en.sahih', name: 'English (Sahih)', shortLabel: 'English', language: 'en', isRTL: false },
  { id: 'ur.junagarhi', name: 'Urdu (Junagarhi)', shortLabel: 'اردو (جوناگڑھی)', language: 'ur', isRTL: true },
  { id: 'ur.jalandhry', name: 'Urdu (Jalandhry)', shortLabel: 'اردو (جالندہری)', language: 'ur', isRTL: true },
  { id: 'hi.hindi', name: 'Hindi (हिन्दी)', shortLabel: 'हिन्दी', language: 'hi', isRTL: false },
  { id: 'en.yusufali', name: 'English (Yusuf Ali)', shortLabel: 'Yusuf Ali', language: 'en', isRTL: false },
  { id: 'en.transliteration', name: 'Roman English (Pronunciation)', shortLabel: 'Roman English', language: 'tr', isRTL: false },
];

export const DEFAULT_TRANSLATIONS = ['en.sahih'];

/**
 * Fetch and cache individual translation editions for a Surah.
 * Returns { [editionId]: string[] } aligned with the Surah's ayahs array.
 */
export async function fetchSurahTranslations(surahNumber, editionIds = DEFAULT_TRANSLATIONS) {
  const uniqueIds = Array.from(new Set((editionIds || []).filter(Boolean)));
  const result = {};
  const missingIds = [];

  // Preload Al-Fatihah English Sahih cleanly offline
  if (Number(surahNumber) === 1 && uniqueIds.includes('en.sahih')) {
    result['en.sahih'] = PRELOADED_FATIHAH.ayahs.map((a) => a.translation);
  }

  for (const edId of uniqueIds) {
    if (result[edId]) continue;
    const cacheKey = `quran_surah_${surahNumber}_ed_${edId}_v1`;
    try {
      const cached = await getFileCacheItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          result[edId] = parsed;
          continue;
        }
      }
    } catch (_) {}
    missingIds.push(edId);
  }

  if (missingIds.length > 0) {
    try {
      const json = await fetchJsonWithTimeout(
        `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/${missingIds.join(',')}`,
        9000
      );
      const editionsData = Array.isArray(json?.data)
        ? json.data
        : json?.data && json.data.ayahs
        ? [json.data]
        : [];

      for (const edObj of editionsData) {
        const edId = edObj?.edition?.identifier;
        if (!edId || !Array.isArray(edObj.ayahs)) continue;
        const texts = edObj.ayahs.map((a) => a.text || '');
        result[edId] = texts;
        try {
          await setOfflineDataItem(`quran_surah_${surahNumber}_ed_${edId}_v1`, JSON.stringify(texts));
        } catch (_) {}
      }
    } catch (err) {
      console.warn(`Could not fetch editions [${missingIds.join(',')}] for Surah ${surahNumber}:`, err?.message);
    }
  }

  return result;
}

/**
 * Fetch multiple translations for a single Ayah reference (used by the Daily Ayah slider).
 */
export async function fetchAyahTranslations(surahNumber, ayahNumber, editionIds = DEFAULT_TRANSLATIONS) {
  const uniqueIds = Array.from(new Set((editionIds || []).filter(Boolean)));
  const result = {};
  const missingIds = [];

  for (const edId of uniqueIds) {
    const cacheKey = `quran_ayah_${surahNumber}_${ayahNumber}_ed_${edId}_v1`;
    try {
      const cached = await getFileCacheItem(cacheKey);
      if (cached) {
        result[edId] = cached;
        continue;
      }
    } catch (_) {}
    missingIds.push(edId);
  }

  if (missingIds.length > 0) {
    try {
      const response = await fetch(
        `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/editions/${missingIds.join(',')}`
      );
      const json = await response.json();
      const editionsData = Array.isArray(json?.data)
        ? json.data
        : json?.data && json.data.text
        ? [json.data]
        : [];

      for (const edObj of editionsData) {
        const edId = edObj?.edition?.identifier;
        if (!edId || !edObj.text) continue;
        result[edId] = edObj.text.trim();
        try {
          await setFileCacheItem(
            `quran_ayah_${surahNumber}_${ayahNumber}_ed_${edId}_v1`,
            edObj.text.trim()
          );
        } catch (_) {}
      }
    } catch (_) {}
  }

  return result;
}

/**
 * Fetch full Surah text (Arabic Uthmani script + English Translation) with offline caching.
 */
export async function fetchSurahDetails(surahNumber, translationIds = DEFAULT_TRANSLATIONS) {
  let baseSurah = null;

  if (Number(surahNumber) === 1) {
    baseSurah = {
      ...PRELOADED_FATIHAH,
      ayahs: PRELOADED_FATIHAH.ayahs.map((a) => ({
        ...a,
        translations: { 'en.sahih': a.translation },
      })),
    };
  } else {
    const cacheKey = `quran_surah_${surahNumber}_v3`;
    try {
      const cached = await getFileCacheItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.ayahs) && parsed.ayahs.length > 0) {
          baseSurah = parsed;
        }
      }
    } catch (_) {}

    if (!baseSurah) {
      const fetchPrimary = async () => {
        const json = await fetchJsonWithTimeout(
          `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,en.sahih`,
          7000
        );
        if (json.status !== 'OK' || !Array.isArray(json.data) || json.data.length < 2) {
          throw new Error('Primary Surah API returned invalid payload');
        }
        const arabicData = json.data[0];
        const englishData = json.data[1];
        const ayahs = (arabicData.ayahs || []).map((ayah, index) => {
          const cleanedText = cleanAyahText(ayah.text, surahNumber, ayah.numberInSurah);
          const enText = englishData?.ayahs?.[index]?.text || '';
          return {
            number: ayah.number,
            numberInSurah: ayah.numberInSurah,
            text: cleanedText,
            translation: enText,
            translations: { 'en.sahih': enText },
          };
        });
        return {
          number: arabicData.number,
          name: arabicData.name,
          englishName: arabicData.englishName,
          englishNameTranslation: arabicData.englishNameTranslation,
          revelationType: arabicData.revelationType,
          numberOfAyahs: arabicData.numberOfAyahs,
          ayahs,
        };
      };

      const fetchFallback = async () => {
        const [araJson, enJson] = await Promise.all([
          fetchJsonWithTimeout(
            `https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=${surahNumber}`,
            7500
          ),
          fetchJsonWithTimeout(
            `https://api.quran.com/api/v4/quran/translations/20?chapter_number=${surahNumber}`,
            7500
          ).catch(() => null),
        ]);
        const verses = araJson?.verses || [];
        if (!verses.length) throw new Error('Fallback Surah API returned empty verses');
        const transList = enJson?.translations || [];
        const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNumber));
        const ayahs = verses.map((v, idx) => {
          const numInSurah = parseInt(String(v.verse_key || '').split(':')[1], 10) || idx + 1;
          const cleanedText = cleanAyahText(v.text_uthmani || '', surahNumber, numInSurah);
          const enRaw = transList[idx]?.text || '';
          const enText = enRaw
            .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          return {
            number: v.id || numInSurah,
            numberInSurah: numInSurah,
            text: cleanedText,
            translation: enText,
            translations: { 'en.sahih': enText },
          };
        });
        return {
          number: Number(surahNumber),
          name: surahMeta?.name || '',
          englishName: surahMeta?.englishName || `Surah ${surahNumber}`,
          englishNameTranslation: surahMeta?.englishNameTranslation || '',
          revelationType: surahMeta?.revelationType || 'Meccan',
          numberOfAyahs: surahMeta?.numberOfAyahs || ayahs.length,
          ayahs,
        };
      };

      try {
        baseSurah = await raceFirstFulfilled([fetchPrimary(), fetchFallback()]);
        setOfflineDataItem(cacheKey, JSON.stringify(baseSurah)).catch(() => {});
      } catch (err) {
        // Emergency offline fallback from cached Mushaf word pack if available
        try {
          const wordsCached = await getFileCacheItem(`quran_surah_${surahNumber}_indopak_words_v2`);
          if (wordsCached) {
            const parsedVerses = JSON.parse(wordsCached);
            if (Array.isArray(parsedVerses) && parsedVerses.length > 0) {
              const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNumber));
              baseSurah = {
                number: Number(surahNumber),
                name: surahMeta?.name || '',
                englishName: surahMeta?.englishName || `Surah ${surahNumber}`,
                englishNameTranslation: surahMeta?.englishNameTranslation || '',
                revelationType: surahMeta?.revelationType || 'Meccan',
                numberOfAyahs: surahMeta?.numberOfAyahs || parsedVerses.length,
                ayahs: parsedVerses.map((v, idx) => {
                  const numInSurah = v.verse_number || parseInt(String(v.verse_key || '').split(':')[1], 10) || idx + 1;
                  const joined = (v.words || [])
                    .filter((w) => w.char_type_name !== 'end')
                    .map((w) => w.text_uthmani || w.text_indopak || w.text || '')
                    .join(' ')
                    .trim();
                  return {
                    number: v.id || numInSurah,
                    numberInSurah: numInSurah,
                    text: cleanAyahText(joined, surahNumber, numInSurah),
                    translation: '',
                    translations: { 'en.sahih': '' },
                  };
                }),
              };
            }
          }
        } catch (_) {}

        if (!baseSurah) {
          console.error(`Error loading Surah ${surahNumber}:`, err);
          throw err;
        }
      }
    }
  }

  // Merge any additional requested translations (Urdu, Hindi, Transliteration, etc.)
  const requestedIds = Array.isArray(translationIds) && translationIds.length > 0
    ? translationIds
    : DEFAULT_TRANSLATIONS;
  const extraIds = requestedIds.filter((id) => id !== 'en.sahih');

  if (extraIds.length > 0 && baseSurah?.ayahs) {
    const extraMap = await fetchSurahTranslations(surahNumber, extraIds);
    baseSurah = {
      ...baseSurah,
      ayahs: baseSurah.ayahs.map((ayah, index) => {
        const mergedTranslations = {
          'en.sahih': ayah.translation || ayah.translations?.['en.sahih'] || '',
          ...(ayah.translations || {}),
        };
        for (const edId of extraIds) {
          if (extraMap[edId]?.[index]) {
            mergedTranslations[edId] = extraMap[edId][index];
          }
        }
        return {
          ...ayah,
          translations: mergedTranslations,
        };
      }),
    };
  }

  return baseSurah;
}

/**
 * Curated daily Quran Ayahs with authentic Uthmani text and Sahih International English meaning.
 * Rotates automatically every day so users see a fresh Daily Ayah + Meaning each day.
 */
export const DAILY_QURAN_AYAHS = [
  {
    id: '2-152',
    surahNumber: 2,
    surahName: 'Al-Baqarah',
    arabicName: 'البَقَرَة',
    totalAyahs: 286,
    ayahNumber: 152,
    badge: 'Remembrance',
    badgeColor: '#e0ebd7',
    badgeTextColor: '#1b6b3c',
    icon: 'heart-circle',
    iconColor: '#1b6b3c',
    iconBg: '#eaf5ee',
    arabicText: 'فَٱذْكُرُونِىٓ أَذْكُرْكُمْ وَٱشْكُرُوا۟ لِى وَلَا تَكْفُرُونِ',
    title: 'Remember Allah & Be Grateful',
    meaning: 'So remember Me; I will remember you. And be grateful to Me and do not deny Me.',
  },
  {
    id: '94-6',
    surahNumber: 94,
    surahName: 'Ash-Sharh',
    arabicName: 'الشَّرْح',
    totalAyahs: 8,
    ayahNumber: 6,
    badge: 'Ease & Hope',
    badgeColor: '#fef3c7',
    badgeTextColor: '#b45309',
    icon: 'sunny',
    iconColor: '#d97706',
    iconBg: '#fef7ed',
    arabicText: 'إِنَّ مَعَ ٱلْعُسْرِ يُسْرًۭا',
    title: 'Promise of Ease',
    meaning: 'Indeed, with hardship [will be] ease.',
  },
  {
    id: '13-28',
    surahNumber: 13,
    surahName: "Ar-Ra'd",
    arabicName: 'الرَّعْد',
    totalAyahs: 43,
    ayahNumber: 28,
    badge: 'Peace of Heart',
    badgeColor: '#dcfce7',
    badgeTextColor: '#15803d',
    icon: 'leaf',
    iconColor: '#16a34a',
    iconBg: '#f0fdf4',
    arabicText: 'أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ',
    title: 'Tranquility in Dhikr',
    meaning: 'Unquestionably, by the remembrance of Allah hearts are assured.',
  },
  {
    id: '2-201',
    surahNumber: 2,
    surahName: 'Al-Baqarah',
    arabicName: 'البَقَرَة',
    totalAyahs: 286,
    ayahNumber: 201,
    badge: 'Daily Dua',
    badgeColor: '#e0e7ff',
    badgeTextColor: '#3730a3',
    icon: 'sparkles',
    iconColor: '#4f46e5',
    iconBg: '#eef2ff',
    arabicText: 'رَبَّنَآ ءَاتِنَا فِى ٱلدُّنْيَا حَسَنَةًۭ وَفِى ٱلْءَاخِرَةِ حَسَنَةًۭ وَقِنَا عَذَابَ ٱلنَّارِ',
    title: 'Good in Both Worlds',
    meaning: 'Our Lord, give us in this world [that which is] good and in the Hereafter [that which is] good and protect us from the punishment of the Fire.',
  },
  {
    id: '3-139',
    surahNumber: 3,
    surahName: 'Aal-Imran',
    arabicName: 'آل عِمْرَان',
    totalAyahs: 200,
    ayahNumber: 139,
    badge: 'Strength & Faith',
    badgeColor: '#fae8ff',
    badgeTextColor: '#86198f',
    icon: 'shield-checkmark',
    iconColor: '#9333ea',
    iconBg: '#faf5ff',
    arabicText: 'وَلَا تَهِنُوا۟ وَلَا تَحْزَنُوا۟ وَأَنتُمُ ٱلْأَعْلَوْنَ إِن كُنتُم مُّؤْمِنِينَ',
    title: 'Do Not Lose Heart',
    meaning: 'So do not weaken and do not grieve, and you will be superior if you are [true] believers.',
  },
  {
    id: '14-7',
    surahNumber: 14,
    surahName: 'Ibrahim',
    arabicName: 'إِبْرَاهِيم',
    totalAyahs: 52,
    ayahNumber: 7,
    badge: 'Gratitude',
    badgeColor: '#fef9c3',
    badgeTextColor: '#854d0e',
    icon: 'gift',
    iconColor: '#ca8a04',
    iconBg: '#fefce8',
    arabicText: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ',
    title: 'Blessings of Gratitude',
    meaning: 'If you are grateful, I will surely increase you [in favor].',
  },
  {
    id: '20-114',
    surahNumber: 20,
    surahName: 'Ta-Ha',
    arabicName: 'طه',
    totalAyahs: 135,
    ayahNumber: 114,
    badge: 'Knowledge',
    badgeColor: '#e0f2fe',
    badgeTextColor: '#0369a1',
    icon: 'book',
    iconColor: '#0284c7',
    iconBg: '#f0f9ff',
    arabicText: 'وَقُل رَّبِّ زِدْنِى عِلْمًۭا',
    title: 'Dua for Knowledge',
    meaning: 'And say, "My Lord, increase me in knowledge."',
  },
  {
    id: '29-69',
    surahNumber: 29,
    surahName: 'Al-Ankabut',
    arabicName: 'العَنْكَبُوت',
    totalAyahs: 69,
    ayahNumber: 69,
    badge: 'Guidance',
    badgeColor: '#e0ebd7',
    badgeTextColor: '#1b6b3c',
    icon: 'compass',
    iconColor: '#1b6b3c',
    iconBg: '#eaf5ee',
    arabicText: 'وَٱلَّذِينَ جَٰهَدُوا۟ فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا ۚ وَإِنَّ ٱللَّهَ لَمَعَ ٱلْمُحْسِنِينَ',
    title: 'Striving for Allah',
    meaning: 'And those who strive for Us - We will surely guide them to Our ways. And indeed, Allah is with the doers of good.',
  },
  {
    id: '39-53',
    surahNumber: 39,
    surahName: 'Az-Zumar',
    arabicName: 'الزُّمَر',
    totalAyahs: 75,
    ayahNumber: 53,
    badge: 'Mercy of Allah',
    badgeColor: '#dcfce7',
    badgeTextColor: '#15803d',
    icon: 'heart',
    iconColor: '#16a34a',
    iconBg: '#f0fdf4',
    arabicText: 'لَا تَقْنَطُوا۟ مِن رَّحْمَةِ ٱللَّهِ ۚ إِنَّ ٱللَّهَ يَغْفِرُ ٱلذُّنُوبَ جَمِيعًا',
    title: 'Never Despair of Mercy',
    meaning: 'Do not despair of the mercy of Allah. Indeed, Allah forgives all sins. Indeed, it is He who is the Forgiving, the Merciful.',
  },
  {
    id: '55-13',
    surahNumber: 55,
    surahName: 'Ar-Rahman',
    arabicName: 'الرَّحْمَٰن',
    totalAyahs: 78,
    ayahNumber: 13,
    badge: 'Favors of Allah',
    badgeColor: '#fef3c7',
    badgeTextColor: '#b45309',
    icon: 'star',
    iconColor: '#d97706',
    iconBg: '#fef7ed',
    arabicText: 'فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ',
    title: 'Count His Blessings',
    meaning: 'So which of the favors of your Lord would you deny?',
  },
  {
    id: '73-8',
    surahNumber: 73,
    surahName: 'Al-Muzzammil',
    arabicName: 'المُزَّمِّل',
    totalAyahs: 20,
    ayahNumber: 8,
    badge: 'Devotion',
    badgeColor: '#e0e7ff',
    badgeTextColor: '#3730a3',
    icon: 'moon',
    iconColor: '#4f46e5',
    iconBg: '#eef2ff',
    arabicText: 'وَٱذْكُرِ ٱسْمَ رَبِّكَ وَتَبَتَّلْ إِلَيْهِ تَبْتِيلًۭا',
    title: 'Devote Yourself to Allah',
    meaning: 'And remember the name of your Lord and devote yourself to Him with [complete] devotion.',
  },
  {
    id: '93-5',
    surahNumber: 93,
    surahName: 'Ad-Duha',
    arabicName: 'الضُّحَى',
    totalAyahs: 11,
    ayahNumber: 5,
    badge: 'Comfort',
    badgeColor: '#fae8ff',
    badgeTextColor: '#86198f',
    icon: 'sparkles',
    iconColor: '#9333ea',
    iconBg: '#faf5ff',
    arabicText: 'وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰٓ',
    title: 'Promise of Satisfaction',
    meaning: 'And your Lord is going to give you, and you will be satisfied.',
  },
  {
    id: '17-80',
    surahNumber: 17,
    surahName: 'Al-Isra',
    arabicName: 'الإِسْرَاء',
    totalAyahs: 111,
    ayahNumber: 80,
    badge: 'Truth & Support',
    badgeColor: '#e0f2fe',
    badgeTextColor: '#0369a1',
    icon: 'navigate',
    iconColor: '#0284c7',
    iconBg: '#f0f9ff',
    arabicText: 'وَقُل رَّبِّ أَدْخِلْنِى مُدْخَلَ صِدْقٍۢ وَأَخْرِجْنِى مُخْرَجَ صِدْقٍۢ',
    title: 'Enter & Exit with Truth',
    meaning: 'And say, "My Lord, cause me to enter a sound entrance and to exit a sound exit and grant me from Yourself a supporting authority."',
  },
  {
    id: '25-74',
    surahNumber: 25,
    surahName: 'Al-Furqan',
    arabicName: 'الفُرْقَان',
    totalAyahs: 77,
    ayahNumber: 74,
    badge: 'Family Dua',
    badgeColor: '#e0ebd7',
    badgeTextColor: '#1b6b3c',
    icon: 'people',
    iconColor: '#1b6b3c',
    iconBg: '#eaf5ee',
    arabicText: 'رَبَّنَا هَبْ لَنَا مِنْ أَزْوَٰجِنَا وَذُرِّيَّٰتِنَا قُرَّةَ أَعْيُنٍۢ',
    title: 'Righteous Family',
    meaning: 'Our Lord, grant us from among our wives and offspring comfort to our eyes and make us an example for the righteous.',
  },
  {
    id: '65-3',
    surahNumber: 65,
    surahName: 'At-Talaq',
    arabicName: 'الطَّلَاق',
    totalAyahs: 12,
    ayahNumber: 3,
    badge: 'Tawakkul',
    badgeColor: '#fef9c3',
    badgeTextColor: '#854d0e',
    icon: 'shield',
    iconColor: '#ca8a04',
    iconBg: '#fefce8',
    arabicText: 'وَمَن يَتَوَكَّلْ عَلَى ٱللَّهِ فَهُوَ حَسْبُهُۥٓ',
    title: 'Trust in Allah',
    meaning: 'And whoever relies upon Allah - then He is sufficient for him.',
  },
  {
    id: '103-3',
    surahNumber: 103,
    surahName: 'Al-Asr',
    arabicName: 'العَصْر',
    totalAyahs: 3,
    ayahNumber: 3,
    badge: 'Success Path',
    badgeColor: '#dcfce7',
    badgeTextColor: '#15803d',
    icon: 'checkmark-circle',
    iconColor: '#16a34a',
    iconBg: '#f0fdf4',
    arabicText: 'إِلَّا ٱلَّذِينَ ءَامَنُوا۟ وَعَمِلُوا۟ ٱلصَّٰلِحَٰتِ وَتَوَاصَوْا۟ بِٱلْحَقِّ وَتَوَاصَوْا۟ بِٱلصَّبْرِ',
    title: 'Faith, Good Deeds & Patience',
    meaning: 'Except for those who have believed and done righteous deeds and advised each other to truth and advised each other to patience.',
  },
];

/**
 * Format local YYYY-MM-DD key and human-readable short date (e.g., "Nov 25").
 */
function getTodayKeys(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const startOfYear = new Date(year, 0, 0);
  const diff = date - startOfYear;
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    dateKey: `${year}-${month}-${day}`,
    shortDate: `${months[date.getMonth()]} ${date.getDate()}`,
    daySeed: year * 366 + dayOfYear,
  };
}

/**
 * Build today's rotating Quran slider items (Daily Ayah on Slide 1 + 5 distinct featured Ayahs).
 * Every slide includes the Arabic Ayah text and its English meaning.
 */
export function getDailyQuranSlides(date = new Date()) {
  const { shortDate, daySeed } = getTodayKeys(date);
  const len = DAILY_QURAN_AYAHS.length;
  const slides = [];
  const usedIds = new Set();

  for (let i = 0; i < 6 && slides.length < 6; i++) {
    // Spread indices across the pool so adjacent slides always feature different themes & Surahs
    let idx = (daySeed + i * 3) % len;
    while (usedIds.has(DAILY_QURAN_AYAHS[idx].id)) {
      idx = (idx + 1) % len;
    }
    const base = DAILY_QURAN_AYAHS[idx];
    usedIds.add(base.id);

    slides.push({
      ...base,
      arabicText: sanitizeQuranText(base.arabicText),
      badge: i === 0 ? `Daily Ayah • ${shortDate}` : base.badge,
      buttonText: `Read Surah ${base.surahNumber}`,
    });
  }

  return slides;
}

/**
 * Fetch a fresh Daily Ayah from AlQuran Cloud API for today's date (cached per day),
 * falling back cleanly to today's rotated DAILY_QURAN_AYAHS item when offline or if verse is overly long.
 */
export async function fetchDailyAyah(date = new Date()) {
  const { dateKey, shortDate, daySeed } = getTodayKeys(date);
  const cacheKey = `quran_daily_ayah_${dateKey}_v1`;

  try {
    const cached = await getFileCacheItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed?.arabicText) parsed.arabicText = sanitizeQuranText(parsed.arabicText);
      return parsed;
    }
  } catch (_) {}

  // Deterministic daily global Ayah across 6236 ayahs
  const globalAyahNum = ((daySeed * 73) % 6236) + 1;

  try {
    const response = await fetch(
      `https://api.alquran.cloud/v1/ayah/${globalAyahNum}/editions/quran-uthmani,en.sahih`
    );
    const json = await response.json();

    if (json?.status === 'OK' && Array.isArray(json.data) && json.data.length >= 2) {
      const ar = json.data[0];
      const en = json.data[1];
      const cleanedArabic = cleanAyahText(ar.text, ar.surah?.number, ar.numberInSurah);
      const meaning = (en.text || '').trim();

      // Only override Slide 1 with live random Ayah if it fits cleanly in a card (concise & readable)
      if (cleanedArabic && meaning && cleanedArabic.length <= 220 && meaning.length <= 240) {
        const liveDaily = {
          id: `daily-${dateKey}-${ar.surah?.number}-${ar.numberInSurah}`,
          surahNumber: ar.surah?.number,
          surahName: ar.surah?.englishName || `Surah ${ar.surah?.number}`,
          arabicName: ar.surah?.name || '',
          totalAyahs: ar.surah?.numberOfAyahs || 1,
          ayahNumber: ar.numberInSurah,
          badge: `Daily Ayah • ${shortDate}`,
          badgeColor: '#e0ebd7',
          badgeTextColor: '#1b6b3c',
          icon: 'heart-circle',
          iconColor: '#1b6b3c',
          iconBg: '#eaf5ee',
          arabicText: cleanedArabic,
          title: `Surah ${ar.surah?.englishName || ar.surah?.number} (${ar.surah?.number}:${ar.numberInSurah})`,
          meaning,
          buttonText: `Read Surah ${ar.surah?.number}`,
        };

        try {
          await setFileCacheItem(cacheKey, JSON.stringify(liveDaily));
        } catch (_) {}

        return liveDaily;
      }
    }
  } catch (_) {}

  return getDailyQuranSlides(date)[0];
}

