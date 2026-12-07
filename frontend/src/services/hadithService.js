import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getHadithBookById, HADITH_BOOKS } from '../data/hadithBooks';
import { getChapterUrduTitle } from '../data/hadithChapterTitles';
import { HADITH_OFFLINE_SECTIONS_META } from '../data/hadithOfflineMetadata';
import { getFileCacheItem, setFileCacheItem, setOfflineDataItem } from './fileCacheService';
import { transliterateUrduToRoman } from '../utils/romanTransliterator';

const HADITH_CDN_BASE = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1';
const INFO_CACHE_KEY = 'hadith_api_info_v1';
const OFFLINE_ROOT = FileSystem?.documentDirectory
  ? `${FileSystem.documentDirectory}hadith_offline/`
  : null;
const OFFLINE_MANIFEST_PATH = OFFLINE_ROOT ? `${OFFLINE_ROOT}manifest.json` : null;

const ZAEEF_GRADE_REGEX = /da['’]?if|dha['’]?if|zaeef|za['’]?if|weak|mawdu|maudu|munkar|matruk|batil|shadh/i;

export function classifyHadithAuthenticity(hadith, bookMeta) {
  const grades = Array.isArray(hadith?.grades) ? hadith.grades : [];

  if (bookMeta?.allSahih) {
    return {
      isZaeef: false,
      status: 'sahih',
      label: 'Sahih (Authentic)',
      grades: grades.length ? grades : [{ name: 'Consensus', grade: 'Sahih' }],
    };
  }

  const weakMatches = grades.filter((g) => ZAEEF_GRADE_REGEX.test(String(g?.grade || '')));
  if (weakMatches.length > 0) {
    return {
      isZaeef: true,
      status: 'zaeef',
      label: `Zaeef / Weak (${weakMatches[0].grade})`,
      grades,
    };
  }

  if (grades.length > 0) {
    return {
      isZaeef: false,
      status: 'sahih',
      label: String(grades[0]?.grade || 'Authentic'),
      grades,
    };
  }

  return {
    isZaeef: false,
    status: 'authentic',
    label: 'Classical Narration',
    grades: [],
  };
}

function normalizeHadithRecord({
  engItem,
  urdItem,
  araItem,
  bookMeta,
  sectionTitle,
  sectionUrduTitle,
  index,
}) {
  const base = engItem || urdItem || araItem || {};
  const hadithNumber = base.hadithnumber ?? index + 1;
  const arabicNumber = base.arabicnumber ?? hadithNumber;
  const reference = base.reference || {};
  const engText = String(engItem?.text || '').trim();
  const urdText = String(urdItem?.text || '').trim();
  const araText = String(araItem?.text || '').trim();

  // Only derive initial Roman text from Urdu translation (never from Arabic Hadith)
  const romanText = urdText ? transliterateUrduToRoman(urdText) : '';

  const mergedForGrade = {
    grades:
      (engItem?.grades?.length ? engItem.grades : null) ||
      (urdItem?.grades?.length ? urdItem.grades : null) ||
      (araItem?.grades?.length ? araItem.grades : null) ||
      [],
  };
  const authenticity = classifyHadithAuthenticity(mergedForGrade, bookMeta);

  const refBook = reference.book ?? '-';
  const refHadith = reference.hadith ?? hadithNumber;
  const referenceLine = `${bookMeta.name} • Book ${refBook}, Hadith ${refHadith}`;
  const urduBookName = bookMeta.urduTitle || bookMeta.name;
  const resolvedSectionUrdu = sectionUrduTitle || getChapterUrduTitle(sectionTitle, bookMeta);
  const urduReferenceLine = `${urduBookName} • کتاب ${refBook}، حدیث ${refHadith}`;

  return {
    id: `${bookMeta.id}-${hadithNumber}-${index}`,
    bookId: bookMeta.id,
    bookName: bookMeta.name,
    bookUrduName: urduBookName,
    sectionTitle: sectionTitle || '',
    sectionUrduTitle: resolvedSectionUrdu,
    hadithNumber,
    arabicNumber,
    reference: { book: refBook, hadith: refHadith },
    referenceLine,
    urduReferenceLine,
    englishText: engText,
    urduText: urdText,
    arabicText: araText,
    romanText,
    romanSourceType: romanText ? 'urdu' : 'pending_english',
    authenticity,
  };
}

/**
 * Translates an English Hadith into natural Roman Urdu/English via Urdu translation + transliteration.
 * Never uses Arabic Hadith as source, and caches results permanently offline.
 */
export async function translateEnglishHadithToRoman(hadithId, englishText) {
  const cleanEng = String(englishText || '').replace(/\s+/g, ' ').trim();
  if (!hadithId || !cleanEng) return '';

  const cacheKey = `hadith_roman_from_en_${hadithId}_v1`;
  try {
    const cached = await getFileCacheItem(cacheKey);
    if (cached) return cached;
  } catch (_) {}

  try {
    // Split long Hadith English paragraphs (> 900 chars) cleanly so query string stays valid
    const snippet = cleanEng.slice(0, 1400);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ur&dt=t&q=${encodeURIComponent(
      snippet
    )}`;
    const res = await fetch(url);
    if (!res.ok) return '';
    const json = await res.json();
    const translatedUrdu = Array.isArray(json?.[0])
      ? json[0].map((seg) => seg?.[0] || '').join('')
      : '';
    if (!translatedUrdu.trim()) return '';
    const roman = transliterateUrduToRoman(translatedUrdu.trim());
    if (roman) {
      setOfflineDataItem(cacheKey, roman).catch(() => {});
    }
    return roman;
  } catch (_) {
    return '';
  }
}

export async function hydrateCachedEnglishRoman(items = []) {
  if (!Array.isArray(items) || items.length === 0) return items;
  return Promise.all(
    items.map(async (item) => {
      if (item.romanSourceType === 'english' && item.romanText) return item;
      try {
        const cached = await getFileCacheItem(`hadith_roman_from_en_${item.id}_v1`);
        if (cached) {
          return { ...item, romanText: cached, romanSourceType: 'english' };
        }
      } catch (_) {}
      return item;
    })
  );
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

async function ensureOfflineRoot() {
  if (!OFFLINE_ROOT) return false;
  try {
    const info = await FileSystem.getInfoAsync(OFFLINE_ROOT);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(OFFLINE_ROOT, { intermediates: true });
    }
    return true;
  } catch (_) {
    return false;
  }
}

export async function getOfflineBooksManifest() {
  if (!OFFLINE_MANIFEST_PATH) return {};
  try {
    const info = await FileSystem.getInfoAsync(OFFLINE_MANIFEST_PATH);
    if (!info.exists) return {};
    const raw = await FileSystem.readAsStringAsync(OFFLINE_MANIFEST_PATH);
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

async function saveOfflineBooksManifest(manifest) {
  if (!OFFLINE_MANIFEST_PATH) return;
  try {
    await ensureOfflineRoot();
    await FileSystem.writeAsStringAsync(OFFLINE_MANIFEST_PATH, JSON.stringify(manifest || {}));
  } catch (_) {}
}

export async function fetchHadithInfo() {
  try {
    const cached = await getFileCacheItem(INFO_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}

  const fresh = await fetchJsonSafe(`${HADITH_CDN_BASE}/info.json`);
  if (fresh && typeof fresh === 'object') {
    setOfflineDataItem(INFO_CACHE_KEY, JSON.stringify(fresh)).catch(() => {});
    return fresh;
  }

  // Full offline fallback bundled for all 10 books
  const fallback = {};
  Object.keys(HADITH_OFFLINE_SECTIONS_META || {}).forEach((bk) => {
    fallback[bk] = { metadata: HADITH_OFFLINE_SECTIONS_META[bk] };
  });
  return fallback;
}

export async function fetchHadithBookSections(bookId) {
  const bookMeta = getHadithBookById(bookId);
  const bundledMeta = HADITH_OFFLINE_SECTIONS_META?.[bookId] || {};
  let meta = bundledMeta;

  try {
    const allInfo = await fetchHadithInfo();
    const remoteMeta = allInfo?.[bookId]?.metadata;
    if (remoteMeta?.sections && Object.keys(remoteMeta.sections).length > 0) {
      meta = remoteMeta;
    }
  } catch (_) {}

  const sectionsMap = meta.sections || {};
  const detailsMap = meta.section_details || meta.section_detail || {};

  const entries = Object.keys(sectionsMap)
    .map((key) => {
      const num = Number(key);
      const rawTitle = String(sectionsMap[key] || '').trim();
      const title = rawTitle || (key === '0' ? 'Introduction' : `Chapter ${key}`);
      const det = detailsMap[key] || {};
      return {
        sectionNumber: key,
        sortOrder: Number.isNaN(num) ? 9999 : num,
        title,
        urduTitle: getChapterUrduTitle(title, bookMeta),
        rawTitle,
        firstHadith: det.hadithnumber_first ?? null,
        lastHadith: det.hadithnumber_last ?? null,
      };
    })
    .filter((s) => !(s.sectionNumber === '0' && !s.rawTitle && (s.lastHadith ?? 0) === 0))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (entries.length === 0) {
    return [
      {
        sectionNumber: '1',
        sortOrder: 1,
        title: bookMeta.name,
        urduTitle: bookMeta.urduTitle || bookMeta.name,
        rawTitle: bookMeta.name,
        firstHadith: 1,
        lastHadith: bookMeta.approxCount || 40,
      },
    ];
  }
  return entries;
}

async function readOfflineBookEdition(bookId, editionPrefix) {
  if (!OFFLINE_ROOT) return null;
  const path = `${OFFLINE_ROOT}${bookId}/${editionPrefix}.json`;
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(path);
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

export async function fetchHadithSection(bookId, sectionNumber, sectionMeta = null) {
  const bookMeta = getHadithBookById(bookId);
  const cacheKey = `hadith_sec_${bookId}_${sectionNumber}_v2`;

  // 1. Prefer full-book offline store if downloaded
  const [offlineEng, offlineUrd, offlineAra] = await Promise.all([
    readOfflineBookEdition(bookId, 'eng'),
    bookMeta.hasUrdu ? readOfflineBookEdition(bookId, 'urd') : Promise.resolve(null),
    readOfflineBookEdition(bookId, 'ara'),
  ]);

  if (offlineEng?.hadiths?.length) {
    const first = Number(sectionMeta?.firstHadith ?? 1);
    const last = Number(sectionMeta?.lastHadith ?? 999999);
    const engSlice = offlineEng.hadiths.filter(
      (h) => Number(h.hadithnumber) >= first && Number(h.hadithnumber) <= last
    );
    if (engSlice.length > 0 || (first === 1 && last >= offlineEng.hadiths.length)) {
      const targetEng = engSlice.length > 0 ? engSlice : offlineEng.hadiths;
      const urdMap = new Map((offlineUrd?.hadiths || []).map((h) => [String(h.hadithnumber), h]));
      const araMap = new Map((offlineAra?.hadiths || []).map((h) => [String(h.hadithnumber), h]));
      const sliced = targetEng.map((engItem, idx) => {
        const key = String(engItem.hadithnumber);
        return normalizeHadithRecord({
          engItem,
          urdItem: urdMap.get(key) || null,
          araItem: araMap.get(key) || null,
          bookMeta,
          sectionTitle: sectionMeta?.title || '',
          sectionUrduTitle: sectionMeta?.urduTitle || '',
          index: idx,
        });
      });
      return hydrateCachedEnglishRoman(sliced);
    }
  }

  // 2. Check cached single section on FileSystem
  try {
    const cachedRaw = await getFileCacheItem(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return hydrateCachedEnglishRoman(parsed);
      }
    }
  } catch (_) {}

  // 3. Fetch section from CDN in English, Urdu, and Arabic
  const [engJson, urdJson, araJson] = await Promise.all([
    fetchJsonSafe(`${HADITH_CDN_BASE}/editions/eng-${bookId}/sections/${sectionNumber}.min.json`),
    bookMeta.hasUrdu
      ? fetchJsonSafe(`${HADITH_CDN_BASE}/editions/urd-${bookId}/sections/${sectionNumber}.min.json`)
      : Promise.resolve(null),
    fetchJsonSafe(`${HADITH_CDN_BASE}/editions/ara-${bookId}/sections/${sectionNumber}.min.json`),
  ]);

  const engList = Array.isArray(engJson?.hadiths) ? engJson.hadiths : [];
  const urdList = Array.isArray(urdJson?.hadiths) ? urdJson.hadiths : [];
  const araList = Array.isArray(araJson?.hadiths) ? araJson.hadiths : [];

  const primaryList = engList.length ? engList : urdList.length ? urdList : araList;
  const urdMap = new Map(urdList.map((h) => [String(h.hadithnumber), h]));
  const araMap = new Map(araList.map((h) => [String(h.hadithnumber), h]));
  const engMap = new Map(engList.map((h) => [String(h.hadithnumber), h]));

  const sectionName =
    sectionMeta?.title ||
    (engJson?.metadata?.section && Object.values(engJson.metadata.section)[0]) ||
    '';
  const sectionUrduName =
    sectionMeta?.urduTitle || getChapterUrduTitle(sectionName, bookMeta);

  const normalized = primaryList.map((item, idx) => {
    const key = String(item.hadithnumber ?? idx + 1);
    return normalizeHadithRecord({
      engItem: engMap.get(key) || engList[idx] || null,
      urdItem: urdMap.get(key) || urdList[idx] || null,
      araItem: araMap.get(key) || araList[idx] || null,
      bookMeta,
      sectionTitle: sectionName,
      sectionUrduTitle: sectionUrduName,
      index: idx,
    });
  });

  if (normalized.length > 0) {
    setFileCacheItem(cacheKey, JSON.stringify(normalized)).catch(() => {});
  }
  return hydrateCachedEnglishRoman(normalized);
}

/**
 * Fetches all Zaeef (weak) hadiths separated across an entire book.
 * Reads from offline downloaded book when present, or downloads eng+urd editions cleanly.
 */
export async function fetchAllZaeefHadithsInBook(bookId) {
  const bookMeta = getHadithBookById(bookId);
  const cacheKey = `hadith_zaeef_list_${bookId}_v2`;

  try {
    const cached = await getFileCacheItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) return hydrateCachedEnglishRoman(parsed);
    }
  } catch (_) {}

  let [engData, urdData, araData] = await Promise.all([
    readOfflineBookEdition(bookId, 'eng'),
    bookMeta.hasUrdu ? readOfflineBookEdition(bookId, 'urd') : Promise.resolve(null),
    readOfflineBookEdition(bookId, 'ara'),
  ]);

  if (!engData) {
    [engData, urdData, araData] = await Promise.all([
      fetchJsonSafe(`${HADITH_CDN_BASE}/editions/eng-${bookId}.min.json`),
      bookMeta.hasUrdu
        ? fetchJsonSafe(`${HADITH_CDN_BASE}/editions/urd-${bookId}.min.json`)
        : Promise.resolve(null),
      fetchJsonSafe(`${HADITH_CDN_BASE}/editions/ara-${bookId}.min.json`),
    ]);
  }

  const engList = Array.isArray(engData?.hadiths) ? engData.hadiths : [];
  const urdMap = new Map((urdData?.hadiths || []).map((h) => [String(h.hadithnumber), h]));
  const araMap = new Map((araData?.hadiths || []).map((h) => [String(h.hadithnumber), h]));

  const zaeefEng = engList.filter((h) => classifyHadithAuthenticity(h, bookMeta).isZaeef);
  const result = zaeefEng.map((engItem, idx) => {
    const key = String(engItem.hadithnumber ?? idx + 1);
    return normalizeHadithRecord({
      engItem,
      urdItem: urdMap.get(key) || null,
      araItem: araMap.get(key) || null,
      bookMeta,
      sectionTitle: 'Separated Zaeef Collection',
      sectionUrduTitle: getChapterUrduTitle('Separated Zaeef Collection', bookMeta),
      index: idx,
    });
  });

  if (result.length > 0) {
    setFileCacheItem(cacheKey, JSON.stringify(result)).catch(() => {});
  }
  return hydrateCachedEnglishRoman(result);
}

/**
 * Downloads the full Hadith book (English, Urdu, and Arabic JSONs) into FileSystem
 * so the entire book + references + Zaeef separation work offline.
 */
export async function downloadBookOffline(bookId, onProgress) {
  if (!OFFLINE_ROOT) {
    throw new Error('Offline storage is unavailable on this platform.');
  }

  const bookMeta = getHadithBookById(bookId);
  await ensureOfflineRoot();
  const bookDir = `${OFFLINE_ROOT}${bookId}/`;
  const dirInfo = await FileSystem.getInfoAsync(bookDir);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(bookDir, { intermediates: true });
  }

  const tasks = [
    { key: 'eng', url: `${HADITH_CDN_BASE}/editions/eng-${bookId}.min.json`, dest: `${bookDir}eng.json` },
    ...(bookMeta.hasUrdu
      ? [{ key: 'urd', url: `${HADITH_CDN_BASE}/editions/urd-${bookId}.min.json`, dest: `${bookDir}urd.json` }]
      : []),
    { key: 'ara', url: `${HADITH_CDN_BASE}/editions/ara-${bookId}.min.json`, dest: `${bookDir}ara.json` },
  ];

  onProgress?.(5);
  let totalBytes = 0;

  for (let i = 0; i < tasks.length; i += 1) {
    const t = tasks[i];
    const dl = await FileSystem.downloadAsync(t.url, t.dest);
    if (dl.status < 200 || dl.status >= 400) {
      throw new Error(`Failed downloading ${t.key.toUpperCase()} edition (HTTP ${dl.status})`);
    }
    try {
      const fInfo = await FileSystem.getInfoAsync(t.dest);
      if (fInfo?.size) totalBytes += fInfo.size;
    } catch (_) {}
    onProgress?.(Math.round(((i + 1) / tasks.length) * 90));
  }

  // Ensure info.json is also cached offline
  await fetchHadithInfo();
  onProgress?.(95);

  let hadithCount = bookMeta.approxCount || 0;
  let zaeefCount = 0;
  try {
    const engParsed = await readOfflineBookEdition(bookId, 'eng');
    if (Array.isArray(engParsed?.hadiths)) {
      hadithCount = engParsed.hadiths.length;
      zaeefCount = engParsed.hadiths.filter(
        (h) => classifyHadithAuthenticity(h, bookMeta).isZaeef
      ).length;
    }
  } catch (_) {}

  const manifest = await getOfflineBooksManifest();
  manifest[bookId] = {
    bookId,
    name: bookMeta.name,
    hadithCount,
    zaeefCount,
    sizeBytes: totalBytes,
    downloadedAt: new Date().toISOString(),
  };
  await saveOfflineBooksManifest(manifest);
  onProgress?.(100);
  return manifest[bookId];
}

export async function deleteOfflineBook(bookId) {
  if (!OFFLINE_ROOT) return {};
  try {
    const bookDir = `${OFFLINE_ROOT}${bookId}/`;
    const dirInfo = await FileSystem.getInfoAsync(bookDir);
    if (dirInfo.exists) {
      await FileSystem.deleteAsync(bookDir, { idempotent: true });
    }
    const manifest = await getOfflineBooksManifest();
    delete manifest[bookId];
    await saveOfflineBooksManifest(manifest);
    return manifest;
  } catch (_) {
    return getOfflineBooksManifest();
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildHadithHtmlDocument({ title, subtitle, items }) {
  const cardsHtml = items
    .map((h) => {
      const isZaeef = h.authenticity?.isZaeef;
      const gradeBg = isZaeef ? '#fef3c7' : '#dcfce7';
      const gradeColor = isZaeef ? '#b45309' : '#166534';
      const gradesList = (h.authenticity?.grades || [])
        .map((g) => `${g.name}: ${g.grade}`)
        .join(' • ');

      return `
      <div style="border:1px solid #d7e7dc;border-radius:14px;padding:18px;margin-bottom:18px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <strong style="color:#0a3d1f;font-size:15px;">Hadith #${escapeHtml(h.hadithNumber)} (Arabic #${escapeHtml(h.arabicNumber)})</strong>
          <span style="background:${gradeBg};color:${gradeColor};padding:4px 10px;border-radius:10px;font-size:12px;font-weight:700;">
            ${isZaeef ? '⚠ ' : '✓ '}${escapeHtml(h.authenticity?.label || 'Authentic')}
          </span>
        </div>
        <div style="font-size:12px;color:#555;margin-bottom:10px;">
          <strong>Reference:</strong> ${escapeHtml(h.referenceLine)}${h.urduReferenceLine ? `<br/><span dir="rtl" style="display:block;text-align:right;font-size:13.5px;color:#0a3d1f;margin-top:2px;">${escapeHtml(h.urduReferenceLine)}${h.sectionUrduTitle ? ` — ${escapeHtml(h.sectionUrduTitle)}` : ''}</span>` : ''}${gradesList ? `<br/><strong>Grades:</strong> ${escapeHtml(gradesList)}` : ''}
        </div>
        ${h.arabicText ? `<p dir="rtl" style="font-size:20px;line-height:1.9;text-align:right;color:#0a3d1f;margin:10px 0;">${escapeHtml(h.arabicText)}</p>` : ''}
        ${h.englishText ? `<p style="font-size:14px;line-height:1.6;color:#222;"><strong>English:</strong> ${escapeHtml(h.englishText)}</p>` : ''}
        ${h.romanText ? `<p style="font-size:13.5px;line-height:1.6;color:#1b6b3c;"><strong>Roman English:</strong> ${escapeHtml(h.romanText)}</p>` : ''}
        ${h.urduText ? `<p dir="rtl" style="font-size:17px;line-height:2;text-align:right;color:#111;"><strong>اردو:</strong> ${escapeHtml(h.urduText)}</p>` : ''}
      </div>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f4f9f5;color:#111;padding:24px;max-width:860px;margin:0 auto;">
  <div style="background:#0a3d1f;color:#fff;padding:20px;border-radius:16px;margin-bottom:20px;">
    <h1 style="margin:0 0 6px;font-size:22px;">${escapeHtml(title)}</h1>
    <p style="margin:0;color:#d9f2e1;font-size:13px;">${escapeHtml(subtitle)} • Generated by Jamait App</p>
  </div>
  ${cardsHtml}
</body>
</html>`;
}

/**
 * Exports a single Hadith or a chapter/Zaeef filtered list as an HTML study sheet
 * with full numbers, references, scholar grades, English, Roman English, Urdu & Arabic.
 */
export async function exportHadithsToFile({ hadiths, bookMeta, title, filterLabel = 'All' }) {
  const list = Array.isArray(hadiths) ? hadiths : [hadiths];
  if (!list.length) {
    throw new Error('No Ahadith to download.');
  }

  const safeSlug = String(`${bookMeta?.id || 'hadith'}_${filterLabel}_${list.length}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const filePath = `${FileSystem.cacheDirectory}${safeSlug}.html`;
  const html = buildHadithHtmlDocument({
    title: title || bookMeta?.name || 'Hadith Collection',
    subtitle: `${bookMeta?.name || ''} • ${filterLabel} (${list.length} Ahadith)`,
    items: list,
  });

  await FileSystem.writeAsStringAsync(filePath, html, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const canShare = await Sharing.isAvailableAsync().catch(() => false);
  if (canShare) {
    await Sharing.shareAsync(filePath, {
      mimeType: 'text/html',
      dialogTitle: `Save or Share ${bookMeta?.shortName || 'Hadith'}`,
    });
  }
  return filePath;
}

export function getGradedBooksList() {
  return HADITH_BOOKS.filter((b) => b.hasZaeefGrades);
}

/**
 * Downloads all 10 canonical Hadith books offline sequentially into documentDirectory.
 */
export async function downloadAllHadithBooksOffline(onProgress) {
  const manifest = await getOfflineBooksManifest();
  const total = HADITH_BOOKS.length;
  let completed = 0;

  for (const book of HADITH_BOOKS) {
    if (!manifest[book.id]) {
      await downloadBookOffline(book.id, (bookPct) => {
        const overall = Math.round(((completed + bookPct / 100) / total) * 100);
        onProgress?.({
          percent: Math.min(99, overall),
          currentIndex: completed + 1,
          total,
          bookName: book.shortName,
          bookUrdu: book.urduTitle,
        });
      });
    }
    completed += 1;
    onProgress?.({
      percent: Math.round((completed / total) * 100),
      currentIndex: completed,
      total,
      bookName: book.shortName,
      bookUrdu: book.urduTitle,
    });
  }
  return getOfflineBooksManifest();
}
