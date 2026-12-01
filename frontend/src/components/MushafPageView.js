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
    return { charFactor: 0.37, gapFactor: 0.48, endBaseFactor: 0.4 };
  }
  if (fontFamily === 'IndoPak-DigitalKhatt') {
    return { charFactor: 0.43, gapFactor: 0.48, endBaseFactor: 0.44 };
  }
  return { charFactor: 0.46, gapFactor: 0.48, endBaseFactor: 0.46 };
}

function estimateLineUnits(tokens = [], scriptType = 'indopak', fontFamily = DEFAULT_QURAN_FONT) {
  const { charFactor, gapFactor, endBaseFactor } = getFontUnitFactors(fontFamily);
  let units = 0;
  for (const t of tokens) {
    const raw =
      scriptType === 'uthmani'
        ? t.textUthmani || t.textIndopak || t.text || ''
        : t.textIndopak || t.text || '';
    const baseLen = raw.replace(
      /[\u064B-\u065F\u0670\u06D6-\u06ED\u0615\uE000-\uF8FF\u200B\u2002\u200F\uFEFF]/g,
      ''
    ).length;
    units += t.isEndMarker
      ? Math.max(1.25, baseLen * endBaseFactor + 0.95)
      : baseLen * charFactor + gapFactor;
  }
  return units;
}

/**
 * Renders an authentic 15-Line or 13-Line Mushaf page card with:
 * - Traditional bordered Quran frame + Para/Surah/Page header badges
 * - Full edge-to-edge justified Mushaf lines matching printed Quran layout
 * - Auto-fit safeguard so lines never clip across fonts or screen sizes
 * - Hifz word/ayah tap-to-mark red underline & Sajdah highlights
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

  const availableWidth = linesWidth > 0 ? linesWidth : Math.max(250, windowWidth - 46);
  const effectiveFont = selectedFont || DEFAULT_QURAN_FONT;
  const pageNumber = pageData?.pageNumber || 1;

  // Reset per-line overflow measurements when page/font/script/zoom/width changes
  useEffect(() => {
    setLineFitSizes({});
  }, [pageNumber, effectiveFont, scriptType, availableWidth, arabicFontSize, mode]);

  const tokenLines = useMemo(() => {
    if (!pageData) return [];
    return mode === '13' && Array.isArray(pageData.rows)
      ? pageData.rows.filter((r) => r.type === 'text').map((r) => r.tokens || [])
      : (pageData.lines || []).map((l) => l.tokens || []);
  }, [mode, pageData]);

  const { pageFitFontSize, maxUnits } = useMemo(() => {
    let maxU = 0;
    for (const tokens of tokenLines) {
      const u = estimateLineUnits(tokens, scriptType, effectiveFont);
      if (u > maxU) maxU = u;
    }
    if (maxU <= 0) {
      return { pageFitFontSize: mode === '13' ? 23 : 20, maxUnits: 18 };
    }
    const computed = Math.floor((availableWidth - 6) / maxU);
    return {
      pageFitFontSize: Math.max(13, Math.min(mode === '13' ? 25 : 22, computed)),
      maxUnits: maxU,
    };
  }, [availableWidth, effectiveFont, mode, scriptType, tokenLines]);

  const pageSurahMeta = useMemo(() => {
    const firstToken = tokenLines.find((arr) => arr.length > 0)?.[0];
    const surahNum = firstToken?.surahNumber || pageData?.surahStarts?.[0]?.surahNumber;
    if (!surahNum) return null;
    return SURAHS_LIST.find((s) => s.number === Number(surahNum)) || null;
  }, [pageData, tokenLines]);

  if (!pageData) return null;

  const needsFallbackGlyphCleanup =
    effectiveFont === 'IndoPak-DigitalKhatt' || effectiveFont === 'Amiri-Regular';
  const pageMistakeCount = getPageMistakeCount(mistakesState, pageNumber);

  const isZoomedIn = arabicFontSize > 24;
  const requestedBase = mode === '13' ? arabicFontSize : Math.max(16, arabicFontSize - 1);
  const lineFontSize = isZoomedIn
    ? Math.min(44, Math.round(pageFitFontSize + (arabicFontSize - 24)))
    : Math.max(
        12,
        Math.min(requestedBase, Math.round(pageFitFontSize * (arabicFontSize / 24)))
      );

  const canFillPageHeight = !isZoomedIn && !showRomanEnglish && minPageHeight > 0;
  const totalRenderedRows =
    mode === '13' && Array.isArray(pageData.rows)
      ? Math.max(13, pageData.rows.length)
      : Math.max(15, (pageData.lines?.length || 15) + (pageData.surahStarts?.length ? 2 : 0));
  const heightCappedFontSize = canFillPageHeight
    ? Math.max(13, Math.floor((Math.max(300, minPageHeight - 96) / totalRenderedRows) / 2.15))
    : lineFontSize;
  const balancedLineFontSize = isZoomedIn
    ? lineFontSize
    : Math.min(lineFontSize, heightCappedFontSize);

  const renderSurahBanner = (surahNumber) => {
    const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNumber));
    const calligraphy = getSurahCalligraphyProps(surahNumber, surahFontStyle);
    return (
      <View key={`banner-${surahNumber}-${pageNumber}`} style={styles.surahBanner}>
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

  const renderBismillahRow = (surahNumber) => (
    <View key={`bism-${surahNumber}-${pageNumber}`} style={styles.bismillahRow}>
      <Text
        style={[
          styles.bismillahText,
          {
            fontFamily: effectiveFont,
            fontSize: Math.min(26, lineFontSize + 1),
            lineHeight: Math.round(Math.min(26, lineFontSize + 1) * 1.85),
          },
        ]}
      >
        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
      </Text>
    </View>
  );

  const renderLineTokens = (tokens, lineKey) => {
    const lineUnits = estimateLineUnits(tokens, scriptType, effectiveFont);
    const singleLineEstimateFont =
      lineUnits > 0 ? Math.max(12, Math.floor((availableWidth - 6) / lineUnits)) : balancedLineFontSize;
    const baseLineFontSize = isZoomedIn
      ? lineFontSize
      : Math.min(balancedLineFontSize, singleLineEstimateFont);

    const measuredFont = lineFitSizes[lineKey];
    const effectiveLineFontSize =
      !isZoomedIn && measuredFont
        ? Math.min(baseLineFontSize, measuredFont)
        : baseLineFontSize;

    const effectiveLineHeight = Math.round(
      effectiveLineFontSize * (mode === '13' ? 2.18 : 2.05)
    );
    const minWordGap = Math.max(6, Math.round(effectiveLineFontSize * 0.38));

    const isShortEndingLine = !isZoomedIn && tokens.length <= 2 && lineUnits < maxUnits * 0.45;
    const romanLine = showRomanEnglish
      ? tokens
          .filter((t) => !t.isEndMarker && t.roman)
          .map((t) => t.roman)
          .join(' ')
          .trim()
      : '';

    const renderedTokens = tokens.map((token, idx) => {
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
        stripPua: needsFallbackGlyphCleanup,
      }).trim();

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

      const trailingSpace = isZoomedIn && idx < tokens.length - 1 ? ' ' : '';

      if (token.isEndMarker) {
        return (
          <Text
            key={`${lineKey}-t-${idx}`}
            numberOfLines={isZoomedIn ? undefined : 1}
            allowFontScaling={false}
            onPress={handleTokenPress}
            style={[
              styles.ayahEndMarker,
              {
                fontFamily: effectiveFont,
                fontSize: Math.max(11, Math.round(effectiveLineFontSize * 0.86)),
                lineHeight: effectiveLineHeight,
              },
              isSajdah && !isAyahMarked && styles.ayahEndSajdah,
              isAyahMarked && styles.ayahEndMarked,
            ]}
          >
            ۝{displayWord}
            {isSajdah ? ' ۩' : ''}
            {trailingSpace}
          </Text>
        );
      }

      return (
        <Text
          key={`${lineKey}-t-${idx}`}
          numberOfLines={isZoomedIn ? undefined : 1}
          allowFontScaling={false}
          onPress={handleTokenPress}
          style={[
            styles.wordSpan,
            {
              fontFamily: effectiveFont,
              fontSize: effectiveLineFontSize,
              lineHeight: effectiveLineHeight,
            },
            isSajdah && !isAyahActive && !isMarked && styles.wordSpanSajdah,
            isAyahActive && styles.wordSpanActive,
            isMarked && styles.wordSpanMistake,
          ]}
        >
          {displayWord}
          {trailingSpace}
        </Text>
      );
    });

    const handleRowOverflowCheck = (e) => {
      if (isZoomedIn || isShortEndingLine) return;
      const measuredWidth = e.nativeEvent?.layout?.width || 0;
      if (measuredWidth > availableWidth + 2) {
        const scaled = Math.max(
          11,
          Math.floor(effectiveLineFontSize * (availableWidth / measuredWidth) * 0.96)
        );
        if (scaled < effectiveLineFontSize) {
          setLineFitSizes((prev) =>
            prev[lineKey] === scaled ? prev : { ...prev, [lineKey]: scaled }
          );
        }
      }
    };

    return (
      <View
        key={lineKey}
        style={[
          styles.mushafLineRow,
          canFillPageHeight && styles.mushafLineRowExpand,
        ]}
      >
        {isZoomedIn ? (
          <View style={styles.lineFlexWrapped}>{renderedTokens}</View>
        ) : isShortEndingLine ? (
          <View style={styles.lineFlexCentered}>{renderedTokens}</View>
        ) : (
          <View style={styles.lineMeasureOuter}>
            <View
              onLayout={handleRowOverflowCheck}
              style={[
                styles.lineFlexJustified,
                { minWidth: availableWidth, columnGap: minWordGap },
              ]}
            >
              {renderedTokens}
            </View>
          </View>
        )}
        {!!romanLine && <Text style={styles.romanLineText}>{romanLine}</Text>}
      </View>
    );
  };

  const renderBody = () => {
    if (mode === '13' && Array.isArray(pageData.rows)) {
      return pageData.rows.map((row, idx) => {
        if (row.type === 'surahHeader') return renderSurahBanner(row.surahNumber);
        if (row.type === 'bismillah') return renderBismillahRow(row.surahNumber);
        return renderLineTokens(row.tokens || [], `r13-${pageNumber}-${idx}`);
      });
    }

    const lines = pageData.lines || [];
    const surahStarts = pageData.surahStarts || [];

    return lines.map((line) => {
      const startingHere = surahStarts.filter((s) => s.beforeLine === line.lineNumber);
      return (
        <React.Fragment key={`l15-${pageNumber}-${line.lineNumber}`}>
          {startingHere.map((s) => (
            <React.Fragment key={`s15-${s.surahNumber}`}>
              {renderSurahBanner(s.surahNumber)}
              {s.surahNumber !== 1 && s.surahNumber !== 9 && renderBismillahRow(s.surahNumber)}
            </React.Fragment>
          ))}
          {renderLineTokens(line.tokens || [], `line15-${pageNumber}-${line.lineNumber}`)}
        </React.Fragment>
      );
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
        {/* Top Mushaf Ornament Bar (Para | Page | Surah) */}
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

        {/* Ruled Full-Width Mushaf Lines */}
        <View
          style={styles.linesBox}
          onLayout={(e) => {
            const w = e.nativeEvent?.layout?.width;
            // Subtract inner horizontal padding (6 * 2 = 12) for exact text slot width
            const innerW = w ? Math.max(220, w - 12) : 0;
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
