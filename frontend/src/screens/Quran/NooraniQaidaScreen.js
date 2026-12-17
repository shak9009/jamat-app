import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import styles from '../../styles/NooraniQaidaScreen.styles';
import {
  QURAN_FONTS,
  DEFAULT_QURAN_FONT,
  URDU_FONT_FAMILY,
} from '../../constants/fonts';
import { sanitizeQuranText } from '../../utils/quranText';
import {
  AASAN_TAJWEED_BOOK_META,
  NOORANI_QAIDA_LESSONS,
  AASAN_TAJWEED_LESSONS,
  NOORANI_ARABIC_FONT_STORAGE_KEY,
  NOORANI_COMPLETED_STORAGE_KEY,
} from '../../data/nooraniQaidaData';

const TILE_COLUMNS = 3;
// Keep lesson data preserved; flip to false when ready to re-enable Noorani Qaida.
const NOORANI_QAIDA_COMING_SOON = true;

const SHORT_FONT_LABELS = {
  'IndoPak-Nastaleeq': 'IndoPak',
  'IndoPak-DigitalKhatt': 'Khatt',
  'Amiri-Regular': 'Uthmani',
};

export default function NooraniQaidaScreen() {
  if (NOORANI_QAIDA_COMING_SOON) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#f4f8f5',
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 22,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 380,
            backgroundColor: '#ffffff',
            borderRadius: 22,
            paddingVertical: 30,
            paddingHorizontal: 22,
            alignItems: 'center',
            borderWidth: 1.5,
            borderColor: '#edd79a',
            shadowColor: '#0a3d1f',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.1,
            shadowRadius: 12,
            elevation: 4,
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: '#fef3c7',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
              borderWidth: 1.5,
              borderColor: '#f59e0b',
            }}
          >
            <Ionicons name="lock-closed" size={32} color="#b45309" />
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: '#fef3c7',
              borderColor: '#f59e0b',
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 5,
              marginBottom: 12,
            }}
          >
            <Ionicons name="time-outline" size={14} color="#92400e" />
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#92400e', letterSpacing: 0.5 }}>
              COMING SOON
            </Text>
          </View>

          <Text style={{ fontSize: 22, fontWeight: '800', color: '#0e4d29', textAlign: 'center' }}>
            Noorani Qaida
          </Text>
          <Text
            style={{
              fontFamily: URDU_FONT_FAMILY,
              fontSize: 22,
              color: '#8f680d',
              fontWeight: 'normal',
              writingDirection: 'rtl',
              includeFontPadding: true,
              marginTop: 4,
              textAlign: 'center',
            }}
            allowFontScaling={false}
          >
            نورانی قاعدہ — جلد آ رہا ہے
          </Text>
          <Text
            style={{
              fontSize: 13.5,
              color: '#4f6858',
              textAlign: 'center',
              lineHeight: 20,
              marginTop: 10,
            }}
          >
            Noorani Qaida & Aasan Tajweed is currently disabled while we prepare an improved
            edition. It will be available soon, In Sha Allah.
          </Text>
          <Text
            style={{
              fontFamily: URDU_FONT_FAMILY,
              fontSize: 15,
              color: '#1b6b3c',
              fontWeight: 'normal',
              writingDirection: 'rtl',
              includeFontPadding: true,
              marginTop: 8,
              textAlign: 'center',
            }}
            allowFontScaling={false}
          >
            یہ سہولت فی الحال بند ہے، ان شاء اللہ جلد دستیاب ہوگی۔
          </Text>
        </View>
      </View>
    );
  }

  return <NooraniQaidaContent />;
}

function NooraniQaidaContent() {
  const [activeTab, setActiveTab] = useState('qaida'); // 'qaida' | 'tajweed'
  const [searchQuery, setSearchQuery] = useState('');
  const [arabicFont, setArabicFont] = useState(DEFAULT_QURAN_FONT);
  const [expandedIds, setExpandedIds] = useState(() => new Set(['nq-1', 'at-intro']));
  const [completedIds, setCompletedIds] = useState(() => new Set());
  const [selectedTilesByLesson, setSelectedTilesByLesson] = useState({});

  const isNastaleeq = arabicFont === 'IndoPak-Nastaleeq';

  useEffect(() => {
    let mounted = true;
    const loadPrefs = async () => {
      try {
        const [savedFont, savedCompleted] = await Promise.all([
          AsyncStorage.getItem(NOORANI_ARABIC_FONT_STORAGE_KEY),
          AsyncStorage.getItem(NOORANI_COMPLETED_STORAGE_KEY),
        ]);
        if (!mounted) return;
        if (savedFont && QURAN_FONTS.some((f) => f.id === savedFont)) {
          setArabicFont(savedFont);
        }
        if (savedCompleted) {
          const parsed = JSON.parse(savedCompleted);
          if (Array.isArray(parsed)) {
            setCompletedIds(new Set(parsed));
          }
        }
      } catch (_) {
        // Ignore storage read errors safely
      }
    };
    loadPrefs();
    return () => {
      mounted = false;
    };
  }, []);

  const cycleArabicFont = useCallback(async () => {
    const idx = QURAN_FONTS.findIndex((f) => f.id === arabicFont);
    const nextFont = QURAN_FONTS[(idx + 1) % QURAN_FONTS.length].id;
    setArabicFont(nextFont);
    try {
      await AsyncStorage.setItem(NOORANI_ARABIC_FONT_STORAGE_KEY, nextFont);
    } catch (_) { }
  }, [arabicFont]);

  const toggleExpand = useCallback((id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const toggleCompleted = useCallback(async (id) => {
    let serialized = '[]';
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      serialized = JSON.stringify(Array.from(next));
      return next;
    });
    try {
      await AsyncStorage.setItem(NOORANI_COMPLETED_STORAGE_KEY, serialized);
    } catch (_) { }
  }, []);

  const formatArabic = useCallback(
    (raw) =>
      sanitizeQuranText(raw, {
        normalizeNastaleeq: isNastaleeq,
        normalizeSukun: !isNastaleeq,
      }),
    [isNastaleeq]
  );

  const arabicTextStyle = useMemo(
    () => ({
      fontFamily: arabicFont,
      fontWeight: 'normal',
      includeFontPadding: true,
      writingDirection: 'rtl',
      ...(isNastaleeq ? {} : { lineHeight: 38 }),
    }),
    [arabicFont, isNastaleeq]
  );

  const urduTextStyle = useMemo(
    () => ({
      fontFamily: URDU_FONT_FAMILY,
      fontWeight: 'normal',
      includeFontPadding: true,
      writingDirection: 'rtl',
    }),
    []
  );

  const activeSourceList =
    activeTab === 'qaida' ? NOORANI_QAIDA_LESSONS : AASAN_TAJWEED_LESSONS;

  const totalCount = activeSourceList.length;
  const completedCount = useMemo(
    () => activeSourceList.reduce((acc, item) => (completedIds.has(item.id) ? acc + 1 : acc), 0),
    [activeSourceList, completedIds]
  );
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSourceList;
    return activeSourceList.filter((item) => {
      const hay = [
        item.badge,
        item.lessonNo,
        item.title,
        item.urduTitle,
        item.category,
        item.summaryEnglish,
        item.summaryRoman,
        item.summaryUrdu,
        ...(item.points || []).map((p) => `${p.label} ${p.urdu} ${p.roman}`),
        ...(item.examples || []).map((ex) => `${ex.arabic} ${ex.note}`),
        ...(item.tiles || []).map((t) => `${t.arabic} ${t.name} ${t.roman} ${t.urdu} ${t.note || ''}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeSourceList, searchQuery]);

  const renderLessonCard = useCallback(
    ({ item }) => {
      const isExpanded = expandedIds.has(item.id) || searchQuery.trim().length > 0;
      const isDone = completedIds.has(item.id);
      const selectedIdx = selectedTilesByLesson[item.id];
      const activeTile =
        typeof selectedIdx === 'number' && item.tiles?.[selectedIdx]
          ? item.tiles[selectedIdx]
          : null;

      return (
        <View style={[styles.lessonCard, isDone && styles.lessonCardCompleted]}>
          <TouchableOpacity
            style={styles.lessonHeader}
            activeOpacity={0.78}
            onPress={() => toggleExpand(item.id)}
          >
            <TouchableOpacity
              style={styles.checkBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              onPress={() => toggleCompleted(item.id)}
            >
              <Ionicons
                name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                size={24}
                color={isDone ? '#1b6b3c' : '#9bb3a4'}
              />
            </TouchableOpacity>

            <View style={styles.lessonMetaCol}>
              <View style={styles.badgeRow}>
                <View style={styles.lessonBadge}>
                  <Text style={styles.lessonBadgeText}>
                    {item.badge || item.lessonNo}
                  </Text>
                </View>
                {item.category ? (
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryBadgeText}>{item.category}</Text>
                  </View>
                ) : null}
                {item.pages ? (
                  <Text style={styles.pagesText}>{item.pages}</Text>
                ) : null}
              </View>
              <Text style={styles.lessonTitle}>{item.title}</Text>
              <Text style={[styles.lessonUrduTitle, urduTextStyle]} allowFontScaling={false}>
                {item.urduTitle}
              </Text>
            </View>

            <Ionicons
              name={isExpanded ? 'chevron-up' : 'chevron-down'}
              size={20}
              color="#4f6d5a"
            />
          </TouchableOpacity>

          {isExpanded ? (
            <View style={styles.lessonBody}>
              <View style={styles.summaryBox}>
                {item.summaryUrdu ? (
                  <Text style={[styles.urduParagraph, urduTextStyle]} allowFontScaling={false}>
                    {item.summaryUrdu}
                  </Text>
                ) : null}
                {item.summaryRoman ? (
                  <Text style={styles.romanParagraph}>{item.summaryRoman}</Text>
                ) : null}
                {item.summaryEnglish ? (
                  <Text style={styles.englishParagraph}>{item.summaryEnglish}</Text>
                ) : null}
              </View>

              {activeTile ? (
                <View style={styles.previewCard}>
                  <Text
                    style={[
                      styles.previewArabic,
                      arabicTextStyle,
                      isNastaleeq ? {} : { lineHeight: 54 },
                    ]}
                    allowFontScaling={false}
                  >
                    {formatArabic(activeTile.arabic)}
                  </Text>
                  <Text style={styles.previewName}>
                    {activeTile.name} • {activeTile.roman}
                  </Text>
                  <Text style={[styles.previewSub, urduTextStyle]} allowFontScaling={false}>
                    {activeTile.urdu}
                    {activeTile.note ? `  (${activeTile.note})` : ''}
                  </Text>
                </View>
              ) : null}

              {item.tiles && item.tiles.length > 0 ? (
                <View style={styles.tilesGrid}>
                  {Array.from({ length: Math.ceil(item.tiles.length / TILE_COLUMNS) }, (_, rowIdx) => {
                    const startIdx = rowIdx * TILE_COLUMNS;
                    const rowItems = item.tiles
                      .slice(startIdx, startIdx + TILE_COLUMNS)
                      .map((tile, colOffset) => ({ tile, idx: startIdx + colOffset }));
                    const emptySlots = TILE_COLUMNS - rowItems.length;
                    const visualRow = [
                      ...Array.from({ length: emptySlots }, (_, s) => ({
                        empty: true,
                        key: `${item.id}-sp-${rowIdx}-${s}`,
                      })),
                      ...rowItems.reverse(),
                    ];

                    return (
                      <View key={`${item.id}-r-${rowIdx}`} style={styles.tilesRow}>
                        {visualRow.map((cell) => {
                          if (cell.empty) {
                            return <View key={cell.key} style={styles.tileSpacer} />;
                          }
                          const { tile, idx } = cell;
                          const isSelected = selectedIdx === idx;
                          return (
                            <TouchableOpacity
                              key={`${item.id}-t-${idx}`}
                              style={[
                                styles.tile,
                                tile.heavy && styles.tileHeavy,
                                isSelected && styles.tileActive,
                              ]}
                              activeOpacity={0.75}
                              onPress={() =>
                                setSelectedTilesByLesson((prev) => ({
                                  ...prev,
                                  [item.id]: prev[item.id] === idx ? null : idx,
                                }))
                              }
                            >
                              <Text
                                style={[
                                  styles.tileArabic,
                                  arabicTextStyle,
                                  tile.arabic.length > 6 && { fontSize: 19 },
                                ]}
                                allowFontScaling={false}
                              >
                                {formatArabic(tile.arabic)}
                              </Text>
                              {tile.heavy ? (
                                <View style={styles.tileHeavyBadge}>
                                  <Text style={styles.tileHeavyBadgeText}>Heavy</Text>
                                </View>
                              ) : null}
                              <Text style={styles.tileRoman} numberOfLines={1}>
                                {tile.roman}
                              </Text>
                              <Text
                                style={[styles.tileUrdu, urduTextStyle]}
                                numberOfLines={1}
                                allowFontScaling={false}
                              >
                                {tile.urdu}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {item.points && item.points.length > 0 ? (
                <View style={styles.pointsContainer}>
                  <Text style={styles.sectionHeading}>Key Points</Text>
                  {item.points.map((pt, idx) => (
                    <View key={`${item.id}-p-${idx}`} style={styles.pointRow}>
                      <Text style={styles.pointLabel}>{pt.label}</Text>
                      {pt.urdu ? (
                        <Text style={[styles.pointUrdu, urduTextStyle]} allowFontScaling={false}>
                          {pt.urdu}
                        </Text>
                      ) : null}
                      {pt.roman ? <Text style={styles.pointRoman}>{pt.roman}</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {item.examples && item.examples.length > 0 ? (
                <View style={styles.examplesContainer}>
                  <Text style={styles.sectionHeading}>Examples & Practice</Text>
                  {item.examples.map((ex, idx) => (
                    <View key={`${item.id}-ex-${idx}`} style={styles.exampleCard}>
                      <Text
                        style={[styles.exampleArabic, arabicTextStyle]}
                        allowFontScaling={false}
                      >
                        {formatArabic(ex.arabic)}
                      </Text>
                      {ex.note ? <Text style={styles.exampleNote}>{ex.note}</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      );
    },
    [
      expandedIds,
      searchQuery,
      completedIds,
      selectedTilesByLesson,
      toggleExpand,
      toggleCompleted,
      arabicTextStyle,
      urduTextStyle,
      formatArabic,
      isNastaleeq,
    ]
  );

  const listHeader = useMemo(() => {
    if (activeTab !== 'tajweed') return null;
    return (
      <View style={styles.bookCreditCard}>
        <Ionicons name="book" size={24} color="#8f680d" />
        <View style={styles.bookCreditTextWrap}>
          <Text style={styles.bookCreditTitle}>
            {AASAN_TAJWEED_BOOK_META.titleEnglish} — {AASAN_TAJWEED_BOOK_META.authorEnglish}
          </Text>
          <Text style={styles.bookCreditSub}>
            {AASAN_TAJWEED_BOOK_META.publisher} • Complete Offline Notes
          </Text>
        </View>
        <Text style={[styles.bookCreditUrdu, urduTextStyle]} allowFontScaling={false}>
          {AASAN_TAJWEED_BOOK_META.titleUrdu}
        </Text>
      </View>
    );
  }, [activeTab, urduTextStyle]);

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>Noorani Qaida & Tajweed</Text>
            <Text style={[styles.headerUrduTitle, urduTextStyle]} allowFontScaling={false}>
              نورانی قاعدہ و آسان تجوید
            </Text>
          </View>
          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeValue}>{progressPct}%</Text>
            <Text style={styles.headerBadgeLabel}>Done</Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>

        <View style={styles.headerControlsRow}>
          <Text style={styles.progressCaption}>
            {completedCount} of {totalCount}{' '}
            {activeTab === 'qaida' ? 'Takhtis' : 'Sections'} completed
          </Text>
          <TouchableOpacity
            style={styles.fontPill}
            activeOpacity={0.8}
            onPress={cycleArabicFont}
          >
            <Ionicons name="text-outline" size={14} color="#ffd76a" />
            <Text style={styles.fontPillText}>
              Font: {SHORT_FONT_LABELS[arabicFont] || 'IndoPak'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'qaida' && styles.tabButtonActive]}
          activeOpacity={0.85}
          onPress={() => setActiveTab('qaida')}
        >
          <Text style={[styles.tabTitle, activeTab === 'qaida' && styles.tabTitleActive]}>
            Noorani Qaida ({NOORANI_QAIDA_LESSONS.length})
          </Text>
          <Text style={[styles.tabSub, urduTextStyle]} allowFontScaling={false}>
            نورانی قاعدہ
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'tajweed' && styles.tabButtonActive]}
          activeOpacity={0.85}
          onPress={() => setActiveTab('tajweed')}
        >
          <Text style={[styles.tabTitle, activeTab === 'tajweed' && styles.tabTitleActive]}>
            Aasan Tajweed ({AASAN_TAJWEED_LESSONS.length})
          </Text>
          <Text style={[styles.tabSub, urduTextStyle]} allowFontScaling={false}>
            آسان تجوید
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color="#5a7a65" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search lesson, Makharij, Qalqalah, Madd, Urdu..."
          placeholderTextColor="#7c9685"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery.length > 0 ? (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color="#7c9685" />
          </TouchableOpacity>
        ) : null}
      </View>

      <FlatList
        data={filteredLessons}
        keyExtractor={(item) => item.id}
        renderItem={renderLessonCard}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="search-outline" size={32} color="#8ba694" />
            <Text style={styles.emptyText}>No matching lesson found.</Text>
          </View>
        }
      />
    </View>
  );
}
