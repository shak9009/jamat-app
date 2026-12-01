import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  fetchSurahDetails,
  fetchSurahTranslations,
  getSurahAudioUrl,
  cleanAyahText,
  getActiveWordIndex,
  QURAN_TRANSLATIONS,
  DEFAULT_TRANSLATIONS,
} from '../../data/quranData';
import { quranAudioService } from '../../services/quranAudioService';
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
  toArabicDigits,
} from '../../constants/fonts';
import {
  DEFAULT_RECITER_ID,
  RECITER_STORAGE_KEY,
  getAyahAudioUrlForReciter,
  getBismillahAudioUrlForReciter,
  getReciterById,
} from '../../data/quranReciters';
import {
  DEFAULT_TAFSEER_ID,
  TAFSEER_EDITION_STORAGE_KEY,
} from '../../services/tafseerService';
import {
  loadHifzMistakes,
  toggleWordMistake,
  toggleAyahMistake,
  adjustMistakeCount,
  adjustManualMistakeCount,
  clearSurahMistakes,
  clearAllHifzMistakes,
  makeWordMistakeKey,
  makeAyahMistakeKey,
  getSurahMistakeCount,
  getTotalMistakeCount,
} from '../../services/hifzStorageService';
import {
  fetchSurah15LinePages,
  fetchSurahWordsFor13Line,
} from '../../services/mushafService';
import Toast from 'react-native-toast-message';
import ErrorBoundary from '../../components/ErrorBoundary';
import CustomSlider from '../../components/CustomSlider';
import QuranSettingsModal from '../../components/QuranSettingsModal';
import TafseerModal from '../../components/TafseerModal';
import MushafPageView from '../../components/MushafPageView';
import HifzMistakesModal from '../../components/HifzMistakesModal';
import PinchZoomView from '../../components/PinchZoomView';
import { isSajdahAyah } from '../../utils/quranText';

function SurahDetailScreenComponent({ route, navigation }) {
  const surahNumber = route?.params?.surahNumber || 1;
  const surahName = route?.params?.surahName || 'Al-Fatihah';
  const arabicName = route?.params?.arabicName || 'الفَاتِحَة';
  const initialViewMode = route?.params?.initialViewMode || 'fullSurah';

  const [surahData, setSurahData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showAllFullTranslations, setShowAllFullTranslations] = useState(false);
  const [viewMode, setViewMode] = useState(initialViewMode); // 'fullSurah' | 'ayahs' | '15line' | '13line'
  const [isImmersiveFullPage, setIsImmersiveFullPage] = useState(false);
  const [arabicFontSize, setArabicFontSize] = useState(24);
  const [sliderFontSize, setSliderFontSize] = useState(24);
  const [isPinching, setIsPinching] = useState(false);
  const fontSizeDebounceRef = useRef(null);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_QURAN_FONT);
  const [scriptType, setScriptType] = useState(DEFAULT_QURAN_SCRIPT);
  const [showRomanEnglish, setShowRomanEnglish] = useState(false);
  const [surahFontStyle, setSurahFontStyle] = useState(DEFAULT_SURAH_CALLIGRAPHY_FONT);
  const [selectedTranslations, setSelectedTranslations] = useState(DEFAULT_TRANSLATIONS);
  const [loadingTranslations, setLoadingTranslations] = useState(false);
  const [selectedReciter, setSelectedReciter] = useState(DEFAULT_RECITER_ID);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [tafseerEdition, setTafseerEdition] = useState(DEFAULT_TAFSEER_ID);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMistakesModal, setShowMistakesModal] = useState(false);
  const [tafseerTarget, setTafseerTarget] = useState(null);
  const [hifzMode, setHifzMode] = useState(false);
  const [mistakesState, setMistakesState] = useState({ words: {}, ayahs: {} });
  const [mushaf15Pages, setMushaf15Pages] = useState([]);
  const [mushaf13Pages, setMushaf13Pages] = useState([]);
  const [loadingMushaf, setLoadingMushaf] = useState(false);
  const [playingAyahNumber, setPlayingAyahNumber] = useState(null);
  const [autoAdvance, setAutoAdvance] = useState(true);

  // Audio player status
  const [audioStatus, setAudioStatus] = useState({
    url: null,
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
  });

  // Refs to avoid stale closures in audio status callbacks
  const playingAyahNumberRef = useRef(null);
  const surahDataRef = useRef(null);
  const autoAdvanceRef = useRef(true);
  const selectedReciterRef = useRef(selectedReciter);
  const flatListRef = useRef(null);

  // Keep refs in sync with state
  useEffect(() => {
    playingAyahNumberRef.current = playingAyahNumber;
  }, [playingAyahNumber]);

  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
  }, [autoAdvance]);

  useEffect(() => {
    surahDataRef.current = surahData;
  }, [surahData]);

  useEffect(() => {
    selectedReciterRef.current = selectedReciter;
  }, [selectedReciter]);

  const activeReciter = getReciterById(selectedReciter);
  const fullSurahAudioUrl = getSurahAudioUrl(surahNumber, selectedReciter);
  const isFullSurahPlaying = audioStatus.url === fullSurahAudioUrl && audioStatus.isPlaying;
  const isFullSurahBuffering = audioStatus.url === fullSurahAudioUrl && audioStatus.isBuffering;

  // Helper to scroll active ayah into view
  const scrollAyahIntoView = (index) => {
    if (flatListRef.current && index >= 0) {
      try {
        flatListRef.current.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0.15,
        });
      } catch (_) { }
    }
  };

  // Helper to get ayah audio URL for selected Qari
  const getAyahAudioUrl = (ayah) => {
    return getAyahAudioUrlForReciter(
      surahNumber,
      ayah?.numberInSurah || 1,
      selectedReciterRef.current
    );
  };

  // Play an ayah by object, scroll to it, and preload next 2 ayahs
  const playAyah = async (ayah) => {
    if (!ayah) return;
    const reciterForTrack = getReciterById(selectedReciterRef.current);
    const ayahAudioUrl = getAyahAudioUrl(ayah);
    setPlayingAyahNumber(ayah.numberInSurah);
    playingAyahNumberRef.current = ayah.numberInSurah;

    const ayahs = surahDataRef.current?.ayahs || [];
    const idx = ayahs.findIndex((a) => a.numberInSurah === ayah.numberInSurah);
    if (idx !== -1) {
      scrollAyahIntoView(idx);
      const preloadUrls = [];
      if (idx + 1 < ayahs.length) preloadUrls.push(getAyahAudioUrl(ayahs[idx + 1]));
      if (idx + 2 < ayahs.length) preloadUrls.push(getAyahAudioUrl(ayahs[idx + 2]));
      if (preloadUrls.length) quranAudioService.preload(preloadUrls);
    }

    await quranAudioService.play(ayahAudioUrl, {
      surahNumber,
      surahName,
      ayahNumber: ayah.numberInSurah,
      ayahText: ayah.text,
      reciter: reciterForTrack.shortName,
    });
  };

  // Skip to previous ayah
  const handlePreviousAyah = () => {
    const ayahs = surahDataRef.current?.ayahs || [];
    if (!ayahs.length) return;
    const currentNum = playingAyahNumberRef.current;
    const currentIndex = ayahs.findIndex((a) => a.numberInSurah === currentNum);

    if (currentIndex > 0) {
      playAyah(ayahs[currentIndex - 1]);
    } else if (currentIndex === -1 && ayahs.length > 0) {
      playAyah(ayahs[0]);
    }
  };

  // Skip to next ayah
  const handleNextAyah = () => {
    const ayahs = surahDataRef.current?.ayahs || [];
    if (!ayahs.length) return;
    const currentNum = playingAyahNumberRef.current;
    const currentIndex = ayahs.findIndex((a) => a.numberInSurah === currentNum);

    if (currentIndex !== -1 && currentIndex + 1 < ayahs.length) {
      playAyah(ayahs[currentIndex + 1]);
    } else if (currentIndex === -1 && ayahs.length > 0) {
      playAyah(ayahs[0]);
    }
  };

  const loadSavedFontSize = async () => {
    try {
      const saved = await AsyncStorage.getItem('quran_arabic_font_size');
      if (saved) {
        const num = parseInt(saved, 10);
        if (num >= 16 && num <= 44) {
          setArabicFontSize(num);
          setSliderFontSize(num);
        }
      }
    } catch (_) { }
  };

  const handleFontSliderChange = (size) => {
    const rounded = Math.round(size);
    setSliderFontSize(rounded);

    // Debounce heavy full-Surah text relayout so slider dragging stays 60fps
    if (fontSizeDebounceRef.current) {
      clearTimeout(fontSizeDebounceRef.current);
    }
    fontSizeDebounceRef.current = setTimeout(() => {
      setArabicFontSize(rounded);
    }, 90);
  };

  const updateFontSize = async (size) => {
    if (fontSizeDebounceRef.current) {
      clearTimeout(fontSizeDebounceRef.current);
      fontSizeDebounceRef.current = null;
    }
    const rounded = Math.round(size);
    setSliderFontSize(rounded);
    setArabicFontSize(rounded);
    try {
      await AsyncStorage.setItem('quran_arabic_font_size', String(rounded));
    } catch (_) { }
  };

  const loadSavedFont = async () => {
    try {
      const saved = await AsyncStorage.getItem('quran_arabic_font_family');
      if (saved && QURAN_FONTS.some((f) => f.fontFamily === saved)) {
        setSelectedFont(saved);
      } else if (saved) {
        setSelectedFont(DEFAULT_QURAN_FONT);
      }

      const savedCalligraphy = await AsyncStorage.getItem(SURAH_CALLIGRAPHY_STORAGE_KEY);
      if (savedCalligraphy && SURAH_CALLIGRAPHY_FONTS.some((f) => f.id === savedCalligraphy)) {
        setSurahFontStyle(savedCalligraphy);
      }

      const [savedReciter, savedTafseer, savedMistakes, savedRate, savedScript, savedRoman] = await Promise.all([
        AsyncStorage.getItem(RECITER_STORAGE_KEY),
        AsyncStorage.getItem(TAFSEER_EDITION_STORAGE_KEY),
        loadHifzMistakes(),
        quranAudioService.loadSavedPlaybackRate(),
        AsyncStorage.getItem(QURAN_SCRIPT_STORAGE_KEY),
        AsyncStorage.getItem(ROMAN_ENGLISH_STORAGE_KEY),
      ]);

      if (savedReciter) setSelectedReciter(savedReciter);
      if (savedTafseer) setTafseerEdition(savedTafseer);
      if (savedMistakes) setMistakesState(savedMistakes);
      if (savedRate) setPlaybackRate(savedRate);
      if (savedScript === 'uthmani' || savedScript === 'indopak') setScriptType(savedScript);
      if (savedRoman !== null) setShowRomanEnglish(savedRoman === 'true');
    } catch (_) { }
  };

  const updateScriptType = async (nextScript) => {
    setScriptType(nextScript);
    await updateFont('IndoPak-Nastaleeq');
    try {
      await AsyncStorage.setItem(QURAN_SCRIPT_STORAGE_KEY, nextScript);
    } catch (_) { }
  };

  const updateShowRomanEnglish = async (nextVal) => {
    const enabled = Boolean(nextVal);
    setShowRomanEnglish(enabled);
    try {
      await AsyncStorage.setItem(ROMAN_ENGLISH_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch (_) { }

    // Keep Roman English (en.transliteration) synced in Ayah & Full Surah views too
    const hasTranslit = selectedTranslations.includes('en.transliteration');
    if (enabled && !hasTranslit) {
      await toggleTranslation('en.transliteration');
    } else if (!enabled && hasTranslit && selectedTranslations.length > 1) {
      await toggleTranslation('en.transliteration');
    }
  };

  const handleToggleWordMistake = async ({ ayahNumber, wordIndex, wordText }) => {
    const next = await toggleWordMistake(mistakesState, {
      surahNumber,
      ayahNumber,
      wordIndex,
      wordText,
    });
    setMistakesState(next);
  };

  const handleToggleAyahMistake = async ({ ayahNumber }) => {
    const next = await toggleAyahMistake(mistakesState, {
      surahNumber,
      ayahNumber,
    });
    setMistakesState(next);
  };

  const handleClearSurahMistakes = async () => {
    const next = await clearSurahMistakes(mistakesState, surahNumber);
    setMistakesState(next);
    Toast.show({ type: 'success', text1: `Cleared Hifz marks in ${surahName}` });
  };

  const ensureMushafLoaded = async (targetMode) => {
    if (targetMode === '15line' && mushaf15Pages.length === 0) {
      setLoadingMushaf(true);
      try {
        const pages = await fetchSurah15LinePages(surahNumber);
        setMushaf15Pages(pages);
      } catch (_) {
        Toast.show({ type: 'error', text1: 'Could not load 15-Line pages' });
      } finally {
        setLoadingMushaf(false);
      }
    } else if (targetMode === '13line' && mushaf13Pages.length === 0) {
      setLoadingMushaf(true);
      try {
        const pages = await fetchSurahWordsFor13Line(surahNumber);
        setMushaf13Pages(pages);
      } catch (_) {
        Toast.show({ type: 'error', text1: 'Could not load 13-Line pages' });
      } finally {
        setLoadingMushaf(false);
      }
    }
  };

  const updateFont = async (fontFamily) => {
    setSelectedFont(fontFamily);
    try {
      await AsyncStorage.setItem('quran_arabic_font_family', fontFamily);
    } catch (_) { }
  };

  const updateSurahFontStyle = async (fontId) => {
    setSurahFontStyle(fontId);
    try {
      await AsyncStorage.setItem(SURAH_CALLIGRAPHY_STORAGE_KEY, fontId);
    } catch (_) { }
  };

  const loadSavedTranslations = async () => {
    try {
      const saved = await AsyncStorage.getItem('quran_selected_translations');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSelectedTranslations(parsed);
          return parsed;
        }
      }
    } catch (_) { }
    return DEFAULT_TRANSLATIONS;
  };

  const toggleTranslation = async (editionId) => {
    const isCurrentlySelected = selectedTranslations.includes(editionId);
    if (isCurrentlySelected && selectedTranslations.length <= 1) {
      Toast.show({
        type: 'info',
        text1: 'Minimum 1 Translation',
        text2: 'Keep at least one translation active.',
        position: 'top',
      });
      return;
    }

    const updated = isCurrentlySelected
      ? selectedTranslations.filter((id) => id !== editionId)
      : [...selectedTranslations, editionId];

    setSelectedTranslations(updated);
    try {
      await AsyncStorage.setItem('quran_selected_translations', JSON.stringify(updated));
    } catch (_) { }

    if (!isCurrentlySelected) {
      const firstAyah = surahDataRef.current?.ayahs?.[0];
      const hasCachedInMemory = Boolean(firstAyah?.translations?.[editionId]);
      if (!hasCachedInMemory) {
        setLoadingTranslations(true);
        try {
          const extraMap = await fetchSurahTranslations(surahNumber, [editionId]);
          if (extraMap[editionId]) {
            setSurahData((prev) => {
              if (!prev?.ayahs) return prev;
              const nextData = {
                ...prev,
                ayahs: prev.ayahs.map((ayah, idx) => ({
                  ...ayah,
                  translations: {
                    'en.sahih': ayah.translation || ayah.translations?.['en.sahih'] || '',
                    ...(ayah.translations || {}),
                    [editionId]: extraMap[editionId][idx] || '',
                  },
                })),
              };
              surahDataRef.current = nextData;
              return nextData;
            });
          }
        } catch (_) {
          Toast.show({
            type: 'error',
            text1: 'Translation Load Failed',
            text2: 'Please check your internet connection and try again.',
          });
        } finally {
          setLoadingTranslations(false);
        }
      }
    }
  };

  const saveLastRead = async () => {
    try {
      await AsyncStorage.setItem(
        'quran_last_read_surah',
        JSON.stringify({
          number: surahNumber,
          englishName: surahName,
          arabicName,
          savedAt: new Date().toISOString(),
        })
      );
    } catch (_) { }
  };

  const loadSurah = async (translationIds = DEFAULT_TRANSLATIONS) => {
    setLoading(true);
    setLoadError(false);
    setShowAllFullTranslations(false);
    try {
      // Load base Arabic + English first so Surah opens immediately (instant for Surah 1 / cached)
      const baseData = await fetchSurahDetails(surahNumber, DEFAULT_TRANSLATIONS);
      setSurahData(baseData);
      surahDataRef.current = baseData;
      setLoading(false);

      const extraIds = Array.from(new Set(translationIds || [])).filter(
        (id) => id && id !== 'en.sahih'
      );
      if (extraIds.length > 0 && baseData?.ayahs) {
        fetchSurahTranslations(surahNumber, extraIds)
          .then((extraMap) => {
            if (!extraMap || !Object.keys(extraMap).length) return;
            setSurahData((prev) => {
              if (!prev?.ayahs) return prev;
              const merged = {
                ...prev,
                ayahs: prev.ayahs.map((ayah, idx) => {
                  const nextTrans = {
                    'en.sahih': ayah.translation || ayah.translations?.['en.sahih'] || '',
                    ...(ayah.translations || {}),
                  };
                  for (const edId of extraIds) {
                    if (extraMap[edId]?.[idx]) {
                      nextTrans[edId] = extraMap[edId][idx];
                    }
                  }
                  return { ...ayah, translations: nextTrans };
                }),
              };
              surahDataRef.current = merged;
              return merged;
            });
          })
          .catch(() => {});
      }
    } catch (err) {
      setLoadError(true);
      setLoading(false);
      Toast.show({
        type: 'error',
        text1: 'Network Error',
        text2: 'Could not load Surah text. Please check your internet connection.',
      });
    }
  };

  useEffect(() => {
    loadSavedTranslations().then((savedIds) => {
      loadSurah(savedIds);
    });
    saveLastRead();
    loadSavedFontSize();
    loadSavedFont();
    setMushaf15Pages([]);
    setMushaf13Pages([]);
    if (viewMode === '15line' || viewMode === '13line') {
      ensureMushafLoaded(viewMode);
    }

    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (status && typeof status === 'object') {
        if (status.metadata?.type === 'tafseer') {
          if (playingAyahNumberRef.current !== null) {
            setPlayingAyahNumber(null);
            playingAyahNumberRef.current = null;
          }
          return;
        }
        setAudioStatus(status);

        // When current ayah recitation ends, automatically advance to next ayah
        if (status.isEnded) {
          const currentAyahNum = playingAyahNumberRef.current;
          const currentSurah = surahDataRef.current;

          if (currentAyahNum !== null && currentSurah?.ayahs && autoAdvanceRef.current) {
            const currentIndex = currentSurah.ayahs.findIndex(
              (a) => a.numberInSurah === currentAyahNum
            );

            if (currentIndex !== -1 && currentIndex + 1 < currentSurah.ayahs.length) {
              const nextAyah = currentSurah.ayahs[currentIndex + 1];
              playAyah(nextAyah);
              return;
            }
          }

          // Surah ended or not in auto-advance ayah mode
          setPlayingAyahNumber(null);
          playingAyahNumberRef.current = null;
        }
      }
    });

    return () => {
      if (fontSizeDebounceRef.current) {
        clearTimeout(fontSizeDebounceRef.current);
      }
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
      quranAudioService.stop();
    };
  }, [surahNumber]);

  const handleToggleFullSurahAudio = async () => {
    if (isFullSurahPlaying) {
      await quranAudioService.pause();
    } else if (audioStatus.url === fullSurahAudioUrl && !audioStatus.isPlaying) {
      await quranAudioService.resume();
    } else {
      setPlayingAyahNumber(null);
      playingAyahNumberRef.current = null;
      await quranAudioService.play(fullSurahAudioUrl, {
        surahNumber,
        surahName,
        arabicName,
        reciter: activeReciter.name,
      });
    }
  };

  const handleSeekRelative = (secondsOffset) => {
    const cur = audioStatus.currentTime || 0;
    const dur = audioStatus.duration || 0;
    const target = Math.max(0, Math.min(dur, cur + secondsOffset));
    quranAudioService.seek(target);
  };

  const handlePlayAyahAudio = async (ayah) => {
    const ayahAudioUrl = getAyahAudioUrl(ayah);

    if (playingAyahNumber === ayah.numberInSurah) {
      if (audioStatus.isPlaying) {
        await quranAudioService.pause();
      } else {
        await quranAudioService.resume();
      }
    } else {
      await playAyah(ayah);
    }
  };

  const handleTogglePlayPause = async () => {
    if (playingAyahNumber !== null) {
      if (audioStatus.isPlaying) {
        await quranAudioService.pause();
      } else {
        await quranAudioService.resume();
      }
    } else {
      await handleToggleFullSurahAudio();
    }
  };

  const playBismillah = async () => {
    await quranAudioService.play(getBismillahAudioUrlForReciter(selectedReciter), {
      surahNumber,
      ayahNumber: 0,
      ayahText: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
      reciter: activeReciter.shortName,
    });
  };

  const getOrderedTranslations = (ayah) => {
    if (!ayah) return [];
    const map = {
      'en.sahih': ayah.translation || ayah.translations?.['en.sahih'] || '',
      ...(ayah.translations || {}),
    };
    return selectedTranslations
      .map((edId) => {
        const meta = QURAN_TRANSLATIONS.find((t) => t.id === edId);
        const value = map[edId] || '';
        return meta && value ? { ...meta, text: value } : null;
      })
      .filter(Boolean);
  };

  const buildTranslationsShareText = (ayah) => {
    const items = getOrderedTranslations(ayah);
    if (!items.length) return ayah.translation || '';
    if (items.length === 1) return `"${items[0].text}"`;
    return items.map((t) => `[${t.shortLabel}] ${t.text}`).join('\n');
  };

  const renderAyahTranslations = (ayah, isActive = false) => {
    const items = getOrderedTranslations(ayah);
    const showLabels = selectedTranslations.length > 1 || items[0]?.id !== 'en.sahih';

    if (items.length === 0) {
      return (
        <Text style={[styles.translationText, isActive && styles.translationTextActive]}>
          {ayah.translation || ''}
        </Text>
      );
    }

    return (
      <View style={styles.multiTranslationList}>
        {items.map((tr) => (
          <View
            key={`${ayah.numberInSurah}-${tr.id}`}
            style={[
              styles.singleTranslationBlock,
              items.length > 1 && styles.singleTranslationBlockMulti,
            ]}
          >
            {showLabels && (
              <Text style={styles.translationLangBadge}>{tr.shortLabel}</Text>
            )}
            <Text
              style={[
                styles.translationText,
                isActive && styles.translationTextActive,
                tr.isRTL && styles.translationTextRTL,
                tr.id === 'en.transliteration' && styles.translationTextTranslit,
              ]}
            >
              {tr.text}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const handleCopyAyah = async (ayah) => {
    const cleanText = cleanAyahText(ayah.text, surahNumber, ayah.numberInSurah);
    const transText = buildTranslationsShareText(ayah);
    const textToCopy = `${cleanText}\n\n${transText}\n(Surah ${surahName} ${surahNumber}:${ayah.numberInSurah})`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      }
    } catch (_) { }
    Toast.show({
      type: 'success',
      text1: 'Copied to Clipboard 📋',
      text2: `Ayah ${ayah.numberInSurah} copied successfully.`,
      position: 'top',
    });
  };

  const handleShareAyah = async (ayah) => {
    const cleanText = cleanAyahText(ayah.text, surahNumber, ayah.numberInSurah);
    const transText = buildTranslationsShareText(ayah);
    try {
      await Share.share({
        message: `${cleanText}\n\n${transText}\n\n— Surah ${surahName} [${surahNumber}:${ayah.numberInSurah}]\nJamait App`,
      });
    } catch (_) { }
  };

  const formatSeconds = (sec) => {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const renderAyahItem = ({ item }) => {
    const isThisAyahActive = playingAyahNumber === item.numberInSurah;
    const isThisAyahPlaying = isThisAyahActive && audioStatus.isPlaying;
    const isAyahMarked = Boolean(
      mistakesState?.ayahs?.[makeAyahMistakeKey(surahNumber, item.numberInSurah)]
    );
    const isSajdah = isSajdahAyah(surahNumber, item.numberInSurah);

    return (
      <View
        style={[
          styles.ayahCard,
          isSajdah && !isThisAyahActive && !isAyahMarked && styles.ayahCardSajdah,
          isThisAyahActive && styles.ayahCardActive,
          isAyahMarked && styles.ayahCardMistake,
        ]}
      >
        {/* Ayah Header Bar */}
        <View style={styles.ayahHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              style={[
                styles.ayahBadge,
                isSajdah && !isThisAyahActive && !isAyahMarked && styles.ayahBadgeSajdah,
                isThisAyahActive && styles.ayahBadgeActive,
                isAyahMarked && styles.ayahBadgeMistake,
              ]}
              onPress={() => handleToggleAyahMistake({ ayahNumber: item.numberInSurah })}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.ayahBadgeText,
                  isSajdah && !isThisAyahActive && !isAyahMarked && styles.ayahBadgeTextSajdah,
                  isThisAyahActive && styles.ayahBadgeTextActive,
                  isAyahMarked && { color: '#ffffff' },
                ]}
              >
                {item.numberInSurah}
              </Text>
            </TouchableOpacity>

            {isSajdah && (
              <View style={styles.sajdahChip}>
                <Text style={styles.sajdahChipText}>Sajdah ۩</Text>
              </View>
            )}

            {isThisAyahActive && (
              <View style={styles.nowRecitingChip}>
                <Ionicons
                  name={isThisAyahPlaying ? 'volume-high' : 'pause'}
                  size={12}
                  color="#1b6b3c"
                />
                <Text style={styles.nowRecitingText}>
                  {isThisAyahPlaying ? 'Reciting' : 'Paused'}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.ayahActionIcons}>
            {/* Play Ayah Audio */}
            {(item.number || item.numberInSurah) ? (
              <TouchableOpacity
                onPress={() => handlePlayAyahAudio(item)}
                style={[styles.ayahIconBtn, isThisAyahActive && styles.ayahPlayBtnActive]}
                activeOpacity={0.6}
              >
                <Ionicons
                  name={
                    isThisAyahPlaying
                      ? 'pause-circle'
                      : isThisAyahActive
                        ? 'play-circle'
                        : 'volume-high-outline'
                  }
                  size={22}
                  color={isThisAyahActive ? '#1b6b3c' : '#555'}
                />
              </TouchableOpacity>
            ) : null}

            {/* Hifz Mistake Mark Ayah Toggle */}
            <TouchableOpacity
              onPress={() => handleToggleAyahMistake({ ayahNumber: item.numberInSurah })}
              style={styles.ayahIconBtn}
              activeOpacity={0.6}
            >
              <Ionicons
                name={isAyahMarked ? 'bookmark' : 'bookmark-outline'}
                size={18}
                color={isAyahMarked ? '#dc2626' : '#555'}
              />
            </TouchableOpacity>

            {/* Tafseer Ibn Kathir */}
            <TouchableOpacity
              onPress={() =>
                setTafseerTarget({
                  surahNumber,
                  surahName,
                  ayah: item,
                })
              }
              style={styles.tafseerPillBtn}
              activeOpacity={0.7}
            >
              <Ionicons name="book-outline" size={13} color="#1b6b3c" />
              <Text style={styles.tafseerPillBtnText}>Tafseer</Text>
            </TouchableOpacity>

            {/* Copy */}
            <TouchableOpacity
              onPress={() => handleCopyAyah(item)}
              style={styles.ayahIconBtn}
              activeOpacity={0.6}
            >
              <Ionicons name="copy-outline" size={18} color="#555" />
            </TouchableOpacity>

            {/* Share */}
            <TouchableOpacity
              onPress={() => handleShareAyah(item)}
              style={styles.ayahIconBtn}
              activeOpacity={0.6}
            >
              <Ionicons name="share-social-outline" size={18} color="#555" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Arabic Ayah Text with synchronized word-by-word highlight & Hifz red+underline marking */}
        {(() => {
          const cleanText = cleanAyahText(item.text, surahNumber, item.numberInSurah);
          const words = cleanText.trim().split(/\s+/);
          const activeWordIdx = (isThisAyahActive && isThisAyahPlaying && audioStatus.duration > 0)
            ? getActiveWordIndex(words, audioStatus.currentTime || 0, audioStatus.duration || 1)
            : -1;

          return (
            <Text
              style={[
                styles.arabicText,
                {
                  fontSize: arabicFontSize,
                  lineHeight: Math.round(arabicFontSize * 2.35),
                  paddingVertical: 4,
                  fontFamily: selectedFont,
                },
                isThisAyahActive && styles.arabicTextActive,
              ]}
            >
              {words.map((word, wIdx) => {
                const isWordActive = wIdx === activeWordIdx;
                const isWordMarked = Boolean(
                  mistakesState?.words?.[
                    makeWordMistakeKey(surahNumber, item.numberInSurah, wIdx)
                  ]
                );
                const isMistake = isWordMarked || isAyahMarked;
                return (
                  <Text
                    key={`w-${item.numberInSurah}-${wIdx}`}
                    onPress={
                      hifzMode
                        ? () =>
                            handleToggleWordMistake({
                              ayahNumber: item.numberInSurah,
                              wordIndex: wIdx,
                              wordText: word,
                            })
                        : undefined
                    }
                    style={[
                      styles.wordText,
                      isSajdah && !isWordActive && !isMistake && styles.wordTextSajdah,
                      isWordActive && styles.wordTextActive,
                      isMistake && styles.wordTextMistake,
                    ]}
                  >
                    {word}{' '}
                  </Text>
                );
              })}
              <Text
                onPress={
                  hifzMode
                    ? () => handleToggleAyahMistake({ ayahNumber: item.numberInSurah })
                    : undefined
                }
                style={[
                  styles.ayahEndSymbol,
                  { fontFamily: selectedFont, fontSize: arabicFontSize * 0.85 },
                  isSajdah && !isAyahMarked && styles.ayahEndSajdah,
                  isAyahMarked && styles.wordTextMistake,
                ]}
              >
                ۝{toArabicDigits(item.numberInSurah)}
                {isSajdah ? ' ۩' : ''}
              </Text>
            </Text>
          );
        })()}

        {/* Multiple Translations (English, Urdu, Hindi, Transliteration, etc.) */}
        {renderAyahTranslations(item, isThisAyahActive)}

        {/* In-Card Audio Seeker Slider for Active Ayah */}
        {isThisAyahActive && (
          <View style={styles.ayahAudioPlayerBox}>
            <View style={styles.ayahSliderRow}>
              <TouchableOpacity
                onPress={() => handlePlayAyahAudio(item)}
                style={styles.ayahMiniPlayBtn}
                activeOpacity={0.7}
              >
                {audioStatus.isBuffering ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons
                    name={isThisAyahPlaying ? 'pause' : 'play'}
                    size={16}
                    color="#ffffff"
                  />
                )}
              </TouchableOpacity>

              <View style={styles.ayahSliderContainer}>
                <CustomSlider
                  value={audioStatus.currentTime || 0}
                  minimumValue={0}
                  maximumValue={audioStatus.duration > 0 ? audioStatus.duration : 100}
                  onSlidingComplete={(val) => {
                    quranAudioService.seek(val);
                  }}
                  minimumTrackTintColor="#1b6b3c"
                  maximumTrackTintColor="#cce2d3"
                  thumbTintColor="#1b6b3c"
                  thumbSize={15}
                  trackHeight={5}
                  style={{ height: 22 }}
                />
              </View>

                <Text style={styles.ayahTimeText} numberOfLines={1}>
                  {formatSeconds(audioStatus.currentTime)} / {formatSeconds(audioStatus.duration)}
                </Text>
            </View>

            {/* Quick Skip Controls & Auto-Advance Status */}
            <View style={styles.ayahAudioFooterRow}>
              <TouchableOpacity
                onPress={handlePreviousAyah}
                style={styles.ayahNavBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="play-skip-back" size={12} color="#1b6b3c" />
                <Text style={styles.ayahNavBtnText}>Prev</Text>
              </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setAutoAdvance((prev) => !prev)}
                  style={[styles.ayahAutoAdvanceIndicator, autoAdvance && styles.ayahAutoAdvanceIndicatorActive]}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name="repeat"
                    size={12}
                    color={autoAdvance ? '#1b6b3c' : '#777'}
                  />
                  <Text
                    style={[
                      styles.ayahAutoAdvanceText,
                      autoAdvance && styles.ayahAutoAdvanceTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {autoAdvance ? 'Auto-Next' : 'Manual'}
                  </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleNextAyah}
              style={styles.ayahNavBtn}
              activeOpacity={0.7}
            >
              <Text style={styles.ayahNavBtnText}>Next</Text>
              <Ionicons name="play-skip-forward" size={12} color="#1b6b3c" />
            </TouchableOpacity>
          </View>
          </View>
    )
  }
      </View >
    );
};

  const renderSurahHeader = () => {
    const surahCalligraphy = getSurahCalligraphyProps(surahNumber, surahFontStyle);
    const surahMistakesCount = getSurahMistakeCount(mistakesState, surahNumber);

    return (
      <View style={styles.surahHeader}>
        <View style={styles.surahNumberBadge}>
          <Text style={styles.surahNumberBadgeText}>Surah {surahNumber}</Text>
        </View>
        <Text
          style={[styles.surahHeaderArabic, { fontFamily: surahCalligraphy.fontFamily }]}
          allowFontScaling={false}
        >
          {surahCalligraphy.text}
        </Text>
        <Text style={styles.surahHeaderTitle}>{surahName}</Text>
        <Text style={styles.surahHeaderEnglish}>
          Surah {surahNumber} • {surahData?.englishNameTranslation || ''} • {surahData?.revelationType || ''} • {surahData?.numberOfAyahs || ''} Ayahs
        </Text>

        {/* Reading Layout Switcher: Full Page | Ayahs | 15-Line | 13-Line */}
        <View style={styles.modeTabsBar}>
          {[
            { key: 'fullSurah', label: 'Full Page', icon: 'book-outline' },
            { key: 'ayahs', label: 'Ayahs', icon: 'list-outline' },
            { key: '15line', label: '15-Line', icon: 'grid-outline' },
            { key: '13line', label: '13-Line', icon: 'reader-outline' },
          ].map((tab) => {
            const isSelected = viewMode === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.modeTabPill, isSelected && styles.modeTabPillActive]}
                onPress={() => {
                  setViewMode(tab.key);
                  if (tab.key !== 'fullSurah') setIsImmersiveFullPage(false);
                  if (tab.key === '15line' || tab.key === '13line') {
                    ensureMushafLoaded(tab.key);
                  }
                }}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={tab.icon}
                  size={13}
                  color={isSelected ? '#ffffff' : '#1b6b3c'}
                />
                <Text
                  style={[styles.modeTabPillText, isSelected && styles.modeTabPillTextActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Quick Control Strip: Hifz Listening + Mistake Count + Unified Settings */}
        <View style={styles.quickActionStrip}>
          <TouchableOpacity
            style={[styles.hifzModeBtn, hifzMode && styles.hifzModeBtnActive]}
            onPress={() => setHifzMode((v) => !v)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={hifzMode ? 'create' : 'create-outline'}
              size={15}
              color={hifzMode ? '#ffffff' : '#dc2626'}
            />
            <Text style={[styles.hifzModeBtnText, hifzMode && { color: '#ffffff' }]}>
              {hifzMode ? 'Hifz ON' : 'Hifz Mode'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.mistakeCountBtn}
            onPress={() => setShowMistakesModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="alert-circle-outline" size={15} color="#dc2626" />
            <Text style={styles.mistakeCountBtnText}>
              Count ({surahMistakesCount}/{getTotalMistakeCount(mistakesState)})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingsTriggerBtn}
            onPress={() => setShowSettingsModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={15} color="#1b6b3c" />
            <Text style={styles.settingsTriggerText}>Settings</Text>
          </TouchableOpacity>
        </View>

        {hifzMode && (
          <View style={styles.hifzStrip}>
            <Text style={styles.hifzStripText}>
              Mistakes: {surahMistakesCount} in Surah • {getTotalMistakeCount(mistakesState)} Total
            </Text>
            <TouchableOpacity
              onPress={async () => setMistakesState(await adjustManualMistakeCount(mistakesState, 1))}
              style={styles.hifzClearBtn}
            >
              <Text style={styles.hifzClearText}>+1 Tally</Text>
            </TouchableOpacity>
            {surahMistakesCount > 0 && (
              <TouchableOpacity onPress={handleClearSurahMistakes} style={styles.hifzClearBtn}>
                <Text style={styles.hifzClearText}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Bismillah Header (except Surah Al-Fatihah 1 and Surah At-Tawbah 9) */}
        {Number(surahNumber) !== 1 && Number(surahNumber) !== 9 && viewMode !== '15line' && viewMode !== '13line' && (
          <TouchableOpacity
            style={styles.bismillahBox}
            onPress={playBismillah}
            activeOpacity={0.8}
          >
            <Text style={[styles.bismillahText, { fontFamily: selectedFont }]}>
              بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

return (
  <View style={styles.container}>
    {/* Top Audio Player Banner with Progress Seek Slider */}
    {!isImmersiveFullPage && (
      <View style={styles.topPlayerBar}>
      <View style={styles.playerTopRow}>
        <View style={styles.playerMeta}>
          <Text style={styles.playerTitle} numberOfLines={1}>
            {playingAyahNumber !== null
              ? `Surah ${surahNumber} • Ayah ${playingAyahNumber} of ${surahData?.numberOfAyahs || surahData?.ayahs?.length || ''}`
              : `Surah ${surahNumber}: ${surahName} • ${activeReciter.shortName}`}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 6 }}>
              <Text style={styles.playerSubtitle} numberOfLines={1}>
                {playingAyahNumber !== null
                  ? audioStatus.isPlaying
                    ? `Reciting ${activeReciter.shortName} • Ayah ${playingAyahNumber} (${playbackRate}x)`
                    : `Ayah ${playingAyahNumber} paused • ${activeReciter.shortName}`
                  : isFullSurahPlaying
                    ? `Playing ${activeReciter.shortName} (${playbackRate}x)`
                    : `${activeReciter.name} • ${playbackRate}x`}
              </Text>
          </View>
        </View>

        <View style={styles.audioControlsRow}>
          {/* Settings Button */}
          <TouchableOpacity
            onPress={() => setShowSettingsModal(true)}
            style={styles.topSettingsBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="settings-outline" size={16} color="#ffffff" />
          </TouchableOpacity>

          {/* Auto Advance Toggle Button */}
          <TouchableOpacity
            onPress={() => setAutoAdvance((prev) => !prev)}
            style={[styles.autoAdvanceBtn, autoAdvance && styles.autoAdvanceBtnActive]}
            activeOpacity={0.7}
          >
            <Ionicons
              name="repeat"
              size={14}
              color={autoAdvance ? '#ffd700' : '#8fa89b'}
            />
            <Text style={[styles.autoAdvanceText, autoAdvance && styles.autoAdvanceTextActive]}>
              {autoAdvance ? 'Auto' : 'Manual'}
            </Text>
          </TouchableOpacity>

          {/* Previous Button (Prev Ayah in Ayah mode, -10s in Full Surah mode) */}
          <TouchableOpacity
            onPress={playingAyahNumber !== null ? handlePreviousAyah : () => handleSeekRelative(-10)}
            style={styles.seekStepBtn}
            activeOpacity={0.7}
          >
            <Ionicons
              name={playingAyahNumber !== null ? 'play-skip-back' : 'play-back'}
              size={15}
              color="#ffffff"
            />
          </TouchableOpacity>

          {/* Main Play/Pause Button */}
          <TouchableOpacity
            onPress={handleTogglePlayPause}
            style={[
              styles.mainPlayBtn,
              (isFullSurahPlaying || (playingAyahNumber !== null && audioStatus.isPlaying)) &&
              styles.mainPlayBtnActive,
            ]}
            activeOpacity={0.8}
          >
            {audioStatus.isBuffering ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons
                name={audioStatus.isPlaying ? 'pause' : 'play'}
                size={20}
                color="#ffffff"
              />
            )}
          </TouchableOpacity>

          {/* Next Button (Next Ayah in Ayah mode, +10s in Full Surah mode) */}
          <TouchableOpacity
            onPress={playingAyahNumber !== null ? handleNextAyah : () => handleSeekRelative(10)}
            style={styles.seekStepBtn}
            activeOpacity={0.7}
          >
            <Ionicons
              name={playingAyahNumber !== null ? 'play-skip-forward' : 'play-forward'}
              size={15}
              color="#ffffff"
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Full Surah Audio Seek Slider (displayed when Full Surah mode or recitation is active) */}
      {(viewMode === 'fullSurah' || audioStatus.url === fullSurahAudioUrl) && (
        <View style={styles.seekSliderWrapper}>
          <CustomSlider
            value={audioStatus.currentTime || 0}
            minimumValue={0}
            maximumValue={audioStatus.duration > 0 ? audioStatus.duration : 100}
            onSlidingComplete={(val) => {
              quranAudioService.seek(val);
            }}
            minimumTrackTintColor="#d4af37"
            maximumTrackTintColor="rgba(255, 255, 255, 0.25)"
            thumbTintColor="#ffd700"
            thumbSize={14}
            trackHeight={4}
            style={{ height: 20 }}
          />
          <View style={styles.timeLabelsRow}>
            <Text style={styles.timeLabelText}>
              {formatSeconds(audioStatus.currentTime)}
            </Text>
            <Text style={styles.timeLabelText}>
              {formatSeconds(audioStatus.duration)}
            </Text>
          </View>
        </View>
      )}
    </View>
    )}

    {/* Surah Content */}
    {loading ? (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1b6b3c" />
        <Text style={{ marginTop: 12, color: '#555' }}>Loading Surah {surahName}...</Text>
      </View>
    ) : loadError && !(surahData?.ayahs?.length) ? (
      <View style={styles.loadingContainer}>
        <Ionicons name="cloud-offline-outline" size={42} color="#9ca3af" />
        <Text style={{ marginTop: 12, color: '#374151', fontWeight: '700', fontSize: 15 }}>
          Could not load Surah {surahName}
        </Text>
        <Text style={{ marginTop: 4, color: '#6b7280', fontSize: 12.5, textAlign: 'center', paddingHorizontal: 28 }}>
          Please check your internet connection and tap Retry.
        </Text>
        <TouchableOpacity
          onPress={() => loadSurah(selectedTranslations)}
          style={styles.retryBtn}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={16} color="#ffffff" />
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    ) : (
      <PinchZoomView
        fontSize={sliderFontSize}
        onPinchStateChange={setIsPinching}
        onZoomChange={(val) => {
          setSliderFontSize(val);
          setArabicFontSize(val);
        }}
        onZoomEnd={updateFontSize}
      >
        {viewMode === '15line' || viewMode === '13line' ? (
          <ScrollView
            scrollEnabled={!isPinching}
            contentContainerStyle={styles.fullSurahScrollContent}
            showsVerticalScrollIndicator={false}
          >
        {renderSurahHeader()}
        {loadingMushaf ? (
          <View style={styles.mushafLoadingBox}>
            <ActivityIndicator size="large" color="#1b6b3c" />
            <Text style={{ marginTop: 10, color: '#555' }}>
              Loading {viewMode === '15line' ? '15-Line' : '13-Line'} Mushaf pages...
            </Text>
          </View>
        ) : (
          (viewMode === '15line' ? mushaf15Pages : mushaf13Pages).map((pageObj) => (
            <MushafPageView
              key={`${viewMode}-${pageObj.pageNumber}`}
              mode={viewMode === '15line' ? '15' : '13'}
              pageData={pageObj}
              selectedFont={selectedFont}
              scriptType={scriptType}
              showRomanEnglish={showRomanEnglish}
              arabicFontSize={arabicFontSize}
              surahFontStyle={surahFontStyle}
              hifzMode={hifzMode}
              mistakesState={mistakesState}
              onToggleWordMistake={handleToggleWordMistake}
              onToggleAyahMistake={handleToggleAyahMistake}
              onPressAyah={(sNum, aNum) => {
                const target = surahDataRef.current?.ayahs?.find((a) => a.numberInSurah === aNum);
                if (target) handlePlayAyahAudio(target);
              }}
              activeAyahKey={
                playingAyahNumber ? makeAyahMistakeKey(surahNumber, playingAyahNumber) : null
              }
            />
          ))
        )}
      </ScrollView>
    ) : viewMode === 'fullSurah' ? (
      <View style={{ flex: 1 }}>
        <ScrollView
          scrollEnabled={!isPinching}
          contentContainerStyle={[
            styles.fullSurahScrollContent,
            isImmersiveFullPage && styles.fullSurahScrollImmersive,
          ]}
          showsVerticalScrollIndicator={false}
        >
          {!isImmersiveFullPage && renderSurahHeader()}

          {/* Full Page Continuous Mushaf Text Card */}
          <View
            style={[
              styles.mushafCard,
              isImmersiveFullPage && styles.mushafCardImmersive,
            ]}
          >
            {isImmersiveFullPage && (
              <View style={styles.immersiveSurahTopBanner}>
                <Text
                  style={[
                    styles.immersiveCalligraphy,
                    { fontFamily: getSurahCalligraphyProps(surahNumber, surahFontStyle).fontFamily },
                  ]}
                  allowFontScaling={false}
                >
                  {getSurahCalligraphyProps(surahNumber, surahFontStyle).text}
                </Text>
                {Number(surahNumber) !== 1 && Number(surahNumber) !== 9 && (
                  <Text style={[styles.bismillahText, { fontFamily: selectedFont, lineHeight: 40 }]}>
                    بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                  </Text>
                )}
              </View>
            )}

            <View style={styles.mushafHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Ionicons name="book-outline" size={16} color="#1b6b3c" />
                <Text style={styles.mushafCardTitle} numberOfLines={1}>
                  Surah {surahNumber} • {surahName}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setIsImmersiveFullPage((v) => !v)}
                  style={styles.fullPageExpandBtn}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={isImmersiveFullPage ? 'contract-outline' : 'expand-outline'}
                    size={14}
                    color="#1b6b3c"
                  />
                  <Text style={styles.fullPageExpandBtnText}>
                    {isImmersiveFullPage ? 'Controls' : 'Full View'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleToggleFullSurahAudio}
                  style={[styles.mushafAudioBtn, isFullSurahPlaying && styles.mushafAudioBtnActive]}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={isFullSurahPlaying ? 'pause' : 'play'}
                    size={14}
                    color={isFullSurahPlaying ? '#0a3d1f' : '#ffffff'}
                  />
                  <Text
                    style={[
                      styles.mushafAudioBtnText,
                      isFullSurahPlaying && styles.mushafAudioBtnTextActive,
                    ]}
                  >
                    {isFullSurahPlaying ? 'Playing' : 'Play Surah'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

          {/* Continuous Arabic Text of all Ayahs with word-by-word visual change when audio plays */}
          <Text
            style={[
              styles.continuousArabicText,
              {
                fontSize: arabicFontSize + 2,
                lineHeight: Math.round((arabicFontSize + 2) * 2.35),
                paddingVertical: 4,
                fontFamily: selectedFont,
              },
            ]}
          >
            {(surahData?.ayahs || []).map((ayah) => {
              const cleanText = cleanAyahText(ayah.text, surahNumber, ayah.numberInSurah);
              const isAyahActive = playingAyahNumber === ayah.numberInSurah;
              const isAyahPlaying = isAyahActive && audioStatus.isPlaying;
              const isAyahMarked = Boolean(
                mistakesState?.ayahs?.[makeAyahMistakeKey(surahNumber, ayah.numberInSurah)]
              );
              const isSajdah = isSajdahAyah(surahNumber, ayah.numberInSurah);
              const ayahWordPrefix = `${surahNumber}:${ayah.numberInSurah}:`;
              const hasWordMistakeInAyah = Object.keys(mistakesState?.words || {}).some((k) =>
                k.startsWith(ayahWordPrefix)
              );
              const needsPerWordSpans = hifzMode || isAyahPlaying || hasWordMistakeInAyah;

              const words = needsPerWordSpans ? cleanText.trim().split(/\s+/) : null;
              const activeWordIdx = (isAyahPlaying && audioStatus.duration > 0 && words)
                ? getActiveWordIndex(words, audioStatus.currentTime || 0, audioStatus.duration || 1)
                : -1;

              return (
                <React.Fragment key={`full-ayah-${ayah.numberInSurah}`}>
                  <Text
                    onPress={!needsPerWordSpans ? () => handlePlayAyahAudio(ayah) : undefined}
                    style={[
                      styles.continuousAyahSpan,
                      isSajdah && !isAyahActive && styles.continuousAyahSajdah,
                      isAyahActive && styles.continuousAyahActive,
                      !needsPerWordSpans && isSajdah && !isAyahMarked && styles.wordTextSajdah,
                      !needsPerWordSpans && isAyahMarked && styles.wordTextMistake,
                    ]}
                  >
                    {needsPerWordSpans
                      ? words.map((word, wIdx) => {
                          const isWordActive = wIdx === activeWordIdx;
                          const isWordMarked = Boolean(
                            mistakesState?.words?.[
                              makeWordMistakeKey(surahNumber, ayah.numberInSurah, wIdx)
                            ]
                          );
                          const isMistake = isWordMarked || isAyahMarked;
                          return (
                            <Text
                              key={`fw-${ayah.numberInSurah}-${wIdx}`}
                              onPress={() =>
                                hifzMode
                                  ? handleToggleWordMistake({
                                      ayahNumber: ayah.numberInSurah,
                                      wordIndex: wIdx,
                                      wordText: word,
                                    })
                                  : handlePlayAyahAudio(ayah)
                              }
                              style={[
                                styles.wordText,
                                isSajdah && !isWordActive && !isMistake && styles.wordTextSajdah,
                                isWordActive && styles.wordTextActive,
                                isMistake && styles.wordTextMistake,
                              ]}
                            >
                              {wIdx < words.length - 1 ? `${word} ` : word}
                            </Text>
                          );
                        })
                      : cleanText}
                  </Text>
                  <Text
                    style={[
                      styles.ayahEndSymbol,
                      { fontFamily: selectedFont, fontSize: (arabicFontSize + 2) * 0.85 },
                      isSajdah && !isAyahMarked && styles.ayahEndSajdah,
                      isAyahActive && { color: '#0a3d1f' },
                      isAyahMarked && styles.wordTextMistake,
                    ]}
                    onPress={() =>
                      hifzMode
                        ? handleToggleAyahMistake({ ayahNumber: ayah.numberInSurah })
                        : handlePlayAyahAudio(ayah)
                    }
                  >
                    {'\u00A0'}۝{toArabicDigits(ayah.numberInSurah)}
                    {isSajdah ? '\u00A0۩' : ''}{' '}
                  </Text>
                </React.Fragment>
              );
            })}
          </Text>
        </View>

        {/* Complete Translation Section */}
        <View style={styles.fullTranslationCard}>
          <View style={styles.translationHeaderRow}>
            <Ionicons name="reader-outline" size={16} color="#1b6b3c" />
            <Text style={styles.translationCardTitle}>
              Surah {surahNumber} • Translations ({selectedTranslations.length} active)
            </Text>
          </View>

          {(showAllFullTranslations
            ? surahData?.ayahs || []
            : (surahData?.ayahs || []).slice(0, 30)
          ).map((ayah) => {
            const isSajdah = isSajdahAyah(surahNumber, ayah.numberInSurah);
            return (
              <View
                key={`trans-${ayah.numberInSurah}`}
                style={[
                  styles.translationRowItem,
                  isSajdah && styles.translationRowSajdah,
                ]}
              >
                <View style={{ alignItems: 'center', gap: 4 }}>
                  <View
                    style={[
                      styles.translationAyahBadge,
                      isSajdah && styles.ayahBadgeSajdah,
                    ]}
                  >
                    <Text
                      style={[
                        styles.translationAyahBadgeText,
                        isSajdah && styles.ayahBadgeTextSajdah,
                      ]}
                      numberOfLines={1}
                    >
                      {surahNumber}:{ayah.numberInSurah}
                      {isSajdah ? ' ۩' : ''}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      setTafseerTarget({
                        surahNumber,
                        surahName,
                        ayah,
                      })
                    }
                    style={styles.fullTransTafseerBtn}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.fullTransTafseerBtnText}>Tafseer</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  {renderAyahTranslations(ayah, false)}
                </View>
              </View>
            );
          })}

          {(surahData?.ayahs?.length || 0) > 30 && !showAllFullTranslations && (
            <TouchableOpacity
              onPress={() => setShowAllFullTranslations(true)}
              style={styles.showMoreTransBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.showMoreTransBtnText}>
                Show All {surahData.ayahs.length} Translations
              </Text>
            </TouchableOpacity>
          )}
        </View>
        </ScrollView>

        {isImmersiveFullPage && (
          <View style={styles.immersiveDock}>
            <TouchableOpacity
              onPress={() => setIsImmersiveFullPage(false)}
              style={styles.immersiveDockBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="contract-outline" size={15} color="#0a3d1f" />
              <Text style={styles.immersiveDockBtnText}>Show Controls</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setHifzMode((v) => !v)}
              style={[styles.immersiveDockBtn, hifzMode && styles.immersiveDockBtnDanger]}
              activeOpacity={0.8}
            >
              <Ionicons name="create-outline" size={15} color={hifzMode ? '#fff' : '#dc2626'} />
              <Text style={[styles.immersiveDockBtnText, hifzMode && { color: '#fff' }]}>
                {hifzMode ? 'Hifz ON' : 'Hifz'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowSettingsModal(true)}
              style={styles.immersiveDockBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="settings-outline" size={15} color="#1b6b3c" />
              <Text style={styles.immersiveDockBtnText}>Settings</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    ) : (
      <FlatList
        ref={flatListRef}
        scrollEnabled={!isPinching}
        data={surahData?.ayahs || []}
        keyExtractor={(item) => String(item.numberInSurah)}
        renderItem={renderAyahItem}
        extraData={`${playingAyahNumber}-${Math.floor((audioStatus.currentTime || 0) * 12)}-${audioStatus.isPlaying}-${selectedFont}-${arabicFontSize}-${selectedTranslations.join(',')}-${loadingTranslations}-${hifzMode}-${Object.keys(mistakesState.words).length}-${Object.keys(mistakesState.ayahs).length}`}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        onScrollToIndexFailed={(info) => {
          setTimeout(() => {
            try {
              flatListRef.current?.scrollToIndex({
                index: info.index,
                animated: true,
                viewPosition: 0.15,
              });
            } catch (_) { }
          }, 250);
        }}
        ListHeaderComponent={renderSurahHeader()}
      />
    )}
      </PinchZoomView>
    )}

    {/* Unified Quran Settings Modal */}
    <QuranSettingsModal
      visible={showSettingsModal}
      onClose={() => setShowSettingsModal(false)}
      arabicFontSize={sliderFontSize}
      onFontSliderChange={handleFontSliderChange}
      onUpdateFontSize={updateFontSize}
      selectedFont={selectedFont}
      onUpdateFont={updateFont}
      scriptType={scriptType}
      onUpdateScriptType={updateScriptType}
      showRomanEnglish={showRomanEnglish || selectedTranslations.includes('en.transliteration')}
      onUpdateRomanEnglish={updateShowRomanEnglish}
      surahFontStyle={surahFontStyle}
      onUpdateSurahFontStyle={updateSurahFontStyle}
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
      selectedTranslations={selectedTranslations}
      onToggleTranslation={toggleTranslation}
      loadingTranslations={loadingTranslations}
      tafseerEdition={tafseerEdition}
      onUpdateTafseerEdition={async (ed) => {
        setTafseerEdition(ed);
        try {
          await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
        } catch (_) {}
      }}
    />

    {/* Tafseer Ibn Kathir Modal */}
    <TafseerModal
      visible={Boolean(tafseerTarget)}
      onClose={() => setTafseerTarget(null)}
      surahNumber={tafseerTarget?.surahNumber || surahNumber}
      surahName={tafseerTarget?.surahName || surahName}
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
      filterSurahNumber={surahNumber}
      onAdjustItemCount={async (type, key, delta) => {
        const next = await adjustMistakeCount(mistakesState, type, key, delta);
        setMistakesState(next);
      }}
      onAdjustManualCount={async (delta) => {
        const next = await adjustManualMistakeCount(mistakesState, delta);
        setMistakesState(next);
      }}
      onClearSurah={() => handleClearSurahMistakes()}
      onClearAll={async () => {
        const cleared = await clearAllHifzMistakes();
        setMistakesState(cleared);
        Toast.show({ type: 'success', text1: 'All Hifz mistakes cleared' });
      }}
    />
  </View>
);
}

export default function SurahDetailScreen(props) {
  return (
    <ErrorBoundary title="Surah Detail Error">
      <SurahDetailScreenComponent {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f7f4' },

  // Top Audio Player Bar
  topPlayerBar: {
    backgroundColor: '#0a3d1f',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1b6b3c',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 4,
  },
  playerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playerMeta: { flex: 1, marginRight: 10 },
  playerTitle: { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  playerSubtitle: { fontSize: 11, color: '#c8e6c9', marginTop: 2 },
  audioControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  seekStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainPlayBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1b6b3c',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#d4af37',
  },
  mainPlayBtnActive: { backgroundColor: '#d4af37', borderColor: '#ffffff' },

  autoAdvanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  autoAdvanceBtnActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.22)',
    borderColor: '#ffd700',
  },
  autoAdvanceText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#a3c9b1',
  },
  autoAdvanceTextActive: {
    color: '#ffd700',
  },

  // Audio Seek Slider
  seekSliderWrapper: {
    marginTop: 6,
  },
  timeLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timeLabelText: {
    fontSize: 10,
    color: '#a3c9b1',
    fontWeight: '600',
  },

  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 10, paddingBottom: 50 },

  surahHeader: {
    alignItems: 'center',
    paddingVertical: 18,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e0ebd7',
  },
  surahNumberBadge: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c8e6c9',
    marginBottom: 8,
  },
  surahNumberBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1b6b3c',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  surahHeaderArabic: {
    fontSize: 44,
    color: '#0a3d1f',
    marginBottom: 4,
    lineHeight: 74,
    paddingVertical: 4,
    textAlign: 'center',
    includeFontPadding: false,
  },
  surahHeaderTitle: { fontSize: 18, fontWeight: '700', color: '#1b6b3c', marginBottom: 2 },
  surahHeaderEnglish: { fontSize: 13, color: '#666' },

  audioModesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    width: '100%',
  },
  audioModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1b6b3c',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  audioModeBtnActive: {
    backgroundColor: '#ffd700',
  },
  audioModeBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  audioModeBtnTextActive: {
    color: '#0a3d1f',
  },
  audioModeBtnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#1b6b3c',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  audioModeBtnOutlineActive: {
    backgroundColor: '#0a3d1f',
    borderColor: '#ffd700',
  },
  audioModeBtnOutlineText: {
    color: '#1b6b3c',
    fontSize: 12,
    fontWeight: '700',
  },
  audioModeBtnOutlineTextActive: {
    color: '#ffd700',
  },

  bismillahBox: {
    width: '100%',
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: '#e8f5e9',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#c8e6c9',
  },
  bismillahText: {
    fontSize: 22,
    color: '#0a3d1f',
    fontWeight: 'bold',
    textAlign: 'center',
    lineHeight: 50,
    paddingVertical: 4,
  },

  // Font Size Slider Card
  fontSizeCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2ece4',
  },
  fontSizeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  fontSizeTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0a3d1f',
    marginLeft: 6,
  },
  fontSizeBadge: {
    backgroundColor: '#eaf4ee',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  fontSizeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1b6b3c',
  },
  fontSizeSliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fontStepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f0f5f2',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  fontStepperText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1b6b3c',
  },

  ayahCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: '#e5ece7',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  ayahCardActive: {
    borderColor: '#1b6b3c',
    borderWidth: 2,
    borderLeftWidth: 6,
    backgroundColor: '#eef8f1',
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 4,
  },
  ayahHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f4f1',
  },
  ayahBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#c8e6c9',
  },
  ayahBadgeActive: {
    backgroundColor: '#1b6b3c',
    borderColor: '#0a3d1f',
  },
  ayahBadgeText: { fontSize: 12, fontWeight: '800', color: '#1b6b3c' },
  ayahBadgeTextActive: {
    color: '#ffffff',
    fontWeight: '900',
  },
  nowRecitingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#d8eedd',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#b2dcba',
  },
  nowRecitingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  ayahActionIcons: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ayahIconBtn: { padding: 4 },
  ayahPlayBtnActive: {
    backgroundColor: '#d8eedd',
    borderRadius: 16,
  },

  arabicText: {
    width: '100%',
    textAlign: 'right',
    writingDirection: 'rtl',
    color: '#0a3d1f',
    lineHeight: 52,
    marginBottom: 12,
    fontFamily: DEFAULT_QURAN_FONT,
  },
  arabicTextActive: {
    color: '#08381b',
  },
  wordText: {
    color: '#0a3d1f',
  },
  wordTextActive: {
    color: '#1d72b8', // Vibrant royal blue as in reference image
    fontWeight: 'bold',
  },
  wordTextMistake: {
    color: '#dc2626',
    textDecorationLine: 'underline',
    textDecorationColor: '#dc2626',
    backgroundColor: '#fee2e2',
  },
  topSettingsBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modeTabsBar: {
    flexDirection: 'row',
    width: '100%',
    gap: 6,
    marginTop: 14,
  },
  modeTabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#c9e2d2',
  },
  modeTabPillActive: {
    backgroundColor: '#1b6b3c',
    borderColor: '#1b6b3c',
  },
  modeTabPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  modeTabPillTextActive: {
    color: '#ffffff',
  },
  quickActionStrip: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
    marginTop: 10,
  },
  hifzModeBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  hifzModeBtnActive: {
    backgroundColor: '#dc2626',
    borderColor: '#dc2626',
  },
  hifzModeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  settingsTriggerBtn: {
    flex: 0.9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#c9e2d2',
  },
  mistakeCountBtn: {
    flex: 1.05,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#fff5f5',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  mistakeCountBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#991b1b',
  },
  settingsTriggerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  hifzStrip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
    gap: 8,
  },
  hifzStripText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#991b1b',
  },
  hifzClearBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fca5a5',
  },
  hifzClearText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991b1b',
  },
  mushafLoadingBox: {
    paddingVertical: 50,
    alignItems: 'center',
  },
  ayahCardMistake: {
    borderColor: '#fca5a5',
    backgroundColor: '#fffafa',
  },
  ayahBadgeMistake: {
    backgroundColor: '#dc2626',
    borderColor: '#dc2626',
  },
  tafseerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eaf4ee',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#c9e2d2',
  },
  tafseerPillBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  translationText: {
    fontSize: 14,
    color: '#444444',
    lineHeight: 22,
  },
  translationTextActive: {
    color: '#1a3324',
    fontWeight: '500',
  },
  translationTextRTL: {
    textAlign: 'right',
    writingDirection: 'rtl',
    fontSize: 16,
    lineHeight: 28,
    color: '#1f2937',
  },
  translationTextTranslit: {
    fontStyle: 'italic',
    color: '#1b6b3c',
    fontSize: 13.5,
  },
  multiTranslationList: {
    gap: 8,
  },
  singleTranslationBlock: {
    paddingVertical: 2,
  },
  singleTranslationBlockMulti: {
    backgroundColor: '#f8fbf9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderLeftWidth: 2.5,
    borderLeftColor: '#8fc5a3',
  },
  translationLangBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1b6b3c',
    marginBottom: 3,
    letterSpacing: 0.3,
  },
  translationsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  translationsChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 6,
  },
  translationChip: {
    width: '48.8%',
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 10,
    backgroundColor: '#f4f7f4',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  translationChipActive: {
    backgroundColor: '#e8f5e9',
    borderColor: '#1b6b3c',
  },
  translationChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#555',
  },
  translationChipTextActive: {
    color: '#1b6b3c',
    fontWeight: '700',
  },

  // Font family selector styling
  fontFamilySection: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#edf3ee',
  },
  fontFamilyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  fontFamilyTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  fontFamilyChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  fontFamilyChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: '#f4f7f4',
    borderWidth: 1,
    borderColor: '#dce5df',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontFamilyChipActive: {
    backgroundColor: '#e8f5e9',
    borderColor: '#1b6b3c',
    borderWidth: 1.5,
  },
  fontFamilyChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#666',
    textAlign: 'center',
  },
  fontFamilyChipTextActive: {
    color: '#1b6b3c',
    fontWeight: '800',
  },

  // In-Ayah Audio Player & Seeker Box
  ayahAudioPlayerBox: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1.5,
    borderTopColor: '#cde4d3',
    backgroundColor: 'rgba(27, 107, 60, 0.05)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  ayahSliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ayahMiniPlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1b6b3c',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  ayahSliderContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  ayahTimeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1b6b3c',
    minWidth: 74,
    flexShrink: 0,
    textAlign: 'right',
    includeFontPadding: false,
  },
  ayahAudioFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(27, 107, 60, 0.08)',
    gap: 4,
  },
  ayahNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cde4d3',
    flexShrink: 0,
  },
  ayahNavBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  ayahAutoAdvanceIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 1,
    justifyContent: 'center',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
  },
  ayahAutoAdvanceIndicatorActive: {
    backgroundColor: 'rgba(27, 107, 60, 0.08)',
  },
  ayahAutoAdvanceText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#666',
  },
  ayahAutoAdvanceTextActive: {
    color: '#1b6b3c',
    fontWeight: '700',
  },

  // Full Surah Mushaf view styles
  fullSurahScrollContent: {
    paddingHorizontal: 4,
    paddingBottom: 60,
  },
  fullSurahScrollImmersive: {
    paddingHorizontal: 0,
    paddingBottom: 78,
  },
  mushafCard: {
    width: '100%',
    backgroundColor: '#fffdf7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: '#d9ccb2',
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  mushafCardImmersive: {
    borderRadius: 0,
    marginTop: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  immersiveSurahTopBanner: {
    alignItems: 'center',
    paddingBottom: 8,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eadfc9',
  },
  immersiveCalligraphy: {
    fontSize: 36,
    lineHeight: 58,
    color: '#0a3d1f',
    textAlign: 'center',
    includeFontPadding: false,
  },
  fullPageExpandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eef6f0',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#c9e2d2',
  },
  fullPageExpandBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  fullTransTafseerBtn: {
    backgroundColor: '#eaf4ee',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#c9e2d2',
  },
  fullTransTafseerBtnText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  immersiveDock: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#c9e2d2',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 6,
  },
  immersiveDockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#f0f7f2',
    borderWidth: 1,
    borderColor: '#cde2d4',
  },
  immersiveDockBtnDanger: {
    backgroundColor: '#dc2626',
    borderColor: '#dc2626',
  },
  immersiveDockBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  mushafHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#edf4ef',
  },
  mushafCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  mushafAudioBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1b6b3c',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  mushafAudioBtnActive: {
    backgroundColor: '#ffd700',
  },
  mushafAudioBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
  mushafAudioBtnTextActive: {
    color: '#0a3d1f',
  },
  continuousArabicText: {
    width: '100%',
    textAlign: 'right',
    writingDirection: 'rtl',
    color: '#0a3d1f',
    lineHeight: 56,
  },
  continuousAyahSpan: {
    color: '#0a3d1f',
  },
  continuousAyahActive: {
    backgroundColor: '#d8eedd',
    color: '#0a3d1f',
  },
  ayahEndSymbol: {
    color: '#1b6b3c',
    fontSize: 16,
    includeFontPadding: false,
  },
  fullTranslationCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#e2ece4',
  },
  translationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#edf4ef',
  },
  translationCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  translationRowItem: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  translationAyahBadge: {
    minWidth: 38,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 13,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
    borderWidth: 1,
    borderColor: '#cce2d4',
  },
  translationAyahBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1b6b3c',
  },
  translationItemText: {
    flex: 1,
    fontSize: 13,
    color: '#444444',
    lineHeight: 20,
  },
  ayahCardSajdah: {
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd',
  },
  ayahBadgeSajdah: {
    backgroundColor: '#dbeafe',
    borderColor: '#60a5fa',
  },
  ayahBadgeTextSajdah: {
    color: '#0369a1',
  },
  sajdahChip: {
    backgroundColor: '#dbeafe',
    borderColor: '#93c5fd',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sajdahChipText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0369a1',
  },
  wordTextSajdah: {
    color: '#0369a1',
    backgroundColor: '#dbeafe',
  },
  continuousAyahSajdah: {
    backgroundColor: '#dbeafe',
  },
  ayahEndSajdah: {
    color: '#0284c7',
    backgroundColor: '#dbeafe',
  },
  translationRowSajdah: {
    backgroundColor: '#f0f9ff',
    borderRadius: 10,
    padding: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#60a5fa',
  },
  retryBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1b6b3c',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  showMoreTransBtn: {
    marginTop: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#eaf4ee',
    borderWidth: 1,
    borderColor: '#c9e2d2',
    alignItems: 'center',
  },
  showMoreTransBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1b6b3c',
  },
});
