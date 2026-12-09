// 13-Line & 15-Line Mushaf code commented out per user request.
// import { getFileCacheItem, setFileCacheItem } from './fileCacheService';
// import { sanitizeQuranText } from '../utils/quranText';
//
// /**
//  * Verified 15-Line Mushaf page boundaries [startPage, endPage] for Surahs 1..114.
//  */
// export const SURAH_PAGE_RANGES = [
//   [1, 1], [2, 49], [50, 76], [77, 106], [106, 127], [128, 150], [151, 176], [177, 186], [187, 207],
//   [208, 221], [221, 235], [235, 248], [249, 255], [255, 261], [262, 267], [267, 281], [282, 293],
//   [293, 304], [305, 312], [312, 321], [322, 331], [332, 341], [342, 349], [350, 359], [359, 366],
//   [367, 376], [377, 385], [385, 396], [396, 404], [404, 410], [411, 414], [415, 417], [418, 427],
//   [428, 434], [434, 440], [440, 445], [446, 452], [453, 458], [458, 467], [467, 476], [477, 482],
//   [483, 489], [489, 495], [496, 498], [499, 502], [502, 506], [507, 510], [511, 515], [515, 517],
//   [518, 520], [520, 523], [523, 525], [526, 528], [528, 531], [531, 534], [534, 537], [537, 541],
//   [542, 545], [545, 548], [549, 551], [551, 552], [553, 554], [554, 555], [556, 557], [558, 559],
//   [560, 561], [562, 564], [564, 566], [566, 568], [568, 570], [570, 571], [572, 573], [574, 575],
//   [575, 577], [577, 578], [578, 580], [580, 581], [582, 583], [583, 584], [585, 585], [586, 586],
//   [587, 587], [587, 589], [589, 589], [590, 590], [591, 591], [591, 592], [592, 592], [593, 594],
//   [594, 594], [595, 595], [595, 596], [596, 596], [596, 596], [597, 597], [597, 597], [598, 598],
//   [598, 599], [599, 599], [599, 600], [600, 600], [600, 600], [601, 601], [601, 601], [601, 601],
//   [602, 602], [602, 602], [602, 602], [603, 603], [603, 603], [603, 603], [604, 604], [604, 604],
//   [604, 604],
// ];
//
// export const JUZ_START_PAGES = [
//   1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
//   201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
//   402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
// ];
//
// export const TOTAL_15LINE_PAGES = 604;
//
// // Instant in-memory caches so horizontal finger-drag page turns feel immediate
// const MEMORY_15_RAW_CACHE = new Map();
// const MEMORY_13_JUZ_CACHE = new Map();
//
// export function hasCachedMushaf15Page(pageNumber) {
//   const page = Math.max(1, Math.min(TOTAL_15LINE_PAGES, parseInt(pageNumber, 10) || 1));
//   return MEMORY_15_RAW_CACHE.has(page);
// }
//
// async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
//   const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
//   let timer = null;
//   const timeoutPromise = new Promise((_, reject) => {
//     timer = setTimeout(() => {
//       try {
//         controller?.abort?.();
//       } catch (_) {}
//       reject(new Error(`Request timed out (${timeoutMs}ms)`));
//     }, timeoutMs);
//   });
//
//   try {
//     const fetchPromise = (async () => {
//       const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
//       if (!res.ok) throw new Error(`HTTP ${res.status}`);
//       return await res.json();
//     })();
//     return await Promise.race([fetchPromise, timeoutPromise]);
//   } finally {
//     if (timer) clearTimeout(timer);
//   }
// }
//
// function measureWeightedArabicLength(str) {
//   if (!str) return 0;
//   const base = String(str).replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0615\u0640]/g, '');
//   let total = 0;
//   for (const ch of base) {
//     if ('اأإآٱلرزدذوىة'.includes(ch)) total += 0.62;
//     else if ('سشصضطظعغث'.includes(ch)) total += 1.24;
//     else total += 0.96;
//   }
//   return total;
// }
//
// function parseVerseKey(verseKey) {
//   const parts = String(verseKey || '1:1').split(':');
//   return {
//     surahNumber: parseInt(parts[0], 10) || 1,
//     ayahNumber: parseInt(parts[1], 10) || 1,
//   };
// }
//
// function normalizePageVersesTo15Lines(verses, onlySurahNumber = null) {
//   const lineBuckets = {};
//   const surahStarts = [];
//   const verseTokens = [];
//
//   for (const verse of verses || []) {
//     const { surahNumber, ayahNumber } = parseVerseKey(verse.verse_key);
//     if (onlySurahNumber && surahNumber !== Number(onlySurahNumber)) continue;
//
//     const words = verse.words || [];
//     if (ayahNumber === 1) {
//       const firstLine = words[0]?.line_number || 1;
//       surahStarts.push({ surahNumber, beforeLine: firstLine });
//     }
//
//     let wordIdxInAyah = 0;
//     const ayahWords = [];
//     for (const w of words) {
//       const isEnd = w.char_type_name === 'end';
//       const lineNo = w.line_number || 1;
//       const textIndopak = sanitizeQuranText(w.text_indopak || w.text_uthmani || w.text || '');
//       const textUthmani = sanitizeQuranText(w.text_uthmani || w.text_indopak || w.text || '', {
//         normalizeSukun: true,
//         stripPua: true,
//       });
//       if (!isEnd && !textIndopak && !textUthmani) continue;
//       const token = {
//         surahNumber,
//         ayahNumber,
//         wordIndex: isEnd ? -1 : wordIdxInAyah,
//         text: textIndopak,
//         textIndopak,
//         textUthmani,
//         roman: isEnd ? '' : (w.transliteration?.text || ''),
//         isEndMarker: isEnd,
//         lineNumber: lineNo,
//       };
//       if (!isEnd) {
//         wordIdxInAyah += 1;
//         ayahWords.push(token);
//       }
//       if (!lineBuckets[lineNo]) lineBuckets[lineNo] = [];
//       lineBuckets[lineNo].push(token);
//     }
//
//     verseTokens.push({
//       surahNumber,
//       ayahNumber,
//       verseKey: verse.verse_key,
//       words: ayahWords,
//     });
//   }
//
//   const lineNumbers = Object.keys(lineBuckets)
//     .map(Number)
//     .sort((a, b) => a - b);
//
//   const lines = lineNumbers.map((lineNumber) => ({
//     lineNumber,
//     tokens: lineBuckets[lineNumber],
//   }));
//
//   return { lines, surahStarts, verses: verseTokens };
// }
//
// export function getInstantMushaf15Page(pageNumber, options = {}) {
//   const page = Math.max(1, Math.min(TOTAL_15LINE_PAGES, parseInt(pageNumber, 10) || 1));
//   const rawVerses = MEMORY_15_RAW_CACHE.get(page);
//   if (!rawVerses) return null;
//   const formatted = normalizePageVersesTo15Lines(rawVerses, options.onlySurahNumber || null);
//   return {
//     pageNumber: page,
//     juzNumber: rawVerses[0]?.juz_number || null,
//     ...formatted,
//   };
// }
//
// /**
//  * Fetches an authentic 15-line IndoPak page (1..604) from Quran.com API v4 with offline cache.
//  */
// export async function fetchMushaf15Page(pageNumber, options = {}) {
//   const page = Math.max(1, Math.min(TOTAL_15LINE_PAGES, parseInt(pageNumber, 10) || 1));
//   const cacheKey = `quran_mushaf15_p_${page}_v2`;
//
//   let rawVerses = MEMORY_15_RAW_CACHE.get(page) || null;
//   if (!rawVerses) {
//     try {
//       const cached = await getFileCacheItem(cacheKey);
//       if (cached) {
//         rawVerses = JSON.parse(cached);
//       }
//     } catch (_) {}
//   }
//
//   if (!rawVerses) {
//     const url = `https://api.quran.com/api/v4/verses/by_page/${page}?words=true&word_fields=text_indopak,text_uthmani,line_number`;
//     const json = await fetchJsonWithTimeout(url);
//     rawVerses = json?.verses || [];
//     try {
//       await setFileCacheItem(cacheKey, JSON.stringify(rawVerses));
//     } catch (_) {}
//   }
//
//   if (Array.isArray(rawVerses) && rawVerses.length > 0) {
//     MEMORY_15_RAW_CACHE.set(page, rawVerses);
//   }
//
//   // Silently prefetch adjacent pages (+1 and -1) for instant finger-drag turns
//   if (!options.skipPrefetch) {
//     const neighbors = [];
//     if (page < TOTAL_15LINE_PAGES) neighbors.push(page + 1);
//     if (page > 1) neighbors.push(page - 1);
//     for (const neighbor of neighbors) {
//       if (!MEMORY_15_RAW_CACHE.has(neighbor)) {
//         fetchMushaf15Page(neighbor, { skipPrefetch: true }).catch(() => {});
//       }
//     }
//   }
//
//   const formatted = normalizePageVersesTo15Lines(rawVerses, options.onlySurahNumber || null);
//   return {
//     pageNumber: page,
//     juzNumber: rawVerses[0]?.juz_number || null,
//     ...formatted,
//   };
// }
//
// /**
//  * Fetches all words for a Juz (1..30) or Surah (1..114) and builds 13-line Indo-Pak Mushaf pages.
//  */
// export async function fetchJuzWordsFor13Line(juzNumber, onBatchLoaded = null) {
//   const juz = Math.max(1, Math.min(30, parseInt(juzNumber, 10) || 1));
//   if (MEMORY_13_JUZ_CACHE.has(juz)) {
//     const cachedPages = MEMORY_13_JUZ_CACHE.get(juz);
//     onBatchLoaded?.(cachedPages);
//     return cachedPages;
//   }
//
//   const cacheKey = `quran_juz_${juz}_indopak_words_v2`;
//
//   let allVerses = null;
//   try {
//     const cached = await getFileCacheItem(cacheKey);
//     if (cached) {
//       const parsed = JSON.parse(cached);
//       if (Array.isArray(parsed) && parsed.length > 0) allVerses = parsed;
//     }
//   } catch (_) {}
//
//   if (!allVerses) {
//     const CHUNK_SIZE = 50;
//     const firstJson = await fetchJsonWithTimeout(
//       `https://api.quran.com/api/v4/verses/by_juz/${juz}?words=true&word_fields=text_indopak,text_uthmani&per_page=${CHUNK_SIZE}&page=1`
//     );
//     const collected = Array.isArray(firstJson?.verses) ? [...firstJson.verses] : [];
//     const totalPages = firstJson?.pagination?.total_pages || 1;
//
//     if (collected.length > 0 && typeof onBatchLoaded === 'function') {
//       const initialBuilt = build13LinePagesFromVerses(collected);
//       if (initialBuilt.length > 0) onBatchLoaded(initialBuilt);
//     }
//
//     if (totalPages > 1) {
//       const restPromises = [];
//       for (let page = 2; page <= totalPages; page += 1) {
//         restPromises.push(
//           fetchJsonWithTimeout(
//             `https://api.quran.com/api/v4/verses/by_juz/${juz}?words=true&word_fields=text_indopak,text_uthmani&per_page=${CHUNK_SIZE}&page=${page}`
//           ).catch(() => null)
//         );
//       }
//       const restResults = await Promise.all(restPromises);
//       for (const json of restResults) {
//         if (Array.isArray(json?.verses)) collected.push(...json.verses);
//       }
//     }
//     allVerses = collected;
//     if (allVerses.length > 0) {
//       setFileCacheItem(cacheKey, JSON.stringify(allVerses)).catch(() => {});
//     }
//   }
//
//   const built = build13LinePagesFromVerses(allVerses);
//   if (built.length > 0) {
//     MEMORY_13_JUZ_CACHE.set(juz, built);
//     onBatchLoaded?.(built);
//   }
//   return built;
// }
//
// /**
//  * Fetches Indo-Pak & Uthmani words with Roman English for a single Surah (1..114) for 13-Line Mushaf view.
//  */
// export async function fetchSurahWordsFor13Line(surahNumber, onBatchLoaded = null) {
//   const s = Math.max(1, Math.min(114, parseInt(surahNumber, 10) || 1));
//   const cacheKey = `quran_surah_${s}_indopak_words_v2`;
//
//   let allVerses = null;
//   try {
//     const cached = await getFileCacheItem(cacheKey);
//     if (cached) {
//       const parsed = JSON.parse(cached);
//       if (Array.isArray(parsed) && parsed.length > 0) allVerses = parsed;
//     }
//   } catch (_) {}
//
//   if (!allVerses) {
//     const CHUNK_SIZE = 50;
//     const firstJson = await fetchJsonWithTimeout(
//       `https://api.quran.com/api/v4/verses/by_chapter/${s}?words=true&word_fields=text_indopak,text_uthmani&per_page=${CHUNK_SIZE}&page=1`
//     );
//     const collected = Array.isArray(firstJson?.verses) ? [...firstJson.verses] : [];
//     const totalPages = firstJson?.pagination?.total_pages || 1;
//
//     if (collected.length > 0 && typeof onBatchLoaded === 'function') {
//       const initialBuilt = build13LinePagesFromVerses(collected);
//       if (initialBuilt.length > 0) onBatchLoaded(initialBuilt);
//     }
//
//     if (totalPages > 1) {
//       const restPromises = [];
//       for (let page = 2; page <= totalPages; page += 1) {
//         restPromises.push(
//           fetchJsonWithTimeout(
//             `https://api.quran.com/api/v4/verses/by_chapter/${s}?words=true&word_fields=text_indopak,text_uthmani&per_page=${CHUNK_SIZE}&page=${page}`
//           ).catch(() => null)
//         );
//       }
//       const restResults = await Promise.all(restPromises);
//       for (const json of restResults) {
//         if (Array.isArray(json?.verses)) collected.push(...json.verses);
//       }
//     }
//     allVerses = collected;
//     if (allVerses.length > 0) {
//       setFileCacheItem(cacheKey, JSON.stringify(allVerses)).catch(() => {});
//     }
//   }
//
//   const built = build13LinePagesFromVerses(allVerses);
//   onBatchLoaded?.(built);
//   return built;
// }
//
// /**
//  * Deterministic 13-Line IndoPak Mushaf layout engine.
//  * Packs tokens into balanced horizontal lines (max 13 lines per page, reserving clean lines for Surah headers).
//  */
// export function build13LinePagesFromVerses(verses) {
//   const MAX_LINE_UNITS = 15.8;
//   const LINES_PER_PAGE = 13;
//
//   const flatRows = [];
//   let currentLineTokens = [];
//   let currentLineUnits = 0;
//
//   const flushLine = () => {
//     if (currentLineTokens.length > 0) {
//       flatRows.push({ type: 'text', tokens: currentLineTokens });
//       currentLineTokens = [];
//       currentLineUnits = 0;
//     }
//   };
//
//   for (const verse of verses || []) {
//     const { surahNumber, ayahNumber } = parseVerseKey(verse.verse_key);
//     if (ayahNumber === 1) {
//       flushLine();
//       flatRows.push({ type: 'surahHeader', surahNumber });
//       if (surahNumber !== 1 && surahNumber !== 9) {
//         flatRows.push({ type: 'bismillah', surahNumber });
//       }
//     }
//
//     let wordIdxInAyah = 0;
//     for (const w of verse.words || []) {
//       const isEnd = w.char_type_name === 'end';
//       const textIndopak = sanitizeQuranText(w.text_indopak || w.text_uthmani || w.text || '');
//       const textUthmani = sanitizeQuranText(w.text_uthmani || w.text_indopak || w.text || '', {
//         normalizeSukun: true,
//         stripPua: true,
//       });
//       if (!isEnd && !textIndopak && !textUthmani) continue;
//       const wLen = measureWeightedArabicLength(textIndopak);
//       const tokenUnits = isEnd
//         ? Math.max(1.3, wLen * 0.42 + 0.95)
//         : wLen * 0.38 + 0.24;
//
//       const token = {
//         surahNumber,
//         ayahNumber,
//         wordIndex: isEnd ? -1 : wordIdxInAyah,
//         text: textIndopak,
//         textIndopak,
//         textUthmani,
//         roman: isEnd ? '' : (w.transliteration?.text || ''),
//         isEndMarker: isEnd,
//       };
//       if (!isEnd) wordIdxInAyah += 1;
//
//       if (currentLineTokens.length > 0 && currentLineUnits + tokenUnits > MAX_LINE_UNITS) {
//         flushLine();
//       }
//       currentLineTokens.push(token);
//       currentLineUnits += tokenUnits;
//     }
//   }
//   flushLine();
//
//   const pages = [];
//   let currentPageRows = [];
//   let currentWeight = 0;
//
//   for (const row of flatRows) {
//     const rowWeight = row.type === 'surahHeader' ? 2 : 1;
//     // Keep Surah header + at least Bismillah / 1 ayah line together on the page
//     const neededForHeaderBlock = row.type === 'surahHeader' ? 3 : rowWeight;
//     if (
//       currentPageRows.length > 0 &&
//       currentWeight + neededForHeaderBlock > LINES_PER_PAGE
//     ) {
//       pages.push(currentPageRows);
//       currentPageRows = [];
//       currentWeight = 0;
//     }
//     currentPageRows.push(row);
//     currentWeight += rowWeight;
//     if (currentWeight >= LINES_PER_PAGE) {
//       pages.push(currentPageRows);
//       currentPageRows = [];
//       currentWeight = 0;
//     }
//   }
//   if (currentPageRows.length > 0) {
//     pages.push(currentPageRows);
//   }
//
//   return pages.map((rows, index) => ({
//     pageIndex: index,
//     pageNumber: index + 1,
//     rows,
//   }));
// }
//
// export async function fetchSurah15LinePages(surahNumber, onBatchLoaded = null) {
//   const s = Math.max(1, Math.min(114, parseInt(surahNumber, 10) || 1));
//   const [startPage, endPage] = SURAH_PAGE_RANGES[s - 1] || [1, 1];
//   const pages = [];
//
//   // Load first page immediately so Surah opens in <1s without blocking on all remaining pages
//   const firstPage = await fetchMushaf15Page(startPage, {
//     onlySurahNumber: s,
//     skipPrefetch: true,
//   });
//   pages.push(firstPage);
//   if (typeof onBatchLoaded === 'function') {
//     onBatchLoaded([...pages], { totalExpected: endPage - startPage + 1 });
//   }
//
//   // Fetch remaining pages in parallel batches of 6
//   const BATCH_SIZE = 6;
//   for (let p = startPage + 1; p <= endPage; p += BATCH_SIZE) {
//     const batchNums = [];
//     for (let k = p; k < p + BATCH_SIZE && k <= endPage; k += 1) {
//       batchNums.push(k);
//     }
//     const batchResults = await Promise.all(
//       batchNums.map((pg) =>
//         fetchMushaf15Page(pg, {
//           onlySurahNumber: s,
//           skipPrefetch: true,
//         }).catch(() => null)
//       )
//     );
//     const valid = batchResults.filter(Boolean);
//     if (valid.length > 0) {
//       pages.push(...valid);
//       if (typeof onBatchLoaded === 'function') {
//         onBatchLoaded([...pages], { totalExpected: endPage - startPage + 1 });
//       }
//     }
//   }
//
//   return pages;
// }
//