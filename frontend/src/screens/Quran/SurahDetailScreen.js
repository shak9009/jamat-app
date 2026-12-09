import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  Modal,
  Share,
} from 'react-native';
import styles from '../../styles/SurahDetailScreen.styles';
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
  SURAHS_LIST,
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
  URDU_AUDIO_TRANSLATION_ID,
  AUDIO_WITH_TRANSLATION_STORAGE_KEY,
  getAyahAudioUrlForReciter,
  getBismillahAudioUrlForReciter,
  getArabicQariId,
  getUrduTranslationAyahAudioUrl,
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
// 13-Line & 15-Line Mushaf disabled (commented out)
// import {
//   fetchSurah15LinePages,
//   fetchSurahWordsFor13Line,
// } from '../../services/mushafService';
import Toast from 'react-native-toast-message';
import ErrorBoundary from '../../components/ErrorBoundary';
import CustomSlider from '../../components/CustomSlider';
import QuranSettingsModal from '../../components/QuranSettingsModal';
import TafseerModal from '../../components/TafseerModal';
import WordTranslationBanner from '../../components/WordTranslationBanner';
import {
  lookupTappedWordMeaning,
  playWordVoice,
  stopWordVoice,
  getWordAutoVoiceEnabled,
  setWordAutoVoiceEnabled,
  getAyahEnglishAudioUrl,
} from '../../services/wordTranslationService';
// import MushafPageView from '../../components/MushafPageView';
import HifzMistakesModal from '../../components/HifzMistakesModal';
import PinchZoomView from '../../components/PinchZoomView';
// import SwipePageView from '../../components/SwipePageView';
import { isSajdahAyah } from '../../utils/quranText';

function SurahDetailScreenComponent({ route, navigation }) {
  const surahNumber = route?.params?.surahNumber || 1;
  const surahName = route?.params?.surahName || 'Al-Fatihah';
  const arabicName = route?.params?.arabicName || 'الفَاتِحَة';
  // 13-Line & 15-Line Mushaf disabled (fallback to 'fullSurah' / 'ayahs' only)
  // const initialViewMode = route?.params?.initialViewMode || 'fullSurah';
  const rawInitialViewMode = route?.params?.initialViewMode;
  const initialViewMode = rawInitialViewMode === 'ayahs' ? 'ayahs' : 'fullSurah';

  const [surahData, setSurahData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [fullSurahVisibleCount, setFullSurahVisibleCount] = useState(25);
  const [showAllFullTranslations, setShowAllFullTranslations] = useState(false);
  const [viewMode, setViewMode] = useState(initialViewMode); // 'fullSurah' | 'ayahs' (15line & 13line commented out)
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
  const [playWithTranslation, setPlayWithTranslation] = useState(false);
  const [playingAudioPhase, setPlayingAudioPhase] = useState('arabic');
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [tafseerEdition, setTafseerEdition] = useState(DEFAULT_TAFSEER_ID);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMistakesModal, setShowMistakesModal] = useState(false);
  // const [showMushafPagePicker, setShowMushafPagePicker] = useState(false);
  const [selectedAyahAction, setSelectedAyahAction] = useState(null);
  const [tafseerTarget, setTafseerTarget] = useState(null);
  // const mushafLoadIdRef = useRef(0);
  const surahLoadIdRef = useRef(0);
  const [tappedWordData, setTappedWordData] = useState(null);
  const [loadingWordMeaning, setLoadingWordMeaning] = useState(false);
  const [selectedWordKey, setSelectedWordKey] = useState(null);
  const [autoWordVoice, setAutoWordVoice] = useState(true);
  const autoWordVoiceRef = useRef(true);
  const wordLookupIdRef = useRef(0);
  const [hifzMode, setHifzMode] = useState(false);
  const [mistakesState, setMistakesState] = useState({ words: {}, ayahs: {} });
  const [favoriteAyahs, setFavoriteAyahs] = useState({});
  // const [mushaf15Pages, setMushaf15Pages] = useState([]);
  // const [mushaf13Pages, setMushaf13Pages] = useState([]);
  // const [loadingMushaf, setLoadingMushaf] = useState(false);
  // const [mushafPageIndex, setMushafPageIndex] = useState(0);
  // const [mushafStageHeight, setMushafStageHeight] = useState(0);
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
  const playWithTranslationRef = useRef(playWithTranslation);
  const playingAudioPhaseRef = useRef('arabic');
  const lastArabicReciterRef = useRef(DEFAULT_RECITER_ID);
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

  useEffect(() => {
    playWithTranslationRef.current = playWithTranslation;
  }, [playWithTranslation]);

  const activeReciter = getReciterById(
    playWithTranslation ? getArabicQariId(selectedReciter) : selectedReciter
  );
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

  // Helper to get ayah audio URL for selected Qari (or Urdu Jalandhari phase)
  const getAyahAudioUrl = (ayah, phase = 'arabic') => {
    const ayahNum = ayah?.numberInSurah || 1;
    if (phase === 'urdu') {
      return getUrduTranslationAyahAudioUrl(surahNumber, ayahNum);
    }
    const reciterId = playWithTranslationRef.current
      ? getArabicQariId(selectedReciterRef.current)
      : selectedReciterRef.current;
    return getAyahAudioUrlForReciter(surahNumber, ayahNum, reciterId);
  };

  // Play an ayah by object (supporting Quran + Fateh Muhammad Jalandhari dual audio), scroll to it, and preload upcoming MP3s
  const playAyah = async (ayah, phase = 'arabic') => {
    if (!ayah) return;
    const activeArabicId = playWithTranslationRef.current
      ? getArabicQariId(selectedReciterRef.current)
      : selectedReciterRef.current;
    const reciterForTrack = phase === 'urdu'
      ? getReciterById(URDU_AUDIO_TRANSLATION_ID)
      : getReciterById(activeArabicId);
    const ayahAudioUrl = getAyahAudioUrl(ayah, phase);
    setPlayingAyahNumber(ayah.numberInSurah);
    playingAyahNumberRef.current = ayah.numberInSurah;
    setPlayingAudioPhase(phase);
    playingAudioPhaseRef.current = phase;

    const ayahs = surahDataRef.current?.ayahs || [];
    const idx = ayahs.findIndex((a) => a.numberInSurah === ayah.numberInSurah);
    if (idx !== -1) {
      if (phase === 'arabic') {
        scrollAyahIntoView(idx);
      }
      const preloadUrls = [];
      if (phase === 'arabic' && playWithTranslationRef.current) {
        preloadUrls.push(getAyahAudioUrl(ayah, 'urdu'));
        if (idx + 1 < ayahs.length) preloadUrls.push(getAyahAudioUrl(ayahs[idx + 1], 'arabic'));
      } else {
        if (idx + 1 < ayahs.length) preloadUrls.push(getAyahAudioUrl(ayahs[idx + 1], 'arabic'));
        if (idx + 2 < ayahs.length) preloadUrls.push(getAyahAudioUrl(ayahs[idx + 2], 'arabic'));
      }
      if (preloadUrls.length) quranAudioService.preload(preloadUrls);
    }

    const reciterLabel = phase === 'urdu'
      ? 'Fateh M. Jalandhari (Urdu)'
      : (playWithTranslationRef.current ? `${reciterForTrack.shortName} + Urdu` : reciterForTrack.shortName);

    await quranAudioService.play(ayahAudioUrl, {
      surahNumber,
      surahName,
      ayahNumber: ayah.numberInSurah,
      ayahText: ayah.text,
      phase,
      reciter: reciterLabel,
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

      const [savedReciter, savedWithTrans, savedTafseer, savedMistakes, savedRate, savedScript, savedRoman, savedFavs] = await Promise.all([
        AsyncStorage.getItem(RECITER_STORAGE_KEY),
        AsyncStorage.getItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY),
        AsyncStorage.getItem(TAFSEER_EDITION_STORAGE_KEY),
        loadHifzMistakes(),
        quranAudioService.loadSavedPlaybackRate(),
        AsyncStorage.getItem(QURAN_SCRIPT_STORAGE_KEY),
        AsyncStorage.getItem(ROMAN_ENGLISH_STORAGE_KEY),
        AsyncStorage.getItem('quran_favorite_ayahs_v1'),
      ]);

      if (savedReciter) {
        setSelectedReciter(savedReciter);
        selectedReciterRef.current = savedReciter;
        if (savedReciter !== URDU_AUDIO_TRANSLATION_ID) {
          lastArabicReciterRef.current = savedReciter;
        }
      }
      if (savedWithTrans !== null) {
        const enabled = savedWithTrans === 'true';
        setPlayWithTranslation(enabled);
        playWithTranslationRef.current = enabled;
      }
      if (savedTafseer) setTafseerEdition(savedTafseer);
      if (savedMistakes) setMistakesState(savedMistakes);
      if (savedRate) setPlaybackRate(savedRate);
      if (savedScript === 'uthmani' || savedScript === 'indopak') setScriptType(savedScript);
      if (savedRoman !== null) setShowRomanEnglish(savedRoman === 'true');
      if (savedFavs) {
        try {
          const parsedFavs = JSON.parse(savedFavs);
          if (parsedFavs && typeof parsedFavs === 'object' && !Array.isArray(parsedFavs)) {
            setFavoriteAyahs(parsedFavs);
          }
        } catch (_) { }
      }
    } catch (_) { }
  };

  const updateScriptType = async (nextScript) => {
    setScriptType(nextScript);
    const nextFont = nextScript === 'uthmani' ? 'Amiri-Regular' : 'IndoPak-Nastaleeq';
    setSelectedFont(nextFont);
    try {
      await AsyncStorage.setItem(QURAN_SCRIPT_STORAGE_KEY, nextScript);
      await AsyncStorage.setItem('quran_arabic_font_family', nextFont);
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

  const handleToggleFavoriteAyah = async (ayahNumber) => {
    const favKey = makeAyahMistakeKey(surahNumber, ayahNumber);
    const nextFavs = { ...(favoriteAyahs || {}) };
    const adding = !nextFavs[favKey];
    if (adding) {
      nextFavs[favKey] = {
        surahNumber,
        surahName,
        ayahNumber,
        savedAt: new Date().toISOString(),
      };
    } else {
      delete nextFavs[favKey];
    }
    setFavoriteAyahs(nextFavs);
    try {
      await AsyncStorage.setItem('quran_favorite_ayahs_v1', JSON.stringify(nextFavs));
    } catch (_) { }
    Toast.show({
      type: 'success',
      text1: adding ? 'Added to Favorites' : 'Removed from Favorites',
      text2: `${surahName} (${surahNumber}:${ayahNumber})`,
      position: 'top',
      visibilityTime: 1800,
    });
  };

  const handleClearSurahMistakes = async () => {
    const next = await clearSurahMistakes(mistakesState, surahNumber);
    setMistakesState(next);
    Toast.show({ type: 'success', text1: `Cleared Hifz marks in ${surahName}` });
  };

  /* 15-Line & 13-Line Mushaf loader commented out
  const ensureMushafLoaded = async (targetMode) => {
    const loadId = mushafLoadIdRef.current + 1;
    mushafLoadIdRef.current = loadId;

    if (targetMode === '15line' && mushaf15Pages.length === 0) {
      setLoadingMushaf(true);
      try {
        const pages = await fetchSurah15LinePages(surahNumber, (partialPages) => {
          if (mushafLoadIdRef.current !== loadId) return;
          setMushaf15Pages(partialPages);
          setLoadingMushaf(false);
        });
        if (mushafLoadIdRef.current === loadId) {
          setMushaf15Pages(pages);
        }
      } catch (_) {
        if (mushafLoadIdRef.current === loadId) {
          Toast.show({ type: 'error', text1: 'Could not load 15-Line pages' });
        }
      } finally {
        if (mushafLoadIdRef.current === loadId) {
          setLoadingMushaf(false);
        }
      }
    } else if (targetMode === '13line' && mushaf13Pages.length === 0) {
      setLoadingMushaf(true);
      try {
        const pages = await fetchSurahWordsFor13Line(surahNumber, (partialPages) => {
          if (mushafLoadIdRef.current !== loadId) return;
          setMushaf13Pages(partialPages);
          setLoadingMushaf(false);
        });
        if (mushafLoadIdRef.current === loadId) {
          setMushaf13Pages(pages);
        }
      } catch (_) {
        if (mushafLoadIdRef.current === loadId) {
          Toast.show({ type: 'error', text1: 'Could not load 13-Line pages' });
        }
      } finally {
        if (mushafLoadIdRef.current === loadId) {
          setLoadingMushaf(false);
        }
      }
    }
  };
  */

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

  const loadSurah = async (savedIdsPromise = null) => {
    const loadId = surahLoadIdRef.current + 1;
    surahLoadIdRef.current = loadId;
    setLoading(true);
    setLoadError(false);
    setFullSurahVisibleCount(25);
    setShowAllFullTranslations(false);

    // Hard failsafe timer so Surah open can never get stuck spinning indefinitely
    const failsafeTimer = setTimeout(() => {
      if (surahLoadIdRef.current === loadId && !surahDataRef.current?.ayahs?.length) {
        setLoadError(true);
        setLoading(false);
      }
    }, 10500);

    try {
      // Load base Arabic + English immediately without blocking on AsyncStorage first
      const baseData = await fetchSurahDetails(surahNumber, DEFAULT_TRANSLATIONS);
      if (surahLoadIdRef.current !== loadId) return;
      clearTimeout(failsafeTimer);
      setSurahData(baseData);
      surahDataRef.current = baseData;
      setLoading(false);

      const resolvedIds = savedIdsPromise ? await savedIdsPromise : selectedTranslations;
      if (surahLoadIdRef.current !== loadId) return;
      const extraIds = Array.from(new Set(resolvedIds || [])).filter(
        (id) => id && id !== 'en.sahih'
      );
      if (extraIds.length > 0 && baseData?.ayahs) {
        fetchSurahTranslations(surahNumber, extraIds)
          .then((extraMap) => {
            if (surahLoadIdRef.current !== loadId || !extraMap || !Object.keys(extraMap).length) return;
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
          .catch(() => { });
      }
    } catch (err) {
      clearTimeout(failsafeTimer);
      if (surahLoadIdRef.current !== loadId) return;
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
    const savedTransPromise = loadSavedTranslations();
    loadSurah(savedTransPromise);
    saveLastRead();
    loadSavedFontSize();
    loadSavedFont();
    // 15-Line & 13-Line Mushaf state reset commented out
    // setMushaf15Pages([]);
    // setMushaf13Pages([]);
    // setMushafPageIndex(0);
    // if (viewMode === '15line' || viewMode === '13line') {
    //   ensureMushafLoaded(viewMode);
    // }

    getWordAutoVoiceEnabled().then((enabled) => {
      setAutoWordVoice(enabled);
      autoWordVoiceRef.current = enabled;
    });

    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (status && typeof status === 'object') {
        if (status.metadata?.type === 'tafseer' || status.metadata?.type === 'word_voice') {
          if (playingAyahNumberRef.current !== null) {
            setPlayingAyahNumber(null);
            playingAyahNumberRef.current = null;
          }
          return;
        }
        setAudioStatus(status);

        // When current ayah recitation ends, play Urdu translation next (if enabled) or advance to next ayah
        if (status.isEnded) {
          const currentAyahNum = playingAyahNumberRef.current;
          const currentSurah = surahDataRef.current;

          if (currentAyahNum !== null && currentSurah?.ayahs) {
            const currentIndex = currentSurah.ayahs.findIndex(
              (a) => a.numberInSurah === currentAyahNum
            );

            if (playWithTranslationRef.current && playingAudioPhaseRef.current === 'arabic') {
              const currentAyah = currentIndex !== -1 ? currentSurah.ayahs[currentIndex] : null;
              if (currentAyah) {
                playAyah(currentAyah, 'urdu');
                return;
              }
            }

            if (autoAdvanceRef.current && currentIndex !== -1 && currentIndex + 1 < currentSurah.ayahs.length) {
              const nextAyah = currentSurah.ayahs[currentIndex + 1];
              playAyah(nextAyah, 'arabic');
              return;
            }
          }

          // Surah ended or not in auto-advance ayah mode
          setPlayingAyahNumber(null);
          playingAyahNumberRef.current = null;
          setPlayingAudioPhase('arabic');
          playingAudioPhaseRef.current = 'arabic';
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
      stopWordVoice();
      quranAudioService.stop();
    };
  }, [surahNumber]);

  const switchAudioReciter = async (nextReciterId, autoStartIfIdle = false) => {
    const prevReciterId = selectedReciterRef.current;
    if (prevReciterId && prevReciterId !== URDU_AUDIO_TRANSLATION_ID) {
      lastArabicReciterRef.current = prevReciterId;
    }
    if (nextReciterId && nextReciterId !== URDU_AUDIO_TRANSLATION_ID) {
      lastArabicReciterRef.current = nextReciterId;
    }

    setSelectedReciter(nextReciterId);
    selectedReciterRef.current = nextReciterId;
    try {
      await AsyncStorage.setItem(RECITER_STORAGE_KEY, nextReciterId);
    } catch (_) { }

    const currentAyahNum = playingAyahNumberRef.current;
    const ayahs = surahDataRef.current?.ayahs || [];
    const nextMeta = getReciterById(nextReciterId);

    if (currentAyahNum !== null) {
      const targetAyah = ayahs.find((a) => a.numberInSurah === currentAyahNum) || ayahs[0];
      if (targetAyah) {
        await playAyah(targetAyah);
      }
      return;
    }

    if (isFullSurahPlaying || autoStartIfIdle) {
      if (viewMode === 'ayahs' && ayahs.length > 0 && !isFullSurahPlaying) {
        await playAyah(ayahs[0]);
      } else {
        setPlayingAyahNumber(null);
        playingAyahNumberRef.current = null;
        await quranAudioService.play(getSurahAudioUrl(surahNumber, nextReciterId), {
          surahNumber,
          surahName,
          arabicName,
          reciter: nextMeta.name,
        });
      }
    }
  };

  const updatePlayWithTranslation = async (nextEnabled, startIfIdle = false) => {
    const enabled = Boolean(nextEnabled);
    setPlayWithTranslation(enabled);
    playWithTranslationRef.current = enabled;
    try {
      await AsyncStorage.setItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch (_) { }

    if (enabled && !selectedTranslations.includes('ur.jalandhry')) {
      toggleTranslation('ur.jalandhry').catch(() => { });
    }

    const ayahs = surahDataRef.current?.ayahs || [];
    if (enabled && isFullSurahPlaying && ayahs.length > 0) {
      await playAyah(ayahs[0], 'arabic');
      return;
    }

    const currentAyahNum = playingAyahNumberRef.current;
    if (currentAyahNum !== null) {
      if (!enabled && playingAudioPhaseRef.current === 'urdu') {
        const targetAyah = ayahs.find((a) => a.numberInSurah === currentAyahNum);
        if (targetAyah) {
          await playAyah(targetAyah, 'arabic');
        }
      }
      return;
    }

    if (startIfIdle && enabled && ayahs.length > 0) {
      await playAyah(ayahs[0], 'arabic');
    }
  };

  const handleToggleUrduAudio = async () => {
    const nextEnabled = !playWithTranslationRef.current;
    await updatePlayWithTranslation(nextEnabled, nextEnabled);
    Toast.show({
      type: 'success',
      text1: nextEnabled ? 'Quran + Urdu Audio ON' : 'Quran + Urdu Audio OFF',
      text2: nextEnabled
        ? 'Plays Arabic Tilawat + Fateh Muhammad Jalandhari per Ayah'
        : `Playing ${activeReciter.shortName} only`,
      visibilityTime: 2400,
    });
  };

  const handleStopAudio = async () => {
    await quranAudioService.stop();
    setPlayingAyahNumber(null);
    playingAyahNumberRef.current = null;
    setPlayingAudioPhase('arabic');
    playingAudioPhaseRef.current = 'arabic';
  };

  const handleToggleFullSurahAudio = async () => {
    if (playWithTranslationRef.current) {
      const ayahs = surahDataRef.current?.ayahs || [];
      if (playingAyahNumber !== null) {
        if (audioStatus.isPlaying) {
          await quranAudioService.pause();
        } else {
          await quranAudioService.resume();
        }
      } else if (ayahs.length > 0) {
        await playAyah(ayahs[0], 'arabic');
      }
      return;
    }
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

  const handleOpenAyahOptions = (targetSurahNum = surahNumber, targetAyahNum = 1, token = null) => {
    const sNum = Number(targetSurahNum);
    const aNum = Number(targetAyahNum);
    const sMeta = SURAHS_LIST.find((s) => s.number === sNum);
    const sName = sNum === Number(surahNumber) ? surahName : sMeta?.englishName || `Surah ${sNum}`;
    const ayahObj =
      sNum === Number(surahNumber)
        ? surahDataRef.current?.ayahs?.find((a) => a.numberInSurah === aNum) || {
          numberInSurah: aNum,
          text: '',
        }
        : { numberInSurah: aNum, text: '' };

    setSelectedAyahAction({
      surahNum: sNum,
      ayahNum: aNum,
      surahName: sName,
      ayahObj,
      wordToken: token && !token.isEndMarker ? token : null,
      key: `${sNum}:${aNum}`,
    });
  };

  const handleInspectWord = async ({
    targetSurahNumber = surahNumber,
    ayahNumber,
    wordIndex,
    wordText,
    romanText = '',
  }) => {
    const sNum = Number(targetSurahNumber);
    const aNum = Number(ayahNumber);
    const sMeta = SURAHS_LIST.find((s) => s.number === sNum);
    const sName = sNum === Number(surahNumber) ? surahName : sMeta?.englishName || `Surah ${sNum}`;
    const wKey = `${sNum}:${aNum}:${wordIndex}`;
    const lookupId = wordLookupIdRef.current + 1;
    wordLookupIdRef.current = lookupId;

    setSelectedWordKey(wKey);
    setLoadingWordMeaning(true);
    setTappedWordData({
      surahNumber: sNum,
      ayahNumber: aNum,
      surahName: sName,
      arabic: wordText || '',
      transliteration: romanText || '',
      english: '',
      urdu: '',
    });

    const meaning = await lookupTappedWordMeaning({
      surahNumber: sNum,
      ayahNumber: aNum,
      wordIndex,
      wordText,
    });

    if (wordLookupIdRef.current !== lookupId) return;
    setLoadingWordMeaning(false);
    const resolvedData = {
      surahNumber: sNum,
      ayahNumber: aNum,
      surahName: sName,
      arabic: wordText || meaning.arabic || '',
      transliteration: meaning.transliteration || romanText || '',
      english: meaning.english || '',
      urdu: meaning.urdu || '',
      audioUrl: meaning.audioUrl || null,
      offlineUnavailable: Boolean(meaning.offlineUnavailable),
    };
    setTappedWordData(resolvedData);
    if (autoWordVoiceRef.current && !resolvedData.offlineUnavailable) {
      setPlayingAyahNumber(null);
      playingAyahNumberRef.current = null;
      playWordVoice({ wordData: resolvedData, mode: 'auto' }).catch(() => { });
    }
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
    const ayahKey = makeAyahMistakeKey(surahNumber, item.numberInSurah);
    const isAyahMarked = Boolean(mistakesState?.ayahs?.[ayahKey]);
    const isAyahFavorited = Boolean(favoriteAyahs?.[ayahKey]);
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
              onPress={() =>
                hifzMode
                  ? handleToggleAyahMistake({ ayahNumber: item.numberInSurah })
                  : handlePlayAyahAudio(item)
              }
              onLongPress={() => handleOpenAyahOptions(surahNumber, item.numberInSurah)}
              delayLongPress={260}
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

            {/* Favorite Ayah Toggle (saved separately from Hifz mistakes) */}
            <TouchableOpacity
              onPress={() => handleToggleFavoriteAyah(item.numberInSurah)}
              style={styles.ayahIconBtn}
              activeOpacity={0.6}
            >
              <Ionicons
                name={isAyahFavorited ? 'heart' : 'heart-outline'}
                size={19}
                color={isAyahFavorited ? '#e11d48' : '#555'}
              />
            </TouchableOpacity>

            {/* Hifz Mistake Mark Ayah Toggle */}
            {(hifzMode || isAyahMarked) && (
              <TouchableOpacity
                onPress={() => handleToggleAyahMistake({ ayahNumber: item.numberInSurah })}
                style={styles.ayahIconBtn}
                activeOpacity={0.6}
              >
                <Ionicons
                  name={isAyahMarked ? 'alert-circle' : 'alert-circle-outline'}
                  size={19}
                  color={isAyahMarked ? '#dc2626' : '#888'}
                />
              </TouchableOpacity>
            )}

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
                  lineHeight:
                    selectedFont === 'IndoPak-Nastaleeq'
                      ? undefined
                      : Math.round(arabicFontSize * 2.25),
                  includeFontPadding: true,
                  paddingVertical: Math.max(6, Math.round(arabicFontSize * 0.24)),
                  paddingHorizontal: Math.max(10, Math.round(arabicFontSize * 0.45)),
                  fontFamily: selectedFont,
                },
                isThisAyahActive && styles.arabicTextActive,
              ]}
            >
              {words.map((word, wIdx) => {
                const isWordActive = wIdx === activeWordIdx;
                const wKey = makeWordMistakeKey(surahNumber, item.numberInSurah, wIdx);
                const isWordSelected = selectedWordKey === wKey;
                const isWordMarked = Boolean(mistakesState?.words?.[wKey]);
                const isMistake = isWordMarked || isAyahMarked;
                return (
                  <Text
                    key={`w-${item.numberInSurah}-${wIdx}`}
                    onPress={() =>
                      hifzMode
                        ? handleToggleWordMistake({
                          ayahNumber: item.numberInSurah,
                          wordIndex: wIdx,
                          wordText: word,
                        })
                        : handleInspectWord({
                          targetSurahNumber: surahNumber,
                          ayahNumber: item.numberInSurah,
                          wordIndex: wIdx,
                          wordText: word,
                        })
                    }
                    onLongPress={() =>
                      handleOpenAyahOptions(surahNumber, item.numberInSurah, {
                        wordIndex: wIdx,
                        displayWord: word,
                      })
                    }
                    style={[
                      styles.wordText,
                      isSajdah && !isWordActive && !isWordSelected && !isMistake && styles.wordTextSajdah,
                      isWordActive && !isWordSelected && styles.wordTextActive,
                      isWordSelected && !isMistake && styles.wordTextSelected,
                      isMistake && styles.wordTextMistake,
                    ]}
                  >
                    {word}{' '}
                  </Text>
                );
              })}
              <Text
                onPress={() =>
                  hifzMode
                    ? handleToggleAyahMistake({ ayahNumber: item.numberInSurah })
                    : handlePlayAyahAudio(item)
                }
                onLongPress={() => handleOpenAyahOptions(surahNumber, item.numberInSurah)}
                style={[
                  styles.ayahEndSymbol,
                  {
                    fontFamily: selectedFont === 'IndoPak-Nastaleeq' ? 'Amiri-Regular' : selectedFont,
                    fontWeight: 'normal',
                    fontSize: arabicFontSize * 0.9,
                  },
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

              <TouchableOpacity
                onPress={handleStopAudio}
                style={[styles.ayahNavBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={12} color="#b91c1c" />
                <Text style={[styles.ayahNavBtnText, { color: '#b91c1c' }]}>Close</Text>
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

        {/* Reading Layout Switcher: Full Page | Ayahs (15-Line & 13-Line commented out) */}
        <View style={styles.modeTabsBar}>
          {[
            { key: 'fullSurah', label: 'Full Page', icon: 'book-outline' },
            { key: 'ayahs', label: 'Ayahs', icon: 'list-outline' },
            // { key: '15line', label: '15-Line', icon: 'grid-outline' },
            // { key: '13line', label: '13-Line', icon: 'reader-outline' },
          ].map((tab) => {
            const isSelected = viewMode === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.modeTabPill, isSelected && styles.modeTabPillActive]}
                onPress={() => {
                  setViewMode(tab.key);
                  if (tab.key !== 'fullSurah') setIsImmersiveFullPage(false);
                  // if (tab.key === '15line' || tab.key === '13line') {
                  //   setMushafPageIndex(0);
                  //   ensureMushafLoaded(tab.key);
                  // }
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

        {/* Clean Single Settings Trigger (All reading, Roman, audio & Hifz toggles live inside Settings) */}
        <View style={[styles.quickActionStrip, { justifyContent: 'center' }]}>
          <TouchableOpacity
            style={[styles.settingsTriggerBtn, { paddingHorizontal: 14, paddingVertical: 7 }]}
            onPress={() => setShowSettingsModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={16} color="#1b6b3c" />
            <Text style={styles.settingsTriggerText}>
              Settings (Size • Roman • Qari • Tarjuma)
            </Text>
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
        {/* {Number(surahNumber) !== 1 && Number(surahNumber) !== 9 && viewMode !== '15line' && viewMode !== '13line' && ( */}
        {Number(surahNumber) !== 1 && Number(surahNumber) !== 9 && (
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
                      ? (playingAudioPhase === 'urdu'
                        ? `Urdu (Jalandhari) • Ayah ${playingAyahNumber} (${playbackRate}x)`
                        : `Reciting ${activeReciter.shortName}${playWithTranslation ? ' + Urdu' : ''} • Ayah ${playingAyahNumber} (${playbackRate}x)`)
                      : `Ayah ${playingAyahNumber} paused • ${activeReciter.shortName}`
                    : isFullSurahPlaying
                      ? `Playing ${activeReciter.shortName} (${playbackRate}x)`
                      : `${activeReciter.name}${playWithTranslation ? ' + Urdu (Jalandhari)' : ''} • ${playbackRate}x`}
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

              {(playingAyahNumber !== null || isFullSurahPlaying || audioStatus.isPlaying) && (
                <TouchableOpacity
                  onPress={handleStopAudio}
                  style={styles.stopAudioBtn}
                  activeOpacity={0.75}
                >
                  <Ionicons name="close" size={16} color="#ffffff" />
                </TouchableOpacity>
              )}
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

      <WordTranslationBanner
        wordData={tappedWordData}
        loading={loadingWordMeaning}
        arabicFontFamily={selectedFont}
        autoVoice={autoWordVoice}
        onToggleAutoVoice={async () => {
          const next = !autoWordVoiceRef.current;
          autoWordVoiceRef.current = next;
          setAutoWordVoice(next);
          await setWordAutoVoiceEnabled(next);
          if (!next) {
            stopWordVoice();
            quranAudioService.stop();
          }
        }}
        onPlayWordVoice={() => {
          if (!tappedWordData) return;
          setPlayingAyahNumber(null);
          playingAyahNumberRef.current = null;
          playWordVoice({ wordData: tappedWordData, mode: 'word' }).catch(() => { });
        }}
        onPlayEnglishVoice={() => {
          if (!tappedWordData) return;
          setPlayingAyahNumber(null);
          playingAyahNumberRef.current = null;
          playWordVoice({ wordData: tappedWordData, mode: 'english' }).catch(() => { });
        }}
        onPlayRomanVoice={() => {
          if (!tappedWordData) return;
          setPlayingAyahNumber(null);
          playingAyahNumberRef.current = null;
          playWordVoice({ wordData: tappedWordData, mode: 'roman' }).catch(() => { });
        }}
        onPlayAyah={() => {
          if (!tappedWordData) return;
          stopWordVoice();
          const sNum = Number(tappedWordData.surahNumber);
          const aNum = Number(tappedWordData.ayahNumber);
          if (sNum === Number(surahNumber)) {
            const target = surahDataRef.current?.ayahs?.find((a) => a.numberInSurah === aNum);
            if (target) handlePlayAyahAudio(target);
          } else {
            const recId = playWithTranslationRef.current
              ? getArabicQariId(selectedReciter)
              : selectedReciter;
            const url = getAyahAudioUrlForReciter(sNum, aNum, recId);
            quranAudioService.play(url, {
              surahNumber: sNum,
              surahName: tappedWordData.surahName,
              ayahNumber: aNum,
              reciter: getReciterById(recId).shortName,
            });
          }
        }}
        onPlayAyahEnglish={() => {
          if (!tappedWordData) return;
          stopWordVoice();
          setPlayingAyahNumber(null);
          playingAyahNumberRef.current = null;
          const sNum = Number(tappedWordData.surahNumber);
          const aNum = Number(tappedWordData.ayahNumber);
          quranAudioService.play(getAyahEnglishAudioUrl(sNum, aNum), {
            type: 'word_voice',
            surahNumber: sNum,
            surahName: tappedWordData.surahName,
            ayahNumber: aNum,
            reciter: 'Sahih Intl (English)',
          });
        }}
        onOpenTafseer={() => {
          if (!tappedWordData) return;
          setTafseerTarget({
            surahNumber: tappedWordData.surahNumber,
            ayahNumber: tappedWordData.ayahNumber,
          });
        }}
        onClose={() => {
          stopWordVoice();
          setTappedWordData(null);
          setSelectedWordKey(null);
          setLoadingWordMeaning(false);
        }}
      />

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
            onPress={() => loadSurah(Promise.resolve(selectedTranslations))}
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
          {/* 15-Line & 13-Line Mushaf view commented out
          {viewMode === '15line' || viewMode === '13line' ? (() => {
            const activeMushafPages = viewMode === '15line' ? mushaf15Pages : mushaf13Pages;
            const totalMushafPages = activeMushafPages.length;
            const safeIndex = Math.max(0, Math.min(mushafPageIndex, Math.max(0, totalMushafPages - 1)));
            const activeMushafPage = activeMushafPages[safeIndex] || null;
            const canPrevMushaf = safeIndex > 0;
            const canNextMushaf = safeIndex + 1 < totalMushafPages;

            return (
              <View style={{ flex: 1 }}>
                // Compact Reading Layout Switcher Strip
                <View style={styles.mushafCompactBar}>
                  <View style={styles.mushafCompactTabs}>
                    {[
                      { key: 'fullSurah', label: 'Full Page' },
                      { key: 'ayahs', label: 'Ayahs' },
                      { key: '15line', label: '15-Line' },
                      { key: '13line', label: '13-Line' },
                    ].map((tab) => {
                      const isSel = viewMode === tab.key;
                      return (
                        <TouchableOpacity
                          key={`compact-${tab.key}`}
                          style={[styles.mushafCompactTab, isSel && styles.mushafCompactTabActive]}
                          onPress={() => {
                            setViewMode(tab.key);
                            if (tab.key === '15line' || tab.key === '13line') {
                              setMushafPageIndex(0);
                              ensureMushafLoaded(tab.key);
                            }
                          }}
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[styles.mushafCompactTabText, isSel && styles.mushafCompactTabTextActive]}
                            numberOfLines={1}
                          >
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <TouchableOpacity
                    style={[styles.settingsTriggerBtn, { paddingVertical: 5, paddingHorizontal: 8 }]}
                    onPress={() => setShowSettingsModal(true)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="settings-outline" size={14} color="#1b6b3c" />
                  </TouchableOpacity>
                </View>

                // Finger-Drag & Pinch-to-Zoom Full Mushaf Stage
                <View
                  style={{ flex: 1 }}
                  onLayout={(e) => {
                    const h = e.nativeEvent?.layout?.height;
                    if (h && Math.abs(h - mushafStageHeight) > 4) {
                      setMushafStageHeight(h);
                    }
                  }}
                >
                  {loadingMushaf ? (
                    <View style={styles.mushafLoadingBox}>
                      <ActivityIndicator size="large" color="#1b6b3c" />
                      <Text style={{ marginTop: 10, color: '#555' }}>
                        Loading {viewMode === '15line' ? '15-Line' : '13-Line'} Mushaf pages...
                      </Text>
                    </View>
                  ) : activeMushafPage ? (
                    <SwipePageView
                      canGoPrev={canPrevMushaf}
                      canGoNext={canNextMushaf}
                      onPrevPage={() => setMushafPageIndex((i) => Math.max(0, i - 1))}
                      onNextPage={() => setMushafPageIndex((i) => Math.min(totalMushafPages - 1, i + 1))}
                      rtl
                      prevLabel={`Page ${safeIndex}`}
                      nextLabel={`Page ${safeIndex + 2}`}
                      disabled={isPinching || loadingMushaf}
                    >
                      <ScrollView
                        scrollEnabled={!isPinching}
                        contentContainerStyle={[styles.fullSurahScrollContent, { flexGrow: 1, paddingTop: 6, paddingBottom: 10 }]}
                        showsVerticalScrollIndicator={false}
                      >
                        <MushafPageView
                          key={`${viewMode}-${activeMushafPage.pageNumber}`}
                          mode={viewMode === '15line' ? '15' : '13'}
                          pageData={activeMushafPage}
                          selectedFont={selectedFont}
                          scriptType={scriptType}
                          showRomanEnglish={showRomanEnglish}
                          arabicFontSize={arabicFontSize}
                          surahFontStyle={surahFontStyle}
                          minPageHeight={mushafStageHeight > 0 ? Math.max(420, mushafStageHeight - 16) : 0}
                          hifzMode={hifzMode}
                          mistakesState={mistakesState}
                          onToggleWordMistake={handleToggleWordMistake}
                          onToggleAyahMistake={handleToggleAyahMistake}
                          onPressAyah={(sNum, aNum, token) => {
                            if (token && !token.isEndMarker) {
                              handleInspectWord({
                                targetSurahNumber: sNum,
                                ayahNumber: aNum,
                                wordIndex: token.wordIndex,
                                wordText: token.displayWord || token.arabic || token.text,
                                romanText: token.roman || '',
                              });
                              return;
                            }
                            handleOpenAyahOptions(sNum, aNum, null);
                          }}
                          onLongPressAyah={(sNum, aNum, token) => {
                            handleOpenAyahOptions(sNum, aNum, token);
                          }}
                          onPressMistakeBadge={() => setShowMistakesModal(true)}
                          onPressHeaderPage={() => setShowMushafPagePicker(true)}
                          onPressHeaderSurah={() => navigation.navigate('Quran')}
                          onPressHeaderJuz={() => setShowMushafPagePicker(true)}
                          activeAyahKey={
                            playingAyahNumber ? makeAyahMistakeKey(surahNumber, playingAyahNumber) : null
                          }
                          selectedWordKey={selectedWordKey}
                        />
                      </ScrollView>
                    </SwipePageView>
                  ) : null}
                </View>

                // Bottom Mushaf Page Counter Bar
                {totalMushafPages > 0 && (
                  <View style={styles.mushafCompactPager}>
                    <TouchableOpacity
                      onPress={() => canPrevMushaf && setMushafPageIndex((i) => i - 1)}
                      disabled={!canPrevMushaf}
                      style={[styles.mushafCompactPagerBtn, !canPrevMushaf && styles.mushafCompactPagerBtnDisabled]}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="chevron-back" size={16} color={canPrevMushaf ? '#1b6b3c' : '#9ca3af'} />
                      <Text style={[styles.mushafCompactPagerBtnText, !canPrevMushaf && { color: '#9ca3af' }]}>Prev</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setShowMushafPagePicker(true)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.mushafCompactPagerPill}>
                        Page {safeIndex + 1} / {totalMushafPages} ▾
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => canNextMushaf && setMushafPageIndex((i) => i + 1)}
                      disabled={!canNextMushaf}
                      style={[styles.mushafCompactPagerBtn, !canNextMushaf && styles.mushafCompactPagerBtnDisabled]}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.mushafCompactPagerBtnText, !canNextMushaf && { color: '#9ca3af' }]}>Next</Text>
                      <Ionicons name="chevron-forward" size={16} color={canNextMushaf ? '#1b6b3c' : '#9ca3af'} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })() : */}
          {viewMode === 'fullSurah' ? (
            <View style={{ flex: 1 }}>
              <ScrollView
                scrollEnabled={!isPinching}
                contentContainerStyle={[
                  styles.fullSurahScrollContent,
                  isImmersiveFullPage && styles.fullSurahScrollImmersive,
                ]}
                showsVerticalScrollIndicator={false}
                scrollEventThrottle={120}
                onScroll={(e) => {
                  const totalAyahs = surahData?.ayahs?.length || 0;
                  if (fullSurahVisibleCount >= totalAyahs) return;
                  const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent || {};
                  if (
                    layoutMeasurement &&
                    contentOffset &&
                    contentSize &&
                    layoutMeasurement.height + contentOffset.y >= contentSize.height - 520
                  ) {
                    setFullSurahVisibleCount((c) => Math.min(totalAyahs, c + 25));
                  }
                }}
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
                        lineHeight:
                          selectedFont === 'IndoPak-Nastaleeq'
                            ? undefined
                            : Math.round((arabicFontSize + 2) * 2.25),
                        includeFontPadding: true,
                        paddingVertical: Math.max(6, Math.round((arabicFontSize + 2) * 0.24)),
                        paddingHorizontal: Math.max(10, Math.round((arabicFontSize + 2) * 0.45)),
                        fontFamily: selectedFont,
                      },
                    ]}
                  >
                    {(surahData?.ayahs || []).slice(0, fullSurahVisibleCount).map((ayah) => {
                      const cleanText = cleanAyahText(ayah.text, surahNumber, ayah.numberInSurah);
                      const isAyahActive = playingAyahNumber === ayah.numberInSurah;
                      const isAyahPlaying = isAyahActive && audioStatus.isPlaying;
                      const isAyahMarked = Boolean(
                        mistakesState?.ayahs?.[makeAyahMistakeKey(surahNumber, ayah.numberInSurah)]
                      );
                      const isSajdah = isSajdahAyah(surahNumber, ayah.numberInSurah);
                      const words = cleanText.trim().split(/\s+/).filter(Boolean);
                      const activeWordIdx = (isAyahPlaying && audioStatus.duration > 0 && words.length > 0)
                        ? getActiveWordIndex(words, audioStatus.currentTime || 0, audioStatus.duration || 1)
                        : -1;

                      return (
                        <React.Fragment key={`full-ayah-${ayah.numberInSurah}`}>
                          <Text
                            style={[
                              styles.continuousAyahSpan,
                              isSajdah && !isAyahActive && styles.continuousAyahSajdah,
                              isAyahActive && styles.continuousAyahActive,
                            ]}
                          >
                            {words.map((word, wIdx) => {
                              const isWordActive = wIdx === activeWordIdx;
                              const wKey = makeWordMistakeKey(surahNumber, ayah.numberInSurah, wIdx);
                              const isWordSelected = selectedWordKey === wKey;
                              const isWordMarked = Boolean(mistakesState?.words?.[wKey]);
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
                                      : handleInspectWord({
                                        targetSurahNumber: surahNumber,
                                        ayahNumber: ayah.numberInSurah,
                                        wordIndex: wIdx,
                                        wordText: word,
                                      })
                                  }
                                  onLongPress={() =>
                                    handleOpenAyahOptions(surahNumber, ayah.numberInSurah, {
                                      wordIndex: wIdx,
                                      displayWord: word,
                                    })
                                  }
                                  style={[
                                    styles.wordText,
                                    isSajdah && !isWordActive && !isWordSelected && !isMistake && styles.wordTextSajdah,
                                    isWordActive && !isWordSelected && styles.wordTextActive,
                                    isWordSelected && !isMistake && styles.wordTextSelected,
                                    isMistake && styles.wordTextMistake,
                                  ]}
                                >
                                  {wIdx < words.length - 1 ? `${word} ` : word}
                                </Text>
                              );
                            })}
                          </Text>
                          <Text
                            style={[
                              styles.ayahEndSymbol,
                              {
                                fontFamily: selectedFont === 'IndoPak-Nastaleeq' ? 'Amiri-Regular' : selectedFont,
                                fontWeight: 'normal',
                                fontSize: (arabicFontSize + 2) * 0.9,
                              },
                              isSajdah && !isAyahMarked && styles.ayahEndSajdah,
                              isAyahActive && { color: '#0a3d1f' },
                              isAyahMarked && styles.wordTextMistake,
                            ]}
                            onPress={() =>
                              hifzMode
                                ? handleToggleAyahMistake({ ayahNumber: ayah.numberInSurah })
                                : handlePlayAyahAudio(ayah)
                            }
                            onLongPress={() => handleOpenAyahOptions(surahNumber, ayah.numberInSurah)}
                          >
                            {'\u00A0'}۝{toArabicDigits(ayah.numberInSurah)}
                            {isSajdah ? '\u00A0۩' : ''}{' '}
                          </Text>
                        </React.Fragment>
                      );
                    })}
                  </Text>

                  {(surahData?.ayahs?.length || 0) > fullSurahVisibleCount && (
                    <TouchableOpacity
                      onPress={() =>
                        setFullSurahVisibleCount((c) =>
                          Math.min(surahData.ayahs.length, c + 35)
                        )
                      }
                      style={[styles.showMoreTransBtn, { marginTop: 12 }]}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.showMoreTransBtnText}>
                        Load More Ayahs (Showing {Math.min(fullSurahVisibleCount, surahData.ayahs.length)} of {surahData.ayahs.length})
                      </Text>
                    </TouchableOpacity>
                  )}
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
        autoWordVoice={autoWordVoice}
        onToggleAutoWordVoice={async (nextVal) => {
          const enabled = Boolean(nextVal);
          autoWordVoiceRef.current = enabled;
          setAutoWordVoice(enabled);
          await setWordAutoVoiceEnabled(enabled);
          if (!enabled) stopWordVoice();
        }}
        hifzMode={hifzMode}
        onToggleHifzMode={(nextVal) => setHifzMode(Boolean(nextVal))}
        totalMistakes={getTotalMistakeCount(mistakesState)}
        onOpenMistakesModal={() => {
          setShowSettingsModal(false);
          setShowMistakesModal(true);
        }}
        surahFontStyle={surahFontStyle}
        onUpdateSurahFontStyle={updateSurahFontStyle}
        selectedReciter={selectedReciter}
        onUpdateReciter={async (recId) => {
          await switchAudioReciter(recId, false);
        }}
        playWithTranslation={playWithTranslation}
        onUpdatePlayWithTranslation={(nextVal) => updatePlayWithTranslation(nextVal, false)}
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
          } catch (_) { }
        }}
      />

      {/* Long-Press Word / Ayah Options Sheet (Read Tafseer, Word Meaning, Play Ayah, Hifz Mark) */}
      <Modal
        visible={Boolean(selectedAyahAction)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedAyahAction(null)}
      >
        <TouchableOpacity
          style={styles.actionOverlay}
          activeOpacity={1}
          onPress={() => setSelectedAyahAction(null)}
        >
          <TouchableOpacity
            style={styles.actionSheet}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.actionHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>
                  Surah {selectedAyahAction?.surahName} ({selectedAyahAction?.key})
                </Text>
                <Text style={styles.actionSub}>
                  {selectedAyahAction?.wordToken?.displayWord
                    ? `Word: ${selectedAyahAction.wordToken.displayWord} • Reciter: ${activeReciter.shortName}`
                    : `Reciter: ${activeReciter.shortName}`}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSelectedAyahAction(null)}
                style={styles.pagePickerCloseBtn}
                activeOpacity={0.75}
              >
                <Ionicons name="close" size={20} color="#333" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnPrimary]}
              onPress={() => {
                if (!selectedAyahAction) return;
                const { surahNum, surahName: sName, ayahObj } = selectedAyahAction;
                setSelectedAyahAction(null);
                setTafseerTarget({
                  surahNumber: surahNum,
                  surahName: sName,
                  ayah: ayahObj,
                });
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="book-outline" size={20} color="#ffffff" />
              <Text style={styles.actionBtnPrimaryText}>Read Tafseer</Text>
            </TouchableOpacity>

            {!!selectedAyahAction?.wordToken && (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => {
                  const act = selectedAyahAction;
                  setSelectedAyahAction(null);
                  if (act?.wordToken) {
                    handleInspectWord({
                      targetSurahNumber: act.surahNum,
                      ayahNumber: act.ayahNum,
                      wordIndex: act.wordToken.wordIndex,
                      wordText:
                        act.wordToken.displayWord || act.wordToken.arabic || act.wordToken.text || '',
                      romanText: act.wordToken.roman || '',
                    });
                  }
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="language-outline" size={19} color="#0a3d1f" />
                <Text style={styles.actionBtnText}>Word Meaning & Voice</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                const act = selectedAyahAction;
                setSelectedAyahAction(null);
                const target =
                  act?.ayahObj?.text
                    ? act.ayahObj
                    : surahDataRef.current?.ayahs?.find((a) => a.numberInSurah === act?.ayahNum) || {
                      numberInSurah: act?.ayahNum || 1,
                    };
                handlePlayAyahAudio(target);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="play-circle-outline" size={20} color="#0a3d1f" />
              <Text style={styles.actionBtnText}>Play Ayah</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                const act = selectedAyahAction;
                setSelectedAyahAction(null);
                if (act) {
                  handleToggleAyahMistake({ ayahNumber: act.ayahNum });
                }
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="alert-circle-outline" size={19} color="#dc2626" />
              <Text style={[styles.actionBtnText, { color: '#b91c1c' }]}>
                {selectedAyahAction &&
                  mistakesState?.ayahs?.[
                  makeAyahMistakeKey(selectedAyahAction.surahNum, selectedAyahAction.ayahNum)
                  ]
                  ? 'Unmark Hifz Mistake'
                  : 'Mark Hifz Mistake'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionCancelBtn}
              onPress={() => setSelectedAyahAction(null)}
              activeOpacity={0.75}
            >
              <Text style={styles.actionCancelBtnText}>Close</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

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
          } catch (_) { }
        }}
        arabicFontFamily={selectedFont}
      />

      {/* Mushaf Surah Page Jump Modal (Commented out)
      <Modal
        visible={showMushafPagePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMushafPagePicker(false)}
      >
        <View style={styles.pagePickerOverlay}>
          <View style={styles.pagePickerSheet}>
            <View style={styles.pagePickerHeader}>
              <Text style={styles.pagePickerTitle}>
                {surahName} • Select Page
              </Text>
              <TouchableOpacity
                onPress={() => setShowMushafPagePicker(false)}
                style={styles.pagePickerCloseBtn}
              >
                <Ionicons name="close" size={20} color="#333" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={viewMode === '15line' ? mushaf15Pages : mushaf13Pages}
              keyExtractor={(item, idx) => `sp-${item?.pageNumber || idx}`}
              numColumns={3}
              columnWrapperStyle={{ gap: 8, marginBottom: 8 }}
              renderItem={({ item, index }) => {
                const isCurrent = index === mushafPageIndex;
                return (
                  <TouchableOpacity
                    style={[styles.pagePickerChip, isCurrent && styles.pagePickerChipActive]}
                    onPress={() => {
                      setMushafPageIndex(index);
                      setShowMushafPagePicker(false);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.pagePickerChipText,
                        isCurrent && styles.pagePickerChipTextActive,
                      ]}
                    >
                      Page {index + 1}
                      {item?.pageNumber && viewMode === '15line' ? ` (p.${item.pageNumber})` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
      */}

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
