import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
  FlatList,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import {
  QURAN_FONTS,
  DEFAULT_QURAN_FONT,
  DEFAULT_QURAN_SCRIPT,
  QURAN_SCRIPT_STORAGE_KEY,
  ROMAN_ENGLISH_STORAGE_KEY,
  SURAH_CALLIGRAPHY_FONTS,
  DEFAULT_SURAH_CALLIGRAPHY_FONT,
  SURAH_CALLIGRAPHY_STORAGE_KEY,
  getSurahCalligraphyProps,
} from '../../constants/fonts';
import { SURAHS_LIST } from '../../data/quranData';
import {
  DEFAULT_RECITER_ID,
  RECITER_STORAGE_KEY,
  getAyahAudioUrlForReciter,
  getReciterById,
} from '../../data/quranReciters';
import {
  fetchMushaf15Page,
  fetchJuzWordsFor13Line,
  JUZ_START_PAGES,
  SURAH_PAGE_RANGES,
  TOTAL_15LINE_PAGES,
} from '../../services/mushafService';
import {
  loadHifzMistakes,
  toggleWordMistake,
  toggleAyahMistake,
  adjustMistakeCount,
  adjustManualMistakeCount,
  clearAllHifzMistakes,
  getPageMistakeCount,
  getTotalMistakeCount,
} from '../../services/hifzStorageService';
import { quranAudioService } from '../../services/quranAudioService';
import {
  DEFAULT_TAFSEER_ID,
  TAFSEER_EDITION_STORAGE_KEY,
} from '../../services/tafseerService';
import MushafPageView from '../../components/MushafPageView';
import QuranSettingsModal from '../../components/QuranSettingsModal';
import TafseerModal from '../../components/TafseerModal';
import HifzMistakesModal from '../../components/HifzMistakesModal';
import PinchZoomView from '../../components/PinchZoomView';
import ErrorBoundary from '../../components/ErrorBoundary';

function MushafScreenComponent({ route, navigation }) {
  const initialMode = route?.params?.initialMode === '13' ? '13' : '15';
  const initialPage = route?.params?.initialPage || 1;
  const initialJuz = route?.params?.initialJuz || 1;

  const [mushafMode, setMushafMode] = useState(initialMode); // '15' | '13'
  const [page15, setPage15] = useState(initialPage);
  const [page15Data, setPage15Data] = useState(null);

  const [juz13, setJuz13] = useState(initialJuz);
  const [juz13Pages, setJuz13Pages] = useState([]);
  const [juz13PageIndex, setJuz13PageIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [hifzMode, setHifzMode] = useState(false);
  const [mistakesState, setMistakesState] = useState({ words: {}, ayahs: {} });
  const [showJumpModal, setShowJumpModal] = useState(false);
  const [jumpTab, setJumpTab] = useState('surah'); // 'surah' | 'juz'
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMistakesModal, setShowMistakesModal] = useState(false);

  // Settings shared with SurahDetailScreen via AsyncStorage
  const [arabicFontSize, setArabicFontSize] = useState(24);
  const [isPinching, setIsPinching] = useState(false);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_QURAN_FONT);
  const [scriptType, setScriptType] = useState(DEFAULT_QURAN_SCRIPT);
  const [showRomanEnglish, setShowRomanEnglish] = useState(false);
  const [surahFontStyle, setSurahFontStyle] = useState(DEFAULT_SURAH_CALLIGRAPHY_FONT);
  const [selectedReciter, setSelectedReciter] = useState(DEFAULT_RECITER_ID);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [tafseerEdition, setTafseerEdition] = useState(DEFAULT_TAFSEER_ID);

  // Selected Ayah quick sheet (when tapping an Ayah outside Hifz mode)
  const [tafseerTarget, setTafseerTarget] = useState(null);
  const [activeAyahKey, setActiveAyahKey] = useState(null);

  useEffect(() => {
    loadPreferences();
    loadHifzMistakes().then(setMistakesState);

    const unsubscribe = navigation?.addListener?.('focus', () => {
      loadPreferences();
      loadHifzMistakes().then(setMistakesState);
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (mushafMode === '15') {
      load15LinePage(page15);
    } else {
      load13LineJuz(juz13);
    }
  }, [mushafMode, page15, juz13]);

  const loadPreferences = async () => {
    try {
      const [sz, ff, sf, rec, taf, sc, rom] = await Promise.all([
        AsyncStorage.getItem('quran_arabic_font_size'),
        AsyncStorage.getItem('quran_arabic_font_family'),
        AsyncStorage.getItem(SURAH_CALLIGRAPHY_STORAGE_KEY),
        AsyncStorage.getItem(RECITER_STORAGE_KEY),
        AsyncStorage.getItem(TAFSEER_EDITION_STORAGE_KEY),
        AsyncStorage.getItem(QURAN_SCRIPT_STORAGE_KEY),
        AsyncStorage.getItem(ROMAN_ENGLISH_STORAGE_KEY),
      ]);
      if (sz) {
        const parsed = parseInt(sz, 10);
        if (parsed >= 16 && parsed <= 44) setArabicFontSize(parsed);
      }
      if (ff && QURAN_FONTS.some((f) => f.fontFamily === ff)) setSelectedFont(ff);
      if (sf && SURAH_CALLIGRAPHY_FONTS.some((f) => f.id === sf)) setSurahFontStyle(sf);
      if (rec) setSelectedReciter(rec);
      if (taf) setTafseerEdition(taf);
      if (sc === 'uthmani' || sc === 'indopak') setScriptType(sc);
      if (rom !== null) setShowRomanEnglish(rom === 'true');
      const rate = await quranAudioService.loadSavedPlaybackRate();
      setPlaybackRate(rate);
    } catch (_) {}
  };

  const updateScriptType = async (nextScript) => {
    setScriptType(nextScript);
    try {
      await AsyncStorage.setItem(QURAN_SCRIPT_STORAGE_KEY, nextScript);
    } catch (_) {}
  };

  const updateShowRomanEnglish = async (nextVal) => {
    setShowRomanEnglish(Boolean(nextVal));
    try {
      await AsyncStorage.setItem(ROMAN_ENGLISH_STORAGE_KEY, nextVal ? 'true' : 'false');
    } catch (_) {}
  };

  const load15LinePage = async (targetPage) => {
    setLoading(true);
    try {
      const data = await fetchMushaf15Page(targetPage);
      setPage15Data(data);
    } catch (_) {
      Toast.show({
        type: 'error',
        text1: 'Network Error',
        text2: 'Could not load Mushaf page. Check your internet connection.',
      });
    } finally {
      setLoading(false);
    }
  };

  const load13LineJuz = async (targetJuz) => {
    setLoading(true);
    try {
      const pages = await fetchJuzWordsFor13Line(targetJuz);
      setJuz13Pages(pages);
      setJuz13PageIndex(0);
    } catch (_) {
      Toast.show({
        type: 'error',
        text1: 'Network Error',
        text2: 'Could not load 13-Line Para. Check your internet connection.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleWord = async (payload) => {
    const next = await toggleWordMistake(mistakesState, payload);
    setMistakesState(next);
  };

  const handleToggleAyah = async (payload) => {
    const next = await toggleAyahMistake(mistakesState, payload);
    setMistakesState(next);
  };

  const handlePressAyah = (surahNum, ayahNum) => {
    const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNum));
    const reciter = getReciterById(selectedReciter);
    const audioUrl = getAyahAudioUrlForReciter(surahNum, ayahNum, selectedReciter);
    const key = `${surahNum}:${ayahNum}`;

    Alert.alert(
      `Surah ${surahMeta?.englishName || surahNum} (${key})`,
      `Reciter: ${reciter.shortName}`,
      [
        {
          text: 'Play Ayah',
          onPress: () => {
            setActiveAyahKey(key);
            quranAudioService.play(audioUrl, {
              surahNumber: surahNum,
              surahName: surahMeta?.englishName || `Surah ${surahNum}`,
              ayahNumber: ayahNum,
              reciter: reciter.shortName,
            });
          },
        },
        {
          text: 'Tafseer Ibn Kathir',
          onPress: () => {
            setTafseerTarget({
              surahNumber: surahNum,
              surahName: surahMeta?.englishName || `Surah ${surahNum}`,
              ayah: { numberInSurah: ayahNum, text: '' },
            });
          },
        },
        {
          text: mistakesState?.ayahs?.[key] ? 'Unmark Ayah' : 'Mark Hifz Mistake',
          onPress: () =>
            handleToggleAyah({
              surahNumber: surahNum,
              ayahNumber: ayahNum,
              pageNumber: mushafMode === '15' ? page15 : juz13PageIndex + 1,
            }),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleJumpToSurah = (surah) => {
    setShowJumpModal(false);
    if (mushafMode === '15') {
      const startPage = SURAH_PAGE_RANGES[surah.number - 1]?.[0] || 1;
      setPage15(startPage);
    } else {
      // Navigate into SurahDetailScreen directly in 13-Line mode for exact Surah jump
      navigation.navigate('SurahDetail', {
        surahNumber: surah.number,
        surahName: surah.englishName,
        arabicName: surah.name,
        totalAyahs: surah.numberOfAyahs,
        initialViewMode: '13line',
      });
    }
  };

  const handleJumpToJuz = (juzNum) => {
    setShowJumpModal(false);
    if (mushafMode === '15') {
      setPage15(JUZ_START_PAGES[juzNum - 1] || 1);
    } else {
      setJuz13(juzNum);
    }
  };

  const handleClearMistakesPrompt = () => {
    const total = getTotalMistakeCount(mistakesState);
    if (!total) {
      Toast.show({ type: 'info', text1: 'No Hifz marks saved yet' });
      return;
    }
    Alert.alert(
      'Clear Saved Hifz Marks?',
      `This will remove all ${total} red underlined Hifz marks.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            const cleared = await clearAllHifzMistakes();
            setMistakesState(cleared);
            Toast.show({ type: 'success', text1: 'Hifz marks cleared' });
          },
        },
      ]
    );
  };

  const current13Page = juz13Pages[juz13PageIndex] || null;
  const activePageObj =
    mushafMode === '15'
      ? page15Data
      : current13Page
      ? { ...current13Page, juzNumber: juz13 }
      : null;

  const canGoPrev = mushafMode === '15' ? page15 > 1 : juz13PageIndex > 0 || juz13 > 1;
  const canGoNext =
    mushafMode === '15'
      ? page15 < TOTAL_15LINE_PAGES
      : juz13PageIndex + 1 < juz13Pages.length || juz13 < 30;

  const goPrevPage = () => {
    if (mushafMode === '15') {
      if (page15 > 1) setPage15((p) => p - 1);
    } else if (juz13PageIndex > 0) {
      setJuz13PageIndex((i) => i - 1);
    } else if (juz13 > 1) {
      setJuz13((j) => j - 1);
    }
  };

  const goNextPage = () => {
    if (mushafMode === '15') {
      if (page15 < TOTAL_15LINE_PAGES) setPage15((p) => p + 1);
    } else if (juz13PageIndex + 1 < juz13Pages.length) {
      setJuz13PageIndex((i) => i + 1);
    } else if (juz13 < 30) {
      setJuz13((j) => j + 1);
    }
  };

  const totalMistakes = getTotalMistakeCount(mistakesState);

  return (
    <View style={styles.container}>
      {/* Top Toolbar */}
      <View style={styles.toolbar}>
        {/* 15-Line vs 13-Line Segmented Switcher */}
        <View style={styles.modeSwitch}>
          <TouchableOpacity
            style={[styles.modeBtn, mushafMode === '15' && styles.modeBtnActive]}
            onPress={() => setMushafMode('15')}
            activeOpacity={0.8}
          >
            <Text style={[styles.modeBtnText, mushafMode === '15' && styles.modeBtnTextActive]}>
              15-Line
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeBtn, mushafMode === '13' && styles.modeBtnActive]}
            onPress={() => setMushafMode('13')}
            activeOpacity={0.8}
          >
            <Text style={[styles.modeBtnText, mushafMode === '13' && styles.modeBtnTextActive]}>
              13-Line
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.toolbarActions}>
          {/* Hifz Listening Mistake Toggle */}
          <TouchableOpacity
            style={[styles.toolBtn, hifzMode && styles.hifzBtnActive]}
            onPress={() => setHifzMode((v) => !v)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={hifzMode ? 'create' : 'create-outline'}
              size={15}
              color={hifzMode ? '#ffffff' : '#dc2626'}
            />
            <Text style={[styles.toolBtnText, hifzMode ? { color: '#fff' } : { color: '#dc2626' }]}>
              Hifz{totalMistakes > 0 ? ` (${totalMistakes})` : ''}
            </Text>
          </TouchableOpacity>

          {/* Surah / Para Index Jump */}
          <TouchableOpacity
            style={styles.toolBtn}
            onPress={() => setShowJumpModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="list-outline" size={16} color="#0a3d1f" />
            <Text style={styles.toolBtnText}>Index</Text>
          </TouchableOpacity>

          {/* Unified Settings */}
          <TouchableOpacity
            style={styles.settingsIconBtn}
            onPress={() => setShowSettingsModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={18} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Script & Roman English Strip */}
      <View style={styles.scriptStrip}>
        <TouchableOpacity
          style={[styles.scriptChip, scriptType === 'indopak' && styles.scriptChipActive]}
          onPress={() => updateScriptType('indopak')}
          activeOpacity={0.75}
        >
          <Text style={[styles.scriptChipText, scriptType === 'indopak' && styles.scriptChipTextActive]}>
            Indo-Pak
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.scriptChip, scriptType === 'uthmani' && styles.scriptChipActive]}
          onPress={() => updateScriptType('uthmani')}
          activeOpacity={0.75}
        >
          <Text style={[styles.scriptChipText, scriptType === 'uthmani' && styles.scriptChipTextActive]}>
            Uthmani
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.scriptChip, showRomanEnglish && styles.scriptChipActive]}
          onPress={() => updateShowRomanEnglish(!showRomanEnglish)}
          activeOpacity={0.75}
        >
          <Text style={[styles.scriptChipText, showRomanEnglish && styles.scriptChipTextActive]}>
            Roman English {showRomanEnglish ? '✓' : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Active Hifz Mode & Live Mistake Counter Banner */}
      {(hifzMode || totalMistakes > 0) && (
        <View style={styles.hifzBanner}>
          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => setShowMistakesModal(true)}
            activeOpacity={0.75}
          >
            <Text style={styles.hifzBannerTitle}>
              {hifzMode ? 'Hifz Listening ON' : 'Hifz Mistake Counter'} • Total: {totalMistakes}
            </Text>
            <Text style={styles.hifzBannerSub}>
              {hifzMode
                ? `Page ${mushafMode === '15' ? page15 : juz13PageIndex + 1}: ${getPageMistakeCount(mistakesState, mushafMode === '15' ? page15 : juz13PageIndex + 1)} • Tap word or use +1`
                : 'Tap here to view / count mistakes'}
            </Text>
          </TouchableOpacity>

          <View style={styles.counterTallyGroup}>
            <TouchableOpacity
              onPress={async () => setMistakesState(await adjustManualMistakeCount(mistakesState, -1))}
              style={styles.counterStepBtn}
              activeOpacity={0.75}
            >
              <Text style={styles.counterStepText}>-1</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={async () => setMistakesState(await adjustManualMistakeCount(mistakesState, 1))}
              style={styles.counterStepBtn}
              activeOpacity={0.75}
            >
              <Text style={styles.counterStepText}>+1</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => setShowMistakesModal(true)}
            style={styles.clearBtn}
            activeOpacity={0.75}
          >
            <Text style={styles.clearBtnText}>List ({totalMistakes})</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Mushaf Page Content with Finger Pinch-to-Zoom */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#1b6b3c" />
          <Text style={styles.loadingText}>
            Loading {mushafMode}-Line Mushaf...
          </Text>
        </View>
      ) : (
        <PinchZoomView
          fontSize={arabicFontSize}
          onPinchStateChange={setIsPinching}
          onZoomChange={(val) => setArabicFontSize(val)}
          onZoomEnd={async (val) => {
            setArabicFontSize(val);
            try {
              await AsyncStorage.setItem('quran_arabic_font_size', String(val));
            } catch (_) {}
          }}
        >
          <ScrollView
            scrollEnabled={!isPinching}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <MushafPageView
              mode={mushafMode}
              pageData={activePageObj}
              selectedFont={selectedFont}
              scriptType={scriptType}
              showRomanEnglish={showRomanEnglish}
              arabicFontSize={arabicFontSize}
              surahFontStyle={surahFontStyle}
              hifzMode={hifzMode}
              mistakesState={mistakesState}
              onToggleWordMistake={handleToggleWord}
              onToggleAyahMistake={handleToggleAyah}
              onPressAyah={handlePressAyah}
              onPressMistakeBadge={() => setShowMistakesModal(true)}
              activeAyahKey={activeAyahKey}
            />
          </ScrollView>
        </PinchZoomView>
      )}

      {/* Bottom Page Navigation Bar */}
      <View style={styles.pagerBar}>
        <TouchableOpacity
          onPress={goPrevPage}
          disabled={!canGoPrev}
          style={[styles.pagerBtn, !canGoPrev && styles.pagerBtnDisabled]}
          activeOpacity={0.75}
        >
          <Ionicons name="chevron-back" size={18} color={canGoPrev ? '#1b6b3c' : '#9ca3af'} />
          <Text style={[styles.pagerBtnText, !canGoPrev && { color: '#9ca3af' }]}>Prev</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setShowJumpModal(true)}
          style={styles.pagerCenterPill}
          activeOpacity={0.75}
        >
          <Text style={styles.pagerCenterText}>
            {mushafMode === '15'
              ? `Page ${page15} / ${TOTAL_15LINE_PAGES}`
              : `Para ${juz13} • Page ${juz13PageIndex + 1} / ${juz13Pages.length || 1}`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={goNextPage}
          disabled={!canGoNext}
          style={[styles.pagerBtn, !canGoNext && styles.pagerBtnDisabled]}
          activeOpacity={0.75}
        >
          <Text style={[styles.pagerBtnText, !canGoNext && { color: '#9ca3af' }]}>Next</Text>
          <Ionicons name="chevron-forward" size={18} color={canGoNext ? '#1b6b3c' : '#9ca3af'} />
        </TouchableOpacity>
      </View>

      {/* Surah & Para Index Jump Modal */}
      <Modal
        visible={showJumpModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowJumpModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Jump to Para / Surah</Text>
              <TouchableOpacity
                onPress={() => setShowJumpModal(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#333" />
              </TouchableOpacity>
            </View>

            <View style={styles.jumpTabs}>
              <TouchableOpacity
                style={[styles.jumpTab, jumpTab === 'surah' && styles.jumpTabActive]}
                onPress={() => setJumpTab('surah')}
              >
                <Text style={[styles.jumpTabText, jumpTab === 'surah' && styles.jumpTabTextActive]}>
                  Surahs (114)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.jumpTab, jumpTab === 'juz' && styles.jumpTabActive]}
                onPress={() => setJumpTab('juz')}
              >
                <Text style={[styles.jumpTabText, jumpTab === 'juz' && styles.jumpTabTextActive]}>
                  Para / Juz (30)
                </Text>
              </TouchableOpacity>
            </View>

            {jumpTab === 'surah' ? (
              <FlatList
                data={SURAHS_LIST}
                keyExtractor={(item) => String(item.number)}
                renderItem={({ item }) => {
                  const calligraphy = getSurahCalligraphyProps(item.number, surahFontStyle);
                  return (
                    <TouchableOpacity
                      style={styles.indexRow}
                      onPress={() => handleJumpToSurah(item)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.indexBadge}>
                        <Text style={styles.indexBadgeText}>{item.number}</Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.indexTitle}>{item.englishName}</Text>
                        <Text style={styles.indexSub}>
                          Page {SURAH_PAGE_RANGES[item.number - 1]?.[0] || 1} • {item.numberOfAyahs} Ayahs
                        </Text>
                      </View>
                      <Text
                        style={[styles.indexCalligraphy, { fontFamily: calligraphy.fontFamily }]}
                        allowFontScaling={false}
                      >
                        {calligraphy.text}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />
            ) : (
              <FlatList
                data={Array.from({ length: 30 }, (_, i) => i + 1)}
                keyExtractor={(j) => String(j)}
                renderItem={({ item: juzNum }) => (
                  <TouchableOpacity
                    style={styles.indexRow}
                    onPress={() => handleJumpToJuz(juzNum)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.indexBadge}>
                      <Text style={styles.indexBadgeText}>{juzNum}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.indexTitle}>Para / Juz {juzNum}</Text>
                      <Text style={styles.indexSub}>
                        Starts Page {JUZ_START_PAGES[juzNum - 1]}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#1b6b3c" />
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Unified Settings Modal */}
      <QuranSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        arabicFontSize={arabicFontSize}
        onFontSliderChange={(val) => setArabicFontSize(val)}
        onUpdateFontSize={async (val) => {
          setArabicFontSize(val);
          try {
            await AsyncStorage.setItem('quran_arabic_font_size', String(val));
          } catch (_) {}
        }}
        selectedFont={selectedFont}
        onUpdateFont={async (fontFamily) => {
          setSelectedFont(fontFamily);
          try {
            await AsyncStorage.setItem('quran_arabic_font_family', fontFamily);
          } catch (_) {}
        }}
        scriptType={scriptType}
        onUpdateScriptType={updateScriptType}
        showRomanEnglish={showRomanEnglish}
        onUpdateRomanEnglish={updateShowRomanEnglish}
        surahFontStyle={surahFontStyle}
        onUpdateSurahFontStyle={async (fontId) => {
          setSurahFontStyle(fontId);
          try {
            await AsyncStorage.setItem(SURAH_CALLIGRAPHY_STORAGE_KEY, fontId);
          } catch (_) {}
        }}
        selectedReciter={selectedReciter}
        onUpdateReciter={async (recId) => {
          setSelectedReciter(recId);
          try {
            await AsyncStorage.setItem(RECITER_STORAGE_KEY, recId);
          } catch (_) {}
        }}
        playbackRate={playbackRate}
        onUpdatePlaybackRate={async (spd) => {
          setPlaybackRate(spd);
          await quranAudioService.setPlaybackRate(spd);
        }}
        tafseerEdition={tafseerEdition}
        onUpdateTafseerEdition={async (ed) => {
          setTafseerEdition(ed);
          try {
            await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
          } catch (_) {}
        }}
        showTranslationsSection={false}
      />

      {/* Tafseer Ibn Kathir Modal */}
      <TafseerModal
        visible={Boolean(tafseerTarget)}
        onClose={() => setTafseerTarget(null)}
        surahNumber={tafseerTarget?.surahNumber || 1}
        surahName={tafseerTarget?.surahName || ''}
        ayah={tafseerTarget?.ayah}
        tafseerEdition={tafseerEdition}
        onChangeEdition={async (ed) => {
          setTafseerEdition(ed);
          try {
            await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
          } catch (_) {}
        }}
        arabicFontFamily={selectedFont}
      />

      {/* Hifz Mistake Counter Modal */}
      <HifzMistakesModal
        visible={showMistakesModal}
        onClose={() => setShowMistakesModal(false)}
        mistakesState={mistakesState}
        onAdjustItemCount={async (type, key, delta) => {
          const next = await adjustMistakeCount(mistakesState, type, key, delta);
          setMistakesState(next);
        }}
        onAdjustManualCount={async (delta) => {
          const next = await adjustManualMistakeCount(mistakesState, delta);
          setMistakesState(next);
        }}
        onClearAll={async () => {
          const cleared = await clearAllHifzMistakes();
          setMistakesState(cleared);
          Toast.show({ type: 'success', text1: 'Hifz mistakes cleared' });
        }}
        onJumpToMistake={(item) => {
          setShowMistakesModal(false);
          if (mushafMode === '15' && item.pageNumber) {
            setPage15(item.pageNumber);
          } else {
            const surahMeta = SURAHS_LIST.find((s) => s.number === Number(item.surahNumber));
            if (surahMeta) {
              navigation.navigate('SurahDetail', {
                surahNumber: surahMeta.number,
                surahName: surahMeta.englishName,
                arabicName: surahMeta.name,
                totalAyahs: surahMeta.numberOfAyahs,
              });
            }
          }
        }}
      />
    </View>
  );
}

export default function MushafScreen(props) {
  return (
    <ErrorBoundary title="Mushaf Reader Error">
      <MushafScreenComponent {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f6f9f7' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0a3d1f',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    padding: 3,
  },
  modeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  modeBtnActive: {
    backgroundColor: '#ffffff',
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#d8eedd',
  },
  modeBtnTextActive: {
    color: '#0a3d1f',
  },
  toolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  hifzBtnActive: {
    backgroundColor: '#dc2626',
  },
  toolBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  settingsIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scriptStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#eef5f0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#dce8df',
  },
  scriptChip: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cfe0d4',
    alignItems: 'center',
  },
  scriptChipActive: {
    backgroundColor: '#1b6b3c',
    borderColor: '#1b6b3c',
  },
  scriptChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  scriptChipTextActive: {
    color: '#ffffff',
  },
  hifzBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderBottomWidth: 1,
    borderBottomColor: '#fecaca',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  hifzBannerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991b1b',
  },
  hifzBannerSub: {
    fontSize: 11,
    color: '#b91c1c',
    marginTop: 1,
  },
  counterTallyGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  counterStepBtn: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  counterStepText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#991b1b',
  },
  clearBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fca5a5',
  },
  clearBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991b1b',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#555',
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 24,
  },
  pagerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2ebe5',
  },
  pagerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#eaf4ee',
  },
  pagerBtnDisabled: {
    backgroundColor: '#f3f4f6',
  },
  pagerBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  pagerCenterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#f4f8f5',
    borderWidth: 1,
    borderColor: '#dce6df',
  },
  pagerCenterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf3ee',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpTabs: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 10,
  },
  jumpTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f4f7f4',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  jumpTabActive: {
    backgroundColor: '#1b6b3c',
    borderColor: '#1b6b3c',
  },
  jumpTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#555',
  },
  jumpTabTextActive: {
    color: '#ffffff',
  },
  indexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f2',
  },
  indexBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#eaf4ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1b6b3c',
  },
  indexTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  indexSub: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 1,
  },
  indexCalligraphy: {
    fontSize: 24,
    lineHeight: 38,
    color: '#0a3d1f',
    includeFontPadding: false,
  },
});
