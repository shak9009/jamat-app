import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import {
  DEFAULT_QURAN_FONT,
  DEFAULT_SURAH_CALLIGRAPHY_FONT,
  getSurahCalligraphyProps,
} from '../constants/fonts';
import { SURAHS_LIST } from '../data/quranData';
import {
  makeWordMistakeKey,
  makeAyahMistakeKey,
  getPageMistakeCount,
} from '../services/hifzStorageService';
import { sanitizeQuranText, isSajdahAyah } from '../utils/quranText';

/**
 * Renders a single 15-Line or 13-Line Mushaf page card.
 * Supports:
 * - Authentic Surah calligraphy headers (ArabQuranIslamic140-K7n4W / vnmnZ)
 * - Word-by-word and Ayah-level tap-to-mark red underline in Hifz mode
 * - Audio playback or Tafseer trigger on tap when not in Hifz mode
 */
function estimateLineUnits(tokens = [], scriptType = 'indopak') {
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
      ? Math.max(1.3, baseLen * 0.5 + 1.1)
      : baseLen * 0.52 + 0.34;
  }
  return units;
}

export default function MushafPageView({
  mode = '15', // '15' | '13'
  pageData,
  selectedFont = DEFAULT_QURAN_FONT,
  scriptType = 'indopak', // 'indopak' | 'uthmani'
  showRomanEnglish = false,
  arabicFontSize = 24,
  surahFontStyle = DEFAULT_SURAH_CALLIGRAPHY_FONT,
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

  const availableWidth = linesWidth > 0 ? linesWidth : Math.max(250, windowWidth - 44);

  const pageFitFontSize = useMemo(() => {
    const tokenLines =
      mode === '13' && Array.isArray(pageData?.rows)
        ? pageData.rows.filter((r) => r.type === 'text').map((r) => r.tokens || [])
        : (pageData?.lines || []).map((l) => l.tokens || []);

    let maxUnits = 0;
    for (const tokens of tokenLines) {
      const u = estimateLineUnits(tokens, scriptType);
      if (u > maxUnits) maxUnits = u;
    }

    if (maxUnits <= 0) return mode === '13' ? 21 : 17;
    const computed = Math.floor((availableWidth - 10) / maxUnits);
    return Math.max(11, Math.min(mode === '13' ? 22 : 19, computed));
  }, [availableWidth, mode, pageData, scriptType]);

  if (!pageData) return null;

  const effectiveFont = scriptType === 'uthmani' ? 'IndoPak-Nastaleeq' : selectedFont;
  const needsFallbackGlyphCleanup =
    effectiveFont === 'IndoPak-DigitalKhatt' || effectiveFont === 'Amiri-Regular';
  const pageNumber = pageData.pageNumber || 1;
  const pageMistakeCount = getPageMistakeCount(mistakesState, pageNumber);
  const requestedBase = mode === '13' ? arabicFontSize : Math.max(15, arabicFontSize - 2);
  const lineFontSize =
    arabicFontSize <= 24
      ? Math.max(
          11,
          Math.min(requestedBase, Math.round(pageFitFontSize * (arabicFontSize / 24)))
        )
      : Math.min(44, Math.round(pageFitFontSize + (arabicFontSize - 24)));
  const lineHeight = Math.round(lineFontSize * (mode === '13' ? 2.1 : 1.95));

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
          { fontFamily: effectiveFont, fontSize: lineFontSize },
        ]}
      >
        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
      </Text>
    </View>
  );

  const renderLineTokens = (tokens, lineKey) => {
    const lineUnits = estimateLineUnits(tokens, scriptType);
    const singleLineMaxFont =
      lineUnits > 0 ? Math.max(11, Math.floor((availableWidth - 10) / lineUnits)) : lineFontSize;
    const effectiveLineFontSize =
      arabicFontSize <= 24 ? Math.min(lineFontSize, singleLineMaxFont) : lineFontSize;
    const effectiveLineHeight = Math.round(
      effectiveLineFontSize * (mode === '13' ? 2.1 : 1.95)
    );

    const romanLine = showRomanEnglish
      ? tokens
          .filter((t) => !t.isEndMarker && t.roman)
          .map((t) => t.roman)
          .join(' ')
          .trim()
      : '';

    return (
      <View key={lineKey} style={styles.mushafLineRow}>
        <Text
          style={[
            styles.mushafLineText,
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
              stripPua: needsFallbackGlyphCleanup,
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

            if (token.isEndMarker) {
              return (
                <Text
                  key={`${lineKey}-t-${idx}`}
                  onPress={handleTokenPress}
                  style={[
                    styles.ayahEndMarker,
                    { fontSize: Math.max(11, Math.round(effectiveLineFontSize * 0.85)) },
                    isSajdah && !isAyahMarked && styles.ayahEndSajdah,
                    isAyahMarked && styles.ayahEndMarked,
                  ]}
                >
                  {'\u00A0'}۝{displayWord}
                  {isSajdah ? '\u00A0۩' : ''}
                  {idx < tokens.length - 1 ? ' ' : ''}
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
                {idx < tokens.length - 1 ? ' ' : ''}
              </Text>
            );
          })}
        </Text>
        {!!romanLine && <Text style={styles.romanLineText}>{romanLine}</Text>}
      </View>
    );
  };

  // Build rows uniformly for 15-line (lines + surahStarts) or 13-line (explicit rows)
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
    <View style={styles.pageCard}>
      {/* Page Top Header */}
      <View style={styles.pageHeader}>
        <Text style={styles.pageMetaLeft}>
          {mode}-Line Mushaf
          {pageData.juzNumber ? ` • Para ${pageData.juzNumber}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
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
            <Text style={styles.pageBadgeText}>Page {pageNumber}</Text>
          </View>
        </View>
      </View>

      {/* Mushaf Lines */}
      <View
        style={styles.linesContainer}
        onLayout={(e) => {
          const w = e.nativeEvent?.layout?.width;
          if (w && Math.abs(w - linesWidth) > 2) {
            setLinesWidth(w);
          }
        }}
      >
        {renderBody()}
      </View>

      {/* Subtle footer tip */}
      <View style={styles.pageFooter}>
        <Text style={styles.pageFooterText}>
          {hifzMode
            ? 'Tap any word (or ۝ Ayah) to mark Red & Underline (Auto-Saved)'
            : 'Tap any Ayah for options or enable Hifz Mode above to mark mistakes'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pageCard: {
    backgroundColor: '#fffdf7',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 14,
    marginBottom: 14,
    borderWidth: 2,
    borderColor: '#d9ccb2',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eadfc9',
  },
  pageMetaLeft: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  pageBadge: {
    backgroundColor: '#eef6f0',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#c9e2d2',
  },
  pageBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  mistakePageBadge: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  mistakePageBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#dc2626',
  },
  linesContainer: {
    gap: 2,
  },
  surahBanner: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f7f2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#c8e3d0',
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginVertical: 6,
  },
  surahBannerCalligraphy: {
    fontSize: 32,
    lineHeight: 52,
    color: '#0a3d1f',
    textAlign: 'center',
    includeFontPadding: false,
  },
  surahBannerSub: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
    marginTop: -2,
  },
  bismillahRow: {
    alignItems: 'center',
    paddingVertical: 4,
    marginBottom: 2,
  },
  bismillahText: {
    color: '#0a3d1f',
    textAlign: 'center',
    lineHeight: 42,
  },
  mushafLineRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#efe6d5',
    paddingVertical: 2,
    width: '100%',
  },
  mushafLineText: {
    width: '100%',
    textAlign: 'right',
    writingDirection: 'rtl',
    color: '#111827',
  },
  romanLineText: {
    width: '100%',
    fontSize: 12,
    lineHeight: 18,
    color: '#1b6b3c',
    fontStyle: 'italic',
    textAlign: 'left',
    marginTop: 2,
    marginBottom: 4,
  },
  wordSpan: {
    color: '#111827',
  },
  wordSpanSajdah: {
    color: '#0369a1',
    backgroundColor: '#dbeafe',
  },
  wordSpanActive: {
    color: '#1d72b8',
    backgroundColor: '#e0f2fe',
  },
  wordSpanMistake: {
    color: '#dc2626',
    textDecorationLine: 'underline',
    textDecorationColor: '#dc2626',
    backgroundColor: '#fee2e2',
  },
  ayahEndMarker: {
    color: '#1b6b3c',
    fontSize: 16,
  },
  ayahEndSajdah: {
    color: '#0284c7',
    backgroundColor: '#dbeafe',
  },
  ayahEndMarked: {
    color: '#dc2626',
    textDecorationLine: 'underline',
    backgroundColor: '#fee2e2',
  },
  pageFooter: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#eadfc9',
    alignItems: 'center',
  },
  pageFooterText: {
    fontSize: 10.5,
    color: '#78716c',
    textAlign: 'center',
  },
});
