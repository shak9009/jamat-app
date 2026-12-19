import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Share,
  Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import styles from '../../styles/HadithDetailScreen.styles';
import { getHadithBookById } from '../../data/hadithBooks';
import { DEFAULT_QURAN_FONT, QURAN_FONTS } from '../../constants/fonts';
import { sanitizeQuranText } from '../../utils/quranText';
import HadithBookCover from '../../components/HadithBookCover';
import PinchZoomView from '../../components/PinchZoomView';
import {
  fetchHadithBookSections,
  fetchHadithSection,
  fetchAllZaeefHadithsInBook,
  getOfflineBooksManifest,
  downloadBookOffline,
  exportHadithsToFile,
  translateEnglishHadithToRoman,
} from '../../services/hadithService';

const HADITH_LANGS_KEY = 'hadith_selected_langs_v1';
const HADITH_FONT_SIZE_KEY = 'hadith_font_size_v1';
const HADITH_ARABIC_FONT_KEY = 'hadith_arabic_font_v1';

const DEFAULT_LANGS = {
  english: true,
  roman: true,
  urdu: true,
  arabic: true,
};

export default function HadithDetailScreen({ route }) {
  const bookId = route?.params?.bookId || 'bukhari';
  const initialMode = route?.params?.initialMode || 'chapters';
  const initialSectionNumber = route?.params?.initialSectionNumber;
  const initialSearch = route?.params?.initialSearch || '';
  const topicTitle = route?.params?.topicTitle || '';
  const bookMeta = getHadithBookById(bookId);

  const [viewMode, setViewMode] = useState(
    initialMode === 'zaeef_only' ? 'zaeef_only' : 'chapters'
  ); // 'chapters' | 'section' | 'zaeef_only'
  const [sections, setSections] = useState([]);
  const [selectedSection, setSelectedSection] = useState(null);
  const [hadiths, setHadiths] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState(
    initialMode === 'zaeef_only' ? 'zaeef' : 'all'
  ); // 'all' | 'authentic' | 'zaeef'
  const [enabledLangs, setEnabledLangs] = useState(DEFAULT_LANGS);
  const [fontSize, setFontSize] = useState(15);
  const [arabicFont, setArabicFont] = useState(DEFAULT_QURAN_FONT);
  const [isPinching, setIsPinching] = useState(false);
  const romanTranslatedIdsRef = useRef(new Set());
  const [isOffline, setIsOffline] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [showCoverPreview, setShowCoverPreview] = useState(false);

  useEffect(() => {
    loadPreferences();
    checkOfflineStatus();
    if (initialMode === 'zaeef_only') {
      loadZaeefCollection();
    } else {
      loadBookChapters();
    }
  }, [bookId, initialMode, initialSectionNumber, initialSearch]);

  const loadPreferences = async () => {
    try {
      const [langsRaw, sizeRaw, fontRaw] = await Promise.all([
        AsyncStorage.getItem(HADITH_LANGS_KEY),
        AsyncStorage.getItem(HADITH_FONT_SIZE_KEY),
        AsyncStorage.getItem(HADITH_ARABIC_FONT_KEY),
      ]);
      if (langsRaw) {
        const parsed = JSON.parse(langsRaw);
        if (parsed && typeof parsed === 'object') {
          setEnabledLangs({ ...DEFAULT_LANGS, ...parsed });
        }
      }
      if (sizeRaw) {
        const sz = parseInt(sizeRaw, 10);
        if (!Number.isNaN(sz) && sz >= 12 && sz <= 30) setFontSize(sz);
      }
      if (fontRaw && QURAN_FONTS.some((f) => f.fontFamily === fontRaw)) {
        setArabicFont(fontRaw);
      }
    } catch (_) {}
  };

  const handleCycleArabicFont = () => {
    const idx = QURAN_FONTS.findIndex((f) => f.fontFamily === arabicFont);
    const nextFont = QURAN_FONTS[(idx + 1) % QURAN_FONTS.length].fontFamily;
    setArabicFont(nextFont);
    AsyncStorage.setItem(HADITH_ARABIC_FONT_KEY, nextFont).catch(() => {});
  };

  const checkOfflineStatus = async () => {
    const manifest = await getOfflineBooksManifest();
    setIsOffline(Boolean(manifest[bookId]));
  };

  const loadBookChapters = async () => {
    setLoading(true);
    try {
      const list = await fetchHadithBookSections(bookId);
      setSections(list);
      if (initialSectionNumber !== undefined && initialSectionNumber !== null && initialSectionNumber !== '') {
        const matched = list.find((s) => String(s.sectionNumber) === String(initialSectionNumber));
        if (matched) {
          await openSection(matched, 'all', initialSearch || '');
          return;
        }
      }
      // If book only has 1 section (like 40 Nawawi / Qudsi / Dehlawi), open directly
      if (list.length === 1 && initialMode !== 'zaeef_only') {
        await openSection(list[0], 'all', initialSearch || '');
        return;
      }
    } catch (_) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Could not load Hadith chapters.' });
    } finally {
      setLoading(false);
    }
  };

  const openSection = async (section, targetGrade = 'all', prefillSearch = '') => {
    setSelectedSection(section);
    setViewMode('section');
    setGradeFilter(targetGrade);
    setSearchQuery(prefillSearch);
    setLoading(true);
    try {
      const list = await fetchHadithSection(bookId, section.sectionNumber, section);
      setHadiths(list);
    } catch (_) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Could not load Ahadith for this chapter.' });
    } finally {
      setLoading(false);
    }
  };

  const loadZaeefCollection = async () => {
    setViewMode('zaeef_only');
    setGradeFilter('zaeef');
    setSelectedSection({ sectionNumber: 'zaeef', title: 'Separated Zaeef Ahadith' });
    setSearchQuery('');
    setLoading(true);
    try {
      const [secs, list] = await Promise.all([
        sections.length ? Promise.resolve(sections) : fetchHadithBookSections(bookId),
        fetchAllZaeefHadithsInBook(bookId),
      ]);
      if (!sections.length) setSections(secs);
      setHadiths(list);
    } catch (_) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to load separated Zaeef Ahadith.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleLang = async (langKey) => {
    const activeCount = Object.values(enabledLangs).filter(Boolean).length;
    if (enabledLangs[langKey] && activeCount <= 1) return;
    const next = { ...enabledLangs, [langKey]: !enabledLangs[langKey] };
    setEnabledLangs(next);
    AsyncStorage.setItem(HADITH_LANGS_KEY, JSON.stringify(next)).catch(() => {});
  };

  const persistFontSize = (nextSize) => {
    const clamped = Math.max(12, Math.min(30, Math.round(nextSize)));
    setFontSize(clamped);
    AsyncStorage.setItem(HADITH_FONT_SIZE_KEY, String(clamped)).catch(() => {});
  };

  const handleDownloadBookOffline = async () => {
    if (downloadProgress !== null || isOffline) return;
    setDownloadProgress(1);
    try {
      const entry = await downloadBookOffline(bookId, setDownloadProgress);
      setIsOffline(true);
      Toast.show({
        type: 'success',
        text1: 'Downloaded Offline',
        text2: `${bookMeta.shortName} (${entry.hadithCount} Ahadith) saved.`,
      });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Download Error', text2: err?.message || 'Failed.' });
    } finally {
      setDownloadProgress(null);
    }
  };

  const formatHadithPlainText = (item) => {
    const lines = [
      `${item.bookName} — Hadith #${item.hadithNumber} (Arabic #${item.arabicNumber})`,
      `Reference: ${item.referenceLine}`,
      `Grade: ${item.authenticity?.isZaeef ? '⚠ ' : ''}${item.authenticity?.label || 'Authentic'}`,
    ];
    if (item.arabicText) lines.push(`\nArabic:\n${item.arabicText}`);
    if (item.englishText) lines.push(`\nEnglish:\n${item.englishText}`);
    if (item.romanText) lines.push(`\nRoman English:\n${item.romanText}`);
    if (item.urduText) lines.push(`\nUrdu:\n${item.urduText}`);
    return lines.join('\n');
  };

  const handleCopyHadith = async (item) => {
    const text = formatHadithPlainText(item);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        Toast.show({ type: 'success', text1: 'Copied', text2: `Hadith #${item.hadithNumber} with reference copied.` });
        return;
      }
      await Share.share({ message: text });
    } catch (_) {}
  };

  const handleShareHadith = async (item) => {
    try {
      await Share.share({ message: formatHadithPlainText(item) });
    } catch (_) {}
  };

  const handleDownloadSingleOrList = async (items, label) => {
    setExporting(true);
    try {
      await exportHadithsToFile({
        hadiths: items,
        bookMeta,
        title: selectedSection?.title ? `${bookMeta.name} — ${selectedSection.title}` : bookMeta.name,
        filterLabel: label,
      });
      Toast.show({ type: 'success', text1: 'File Ready', text2: 'Save or share the Hadith document.' });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Export Error', text2: err?.message || 'Could not export.' });
    } finally {
      setExporting(false);
    }
  };

  const gradeCounts = useMemo(() => {
    let authentic = 0;
    let zaeef = 0;
    hadiths.forEach((h) => {
      if (h.authenticity?.isZaeef) zaeef += 1;
      else authentic += 1;
    });
    return { total: hadiths.length, authentic, zaeef };
  }, [hadiths]);

  const filteredHadiths = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hadiths.filter((h) => {
      if (gradeFilter === 'authentic' && h.authenticity?.isZaeef) return false;
      if (gradeFilter === 'zaeef' && !h.authenticity?.isZaeef) return false;
      if (!q) return true;
      return (
        String(h.hadithNumber) === q ||
        String(h.arabicNumber) === q ||
        String(h.reference?.hadith) === q ||
        h.referenceLine.toLowerCase().includes(q) ||
        h.englishText.toLowerCase().includes(q) ||
        h.romanText.toLowerCase().includes(q) ||
        h.urduText.includes(searchQuery.trim()) ||
        h.arabicText.includes(searchQuery.trim())
      );
    });
  }, [hadiths, gradeFilter, searchQuery]);

  // Smart chapter search + numeric Hadith # jump helper on Chapters list
  const numericJumpMatch = useMemo(() => {
    const num = parseInt(searchQuery.trim(), 10);
    if (Number.isNaN(num) || num <= 0) return null;
    return sections.find(
      (s) =>
        s.firstHadith !== null &&
        s.lastHadith !== null &&
        num >= Number(s.firstHadith) &&
        num <= Number(s.lastHadith)
    ) || null;
  }, [searchQuery, sections]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rawQ = searchQuery.trim();
    if (!q) return sections;
    return sections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.urduTitle && s.urduTitle.includes(rawQ)) ||
        String(s.sectionNumber) === q ||
        (numericJumpMatch && s.sectionNumber === numericJumpMatch.sectionNumber)
    );
  }, [sections, searchQuery, numericJumpMatch]);

  // Background-translate English Hadith -> Roman English (never using Arabic Hadith as source)
  useEffect(() => {
    if (!enabledLangs.roman || !hadiths.length || viewMode === 'chapters') return;
    let cancelled = false;

    const pending = filteredHadiths
      .filter(
        (h) =>
          h.romanSourceType !== 'english' &&
          Boolean(h.englishText) &&
          !romanTranslatedIdsRef.current.has(h.id)
      )
      .slice(0, 40);

    if (pending.length === 0) return;
    pending.forEach((h) => romanTranslatedIdsRef.current.add(h.id));

    const runBatch = async () => {
      for (let i = 0; i < pending.length; i += 4) {
        if (cancelled) return;
        const slice = pending.slice(i, i + 4);
        const results = await Promise.all(
          slice.map(async (item) => ({
            id: item.id,
            roman: await translateEnglishHadithToRoman(item.id, item.englishText),
          }))
        );
        if (cancelled) return;
        results.forEach((r) => {
          if (!r.roman) romanTranslatedIdsRef.current.delete(r.id);
        });
        const updates = new Map(results.filter((r) => r.roman).map((r) => [r.id, r.roman]));
        if (updates.size > 0) {
          setHadiths((prev) =>
            prev.map((h) =>
              updates.has(h.id)
                ? { ...h, romanText: updates.get(h.id), romanSourceType: 'english' }
                : h
            )
          );
        }
      }
    };

    runBatch();
    return () => {
      cancelled = true;
    };
  }, [enabledLangs.roman, hadiths.length, viewMode, selectedSection?.sectionNumber, gradeFilter]);

  const renderHadithCard = ({ item }) => {
    const isZaeef = Boolean(item.authenticity?.isZaeef);
    const scholarGradesStr = (item.authenticity?.grades || [])
      .map((g) => `${g.name}: ${g.grade}`)
      .join(' • ');
    const isNastaleeq = arabicFont === 'IndoPak-Nastaleeq';
    const displayArabic = item.arabicText
      ? sanitizeQuranText(item.arabicText, {
          normalizeNastaleeq: isNastaleeq,
          normalizeSukun: !isNastaleeq,
        })
      : '';

    return (
      <View style={[styles.hadithCard, isZaeef && styles.hadithCardZaeef]}>
        <View style={styles.hadithTopRow}>
          <View style={styles.hadithNumberPill}>
            <Text style={styles.hadithNumberText}>
              Hadith #{item.hadithNumber}
              {String(item.arabicNumber) !== String(item.hadithNumber)
                ? ` • Ar #${item.arabicNumber}`
                : ''}
            </Text>
          </View>

          <View style={[styles.authenticityPill, isZaeef && styles.authenticityPillZaeef]}>
            <Ionicons
              name={isZaeef ? 'warning' : 'checkmark-circle'}
              size={13}
              color={isZaeef ? '#b45309' : '#166534'}
            />
            <Text style={[styles.authenticityText, isZaeef && styles.authenticityTextZaeef]}>
              {item.authenticity?.label || 'Authentic'}
            </Text>
          </View>
        </View>

        <View style={styles.referenceBox}>
          <Text style={styles.referenceText}>Ref: {item.referenceLine}</Text>
          {!!item.urduReferenceLine && (
            <Text style={styles.referenceUrduText}>
              {item.urduReferenceLine}
              {item.sectionUrduTitle ? ` • ${item.sectionUrduTitle}` : ''}
            </Text>
          )}
          {!!scholarGradesStr && (
            <Text style={styles.gradesSubText}>{scholarGradesStr}</Text>
          )}
        </View>

        {enabledLangs.arabic && !!displayArabic && (
          <Text
            allowFontScaling={false}
            style={[
              styles.arabicText,
              {
                fontFamily: arabicFont,
                fontSize: Math.round(fontSize * (isNastaleeq ? 1.42 : 1.35)),
                lineHeight: isNastaleeq ? undefined : Math.round(fontSize * 2.4),
              },
            ]}
          >
            {displayArabic}
          </Text>
        )}

        {enabledLangs.english && !!item.englishText && (
          <View style={styles.blockWrap}>
            <Text style={styles.langTag}>English</Text>
            <Text
              style={[
                styles.englishText,
                { fontSize, lineHeight: Math.round(fontSize * 1.55) },
              ]}
            >
              {item.englishText}
            </Text>
          </View>
        )}

        {enabledLangs.roman && (!!item.romanText || !!item.englishText) && (
          <View style={styles.blockWrap}>
            <Text style={styles.langTag}>Roman English</Text>
            <Text
              style={[
                styles.romanText,
                { fontSize: Math.max(12, fontSize - 0.5), lineHeight: Math.round(fontSize * 1.52) },
              ]}
            >
              {item.romanText || 'Translating from English Hadith...'}
            </Text>
          </View>
        )}

        {enabledLangs.urdu && !!item.urduText && (
          <View style={styles.blockWrap}>
            <Text style={[styles.langTag, { textAlign: 'right' }]}>اردو</Text>
            <Text
              style={[
                styles.urduText,
                { fontSize: Math.round(fontSize * 1.15), lineHeight: Math.round(fontSize * 2.1) },
              ]}
            >
              {item.urduText}
            </Text>
          </View>
        )}

        <View style={styles.cardActionsRow}>
          <TouchableOpacity style={styles.cardActionBtn} onPress={() => handleCopyHadith(item)}>
            <Ionicons name="copy-outline" size={14} color="#1b6b3c" />
            <Text style={styles.cardActionBtnText}>Copy</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.cardActionBtn}
            onPress={() => handleDownloadSingleOrList(item, `Hadith_${item.hadithNumber}`)}
            disabled={exporting}
          >
            <Ionicons name="download-outline" size={14} color="#1b6b3c" />
            <Text style={styles.cardActionBtnText}>Download</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cardActionBtn} onPress={() => handleShareHadith(item)}>
            <Ionicons name="share-social-outline" size={14} color="#1b6b3c" />
            <Text style={styles.cardActionBtnText}>Share</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.container}>
        {/* Top Book Banner with Artwork & Actions */}
        <View style={styles.topBookBar}>
          <TouchableOpacity onPress={() => setShowCoverPreview(true)} activeOpacity={0.85}>
            <HadithBookCover book={bookMeta} width={54} height={78} resizeMode="stretch" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <View style={styles.topBookTitleRow}>
              <Text style={styles.topBookTitle} numberOfLines={1}>{bookMeta.name}</Text>
              {!!bookMeta.urduTitle && (
                <Text style={styles.topBookUrduTitle} numberOfLines={1}>
                  {bookMeta.urduTitle}
                </Text>
              )}
            </View>
            <Text style={styles.topBookSub} numberOfLines={1}>
              {viewMode === 'chapters'
                ? `${bookMeta.author} • ${sections.length} Chapters`
                : selectedSection?.title || bookMeta.name}
            </Text>
            {viewMode !== 'chapters' && !!selectedSection?.urduTitle && (
              <Text style={styles.topBookUrduSub} numberOfLines={1}>
                {selectedSection.urduTitle}
              </Text>
            )}

            <View style={styles.topActionsRow}>
              {viewMode !== 'chapters' && sections.length > 1 && (
                <TouchableOpacity
                  style={styles.topActionBtn}
                  onPress={() => {
                    setViewMode('chapters');
                    setSearchQuery('');
                  }}
                >
                  <Ionicons name="list" size={13} color="#fff" />
                  <Text style={styles.topActionBtnText}>Chapters</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.topActionBtn}
                onPress={handleDownloadBookOffline}
                disabled={downloadProgress !== null}
              >
                <Ionicons
                  name={isOffline ? 'checkmark-circle' : 'cloud-download-outline'}
                  size={13}
                  color={isOffline ? '#86efac' : '#fff'}
                />
                <Text style={styles.topActionBtnText}>
                  {downloadProgress !== null
                    ? `${downloadProgress}%`
                    : isOffline
                      ? 'Offline Saved'
                      : 'Download Book'}
                </Text>
              </TouchableOpacity>

              {viewMode !== 'chapters' && filteredHadiths.length > 0 && (
                <TouchableOpacity
                  style={styles.topActionBtn}
                  onPress={() =>
                    handleDownloadSingleOrList(
                      filteredHadiths.slice(0, 150),
                      gradeFilter === 'zaeef' ? 'Zaeef_Separated' : 'Chapter'
                    )
                  }
                  disabled={exporting}
                >
                  <Ionicons name="download-outline" size={13} color="#fde047" />
                  <Text style={[styles.topActionBtnText, { color: '#fde047' }]}>
                    {exporting ? 'Saving...' : 'Export File'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {!!topicTitle && viewMode !== 'chapters' && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginHorizontal: 16,
              marginTop: 8,
              backgroundColor: '#fef9ec',
              borderColor: '#edd79a',
              borderWidth: 1,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <Ionicons name="megaphone-outline" size={14} color="#8f680d" />
            <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: '#6b4e09' }} numberOfLines={1}>
              Topic / Unwan: {topicTitle}
            </Text>
          </View>
        )}

        {/* Search / Jump by Hadith Number Reference */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={17} color="#6b7280" />
          <TextInput
            style={styles.searchInput}
            placeholder={
              viewMode === 'chapters'
                ? 'Search chapter or type Hadith # (e.g. 256)...'
                : 'Search Hadith #, Reference, English, Roman, Urdu...'
            }
            placeholderTextColor="#9ca3af"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#9ca3af" />
            </TouchableOpacity>
          ) : null}
        </View>

        {viewMode === 'chapters' ? (
          loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color="#1b6b3c" />
              <Text style={styles.loadingLabel}>Loading chapters...</Text>
            </View>
          ) : (
            <FlatList
              data={filteredSections}
              keyExtractor={(s) => s.sectionNumber}
              contentContainerStyle={{ paddingBottom: 28 }}
              ListHeaderComponent={
                <>
                  {numericJumpMatch && (
                    <TouchableOpacity
                      style={styles.jumpCard}
                      onPress={() =>
                        openSection(numericJumpMatch, 'all', searchQuery.trim())
                      }
                    >
                      <Ionicons name="arrow-forward-circle" size={20} color="#1b6b3c" />
                      <Text style={styles.jumpCardText}>
                        Jump to Hadith #{searchQuery.trim()} in "{numericJumpMatch.title}"
                      </Text>
                    </TouchableOpacity>
                  )}

                  {bookMeta.hasZaeefGrades && (
                    <TouchableOpacity
                      style={styles.zaeefQuickBanner}
                      onPress={loadZaeefCollection}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="warning" size={22} color="#b45309" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.zaeefQuickTitle}>
                          Separated Zaeef (Weak) Ahadith • ضعیف احادیث (الگ)
                        </Text>
                        <Text style={styles.zaeefQuickSub}>
                          Tap to view all Zaeef narrations separated in {bookMeta.shortName}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#b45309" />
                    </TouchableOpacity>
                  )}
                </>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.sectionCard}
                  onPress={() => openSection(item)}
                  activeOpacity={0.8}
                >
                  <View style={styles.sectionNumBadge}>
                    <Text style={styles.sectionNumText}>{item.sectionNumber}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle} numberOfLines={2}>{item.title}</Text>
                    {!!item.urduTitle && (
                      <Text style={styles.sectionUrduTitle} numberOfLines={2}>
                        {item.urduTitle}
                      </Text>
                    )}
                    {item.firstHadith !== null && item.lastHadith !== null && (
                      <Text style={styles.sectionRange}>
                        Hadith #{item.firstHadith} – #{item.lastHadith}
                      </Text>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#1b6b3c" />
                </TouchableOpacity>
              )}
            />
          )
        ) : (
          <View style={{ flex: 1 }}>
            {/* Authenticity Grade Separation + Languages */}
            <View style={styles.controlsBar}>
              {viewMode !== 'zaeef_only' && (
                <View style={styles.gradeRow}>
                  <TouchableOpacity
                    style={[styles.gradeChip, gradeFilter === 'all' && styles.gradeChipActive]}
                    onPress={() => setGradeFilter('all')}
                  >
                    <Text style={[styles.gradeChipText, gradeFilter === 'all' && styles.gradeChipTextActive]}>
                      All ({gradeCounts.total})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.gradeChip, gradeFilter === 'authentic' && styles.gradeChipActive]}
                    onPress={() => setGradeFilter('authentic')}
                  >
                    <Text style={[styles.gradeChipText, gradeFilter === 'authentic' && styles.gradeChipTextActive]}>
                      Sahih / Hasan ({gradeCounts.authentic})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.gradeChip, gradeFilter === 'zaeef' && styles.gradeChipZaeefActive]}
                    onPress={() => setGradeFilter('zaeef')}
                  >
                    <Text style={[styles.gradeChipText, gradeFilter === 'zaeef' && styles.gradeChipTextActive]}>
                      Zaeef Sep. ({gradeCounts.zaeef})
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.langRow}>
                {[
                  { key: 'english', label: 'English' },
                  { key: 'roman', label: 'Roman English' },
                  ...(bookMeta.hasUrdu ? [{ key: 'urdu', label: 'Urdu (اردو)' }] : []),
                  { key: 'arabic', label: 'Arabic' },
                ].map((l) => {
                  const active = enabledLangs[l.key];
                  return (
                    <TouchableOpacity
                      key={l.key}
                      style={[styles.langChip, active && styles.langChipActive]}
                      onPress={() => handleToggleLang(l.key)}
                    >
                      <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                        {l.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  style={[styles.langChip, { borderColor: '#1b6b3c', backgroundColor: '#eef6f0' }]}
                  onPress={handleCycleArabicFont}
                >
                  <Text style={[styles.langChipText, { color: '#0a3d1f' }]}>
                    Font:{' '}
                    {arabicFont === 'IndoPak-Nastaleeq'
                      ? 'IndoPak Nastaleeq'
                      : arabicFont === 'IndoPak-DigitalKhatt'
                        ? 'Digital Khatt'
                        : 'Amiri'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {gradeFilter === 'zaeef' && (
              <View style={styles.zaeefWarningCard}>
                <Ionicons name="warning" size={18} color="#b45309" />
                <Text style={styles.zaeefWarningText}>
                  Zaeef (Weak) Ahadith Separated — Shown separately with scholar grading & Hadith numbers for verification.
                </Text>
              </View>
            )}

            {loading ? (
              <View style={styles.centerState}>
                <ActivityIndicator size="large" color="#1b6b3c" />
                <Text style={styles.loadingLabel}>
                  {viewMode === 'zaeef_only'
                    ? `Scanning ${bookMeta.shortName} for separated Zaeef Ahadith...`
                    : 'Loading Ahadith & translating Roman English...'}
                </Text>
              </View>
            ) : (
              <PinchZoomView
                fontSize={fontSize}
                minFontSize={12}
                maxFontSize={30}
                onPinchStateChange={setIsPinching}
                onZoomChange={setFontSize}
                onZoomEnd={persistFontSize}
              >
                <FlatList
                  data={filteredHadiths}
                  keyExtractor={(item) => item.id}
                  renderItem={renderHadithCard}
                  scrollEnabled={!isPinching}
                  contentContainerStyle={{ paddingTop: 4, paddingBottom: 30 }}
                  ListEmptyComponent={
                    <View style={styles.centerState}>
                      <Ionicons name="checkmark-done-circle-outline" size={44} color="#1b6b3c" />
                      <Text style={styles.loadingLabel}>
                        {gradeFilter === 'zaeef'
                          ? 'No Zaeef (weak) Ahadith found in this section.'
                          : 'No Ahadith matched your filter or search.'}
                      </Text>
                    </View>
                  }
                />
              </PinchZoomView>
            )}
          </View>
        )}
      </View>

      <Modal
        visible={showCoverPreview}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCoverPreview(false)}
      >
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.85)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
          activeOpacity={1}
          onPress={() => setShowCoverPreview(false)}
        >
          <View style={{ alignItems: 'center' }}>
            <HadithBookCover book={bookMeta} width={260} height={375} resizeMode="contain" />
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 14 }}>
              {bookMeta.name}
            </Text>
            {!!bookMeta.urduTitle && (
              <Text style={[styles.topBookUrduTitle, { marginTop: 4, fontSize: 18 }]}>
                {bookMeta.urduTitle}
              </Text>
            )}
            <Text style={{ color: '#ccebd7', fontSize: 12.5, marginTop: 4 }}>
              Tap anywhere to close
            </Text>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}
