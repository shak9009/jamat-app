// 13-Line & 15-Line Mushaf code commented out per user request.
// import React, { useEffect, useMemo, useState } from 'react';
// import { View, Text, TouchableOpacity, useWindowDimensions } from 'react-native';
// import styles from '../styles/MushafPageView.styles';
// import {
//   DEFAULT_QURAN_FONT,
//   DEFAULT_SURAH_CALLIGRAPHY_FONT,
//   getSurahCalligraphyProps,
//   toArabicDigits,
// } from '../constants/fonts';
// import { SURAHS_LIST } from '../data/quranData';
// import {
//   makeWordMistakeKey,
//   makeAyahMistakeKey,
//   getPageMistakeCount,
// } from '../services/hifzStorageService';
// import { sanitizeQuranText, isSajdahAyah } from '../utils/quranText';
//
// function getFontUnitFactors(fontFamily) {
//   if (fontFamily === 'IndoPak-Nastaleeq') {
//     return { charFactor: 0.39, gapFactor: 0.22, endBaseFactor: 0.42 };
//   }
//   if (fontFamily === 'IndoPak-DigitalKhatt') {
//     return { charFactor: 0.42, gapFactor: 0.21, endBaseFactor: 0.44 };
//   }
//   return { charFactor: 0.47, gapFactor: 0.24, endBaseFactor: 0.5 };
// }
//
// function measureWeightedArabicWidth(cleanStr) {
//   const base = String(cleanStr || '').replace(
//     /[\u064B-\u065F\u0670\u06D6-\u06ED\u0615\u0640]/g,
//     ''
//   );
//   let weighted = 0;
//   for (const ch of base) {
//     if ('اأإآٱلرزدذوىة'.includes(ch)) weighted += 0.62;
//     else if ('سشصضطظعغث'.includes(ch)) weighted += 1.24;
//     else weighted += 0.96;
//   }
//   return weighted;
// }
//
// function estimateTokenUnits(token, scriptType = 'indopak', fontFamily = DEFAULT_QURAN_FONT) {
//   const { charFactor, gapFactor, endBaseFactor } = getFontUnitFactors(fontFamily);
//   const raw =
//     scriptType === 'uthmani'
//       ? token.textUthmani || token.textIndopak || token.text || ''
//       : token.textIndopak || token.text || '';
//   const clean = sanitizeQuranText(raw, {
//     normalizeSukun: fontFamily !== 'IndoPak-Nastaleeq',
//     normalizeNastaleeq: fontFamily === 'IndoPak-Nastaleeq',
//   });
//   const weightedLen = measureWeightedArabicWidth(clean);
//   return token.isEndMarker
//     ? Math.max(1.35, weightedLen * endBaseFactor + 1.05)
//     : weightedLen * charFactor + gapFactor;
// }
//
// /**
//  * Greedily packs a continuous block of Quran tokens under a given unit budget.
//  */
// function packTokensByBudget(
//   tokens,
//   budgetUnits,
//   tokenUnits,
//   lineTokenCaps = null,
//   segPrefix = 's0'
// ) {
//   const safeBudget = Math.max(4, budgetUnits);
//   const lines = [];
//   let curTokens = [];
//   let curUnits = 0;
//
//   for (let i = 0; i < tokens.length; i++) {
//     const u = tokenUnits[i];
//     const lineIdx = lines.length;
//     const cap = lineTokenCaps ? lineTokenCaps[`${segPrefix}-l${lineIdx}`] : undefined;
//     const hitsCap = typeof cap === 'number' && curTokens.length >= cap;
//     if (curTokens.length > 0 && (hitsCap || curUnits + u > safeBudget)) {
//       lines.push({ tokens: curTokens, units: curUnits });
//       curTokens = [tokens[i]];
//       curUnits = u;
//     } else {
//       curTokens.push(tokens[i]);
//       curUnits += u;
//     }
//   }
//   if (curTokens.length > 0) {
//     lines.push({ tokens: curTokens, units: curUnits });
//   }
//   return lines;
// }
//
// /**
//  * Splits a block of tokens into an exact balanced target number of full-width lines
//  * (15 lines on a full 15-Line page, 13 lines on a full 13-Line page).
//  */
// function packTokensIntoTargetLines(tokens, targetLines, scriptType, fontFamily) {
//   if (!tokens?.length) return [];
//   const goalLines = Math.max(1, Math.min(targetLines || 1, tokens.length));
//   const tokenUnits = tokens.map((t) => estimateTokenUnits(t, scriptType, fontFamily));
//   const totalUnits = tokenUnits.reduce((acc, u) => acc + u, 0);
//
//   if (goalLines === 1) {
//     return [{ tokens, units: totalUnits }];
//   }
//
//   // Binary search greedy budget for balanced lines hitting exact goalLines
//   let lo = (totalUnits / goalLines) * 0.72;
//   let hi = (totalUnits / goalLines) * 1.48;
//   let best = null;
//
//   for (let iter = 0; iter < 18; iter++) {
//     const mid = (lo + hi) / 2;
//     const candidate = packTokensByBudget(tokens, mid, tokenUnits);
//     if (candidate.length === goalLines) {
//       const unitsArr = candidate.map((l) => l.units);
//       const spread = Math.max(...unitsArr) - Math.min(...unitsArr);
//       if (!best || spread < best.spread) {
//         best = { lines: candidate, spread };
//       }
//       // Tighten slightly to keep last line equally full
//       hi = mid;
//     } else if (candidate.length > goalLines) {
//       lo = mid;
//     } else {
//       hi = mid;
//     }
//   }
//
//   // Prefer balanced greedy split only when its shortest line fills >= 70% of widest line
//   if (best) {
//     const unitsArr = best.lines.map((l) => l.units);
//     const maxU = Math.max(...unitsArr);
//     const minU = Math.min(...unitsArr);
//     if (maxU > 0 && minU / maxU >= 0.7) {
//       return best.lines;
//     }
//   }
//
//   // Fallback: cumulative proportional cut so every line stays evenly filled end-to-end
//   const cum = [];
//   let acc = 0;
//   for (let i = 0; i < tokenUnits.length; i++) {
//     acc += tokenUnits[i];
//     cum.push(acc);
//   }
//
//   const balancedLines = [];
//   let start = 0;
//   for (let li = 1; li <= goalLines; li++) {
//     if (li === goalLines) {
//       const slice = tokens.slice(start);
//       const uSum = acc - (start > 0 ? cum[start - 1] : 0);
//       balancedLines.push({ tokens: slice, units: uSum });
//       break;
//     }
//     const targetAcc = (totalUnits * li) / goalLines;
//     const maxEnd = tokens.length - (goalLines - li);
//     let end = start + 1;
//     while (
//       end < maxEnd &&
//       Math.abs(cum[end] - targetAcc) <= Math.abs(cum[end - 1] - targetAcc)
//     ) {
//       end++;
//     }
//     const slice = tokens.slice(start, end);
//     const uSum = cum[end - 1] - (start > 0 ? cum[start - 1] : 0);
//     balancedLines.push({ tokens: slice, units: uSum });
//     start = end;
//   }
//
//   return balancedLines;
// }
//
// /**
//  * Renders an authentic 15-Line or 13-Line Mushaf page card.
//  * Each line renders inside a single unified <Text> node with nested word spans so
//  * cursive Arabic glyphs never clip at individual box edges and spaces stay natural.
//  */
// export default function MushafPageView({
//   mode = '15', // '15' | '13'
//   pageData,
//   selectedFont = DEFAULT_QURAN_FONT,
//   scriptType = 'indopak', // 'indopak' | 'uthmani'
//   showRomanEnglish = false,
//   arabicFontSize = 24,
//   surahFontStyle = DEFAULT_SURAH_CALLIGRAPHY_FONT,
//   minPageHeight = 0,
//   hifzMode = false,
//   mistakesState = { words: {}, ayahs: {} },
//   onToggleWordMistake,
//   onToggleAyahMistake,
//   onPressAyah,
//   onLongPressAyah,
//   onPressMistakeBadge,
//   onPressHeaderPage,
//   onPressHeaderSurah,
//   onPressHeaderJuz,
//   activeAyahKey = null,
//   selectedWordKey = null,
// }) {
//   const { width: windowWidth } = useWindowDimensions();
//   const [linesWidth, setLinesWidth] = useState(0);
//   const [lineTokenCaps, setLineTokenCaps] = useState({});
//
//   const availableWidth = linesWidth > 0 ? linesWidth : Math.max(240, windowWidth - 28);
//   const effectiveFont =
//     selectedFont || (scriptType === 'uthmani' ? 'Amiri-Regular' : DEFAULT_QURAN_FONT);
//   const pageNumber = pageData?.pageNumber || 1;
//
//   // Reset per-line wrap caps whenever page, font, script, width, or zoom changes
//   useEffect(() => {
//     setLineTokenCaps({});
//   }, [pageNumber, effectiveFont, scriptType, availableWidth, arabicFontSize, mode]);
//
//   const { segments, originalTextLineCount, bannerCounts, pageSurahMeta } = useMemo(() => {
//     if (!pageData) {
//       return {
//         segments: [],
//         originalTextLineCount: mode === '13' ? 13 : 15,
//         bannerCounts: { headers: 0, bismillahs: 0 },
//         pageSurahMeta: null,
//       };
//     }
//
//     const segs = [];
//     let currentTokens = [];
//     let currentBlockLines = 0;
//     let origTextLines = 0;
//     let headerCount = 0;
//     let bismillahCount = 0;
//
//     const flushTokens = () => {
//       if (currentTokens.length > 0) {
//         segs.push({
//           type: 'textBlock',
//           tokens: currentTokens,
//           targetLines: Math.max(1, currentBlockLines),
//         });
//         currentTokens = [];
//         currentBlockLines = 0;
//       }
//     };
//
//     if (mode === '13' && Array.isArray(pageData.rows)) {
//       for (const row of pageData.rows) {
//         if (row.type === 'surahHeader' || row.type === 'bismillah') {
//           flushTokens();
//           segs.push(row);
//           if (row.type === 'surahHeader') headerCount += 1;
//           else bismillahCount += 1;
//         } else {
//           origTextLines += 1;
//           currentBlockLines += 1;
//           currentTokens.push(...(row.tokens || []));
//         }
//       }
//       flushTokens();
//     } else {
//       const lines = pageData.lines || [];
//       const surahStarts = pageData.surahStarts || [];
//       origTextLines = lines.length;
//
//       for (const line of lines) {
//         const startingHere = surahStarts.filter((s) => s.beforeLine === line.lineNumber);
//         if (startingHere.length > 0) {
//           flushTokens();
//           for (const s of startingHere) {
//             segs.push({ type: 'surahHeader', surahNumber: s.surahNumber });
//             headerCount += 1;
//             if (s.surahNumber !== 1 && s.surahNumber !== 9) {
//               segs.push({ type: 'bismillah', surahNumber: s.surahNumber });
//               bismillahCount += 1;
//             }
//           }
//         }
//         currentBlockLines += 1;
//         currentTokens.push(...(line.tokens || []));
//       }
//       flushTokens();
//     }
//
//     const firstTextSeg = segs.find((s) => s.type === 'textBlock');
//     const firstToken = firstTextSeg?.tokens?.[0];
//     const surahNum = firstToken?.surahNumber || pageData?.surahStarts?.[0]?.surahNumber;
//     const surahMeta = surahNum
//       ? SURAHS_LIST.find((s) => s.number === Number(surahNum)) || null
//       : null;
//
//     return {
//       segments: segs,
//       originalTextLineCount: Math.max(1, origTextLines),
//       bannerCounts: { headers: headerCount, bismillahs: bismillahCount },
//       pageSurahMeta: surahMeta,
//     };
//   }, [mode, pageData]);
//
//   // Base line layout:
//   // Both 13-Line and 15-Line Mushaf pack every line continuously edge-to-edge under ONE uniform page font size
//   const { basePackedSegments, pageFitFontSize, totalVisualLineCount } = useMemo(() => {
//     const preferredMax = mode === '13' ? 20 : 18;
//     const minAllowedFont = mode === '13' ? 13 : 12;
//     const widthAllowance = Math.max(200, availableWidth - 18);
//
//     const prepared = segments.map((seg) => {
//       if (seg.type !== 'textBlock') return seg;
//       const tokenUnits = seg.tokens.map((t) =>
//         estimateTokenUnits(t, scriptType, effectiveFont)
//       );
//       return { ...seg, tokenUnits };
//     });
//
//     const targetBudgetLines = Math.max(1, originalTextLineCount);
//     const modeDefaultMaxLines = mode === '13' ? 13 : 15;
//     let heightLimitFont = preferredMax;
//     if (!showRomanEnglish && minPageHeight > 0) {
//       const chromeHeight =
//         80 + bannerCounts.headers * 68 + bannerCounts.bismillahs * 32;
//       const linesBudgetHeight = Math.max(220, minPageHeight - chromeHeight);
//       const perLineHeight = linesBudgetHeight / targetBudgetLines;
//       const fontHeightRatio =
//         effectiveFont === 'IndoPak-Nastaleeq' ? 2.22 : 2.12;
//       heightLimitFont = Math.floor((perLineHeight - 6) / fontHeightRatio);
//     }
//
//     const startFont = Math.max(minAllowedFont, Math.min(preferredMax, heightLimitFont));
//     let chosenFont = startFont;
//     let chosenPacked = null;
//     let chosenTotalLines = targetBudgetLines;
//
//     for (let f = startFont; f >= minAllowedFont; f -= 1) {
//       const lineCapacity = Math.max(6, widthAllowance / Math.max(11, f));
//       let totalLines = 0;
//       const candidate = prepared.map((seg, segIdx) => {
//         if (seg.type !== 'textBlock') return seg;
//         const packedLines = packTokensByBudget(
//           seg.tokens,
//           lineCapacity,
//           seg.tokenUnits,
//           lineTokenCaps,
//           `s${segIdx}`
//         );
//         totalLines += packedLines.length;
//         return {
//           type: 'textBlock',
//           tokens: seg.tokens,
//           tokenUnits: seg.tokenUnits,
//           lines: packedLines,
//         };
//       });
//       chosenFont = f;
//       chosenPacked = candidate;
//       chosenTotalLines = totalLines;
//       if (totalLines <= Math.max(targetBudgetLines, modeDefaultMaxLines)) {
//         break;
//       }
//     }
//
//     return {
//       basePackedSegments: chosenPacked || prepared,
//       pageFitFontSize: chosenFont,
//       totalVisualLineCount: Math.max(1, chosenTotalLines),
//     };
//   }, [
//     availableWidth,
//     bannerCounts.bismillahs,
//     bannerCounts.headers,
//     effectiveFont,
//     lineTokenCaps,
//     minPageHeight,
//     mode,
//     originalTextLineCount,
//     scriptType,
//     segments,
//     showRomanEnglish,
//   ]);
//
//   const isZoomedIn = arabicFontSize > 24;
//   const isZoomed = arabicFontSize !== 24;
//   const effectiveBaseFontSize = useMemo(() => {
//     if (isZoomedIn) {
//       return Math.min(44, Math.round(pageFitFontSize + (arabicFontSize - 24)));
//     }
//     if (arabicFontSize < 24) {
//       return Math.max(12, Math.round(pageFitFontSize * (arabicFontSize / 24)));
//     }
//     return pageFitFontSize;
//   }, [arabicFontSize, isZoomedIn, pageFitFontSize]);
//
//   // Reflow lines dynamically on pinch zoom using continuous unified token stream
//   const packedSegments = useMemo(() => {
//     if (!isZoomed) return basePackedSegments;
//     const zoomCapacityUnits = Math.max(
//       4,
//       (availableWidth - 18) / Math.max(11, effectiveBaseFontSize)
//     );
//     return basePackedSegments.map((seg, segIdx) => {
//       if (seg.type !== 'textBlock') return seg;
//       return {
//         ...seg,
//         lines: packTokensByBudget(
//           seg.tokens,
//           zoomCapacityUnits,
//           seg.tokenUnits,
//           lineTokenCaps,
//           `s${segIdx}`
//         ),
//       };
//     });
//   }, [availableWidth, basePackedSegments, effectiveBaseFontSize, isZoomed, lineTokenCaps]);
//
//   const effectivePageFontSize = effectiveBaseFontSize;
//
//   if (!pageData) return null;
//
//   const needsFallbackGlyphCleanup = effectiveFont !== 'IndoPak-Nastaleeq';
//   const isNastaleeq = effectiveFont === 'IndoPak-Nastaleeq';
//   const pageMistakeCount = getPageMistakeCount(mistakesState, pageNumber);
//   const canFillPageHeight = !isZoomedIn && !showRomanEnglish && minPageHeight > 0;
//   const fullGridLineThreshold = mode === '13' ? 11 : 13;
//   const shouldFillVerticalRows =
//     canFillPageHeight && totalVisualLineCount >= fullGridLineThreshold;
//   const targetRowMinHeight = shouldFillVerticalRows
//     ? Math.max(
//       32,
//       Math.floor(
//         Math.max(
//           220,
//           minPageHeight - (82 + bannerCounts.headers * 68 + bannerCounts.bismillahs * 32)
//         ) / Math.max(1, totalVisualLineCount)
//       )
//     )
//     : undefined;
//
//   const renderSurahBanner = (surahNumber, keySuffix) => {
//     const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNumber));
//     const calligraphy = getSurahCalligraphyProps(surahNumber, surahFontStyle);
//     return (
//       <View key={`banner-${surahNumber}-${pageNumber}-${keySuffix}`} style={styles.surahBanner}>
//         <Text
//           style={[styles.surahBannerCalligraphy, { fontFamily: calligraphy.fontFamily }]}
//           allowFontScaling={false}
//         >
//           {calligraphy.text}
//         </Text>
//         {surahMeta && (
//           <Text style={styles.surahBannerSub}>
//             {surahMeta.number}. {surahMeta.englishName} ({surahMeta.revelationType})
//           </Text>
//         )}
//       </View>
//     );
//   };
//
//   const renderBismillahRow = (surahNumber, keySuffix) => (
//     <View key={`bism-${surahNumber}-${pageNumber}-${keySuffix}`} style={styles.bismillahRow}>
//       <Text
//         style={[
//           styles.bismillahText,
//           {
//             fontFamily: effectiveFont,
//             fontSize: Math.min(26, effectiveBaseFontSize + 1),
//             lineHeight: isNastaleeq
//               ? undefined
//               : Math.round(Math.min(26, effectiveBaseFontSize + 1) * 2.2),
//           },
//         ]}
//         allowFontScaling={false}
//       >
//         بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
//       </Text>
//     </View>
//   );
//
//   const renderPackedLine = (packedLine, lineKey, capKey) => {
//     const { tokens } = packedLine;
//     const isFatihahLine =
//       tokens.length > 0 && tokens.every((t) => Number(t.surahNumber) === 1);
//
//     // Omit explicit lineHeight on IndoPak-Nastaleeq so Android uses full Nastaleeq ascent/descent without clipping diacritics
//     const effectiveLineHeight = isNastaleeq
//       ? undefined
//       : Math.round(effectivePageFontSize * (mode === '13' ? 2.15 : 2.1));
//
//     const romanLine = showRomanEnglish
//       ? tokens
//         .filter((t) => !t.isEndMarker && t.roman)
//         .map((t) => t.roman)
//         .join(' ')
//         .trim()
//       : '';
//
//     const handleLineTextLayout = (e) => {
//       const lineCount = e.nativeEvent?.lines?.length || 1;
//       if (lineCount > 1 && tokens.length > 2) {
//         const nextCap = tokens.length - 1;
//         setLineTokenCaps((prev) =>
//           prev[capKey] && prev[capKey] <= nextCap ? prev : { ...prev, [capKey]: nextCap }
//         );
//       }
//     };
//
//     return (
//       <View
//         key={lineKey}
//         style={[
//           styles.mushafLineRow,
//           targetRowMinHeight ? { minHeight: targetRowMinHeight } : null,
//         ]}
//       >
//         <Text
//           allowFontScaling={false}
//           onTextLayout={handleLineTextLayout}
//           style={[
//             styles.unifiedLineText,
//             {
//               fontFamily: effectiveFont,
//               fontSize: effectivePageFontSize,
//               lineHeight: effectiveLineHeight,
//               textAlign: isFatihahLine ? 'center' : 'right',
//               paddingHorizontal: 8,
//               paddingVertical: 3,
//             },
//           ]}
//         >
//           {tokens.map((token, idx) => {
//             const ayahKey = makeAyahMistakeKey(token.surahNumber, token.ayahNumber);
//             const isAyahMarked = Boolean(mistakesState?.ayahs?.[ayahKey]);
//             const wordKey = makeWordMistakeKey(
//               token.surahNumber,
//               token.ayahNumber,
//               token.wordIndex
//             );
//             const isWordMarked =
//               !token.isEndMarker && Boolean(mistakesState?.words?.[wordKey]);
//             const isMarked = isWordMarked || (!token.isEndMarker && isAyahMarked);
//             const isAyahActive = activeAyahKey === ayahKey;
//             const isWordSelected =
//               !token.isEndMarker && Boolean(selectedWordKey && selectedWordKey === wordKey);
//             const isSajdah = isSajdahAyah(token.surahNumber, token.ayahNumber);
//
//             const rawDisplayWord =
//               scriptType === 'uthmani'
//                 ? token.textUthmani || token.textIndopak || token.text
//                 : token.textIndopak || token.text;
//
//             const displayWord = sanitizeQuranText(rawDisplayWord, {
//               normalizeSukun: needsFallbackGlyphCleanup,
//               normalizeNastaleeq: isNastaleeq,
//             });
//
//             const handleTokenPress = () => {
//               if (hifzMode) {
//                 if (token.isEndMarker) {
//                   onToggleAyahMistake?.({
//                     surahNumber: token.surahNumber,
//                     ayahNumber: token.ayahNumber,
//                     pageNumber,
//                   });
//                 } else {
//                   onToggleWordMistake?.({
//                     surahNumber: token.surahNumber,
//                     ayahNumber: token.ayahNumber,
//                     wordIndex: token.wordIndex,
//                     wordText: displayWord,
//                     pageNumber,
//                   });
//                 }
//               } else {
//                 onPressAyah?.(token.surahNumber, token.ayahNumber, {
//                   ...token,
//                   displayWord,
//                   wordKey,
//                 });
//               }
//             };
//
//             const handleTokenLongPress = () => {
//               onLongPressAyah?.(token.surahNumber, token.ayahNumber, {
//                 ...token,
//                 displayWord,
//                 wordKey,
//               });
//             };
//
//             if (!token.isEndMarker && !displayWord) {
//               return null;
//             }
//
//             const sep = idx > 0 ? ' ' : '';
//
//             if (token.isEndMarker) {
//               const ayahDigits = displayWord || toArabicDigits(token.ayahNumber);
//               return (
//                 <React.Fragment key={`${lineKey}-t-${idx}`}>
//                   {sep}
//                   <Text
//                     onPress={handleTokenPress}
//                     onLongPress={handleTokenLongPress}
//                     style={[
//                       styles.ayahEndMarker,
//                       {
//                         fontFamily: effectiveFont,
//                         fontWeight: 'normal',
//                         fontSize: Math.max(11, Math.round(effectivePageFontSize * 0.92)),
//                       },
//                       isSajdah && !isAyahMarked && styles.ayahEndSajdah,
//                       isAyahMarked && styles.ayahEndMarked,
//                     ]}
//                   >
//                     ۝{ayahDigits}
//                     {isSajdah ? '۩' : ''}
//                   </Text>
//                 </React.Fragment>
//               );
//             }
//
//             return (
//               <React.Fragment key={`${lineKey}-t-${idx}`}>
//                 {sep}
//                 <Text
//                   onPress={handleTokenPress}
//                   onLongPress={handleTokenLongPress}
//                   style={[
//                     styles.wordSpan,
//                     isSajdah && !isAyahActive && !isWordSelected && !isMarked && styles.wordSpanSajdah,
//                     isAyahActive && !isWordSelected && styles.wordSpanActive,
//                     isWordSelected && !isMarked && styles.wordSpanSelected,
//                     isMarked && styles.wordSpanMistake,
//                   ]}
//                 >
//                   {displayWord}
//                 </Text>
//               </React.Fragment>
//             );
//           })}
//         </Text>
//         {!!romanLine && (
//           <Text style={[styles.romanLineText, { textAlign: isFatihahLine ? 'center' : 'right' }]}>
//             {romanLine}
//           </Text>
//         )}
//       </View>
//     );
//   };
//
//   const renderBody = () => {
//     let globalLineIdx = 0;
//     return packedSegments.map((seg, segIdx) => {
//       if (seg.type === 'surahHeader') {
//         return renderSurahBanner(seg.surahNumber, segIdx);
//       }
//       if (seg.type === 'bismillah') {
//         return renderBismillahRow(seg.surahNumber, segIdx);
//       }
//       const blkLines = seg.lines || [];
//       return blkLines.map((lineObj, blkIdx) => {
//         const key = `m-${mode}-p${pageNumber}-s${segIdx}-l${globalLineIdx++}`;
//         const capKey = `s${segIdx}-l${blkIdx}`;
//         return renderPackedLine(lineObj, key, capKey);
//       });
//     });
//   };
//
//   return (
//     <View
//       style={[
//         styles.pageCard,
//         canFillPageHeight && { minHeight: minPageHeight },
//       ]}
//     >
//       <View
//         style={[
//           styles.pageInnerFrame,
//           canFillPageHeight && { minHeight: Math.max(380, minPageHeight - 10) },
//         ]}
//       >
//         {/* Top Mushaf Ornament Bar (Clickable Surah | Page | Para) */}
//         <View style={styles.pageHeader}>
//           <TouchableOpacity
//             onPress={() => onPressHeaderSurah?.()}
//             disabled={!onPressHeaderSurah}
//             style={styles.headerPill}
//             activeOpacity={0.75}
//           >
//             <Text style={styles.headerPillText} numberOfLines={1}>
//               {pageSurahMeta
//                 ? `${pageSurahMeta.name} • ${pageSurahMeta.englishName}`
//                 : `${mode}-Line Mushaf`}
//             </Text>
//           </TouchableOpacity>
//
//           <View style={styles.pageHeaderCenter}>
//             {(pageMistakeCount > 0 || hifzMode) && (
//               <TouchableOpacity
//                 onPress={() => onPressMistakeBadge?.()}
//                 style={styles.mistakePageBadge}
//                 activeOpacity={0.75}
//               >
//                 <Text style={styles.mistakePageBadgeText}>
//                   Mistakes: {pageMistakeCount}
//                 </Text>
//               </TouchableOpacity>
//             )}
//             <TouchableOpacity
//               onPress={() => onPressHeaderPage?.()}
//               disabled={!onPressHeaderPage}
//               style={styles.pageBadge}
//               hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
//               activeOpacity={0.75}
//             >
//               <Text style={styles.pageBadgeText}>
//                 {toArabicDigits(pageNumber)} • p.{pageNumber} ▾
//               </Text>
//             </TouchableOpacity>
//           </View>
//
//           <TouchableOpacity
//             onPress={() => onPressHeaderJuz?.()}
//             disabled={!onPressHeaderJuz}
//             style={styles.headerPill}
//             activeOpacity={0.75}
//           >
//             <Text style={styles.headerPillText} numberOfLines={1}>
//               {pageData.juzNumber
//                 ? `الجزء ${toArabicDigits(pageData.juzNumber)} • Para ${pageData.juzNumber}`
//                 : `${mode}-Line`}
//             </Text>
//           </TouchableOpacity>
//         </View>
//
//         {/* Unified Full-Width Mushaf Lines */}
//         <View
//           style={[styles.linesBox, shouldFillVerticalRows && { flex: 1 }]}
//           onLayout={(e) => {
//             const w = e.nativeEvent?.layout?.width;
//             const innerW = w ? Math.max(240, w - 6) : 0;
//             if (innerW && Math.abs(innerW - linesWidth) > 2) {
//               setLinesWidth(innerW);
//             }
//           }}
//         >
//           {renderBody()}
//         </View>
//
//         {/* Bottom Ornamental Page Number Footer */}
//         <View style={styles.pageFooter}>
//           <Text style={styles.pageFooterText} numberOfLines={1}>
//             {hifzMode
//               ? 'Tap word (or ۝ Ayah) to mark • Drag right → to flip page'
//               : 'Drag right → to turn page • Pinch to zoom • Tap Ayah'}
//           </Text>
//           <View style={styles.bottomPagePill}>
//             <Text style={styles.bottomPagePillText}>
//               {toArabicDigits(pageNumber)}
//             </Text>
//           </View>
//         </View>
//       </View>
//     </View>
//   );
// }
//