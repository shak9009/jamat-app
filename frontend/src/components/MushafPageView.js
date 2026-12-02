import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, useWindowDimensions } from 'react-native';
import styles from '../styles/MushafPageView.styles';
import {
  DEFAULT_QURAN_FONT,
  DEFAULT_SURAH_CALLIGRAPHY_FONT,
  getSurahCalligraphyProps,
  toArabicDigits,
} from '../constants/fonts';
import { SURAHS_LIST } from '../data/quranData';
import {
  makeWordMistakeKey,
  makeAyahMistakeKey,
  getPageMistakeCount,
} from '../services/hifzStorageService';
import { sanitizeQuranText, isSajdahAyah } from '../utils/quranText';

function getFontUnitFactors(fontFamily) {
  if (fontFamily === 'IndoPak-Nastaleeq') {
    return { charFactor: 0.36, gapFactor: 0.25, endBaseFactor: 0.39 };
  }
  if (fontFamily === 'IndoPak-DigitalKhatt') {
    return { charFactor: 0.42, gapFactor: 0.28, endBaseFactor: 0.43 };
  }
  return { charFactor: 0.45, gapFactor: 0.29, endBaseFactor: 0.45 };
}

function estimateTokenUnits(token, scriptType = 'indopak', fontFamily = DEFAULT_QURAN_FONT) {
  const { charFactor, gapFactor, endBaseFactor } = getFontUnitFactors(fontFamily);
  const raw =
    scriptType === 'uthmani'
      ? token.textUthmani || token.textIndopak || token.text || ''
      : token.textIndopak || token.text || '';
  const clean = sanitizeQuranText(raw, {
    normalizeSukun: fontFamily !== 'IndoPak-Nastaleeq',
    normalizeNastaleeq: fontFamily === 'IndoPak-Nastaleeq',
  });
  const baseLen = clean.replace(
    /[\u064B-\u065F\u0670\u06D6-\u06ED\u0615]/g,
    ''
  ).length;
  return token.isEndMarker
    ? Math.max(1.25, baseLen * endBaseFactor + 0.95)
    : baseLen * charFactor + gapFactor;
}

/**
 * Greedily packs a continuous block of Quran tokens into full end-to-end lines.
 * Only advances to the next line once adding the next token would cross the line margin.
 */
function packTokensEndToEnd(tokens, budgetUnits, scriptType, fontFamily) {
  if (!tokens?.length) return [];
  const safeBudget = Math.max(6, budgetUnits);
  const lines = [];
  let curTokens = [];
  let curUnits = 0;

  for (const token of tokens) {
    const u = estimateTokenUnits(token, scriptType, fontFamily);
    if (curTokens.length > 0 && curUnits + u > safeBudget) {
      lines.push({ tokens: curTokens, units: curUnits });
      curTokens = [token];
      curUnits = u;
    } else {
      curTokens.push(token);
      curUnits += u;
    }
  }
  if (curTokens.length > 0) {
    lines.push({ tokens: curTokens, units: curUnits });
  }
  return lines;
}

/**
 * Renders an authentic 15-Line or 13-Line Mushaf page card.
 * Each line renders inside a single unified <Text> node with nested word spans so
 * cursive Arabic glyphs never clip at individual box edges and spaces stay natural.
 */
export default function MushafPageView({
  mode = '15', // '15' | '13'
  pageData,
  selectedFont = DEFAULT_QURAN_FONT,
  scriptType = 'indopak', // 'indopak' | 'uthmani'
  showRomanEnglish = false,
  arabicFontSize = 24,
  surahFontStyle = DEFAULT_SURAH_CALLIGRAPHY_FONT,
  minPageHeight = 0,
  hifzMode = false,
  mistakesState = { words: {}, ayahs: {} },
  onToggleWordMistake,
  onToggleAyahMistake,
  onPressAyah,
  onPressMistakeBadge,
  activeAyahKey = null,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [linesWidth, setLinesWidth] = useState(0);
  const [lineFitSizes, setLineFitSizes] = useState({});

  const availableWidth = linesWidth > 0 ? linesWidth : Math.max(240, windowWidth - 48);
  const effectiveFont =
    selectedFont || (scriptType === 'uthmani' ? 'Amiri-Regular' : DEFAULT_QURAN_FONT);
  const pageNumber = pageData?.pageNumber || 1;

  // Reset per-line fit adjustments whenever page/font/script/zoom/width changes
  useEffect(() => {
    setLineFitSizes({});
  }, [pageNumber, effectiveFont, scriptType, availableWidth, arabicFontSize, mode]);

  const { segments, originalTextLineCount, pageSurahMeta } = useMemo(() => {
    if (!pageData) {
      return { segments: [], originalTextLineCount: 15, pageSurahMeta: null };
    }

    const segs = [];
    let currentTokens = [];
    let origTextLines = 0;

    const flushTokens = () => {
      if (currentTokens.length > 0) {
        segs.push({ type: 'textBlock', tokens: currentTokens });
        currentTokens = [];
      }
    };

    if (mode === '13' && Array.isArray(pageData.rows)) {
      for (const row of pageData.rows) {
        if (row.type === 'surahHeader' || row.type === 'bismillah') {
          flushTokens();
          segs.push(row);
        } else {
          origTextLines += 1;
          currentTokens.push(...(row.tokens || []));
        }
      }
      flushTokens();
    } else {
      const lines = pageData.lines || [];
      const surahStarts = pageData.surahStarts || [];
      origTextLines = lines.length;

      for (const line of lines) {
        const startingHere = surahStarts.filter((s) => s.beforeLine === line.lineNumber);
        if (startingHere.length > 0) {
          flushTokens();
          for (const s of startingHere) {
            segs.push({ type: 'surahHeader', surahNumber: s.surahNumber });
            if (s.surahNumber !== 1 && s.surahNumber !== 9) {
              segs.push({ type: 'bismillah', surahNumber: s.surahNumber });
            }
          }
        }
        currentTokens.push(...(line.tokens || []));
      }
      flushTokens();
    }

    const firstTextSeg = segs.find((s) => s.type === 'textBlock');
    const firstToken = firstTextSeg?.tokens?.[0];
    const surahNum = firstToken?.surahNumber || pageData?.surahStarts?.[0]?.surahNumber;
    const surahMeta = surahNum
      ? SURAHS_LIST.find((s) => s.number === Number(surahNum)) || null
      : null;

    return {
      segments: segs,
      originalTextLineCount: Math.max(1, origTextLines),
      pageSurahMeta: surahMeta,
    };
  }, [mode, pageData]);

  // Solve base font size so page tokens pack end-to-end into ~15 / ~13 clean lines
  const pageFitFontSize = useMemo(() => {
    const textBlocks = segments.filter((s) => s.type === 'textBlock');
    if (!textBlocks.length) return mode === '13' ? 21 : 19;

    const maxTry = mode === '13' ? 22 : 19;
    const minTry = 13;
    const maxAllowedLines = Math.max(originalTextLineCount, mode === '13' ? 12 : 14);

    for (let trySize = maxTry; trySize >= minTry; trySize--) {
      const budget = (availableWidth - 10) / trySize;
      let totalLines = 0;
      for (const blk of textBlocks) {
        totalLines += packTokensEndToEnd(blk.tokens, budget, scriptType, effectiveFont).length;
      }
      if (totalLines <= maxAllowedLines) {
        return trySize;
      }
    }
    return minTry;
  }, [availableWidth, effectiveFont, mode, originalTextLineCount, scriptType, segments]);

  const isZoomedIn = arabicFontSize > 24;
  const effectiveBaseFontSize = useMemo(() => {
    if (isZoomedIn) {
      return Math.min(44, Math.round(pageFitFontSize + (arabicFontSize - 24)));
    }
    if (arabicFontSize < 24) {
      return Math.max(12, Math.round(pageFitFontSize * (arabicFontSize / 24)));
    }
    return pageFitFontSize;
  }, [arabicFontSize, isZoomedIn, pageFitFontSize]);

  const packedSegments = useMemo(() => {
    const lineBudget = (availableWidth - 10) / effectiveBaseFontSize;
    return segments.map((seg) => {
      if (seg.type !== 'textBlock') return seg;
      return {
        type: 'textBlock',
        lines: packTokensEndToEnd(seg.tokens, lineBudget, scriptType, effectiveFont),
      };
    });
  }, [availableWidth, effectiveBaseFontSize, effectiveFont, scriptType, segments]);

  if (!pageData) return null;

  const needsFallbackGlyphCleanup = effectiveFont !== 'IndoPak-Nastaleeq';
  const isNastaleeq = effectiveFont === 'IndoPak-Nastaleeq';
  const pageMistakeCount = getPageMistakeCount(mistakesState, pageNumber);
  const canFillPageHeight = !isZoomedIn && !showRomanEnglish && minPageHeight > 0;

  const renderSurahBanner = (surahNumber, keySuffix) => {
    const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNumber));
    const calligraphy = getSurahCalligraphyProps(surahNumber, surahFontStyle);
    return (
      <View key={`banner-${surahNumber}-${pageNumber}-${keySuffix}`} style={styles.surahBanner}>
        <Text
          style={[styles.surahBannerCalligraphy, { fontFamily: calligraphy.fontFamily }]}
          allowFontScaling={false}
        >
          {calligraphy.text}
        </Text>
        {surahMeta && (
          <Text style={styles.surahBannerSub}>
            {surahMeta.number}. {surahMeta.englishName} ({surahMeta.revelationType})
          </Text>
        )}
      </View>
    );
  };

  const renderBismillahRow = (surahNumber, keySuffix) => (
    <View key={`bism-${surahNumber}-${pageNumber}-${keySuffix}`} style={styles.bismillahRow}>
      <Text
        style={[
          styles.bismillahText,
          {
            fontFamily: effectiveFont,
            fontSize: Math.min(26, effectiveBaseFontSize + 1),
            lineHeight: isNastaleeq
              ? undefined
              : Math.round(Math.min(26, effectiveBaseFontSize + 1) * 2.2),
          },
        ]}
        allowFontScaling={false}
      >
        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
      </Text>
    </View>
  );

  const renderPackedLine = (packedLine, lineKey) => {
    const { tokens } = packedLine;
    const measuredFont = lineFitSizes[lineKey];
    const effectiveLineFontSize = measuredFont
      ? Math.min(effectiveBaseFontSize, measuredFont)
      : effectiveBaseFontSize;

    // Omit explicit lineHeight on IndoPak-Nastaleeq so Android CustomLineHeightSpan never clips diacritics
    const effectiveLineHeight = isNastaleeq
      ? undefined
      : Math.round(effectiveLineFontSize * (mode === '13' ? 2.22 : 2.12));

    const romanLine = showRomanEnglish
      ? tokens
          .filter((t) => !t.isEndMarker && t.roman)
          .map((t) => t.roman)
          .join(' ')
          .trim()
      : '';

    const handleSingleLineCheck = (e) => {
      const wrappedLineCount = e.nativeEvent?.lines?.length || 1;
      if (wrappedLineCount > 1 && effectiveLineFontSize > 11) {
        const nextSize = Math.max(11, effectiveLineFontSize - 1);
        setLineFitSizes((prev) =>
          prev[lineKey] === nextSize ? prev : { ...prev, [lineKey]: nextSize }
        );
      }
    };

    return (
      <View key={lineKey} style={styles.mushafLineRow}>
        <Text
          allowFontScaling={false}
          onTextLayout={handleSingleLineCheck}
          style={[
            styles.unifiedLineText,
            {
              fontFamily: effectiveFont,
              fontSize: effectiveLineFontSize,
              lineHeight: effectiveLineHeight,
            },
          ]}
        >
          {tokens.map((token, idx) => {
            const ayahKey = makeAyahMistakeKey(token.surahNumber, token.ayahNumber);
            const isAyahMarked = Boolean(mistakesState?.ayahs?.[ayahKey]);
            const wordKey = makeWordMistakeKey(
              token.surahNumber,
              token.ayahNumber,
              token.wordIndex
            );
            const isWordMarked =
              !token.isEndMarker && Boolean(mistakesState?.words?.[wordKey]);
            const isMarked = isWordMarked || (!token.isEndMarker && isAyahMarked);
            const isAyahActive = activeAyahKey === ayahKey;
            const isSajdah = isSajdahAyah(token.surahNumber, token.ayahNumber);

            const rawDisplayWord =
              scriptType === 'uthmani'
                ? token.textUthmani || token.textIndopak || token.text
                : token.textIndopak || token.text;

            const displayWord = sanitizeQuranText(rawDisplayWord, {
              normalizeSukun: needsFallbackGlyphCleanup,
              normalizeNastaleeq: isNastaleeq,
            });

            const handleTokenPress = () => {
              if (hifzMode) {
                if (token.isEndMarker) {
                  onToggleAyahMistake?.({
                    surahNumber: token.surahNumber,
                    ayahNumber: token.ayahNumber,
                    pageNumber,
                  });
                } else {
                  onToggleWordMistake?.({
                    surahNumber: token.surahNumber,
                    ayahNumber: token.ayahNumber,
                    wordIndex: token.wordIndex,
                    wordText: displayWord,
                    pageNumber,
                  });
                }
              } else {
                onPressAyah?.(token.surahNumber, token.ayahNumber);
              }
            };

            const trailingSpace = idx < tokens.length - 1 ? ' ' : '';

            if (token.isEndMarker) {
              return (
                <Text
                  key={`${lineKey}-t-${idx}`}
                  onPress={handleTokenPress}
                  style={[
                    styles.ayahEndMarker,
                    { fontSize: Math.max(11, Math.round(effectiveLineFontSize * 0.88)) },
                    isSajdah && !isAyahMarked && styles.ayahEndSajdah,
                    isAyahMarked && styles.ayahEndMarked,
                  ]}
                >
                  {'\u00A0'}۝{displayWord}
                  {isSajdah ? '\u00A0۩' : ''}
                  {trailingSpace}
                </Text>
              );
            }

            return (
              <Text
                key={`${lineKey}-t-${idx}`}
                onPress={handleTokenPress}
                style={[
                  styles.wordSpan,
                  isSajdah && !isAyahActive && !isMarked && styles.wordSpanSajdah,
                  isAyahActive && styles.wordSpanActive,
                  isMarked && styles.wordSpanMistake,
                ]}
              >
                {displayWord}
                {trailingSpace}
              </Text>
            );
          })}
        </Text>
        {!!romanLine && <Text style={styles.romanLineText}>{romanLine}</Text>}
      </View>
    );
  };

  const renderBody = () => {
    let globalLineIdx = 0;
    return packedSegments.map((seg, segIdx) => {
      if (seg.type === 'surahHeader') {
        return renderSurahBanner(seg.surahNumber, segIdx);
      }
      if (seg.type === 'bismillah') {
        return renderBismillahRow(seg.surahNumber, segIdx);
      }
      const blkLines = seg.lines || [];
      return blkLines.map((lineObj) => {
        const key = `m-${mode}-p${pageNumber}-s${segIdx}-l${globalLineIdx++}`;
        return renderPackedLine(lineObj, key);
      });
    });
  };

  return (
    <View
      style={[
        styles.pageCard,
        canFillPageHeight && { minHeight: minPageHeight },
      ]}
    >
      <View
        style={[
          styles.pageInnerFrame,
          canFillPageHeight && { minHeight: Math.max(380, minPageHeight - 10) },
        ]}
      >
        {/* Top Mushaf Ornament Bar (Surah | Page | Para) */}
        <View style={styles.pageHeader}>
          <View style={styles.headerPill}>
            <Text style={styles.headerPillText} numberOfLines={1}>
              {pageSurahMeta
                ? `${pageSurahMeta.name} • ${pageSurahMeta.englishName}`
                : `${mode}-Line Mushaf`}
            </Text>
          </View>

          <View style={styles.pageHeaderCenter}>
            {(pageMistakeCount > 0 || hifzMode) && (
              <TouchableOpacity
                onPress={() => onPressMistakeBadge?.()}
                style={styles.mistakePageBadge}
                activeOpacity={0.75}
              >
                <Text style={styles.mistakePageBadgeText}>
                  Mistakes: {pageMistakeCount}
                </Text>
              </TouchableOpacity>
            )}
            <View style={styles.pageBadge}>
              <Text style={styles.pageBadgeText}>
                {toArabicDigits(pageNumber)} • p.{pageNumber}
              </Text>
            </View>
          </View>

          <View style={styles.headerPill}>
            <Text style={styles.headerPillText} numberOfLines={1}>
              {pageData.juzNumber
                ? `الجزء ${toArabicDigits(pageData.juzNumber)} • Para ${pageData.juzNumber}`
                : `${mode}-Line`}
            </Text>
          </View>
        </View>

        {/* Unified Full-Width Mushaf Lines */}
        <View
          style={styles.linesBox}
          onLayout={(e) => {
            const w = e.nativeEvent?.layout?.width;
            const innerW = w ? Math.max(220, w - 18) : 0;
            if (innerW && Math.abs(innerW - linesWidth) > 2) {
              setLinesWidth(innerW);
            }
          }}
        >
          {renderBody()}
        </View>

        {/* Bottom Ornamental Page Number Footer */}
        <View style={styles.pageFooter}>
          <Text style={styles.pageFooterText} numberOfLines={1}>
            {hifzMode
              ? 'Tap word (or ۝ Ayah) to mark • Swipe left/right for pages'
              : 'Swipe page left/right • Pinch to zoom • Tap Ayah for audio/tafseer'}
          </Text>
          <View style={styles.bottomPagePill}>
            <Text style={styles.bottomPagePillText}>
              {toArabicDigits(pageNumber)}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
