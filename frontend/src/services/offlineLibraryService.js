import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { cleanAyahText, SURAHS_LIST } from '../data/quranData';
import { DUAS_LIST } from '../data/duaData';
import { HADITH_BOOKS } from '../data/hadithBooks';
import {
  getOfflineBooksManifest,
  downloadBookOffline,
  deleteOfflineBook,
  fetchHadithInfo,
} from './hadithService';
import { setOfflineDataItem } from './fileCacheService';
import { DEFAULT_TAFSEER_ID, TAFSEER_EDITIONS, formatTafseerText } from './tafseerService';

const OFFLINE_LIB_ROOT = FileSystem?.documentDirectory
  ? `${FileSystem.documentDirectory}jamat_offline/`
  : null;
const MANIFEST_PATH = OFFLINE_LIB_ROOT ? `${OFFLINE_LIB_ROOT}library_manifest.json` : null;
// Shared device-wide AsyncStorage mirror so ALL accounts logged in on this phone see offline packs immediately.
// Intentionally NOT prefixed with quran_* heavy cache prefixes and NEVER removed on logout.
const SHARED_MANIFEST_STORAGE_KEY = 'shared_offline_library_manifest_v1';
const DUA_AUDIO_DIR = OFFLINE_LIB_ROOT ? `${OFFLINE_LIB_ROOT}dua_audio/` : null;

async function ensureDir(dirUri) {
  if (!dirUri) return false;
  try {
    const info = await FileSystem.getInfoAsync(dirUri);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
    }
    return true;
  } catch (_) {
    return false;
  }
}

async function fetchJsonSafe(url, timeoutMs = 25000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function duaAudioFileName(audioUrl) {
  const clean = String(audioUrl || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  return clean.slice(-80) || 'dua.mp3';
}

export async function resolveDuaAudioUri(audioUrl) {
  if (!audioUrl || !DUA_AUDIO_DIR) return audioUrl;
  const localPath = `${DUA_AUDIO_DIR}${duaAudioFileName(audioUrl)}`;
  try {
    const info = await FileSystem.getInfoAsync(localPath);
    if (info.exists && (info.size || 0) > 1000) {
      return localPath;
    }
  } catch (_) {}
  return audioUrl;
}

export async function getOfflineLibraryManifest() {
  let diskManifest = {};
  let sharedManifest = {};

  if (MANIFEST_PATH) {
    try {
      const info = await FileSystem.getInfoAsync(MANIFEST_PATH);
      if (info.exists) {
        const raw = await FileSystem.readAsStringAsync(MANIFEST_PATH);
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') diskManifest = parsed;
      }
    } catch (_) {}
  }

  try {
    const rawShared = await AsyncStorage.getItem(SHARED_MANIFEST_STORAGE_KEY);
    if (rawShared) {
      const parsed = JSON.parse(rawShared);
      if (parsed && typeof parsed === 'object') sharedManifest = parsed;
    }
  } catch (_) {}

  const merged = { ...sharedManifest, ...diskManifest };

  // Self-heal: if permanent Quran files exist on disk (downloaded under another account on this phone),
  // restore quranText downloaded flag automatically so no account ever needs to re-download.
  if (!merged.quranText?.downloaded && OFFLINE_LIB_ROOT) {
    try {
      const [s1, s114] = await Promise.all([
        FileSystem.getInfoAsync(`${OFFLINE_LIB_ROOT}quran_surah_1_v3.txt`),
        FileSystem.getInfoAsync(`${OFFLINE_LIB_ROOT}quran_surah_114_v3.txt`),
      ]);
      if (s1.exists && s114.exists) {
        merged.quranText = {
          downloaded: true,
          surahsCount: 114,
          editionsCount: 5,
          sizeBytes: merged.quranText?.sizeBytes || 0,
          downloadedAt: new Date().toISOString(),
        };
        saveOfflineLibraryManifest(merged).catch(() => {});
      }
    } catch (_) {}
  } else if (merged.quranText?.downloaded && !diskManifest.quranText?.downloaded) {
    // Sync recovered AsyncStorage mirror back to disk manifest
    saveOfflineLibraryManifest(merged).catch(() => {});
  }

  return merged;
}

async function saveOfflineLibraryManifest(manifest) {
  const safe = manifest || {};
  try {
    await AsyncStorage.setItem(SHARED_MANIFEST_STORAGE_KEY, JSON.stringify(safe));
  } catch (_) {}
  if (!MANIFEST_PATH) return;
  try {
    await ensureDir(OFFLINE_LIB_ROOT);
    await FileSystem.writeAsStringAsync(MANIFEST_PATH, JSON.stringify(safe));
  } catch (_) {}
}

export async function getOfflineLibraryStatus() {
  const [libManifest, hadithManifest] = await Promise.all([
    getOfflineLibraryManifest(),
    getOfflineBooksManifest(),
  ]);

  const hadithCount = Object.keys(hadithManifest || {}).length;
  const hadithBytes = Object.values(hadithManifest || {}).reduce(
    (sum, e) => sum + (Number(e?.sizeBytes) || 0),
    0
  );

  return {
    quranText: libManifest.quranText || null,
    quranMushaf: libManifest.quranMushaf || null,
    quranTafseer: libManifest.quranTafseer || null,
    duaText: {
      downloaded: true,
      count: DUAS_LIST.length,
      builtIn: true,
    },
    duaAudio: libManifest.duaAudio || null,
    hadith: {
      downloadedCount: hadithCount,
      totalCount: HADITH_BOOKS.length,
      allDownloaded: hadithCount >= HADITH_BOOKS.length,
      sizeBytes: hadithBytes,
      manifest: hadithManifest || {},
    },
  };
}

/**
 * Downloads all 114 Surahs (Arabic Uthmani + English + Urdu Jalandhari + Urdu Junagarhi + Roman)
 * into permanent documentDirectory storage in just 5 whole-Quran HTTP calls.
 */
export async function downloadFullQuranTextOffline(onProgress, cancelRef) {
  if (!OFFLINE_LIB_ROOT) throw new Error('Offline storage unavailable');

  const editions = [
    { id: 'quran-uthmani', label: 'Arabic Uthmani' },
    { id: 'en.sahih', label: 'English (Sahih)' },
    { id: 'ur.jalandhry', label: 'Urdu (Jalandhari)' },
    { id: 'ur.junagarhi', label: 'Urdu (Junagarhi)' },
    { id: 'en.transliteration', label: 'Roman English' },
  ];

  const fetched = {};
  for (let i = 0; i < editions.length; i += 1) {
    if (cancelRef?.current) throw new Error('Cancelled');
    const ed = editions[i];
    onProgress?.(
      Math.round((i / editions.length) * 55) + 5,
      `Downloading ${ed.label}...`
    );
    const json = await fetchJsonSafe(`https://api.alquran.cloud/v1/quran/${ed.id}`, 45000);
    if (!json?.data?.surahs || json.data.surahs.length < 114) {
      throw new Error(`Incomplete Quran payload for ${ed.label}`);
    }
    fetched[ed.id] = json.data.surahs;
  }

  let totalBytes = 0;
  for (let idx = 0; idx < 114; idx += 1) {
    if (cancelRef?.current) throw new Error('Cancelled');
    const surahNumber = idx + 1;
    const araSurah = fetched['quran-uthmani'][idx];
    const enSurah = fetched['en.sahih'][idx];
    const meta = SURAHS_LIST[idx] || {};

    const ayahs = (araSurah?.ayahs || []).map((a, aIdx) => {
      const cleaned = cleanAyahText(a.text, surahNumber, a.numberInSurah);
      const enText = enSurah?.ayahs?.[aIdx]?.text || '';
      return {
        number: a.number,
        numberInSurah: a.numberInSurah,
        text: cleaned,
        translation: enText,
        translations: { 'en.sahih': enText },
      };
    });

    const basePayload = JSON.stringify({
      number: surahNumber,
      name: araSurah?.name || meta.name || '',
      englishName: araSurah?.englishName || meta.englishName || `Surah ${surahNumber}`,
      englishNameTranslation:
        araSurah?.englishNameTranslation || meta.englishNameTranslation || '',
      revelationType: araSurah?.revelationType || meta.revelationType || 'Meccan',
      numberOfAyahs: araSurah?.ayahs?.length || meta.numberOfAyahs || ayahs.length,
      ayahs,
    });
    totalBytes += basePayload.length;
    await setOfflineDataItem(`quran_surah_${surahNumber}_v3`, basePayload);

    for (const extraEd of ['en.sahih', 'ur.jalandhry', 'ur.junagarhi', 'en.transliteration']) {
      const texts = (fetched[extraEd][idx]?.ayahs || []).map((a) => a.text || '');
      const edStr = JSON.stringify(texts);
      totalBytes += edStr.length;
      await setOfflineDataItem(`quran_surah_${surahNumber}_ed_${extraEd}_v1`, edStr);
    }

    if (idx % 6 === 0) {
      onProgress?.(
        60 + Math.round(((idx + 1) / 114) * 38),
        `Saving Surah ${surahNumber}/114 offline...`
      );
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const manifest = await getOfflineLibraryManifest();
  manifest.quranText = {
    downloaded: true,
    surahsCount: 114,
    editionsCount: editions.length,
    sizeBytes: totalBytes,
    downloadedAt: new Date().toISOString(),
  };
  await saveOfflineLibraryManifest(manifest);
  onProgress?.(100, 'Full Quran Text & Translations saved offline!');
  return manifest.quranText;
}

/* 15-Line & 13-Line Mushaf offline downloader commented out per user request
export async function downloadFullMushafOffline(onProgress, cancelRef) {
  if (!OFFLINE_LIB_ROOT) throw new Error('Offline storage unavailable');

  const pageVersesMap = new Map(); // page -> Map<verse_key, verseObj>
  const surahVersesMap = new Map(); // surahNumber -> verseObj[]
  let totalBytes = 0;

  for (let juz = 1; juz <= 30; juz += 1) {
    if (cancelRef?.current) throw new Error('Cancelled');
    onProgress?.(
      Math.round(((juz - 1) / 30) * 78) + 2,
      `Downloading Mushaf Para ${juz}/30...`
    );

    let page = 1;
    let totalPages = 1;
    const juzVerses = [];

    while (page <= totalPages) {
      if (cancelRef?.current) throw new Error('Cancelled');
      const json = await fetchJsonSafe(
        `https://api.quran.com/api/v4/verses/by_juz/${juz}?words=true&word_fields=text_indopak,text_uthmani,line_number,page_number&per_page=150&page=${page}`,
        25000
      );
      if (Array.isArray(json?.verses)) {
        juzVerses.push(...json.verses);
      }
      totalPages = json?.pagination?.total_pages || 1;
      page += 1;
    }

    const juzStr = JSON.stringify(juzVerses);
    totalBytes += juzStr.length;
    await setOfflineDataItem(`quran_juz_${juz}_indopak_words_v2`, juzStr);

    // Distribute words/verses into 15-line page buckets & 13-line surah buckets
    for (const v of juzVerses) {
      const sNum = parseInt(String(v.verse_key || '1:1').split(':')[0], 10) || 1;
      if (!surahVersesMap.has(sNum)) surahVersesMap.set(sNum, []);
      surahVersesMap.get(sNum).push(v);

      const wordsByPage = new Map();
      for (const w of v.words || []) {
        const pg = Number(w.page_number || v.page_number || 1);
        if (!wordsByPage.has(pg)) wordsByPage.set(pg, []);
        wordsByPage.get(pg).push(w);
      }
      if (wordsByPage.size === 0 && v.page_number) {
        wordsByPage.set(Number(v.page_number), v.words || []);
      }

      wordsByPage.forEach((pgWords, pgNum) => {
        if (!pageVersesMap.has(pgNum)) pageVersesMap.set(pgNum, []);
        pageVersesMap.get(pgNum).push({
          ...v,
          words: pgWords,
        });
      });
    }
  }

  onProgress?.(82, 'Indexing 604 Mushaf pages offline...');
  let pageCount = 0;
  for (const [pgNum, pgVerses] of pageVersesMap.entries()) {
    if (cancelRef?.current) throw new Error('Cancelled');
    const pgStr = JSON.stringify(pgVerses);
    totalBytes += pgStr.length;
    await setOfflineDataItem(`quran_mushaf15_p_${pgNum}_v2`, pgStr);
    pageCount += 1;
    if (pageCount % 30 === 0) {
      onProgress?.(82 + Math.round((pageCount / 604) * 14), `Saving page ${pageCount}/604...`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  for (const [sNum, sVerses] of surahVersesMap.entries()) {
    if (cancelRef?.current) throw new Error('Cancelled');
    const sStr = JSON.stringify(sVerses);
    totalBytes += sStr.length;
    await setOfflineDataItem(`quran_surah_${sNum}_indopak_words_v2`, sStr);
  }

  const manifest = await getOfflineLibraryManifest();
  manifest.quranMushaf = {
    downloaded: true,
    pagesCount: pageCount,
    juzCount: 30,
    sizeBytes: totalBytes,
    downloadedAt: new Date().toISOString(),
  };
  await saveOfflineLibraryManifest(manifest);
  onProgress?.(100, 'Full 15-Line & 13-Line Mushaf saved offline!');
  return manifest.quranMushaf;
}
*/

/**
 * Downloads a complete Tafseer edition (all 114 Surahs) using per-Surah JSON packs.
 */
export async function downloadFullTafseerOffline(editionId = DEFAULT_TAFSEER_ID, onProgress, cancelRef) {
  if (!OFFLINE_LIB_ROOT) throw new Error('Offline storage unavailable');

  const edMeta = TAFSEER_EDITIONS.find((e) => e.id === editionId) || TAFSEER_EDITIONS[0];
  const fetchSlug = edMeta.sourceSlug || edMeta.id;
  let totalBytes = 0;

  for (let s = 1; s <= 114; s += 1) {
    if (cancelRef?.current) throw new Error('Cancelled');
    try {
      const json = await fetchJsonSafe(
        `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@latest/tafsir/${fetchSlug}/${s}.json`,
        15000
      );
      const ayahsArr = Array.isArray(json?.ayahs) ? json.ayahs : [];
      const map = {};
      for (const entry of ayahsArr) {
        const aNum = String(entry.ayah || entry.numberInSurah || '');
        if (!aNum) continue;
        map[aNum] = formatTafseerText(entry.text || '');
      }
      const str = JSON.stringify(map);
      totalBytes += str.length;
      await setOfflineDataItem(`quran_tafseer_surah_${fetchSlug}_${s}_v1`, str);
    } catch (_) {
      // Skip any missing individual surah entry cleanly
    }

    if (s % 3 === 0 || s === 114) {
      onProgress?.(
        Math.round((s / 114) * 100),
        `Downloading Tafseer (${edMeta.label}) Surah ${s}/114...`
      );
    }
  }

  const manifest = await getOfflineLibraryManifest();
  manifest.quranTafseer = {
    downloaded: true,
    editionId: edMeta.id,
    label: edMeta.label,
    surahsCount: 114,
    sizeBytes: totalBytes,
    downloadedAt: new Date().toISOString(),
  };
  await saveOfflineLibraryManifest(manifest);
  return manifest.quranTafseer;
}

/**
 * Downloads all Dua audio recitations locally into documentDirectory for 100% offline playback.
 */
export async function downloadAllDuaAudioOffline(onProgress, cancelRef) {
  if (!DUA_AUDIO_DIR) throw new Error('Offline storage unavailable');
  await ensureDir(DUA_AUDIO_DIR);

  const uniqueUrls = Array.from(
    new Set(DUAS_LIST.map((d) => d.audioUrl).filter(Boolean))
  );
  let totalBytes = 0;
  let downloadedCount = 0;

  for (let i = 0; i < uniqueUrls.length; i += 6) {
    if (cancelRef?.current) throw new Error('Cancelled');
    const batch = uniqueUrls.slice(i, i + 6);
    await Promise.all(
      batch.map(async (url) => {
        const dest = `${DUA_AUDIO_DIR}${duaAudioFileName(url)}`;
        try {
          const existing = await FileSystem.getInfoAsync(dest);
          if (existing.exists && (existing.size || 0) > 1000) {
            totalBytes += existing.size || 0;
            downloadedCount += 1;
          } else {
            const dl = await FileSystem.downloadAsync(url, dest);
            if (dl.status >= 200 && dl.status < 400) {
              const info = await FileSystem.getInfoAsync(dest);
              totalBytes += info.size || 0;
              downloadedCount += 1;
            }
          }
        } catch (_) {}
      })
    );

    const doneSoFar = Math.min(uniqueUrls.length, i + batch.length);
    onProgress?.(
      Math.round((doneSoFar / uniqueUrls.length) * 100),
      `Downloading Dua Audio ${doneSoFar}/${uniqueUrls.length}...`
    );
  }

  const manifest = await getOfflineLibraryManifest();
  manifest.duaAudio = {
    downloaded: downloadedCount > 0,
    count: downloadedCount,
    total: uniqueUrls.length,
    sizeBytes: totalBytes,
    downloadedAt: new Date().toISOString(),
  };
  await saveOfflineLibraryManifest(manifest);
  return manifest.duaAudio;
}

/**
 * Downloads all 10 Hadith books offline (cancels cleanly between books if requested).
 */
export async function downloadAllHadithBooksWithCancel(onProgress, cancelRef) {
  await fetchHadithInfo();
  const existing = await getOfflineBooksManifest();
  const total = HADITH_BOOKS.length;

  for (let i = 0; i < total; i += 1) {
    if (cancelRef?.current) throw new Error('Cancelled');
    const book = HADITH_BOOKS[i];
    if (!existing[book.id]) {
      await downloadBookOffline(book.id, (bkPct) => {
        const pct = Math.round(((i + bkPct / 100) / total) * 100);
        onProgress?.(pct, `Downloading ${book.shortName} (${book.urduTitle}) ${bkPct}%`);
      });
    } else {
      onProgress?.(
        Math.round(((i + 1) / total) * 100),
        `Verified ${book.shortName} offline (${i + 1}/${total})`
      );
    }
  }
  return getOfflineBooksManifest();
}

export async function clearOfflinePack(packKey) {
  const manifest = await getOfflineLibraryManifest();
  if (packKey === 'duaAudio' && DUA_AUDIO_DIR) {
    await FileSystem.deleteAsync(DUA_AUDIO_DIR, { idempotent: true }).catch(() => {});
    delete manifest.duaAudio;
    await saveOfflineLibraryManifest(manifest);
    return;
  }
  if (packKey === 'hadith') {
    for (const book of HADITH_BOOKS) {
      await deleteOfflineBook(book.id);
    }
    return;
  }
  if (OFFLINE_LIB_ROOT) {
    try {
      const files = await FileSystem.readDirectoryAsync(OFFLINE_LIB_ROOT);
      const prefixes =
        packKey === 'quranText'
          ? ['quran_surah_']
          : packKey === 'quranMushaf'
            ? ['quran_mushaf15_p_', 'quran_juz_']
            : packKey === 'quranTafseer'
              ? ['quran_tafseer_']
              : [];
      for (const f of files || []) {
        if (
          prefixes.some((p) => f.startsWith(p)) &&
          !(packKey === 'quranText' && f.includes('_indopak_words_'))
        ) {
          await FileSystem.deleteAsync(`${OFFLINE_LIB_ROOT}${f}`, { idempotent: true }).catch(() => {});
        }
        if (packKey === 'quranMushaf' && f.includes('_indopak_words_')) {
          await FileSystem.deleteAsync(`${OFFLINE_LIB_ROOT}${f}`, { idempotent: true }).catch(() => {});
        }
      }
    } catch (_) {}
  }
  delete manifest[packKey];
  await saveOfflineLibraryManifest(manifest);
}

/**
 * Master one-tap downloader for ALL Islamic content:
 * Full Quran (114 Surahs + Translations + 604-page Mushaf), Full 10 Hadith Books,
 * Selected Tafseer, and Full Dua Audio.
 */
export async function downloadCompleteIslamicLibrary(
  { includeTafseer = true, tafseerEditionId = DEFAULT_TAFSEER_ID } = {},
  onStatus,
  cancelRef
) {
  const status = await getOfflineLibraryStatus();

  if (!status.quranText?.downloaded) {
    await downloadFullQuranTextOffline(
      (pct, msg) => onStatus?.({ stage: 'Quran Text', percent: pct, message: msg }),
      cancelRef
    );
  }

  /* 15/13-Line Mushaf offline step commented out
  if (!status.quranMushaf?.downloaded) {
    await downloadFullMushafOffline(
      (pct, msg) => onStatus?.({ stage: '15/13-Line Mushaf', percent: pct, message: msg }),
      cancelRef
    );
  }
  */

  if (!status.duaAudio?.downloaded) {
    await downloadAllDuaAudioOffline(
      (pct, msg) => onStatus?.({ stage: 'Dua Audio', percent: pct, message: msg }),
      cancelRef
    );
  }

  if (!status.hadith?.allDownloaded) {
    await downloadAllHadithBooksWithCancel(
      (pct, msg) => onStatus?.({ stage: 'All 10 Hadith Books', percent: pct, message: msg }),
      cancelRef
    );
  }

  if (includeTafseer && !status.quranTafseer?.downloaded) {
    await downloadFullTafseerOffline(
      tafseerEditionId,
      (pct, msg) => onStatus?.({ stage: 'Quran Tafseer', percent: pct, message: msg }),
      cancelRef
    );
  }

  onStatus?.({ stage: 'Complete', percent: 100, message: 'All Quran, Hadees & Dua saved offline!' });
  return getOfflineLibraryStatus();
}
