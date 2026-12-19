import React, { memo, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import styles from '../../styles/QuranScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SURAHS_LIST,
  getSurahAudioUrl,
  getDailyQuranSlides,
  fetchDailyAyah,
  fetchAyahTranslations,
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
  URDU_FONT_FAMILY,
} from '../../constants/fonts';
import {
  DEFAULT_RECITER_ID,
  RECITER_STORAGE_KEY,
  URDU_AUDIO_TRANSLATION_ID,
  AUDIO_WITH_TRANSLATION_STORAGE_KEY,
  getAyahAudioUrlForReciter,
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
  adjustMistakeCount,
  adjustManualMistakeCount,
  clearAllHifzMistakes,
  getTotalMistakeCount,
} from '../../services/hifzStorageService';
import QuranSettingsModal from '../../components/QuranSettingsModal';
import HifzMistakesModal from '../../components/HifzMistakesModal';
import OfflineLibraryModal from '../../components/OfflineLibraryModal';
import { getOfflineLibraryStatus } from '../../services/offlineLibraryService';
import ErrorBoundary from '../../components/ErrorBoundary';
import CustomSlider from '../../components/CustomSlider';

function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const DailyQuranSlider = memo(function DailyQuranSlider({
  slides,
  sliderWidth,
  onLayoutWidth,
  selectedTranslations,
  surahFontStyle,
  onPressSlide,
}) {
  const sliderRef = useRef(null);
  const currentSlideIndexRef = useRef(0);
  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  const sliderWidthRef = useRef(sliderWidth);
  sliderWidthRef.current = sliderWidth;

  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [slideTranslationsMap, setSlideTranslationsMap] = useState({});

  useEffect(() => {
    const sliderTimer = setInterval(() => {
      const total = slidesRef.current?.length || 1;
      const nextIndex = (currentSlideIndexRef.current + 1) % total;
      currentSlideIndexRef.current = nextIndex;
      setCurrentSlideIndex(nextIndex);
      if (sliderRef.current && sliderWidthRef.current > 0) {
        sliderRef.current.scrollTo({
          x: nextIndex * sliderWidthRef.current,
          animated: true,
        });
      }
    }, 6000);
    return () => clearInterval(sliderTimer);
  }, []);

  useEffect(() => {
    const extraIds = selectedTranslations.filter((id) => id !== 'en.sahih');
    const activeSlide = slides[currentSlideIndex];
    if (!extraIds.length || !activeSlide?.surahNumber || !activeSlide?.ayahNumber) return;

    const slideKey = `${activeSlide.surahNumber}:${activeSlide.ayahNumber}`;
    const alreadyFetched = extraIds.every((id) => Boolean(slideTranslationsMap[slideKey]?.[id]));
    if (alreadyFetched) return;

    fetchAyahTranslations(activeSlide.surahNumber, activeSlide.ayahNumber, extraIds)
      .then((res) => {
        if (res && Object.keys(res).length > 0) {
          setSlideTranslationsMap((prev) => ({
            ...prev,
            [slideKey]: {
              ...(prev[slideKey] || {}),
              ...res,
            },
          }));
        }
      })
      .catch(() => { });
  }, [currentSlideIndex, slides, selectedTranslations, slideTranslationsMap]);

  return (
    <View
      style={styles.sliderWrapper}
      onLayout={(e) => {
        const innerWidth = Math.floor(e.nativeEvent.layout.width) - 2;
        if (innerWidth > 0 && Math.abs(innerWidth - sliderWidth) > 0.5) {
          onLayoutWidth(innerWidth);
        }
      }}
    >
      <ScrollView
        ref={sliderRef}
        horizontal
        pagingEnabled
        snapToInterval={sliderWidth}
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const contentOffsetX = e.nativeEvent.contentOffset.x;
          const currentIndex = Math.round(contentOffsetX / (sliderWidth || 1));
          if (currentIndex >= 0 && currentIndex < slides.length) {
            currentSlideIndexRef.current = currentIndex;
            if (currentIndex !== currentSlideIndex) {
              setCurrentSlideIndex(currentIndex);
            }
          }
        }}
        style={{ width: sliderWidth }}
      >
        {slides.map((slide) => (
          <TouchableOpacity
            key={slide.id}
            style={[styles.slideCard, { width: sliderWidth }]}
            activeOpacity={0.9}
            onPress={() => onPressSlide(slide)}
          >
            <View>
              <View style={styles.slideHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                  <View style={[styles.slideBadge, { backgroundColor: slide.badgeColor }]}>
                    <Text style={[styles.slideBadgeText, { color: slide.badgeTextColor }]}>
                      {slide.badge}
                    </Text>
                  </View>
                  <View style={styles.slideRefChip}>
                    <Text style={styles.slideRefChipText}>
                      {slide.surahNumber}:{slide.ayahNumber || 1}
                    </Text>
                  </View>
                </View>
                <View style={[styles.slideIconWrap, { backgroundColor: slide.iconBg }]}>
                  <Ionicons name={slide.icon} size={18} color={slide.iconColor} />
                </View>
              </View>

              <Text style={styles.slideArabicText}>{slide.arabicText}</Text>
              <Text style={styles.slideTitle}>{slide.title}</Text>

              <View style={styles.slideMeaningBox}>
                <Text style={styles.slideMeaningLabel}>Meaning</Text>
                {(() => {
                  const slideKey = `${slide.surahNumber}:${slide.ayahNumber || 1}`;
                  const items = selectedTranslations
                    .map((edId) => {
                      const meta = QURAN_TRANSLATIONS.find((t) => t.id === edId);
                      const textValue =
                        edId === 'en.sahih'
                          ? slide.meaning || slide.subtitle
                          : slideTranslationsMap[slideKey]?.[edId];
                      return textValue ? { edId, meta, textValue } : null;
                    })
                    .filter(Boolean);

                  if (items.length === 0) {
                    return (
                      <Text style={styles.slideMeaningText}>
                        {slide.meaning || slide.subtitle}
                      </Text>
                    );
                  }

                  return items.map(({ edId, meta, textValue }) => (
                    <View key={edId} style={{ marginTop: items.length > 1 ? 4 : 0 }}>
                      {items.length > 1 && meta && (
                        <Text style={styles.slideMeaningLangTag}>{meta.shortLabel}</Text>
                      )}
                      <Text
                        style={[
                          styles.slideMeaningText,
                          meta?.isRTL && {
                            textAlign: 'right',
                            writingDirection: 'rtl',
                            fontFamily: URDU_FONT_FAMILY,
                            fontWeight: 'normal',
                            fontSize: 16.5,
                            lineHeight: 31,
                            includeFontPadding: true,
                          },
                        ]}
                      >
                        {textValue}
                      </Text>
                    </View>
                  ));
                })()}
              </View>
            </View>

            <View style={styles.slideFooterRow}>
              <View style={styles.slideActionBtn}>
                <Text style={styles.slideActionBtnText}>{slide.buttonText}</Text>
                <Ionicons name="arrow-forward" size={14} color="#1b6b3c" style={{ marginLeft: 4 }} />
              </View>
              <View style={styles.slideSurahMetaRow}>
                {(() => {
                  const slideCalligraphy = getSurahCalligraphyProps(slide.surahNumber, surahFontStyle);
                  return (
                    <Text
                      style={[styles.slideCalligraphyName, { fontFamily: slideCalligraphy.fontFamily }]}
                      allowFontScaling={false}
                    >
                      {slideCalligraphy.text}
                    </Text>
                  );
                })()}
                <Text style={styles.slideSurahMeta}>
                  {slide.surahName} ({slide.surahNumber}:{slide.ayahNumber || 1})
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Pagination Dots */}
      <View style={styles.pagination}>
        {slides.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              i === currentSlideIndex && styles.activeDot,
            ]}
          />
        ))}
      </View>
    </View>
  );
});

function QuranScreenComponent({ navigation }) {
  const { width: windowWidth } = useWindowDimensions();
  const [sliderWidth, setSliderWidth] = useState(Math.max(260, windowWidth - 22));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('all'); // all, meccan, medinan, bookmarked
  const [bookmarks, setBookmarks] = useState([]);
  const [lastRead, setLastRead] = useState(null);
  const [surahFontStyle, setSurahFontStyle] = useState(DEFAULT_SURAH_CALLIGRAPHY_FONT);
  const [selectedReciter, setSelectedReciter] = useState(DEFAULT_RECITER_ID);
  const [playWithTranslation, setPlayWithTranslation] = useState(false);
  const playWithTranslationRef = React.useRef(false);
  const selectedReciterRef = React.useRef(DEFAULT_RECITER_ID);
  const sequentialSurahRef = React.useRef(null);
  const isFocusedRef = React.useRef(true);
  const lastArabicReciterRef = React.useRef(DEFAULT_RECITER_ID);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [arabicFontSize, setArabicFontSize] = useState(24);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_QURAN_FONT);
  const [scriptType, setScriptType] = useState(DEFAULT_QURAN_SCRIPT);
  const [showRomanEnglish, setShowRomanEnglish] = useState(false);
  const [tafseerEdition, setTafseerEdition] = useState(DEFAULT_TAFSEER_ID);
  const [mistakesState, setMistakesState] = useState({ words: {}, ayahs: {}, manualCount: 0 });
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMistakesModal, setShowMistakesModal] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [quranOfflineReady, setQuranOfflineReady] = useState(false);

  const refreshOfflineReady = useCallback(async () => {
    try {
      const st = await getOfflineLibraryStatus();
      setQuranOfflineReady(Boolean(st?.quranText?.downloaded));
    } catch (_) {}
  }, []);

  useEffect(() => {
    refreshOfflineReady();
    const unsub = navigation?.addListener?.('focus', refreshOfflineReady);
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [navigation, refreshOfflineReady]);

  // Slider State (Daily rotating Ayahs + Meanings)
  const [slides, setSlides] = useState(() => getDailyQuranSlides());
  const [selectedTranslations, setSelectedTranslations] = useState(DEFAULT_TRANSLATIONS);

  // Audio player state
  const [audioStatus, setAudioStatus] = useState({
    url: null,
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    metadata: null,
  });

  const loadTranslationsPreference = async () => {
    try {
      const tKey = await AsyncStorage.getItem('quran_selected_translations');
      if (tKey) {
        const parsed = JSON.parse(tKey);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSelectedTranslations(parsed);
          return parsed;
        }
      }
    } catch (_) { }
    return DEFAULT_TRANSLATIONS;
  };

  useEffect(() => {
    playWithTranslationRef.current = playWithTranslation;
  }, [playWithTranslation]);

  useEffect(() => {
    selectedReciterRef.current = selectedReciter;
  }, [selectedReciter]);

  const playSequentialAyah = async (seqState) => {
    if (!seqState) return;
    sequentialSurahRef.current = seqState;
    const { surahNumber, surahName, arabicName, ayahNumber, phase } = seqState;
    const arabicReciterId = getArabicQariId(selectedReciterRef.current);
    const arabicMeta = getReciterById(arabicReciterId);
    const trackUrl =
      phase === 'urdu'
        ? getUrduTranslationAyahAudioUrl(surahNumber, ayahNumber)
        : getAyahAudioUrlForReciter(surahNumber, ayahNumber, arabicReciterId);

    if (phase === 'arabic') {
      quranAudioService.preload([getUrduTranslationAyahAudioUrl(surahNumber, ayahNumber)]);
    } else if (ayahNumber < seqState.totalAyahs) {
      quranAudioService.preload([getAyahAudioUrlForReciter(surahNumber, ayahNumber + 1, arabicReciterId)]);
    }

    await quranAudioService.play(trackUrl, {
      surahNumber,
      surahName,
      arabicName,
      ayahNumber,
      phase,
      source: 'quran_list_dual',
      reciter:
        phase === 'urdu'
          ? `Ayah ${ayahNumber}/${seqState.totalAyahs} • Urdu (Jalandhari)`
          : `Ayah ${ayahNumber}/${seqState.totalAyahs} • ${arabicMeta.shortName} + Urdu`,
    });
  };

  useEffect(() => {
    isFocusedRef.current = true;
    loadSavedState();
    loadTranslationsPreference();

    const focusUnsub = navigation?.addListener?.('focus', () => {
      isFocusedRef.current = true;
      loadSavedState();
      loadTranslationsPreference();
    });
    const blurUnsub = navigation?.addListener?.('blur', () => {
      isFocusedRef.current = false;
    });

    // Load live Daily Ayah (cached per day) into Slide 1 so it updates daily with exact meaning
    fetchDailyAyah().then((dailySlide) => {
      if (dailySlide && dailySlide.arabicText && dailySlide.meaning) {
        setSlides((prev) => {
          const rest = prev.slice(1).filter(
            (s) => !(s.surahNumber === dailySlide.surahNumber && s.ayahNumber === dailySlide.ayahNumber)
          );
          return [dailySlide, ...rest.slice(0, 5)];
        });
      }
    }).catch(() => { });

    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (status && typeof status === 'object') {
        setAudioStatus(status);
        if (
          status.isEnded &&
          isFocusedRef.current &&
          status.metadata?.source === 'quran_list_dual' &&
          sequentialSurahRef.current
        ) {
          const cur = sequentialSurahRef.current;
          if (cur.phase === 'arabic' && playWithTranslationRef.current) {
            playSequentialAyah({ ...cur, phase: 'urdu' });
          } else if (cur.ayahNumber < cur.totalAyahs) {
            playSequentialAyah({ ...cur, ayahNumber: cur.ayahNumber + 1, phase: 'arabic' });
          } else {
            sequentialSurahRef.current = null;
          }
        }
      }
    });

    return () => {
      isFocusedRef.current = false;
      if (typeof focusUnsub === 'function') {
        focusUnsub();
      }
      if (typeof blurUnsub === 'function') {
        blurUnsub();
      }
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  const loadSavedState = async () => {
    try {
      const bKey = await AsyncStorage.getItem('quran_bookmarked_surahs');
      if (bKey) {
        const parsed = JSON.parse(bKey);
        if (Array.isArray(parsed)) setBookmarks(parsed);
      }

      const lrKey = await AsyncStorage.getItem('quran_last_read_surah');
      if (lrKey) {
        const parsed = JSON.parse(lrKey);
        if (parsed && typeof parsed === 'object') setLastRead(parsed);
      }

      const sfKey = await AsyncStorage.getItem(SURAH_CALLIGRAPHY_STORAGE_KEY);
      if (sfKey && SURAH_CALLIGRAPHY_FONTS.some((f) => f.id === sfKey)) {
        setSurahFontStyle(sfKey);
      }

      const [recKey, withTransKey, szKey, ffKey, tafKey, mistakes, rate, scKey, romKey] = await Promise.all([
        AsyncStorage.getItem(RECITER_STORAGE_KEY),
        AsyncStorage.getItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY),
        AsyncStorage.getItem('quran_arabic_font_size'),
        AsyncStorage.getItem('quran_arabic_font_family'),
        AsyncStorage.getItem(TAFSEER_EDITION_STORAGE_KEY),
        loadHifzMistakes(),
        quranAudioService.loadSavedPlaybackRate(),
        AsyncStorage.getItem(QURAN_SCRIPT_STORAGE_KEY),
        AsyncStorage.getItem(ROMAN_ENGLISH_STORAGE_KEY),
      ]);

      if (recKey) {
        setSelectedReciter(recKey);
        selectedReciterRef.current = recKey;
        if (recKey !== URDU_AUDIO_TRANSLATION_ID) {
          lastArabicReciterRef.current = recKey;
        }
      }
      if (withTransKey !== null) {
        const enabled = withTransKey === 'true';
        setPlayWithTranslation(enabled);
        playWithTranslationRef.current = enabled;
      }
      if (szKey) {
        const parsedSz = parseInt(szKey, 10);
        if (parsedSz >= 18 && parsedSz <= 40) setArabicFontSize(parsedSz);
      }
      if (ffKey && QURAN_FONTS.some((f) => f.fontFamily === ffKey)) setSelectedFont(ffKey);
      if (tafKey) setTafseerEdition(tafKey);
      if (mistakes) setMistakesState(mistakes);
      if (rate) setPlaybackRate(rate);
      if (scKey === 'uthmani' || scKey === 'indopak') setScriptType(scKey);
      if (romKey !== null) setShowRomanEnglish(romKey === 'true');
    } catch (_) { }
  };

  const updateSurahFontStyle = async (fontId) => {
    setSurahFontStyle(fontId);
    try {
      await AsyncStorage.setItem(SURAH_CALLIGRAPHY_STORAGE_KEY, fontId);
    } catch (_) { }
  };

  const toggleQuranScreenTranslation = async (editionId) => {
    const isCurrentlySelected = selectedTranslations.includes(editionId);
    if (isCurrentlySelected && selectedTranslations.length <= 1) return;
    const updated = isCurrentlySelected
      ? selectedTranslations.filter((id) => id !== editionId)
      : [...selectedTranslations, editionId];
    setSelectedTranslations(updated);
    try {
      await AsyncStorage.setItem('quran_selected_translations', JSON.stringify(updated));
    } catch (_) { }
  };

  const toggleBookmark = async (surahNumber) => {
    const currentBookmarks = Array.isArray(bookmarks) ? bookmarks : [];
    let updated;
    if (currentBookmarks.includes(surahNumber)) {
      updated = currentBookmarks.filter((n) => n !== surahNumber);
    } else {
      updated = [...currentBookmarks, surahNumber];
    }
    setBookmarks(updated);
    try {
      await AsyncStorage.setItem('quran_bookmarked_surahs', JSON.stringify(updated));
    } catch (_) { }
  };

  const handlePlaySurahAudio = async (surah) => {
    if (playWithTranslationRef.current) {
      const isThisDualPlaying =
        audioStatus.metadata?.source === 'quran_list_dual' &&
        Number(audioStatus.metadata?.surahNumber) === Number(surah.number);
      if (isThisDualPlaying && audioStatus.isPlaying) {
        await quranAudioService.pause();
      } else if (isThisDualPlaying && !audioStatus.isPlaying) {
        await quranAudioService.resume();
      } else {
        await playSequentialAyah({
          surahNumber: surah.number,
          surahName: surah.englishName,
          arabicName: surah.name,
          totalAyahs: surah.numberOfAyahs || 7,
          ayahNumber: 1,
          phase: 'arabic',
        });
      }
      return;
    }

    sequentialSurahRef.current = null;
    const audioUrl = getSurahAudioUrl(surah.number, selectedReciter);
    const reciterMeta = getReciterById(selectedReciter);
    if (audioStatus.url === audioUrl && audioStatus.isPlaying) {
      await quranAudioService.pause();
    } else if (audioStatus.url === audioUrl && !audioStatus.isPlaying) {
      await quranAudioService.resume();
    } else {
      await quranAudioService.play(audioUrl, {
        surahNumber: surah.number,
        surahName: surah.englishName,
        arabicName: surah.name,
        reciter: reciterMeta.shortName,
      });
    }
  };

  const handleOpenSlideSurah = (slide) => {
    navigation.navigate('SurahDetail', {
      surahNumber: slide.surahNumber,
      surahName: slide.surahName,
      arabicName: slide.arabicName,
      totalAyahs: slide.totalAyahs,
    });
  };

  const currentBookmarks = Array.isArray(bookmarks) ? bookmarks : [];
  const surahMistakeCountsMap = useMemo(() => {
    const map = {};
    Object.values(mistakesState?.words || {}).forEach((v) => {
      const s = Number(v?.surahNumber);
      if (s) map[s] = (map[s] || 0) + (Number(v?.count) || 1);
    });
    Object.values(mistakesState?.ayahs || {}).forEach((v) => {
      const s = Number(v?.surahNumber);
      if (s) map[s] = (map[s] || 0) + (Number(v?.count) || 1);
    });
    return map;
  }, [mistakesState]);

  const filteredSurahs = useMemo(() => {
    return (SURAHS_LIST || []).filter((surah) => {
      if (selectedFilter === 'meccan' && surah.revelationType !== 'Meccan') return false;
      if (selectedFilter === 'medinan' && surah.revelationType !== 'Medinan') return false;
      if (selectedFilter === 'bookmarked' && !currentBookmarks.includes(surah.number)) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchNumber = String(surah.number) === query;
        const matchEnglish = surah.englishName?.toLowerCase().includes(query);
        const matchTrans = surah.englishNameTranslation?.toLowerCase().includes(query);
        const matchArabic = surah.name?.includes(query);
        return matchNumber || matchEnglish || matchTrans || matchArabic;
      }

      return true;
    });
  }, [selectedFilter, currentBookmarks, searchQuery]);

  const renderSurahItem = useCallback(({ item }) => {
    const audioUrl = getSurahAudioUrl(item.number, selectedReciter);
    const isDualForThisSurah =
      audioStatus.metadata?.source === 'quran_list_dual' &&
      Number(audioStatus.metadata?.surahNumber) === Number(item.number);
    const isThisPlaying =
      (audioStatus.url === audioUrl || isDualForThisSurah) && audioStatus.isPlaying;
    const isThisBuffering =
      (audioStatus.url === audioUrl || isDualForThisSurah) && audioStatus.isBuffering;
    const isBookmarked = currentBookmarks.includes(item.number);
    const surahCalligraphy = getSurahCalligraphyProps(item.number, surahFontStyle);
    const surahMistakeCount = surahMistakeCountsMap[item.number] || 0;

    return (
      <TouchableOpacity
        style={[styles.surahCard, isThisPlaying && styles.surahCardActive]}
        activeOpacity={0.7}
        onPress={() => {
          navigation.navigate('SurahDetail', {
            surahNumber: item.number,
            surahName: item.englishName,
            arabicName: item.name,
            totalAyahs: item.numberOfAyahs,
          });
        }}
      >
        {/* Number Badge */}
        <View style={[styles.numberBadge, isThisPlaying && styles.numberBadgeActive]}>
          <Text style={[styles.numberText, isThisPlaying && styles.numberTextActive]}>
            {item.number}
          </Text>
        </View>

        {/* Surah Info */}
        <View style={styles.surahInfo}>
          <Text style={styles.surahEnglishName}>{item.englishName}</Text>
          <Text style={styles.surahTranslation}>
            {item.englishNameTranslation} • {item.numberOfAyahs} Ayahs
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.typeBadge, item.revelationType === 'Meccan' ? styles.meccanBadge : styles.medinanBadge]}>
              <Text style={styles.typeBadgeText}>{item.revelationType}</Text>
            </View>
            {surahMistakeCount > 0 && (
              <View style={styles.mistakeCountBadge}>
                <Text style={styles.mistakeCountBadgeText}>
                  {surahMistakeCount} Hifz Mark{surahMistakeCount === 1 ? '' : 's'}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Right Section: Calligraphic Surah Name + Actions */}
        <View style={styles.rightSection}>
          <Text
            style={[styles.surahArabicName, { fontFamily: surahCalligraphy.fontFamily }]}
            allowFontScaling={false}
          >
            {surahCalligraphy.text}
          </Text>
          <View style={styles.actionButtonsRow}>
            {/* Bookmark */}
            <TouchableOpacity
              onPress={() => toggleBookmark(item.number)}
              style={styles.iconBtn}
              activeOpacity={0.6}
            >
              <Ionicons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={20}
                color={isBookmarked ? '#d4af37' : '#999'}
              />
            </TouchableOpacity>

            {/* Quick Audio Play Button */}
            <TouchableOpacity
              onPress={() => handlePlaySurahAudio(item)}
              style={[styles.playBtn, isThisPlaying && styles.playBtnActive]}
              activeOpacity={0.7}
            >
              {isThisBuffering ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons
                  name={isThisPlaying ? 'pause' : 'play'}
                  size={16}
                  color={isThisPlaying ? '#fff' : '#1b6b3c'}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  }, [selectedReciter, playWithTranslation, audioStatus.url, audioStatus.isPlaying, audioStatus.isBuffering, audioStatus.metadata, currentBookmarks, surahFontStyle, surahMistakeCountsMap, navigation]);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <DailyQuranSlider
        slides={slides}
        sliderWidth={sliderWidth}
        onLayoutWidth={setSliderWidth}
        selectedTranslations={selectedTranslations}
        surahFontStyle={surahFontStyle}
        onPressSlide={handleOpenSlideSurah}
      />

      {/* Last Read Quick Jump Pill */}
      {!!(lastRead && lastRead.englishName) ? (
        <TouchableOpacity
          style={styles.lastReadPill}
          onPress={() => {
            navigation.navigate('SurahDetail', {
              surahNumber: lastRead.number,
              surahName: lastRead.englishName,
              arabicName: lastRead.arabicName,
            });
          }}
          activeOpacity={0.8}
        >
          <View style={styles.lastReadIconCircle}>
            <Ionicons name="time" size={14} color="#1b6b3c" />
          </View>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.lastReadLabel}>CONTINUE READING</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.lastReadText} numberOfLines={1}>
                Surah {lastRead.englishName}
              </Text>
              {(() => {
                const lastReadCalligraphy = getSurahCalligraphyProps(lastRead.number, surahFontStyle);
                return (
                  <Text
                    style={[styles.lastReadCalligraphy, { fontFamily: lastReadCalligraphy.fontFamily }]}
                    allowFontScaling={false}
                  >
                    {lastReadCalligraphy.text}
                  </Text>
                );
              })()}
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#1b6b3c" />
        </TouchableOpacity>
      ) : null}

      {/* Search Bar + Settings Button */}
      <View style={[styles.searchSection, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
        <View style={[styles.searchInputWrapper, { flex: 1 }]}>
          <Ionicons name="search" size={20} color="#777" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Surah name (e.g. Yasin, Baqarah, 36)..."
            placeholderTextColor="#888"
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.quranSettingsBtn}
          onPress={() => setShowSettingsModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="settings-outline" size={18} color="#1b6b3c" />
        </TouchableOpacity>
      </View>

      {/* Mushaf 15-Line / 13-Line Quick Launch + Settings Row (Commented out)
      <View style={styles.mushafQuickRow}>
        <TouchableOpacity
          style={styles.mushafQuickBtn}
          onPress={() => navigation.navigate('Mushaf', { initialMode: '15' })}
          activeOpacity={0.8}
        >
          <Ionicons name="book-outline" size={16} color="#ffffff" />
          <Text style={styles.mushafQuickBtnText}>15-Line Quran</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.mushafQuickBtnOutline}
          onPress={() => navigation.navigate('Mushaf', { initialMode: '13' })}
          activeOpacity={0.8}
        >
          <Ionicons name="library-outline" size={16} color="#1b6b3c" />
          <Text style={styles.mushafQuickBtnOutlineText}>13-Line Quran</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quranSettingsBtn}
          onPress={() => setShowSettingsModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="settings-outline" size={18} color="#1b6b3c" />
        </TouchableOpacity>
      </View>
      */}

      {/* Quick Audio Mode Strip: Play Quran + Fateh Muhammad Jalandhari Urdu Translation */}
      <TouchableOpacity
        style={[
          styles.lastReadPill,
          {
            marginTop: 8,
            paddingVertical: 9,
            backgroundColor: playWithTranslation ? '#1b6b3c' : '#eef6f0',
            borderColor: playWithTranslation ? '#1b6b3c' : '#c9e2d2',
          },
        ]}
        onPress={async () => {
          const nextEnabled = !playWithTranslation;
          setPlayWithTranslation(nextEnabled);
          playWithTranslationRef.current = nextEnabled;
          try {
            await AsyncStorage.setItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY, nextEnabled ? 'true' : 'false');
          } catch (_) { }
          if (audioStatus.url) {
            sequentialSurahRef.current = null;
            await quranAudioService.stop();
          }
        }}
        activeOpacity={0.8}
      >
        <View
          style={[
            styles.lastReadIconCircle,
            playWithTranslation && { backgroundColor: 'rgba(255,255,255,0.2)' },
          ]}
        >
          <Ionicons
            name={playWithTranslation ? 'volume-high' : 'language-outline'}
            size={15}
            color={playWithTranslation ? '#ffffff' : '#1b6b3c'}
          />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text
            style={[
              styles.lastReadText,
              { fontSize: 12.5 },
              playWithTranslation && { color: '#ffffff' },
            ]}
            numberOfLines={1}
          >
            {playWithTranslation
              ? 'Quran + Urdu Audio ON (Fateh M. Jalandhari)'
              : 'Play With Urdu Translation (Fateh M. Jalandhari)'}
          </Text>
          <Text
            style={[
              styles.lastReadLabel,
              { marginTop: 1 },
              playWithTranslation && { color: '#d9f2e1' },
            ]}
            numberOfLines={1}
          >
            {playWithTranslation
              ? `Plays ${getReciterById(getArabicQariId(selectedReciter)).shortName} + Urdu per Ayah • Tap to turn OFF`
              : `Current: ${getReciterById(selectedReciter).shortName} • Tap to play Tilawat + Urdu`}
          </Text>
        </View>
        <Ionicons
          name={playWithTranslation ? 'checkmark-circle' : 'swap-horizontal'}
          size={18}
          color={playWithTranslation ? '#ffd700' : '#1b6b3c'}
        />
      </TouchableOpacity>

      {/* Full Offline Download Manager (Quran + Hadees + Dua) */}
      <TouchableOpacity
        style={[
          styles.lastReadPill,
          {
            marginTop: 8,
            paddingVertical: 9,
            backgroundColor: quranOfflineReady ? '#eefaf1' : '#f7fbf8',
            borderColor: quranOfflineReady ? '#86efac' : '#c9e2d2',
          },
        ]}
        onPress={() => setShowOfflineModal(true)}
        activeOpacity={0.8}
      >
        <View style={[styles.lastReadIconCircle, quranOfflineReady && { backgroundColor: '#dcfce7' }]}>
          <Ionicons
            name={quranOfflineReady ? 'checkmark-circle' : 'cloud-download-outline'}
            size={15}
            color={quranOfflineReady ? '#166534' : '#1b6b3c'}
          />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text
            style={[styles.lastReadText, { fontSize: 12.5, color: quranOfflineReady ? '#166534' : '#0a3d1f' }]}
            numberOfLines={1}
          >
            {quranOfflineReady
              ? 'Quran Offline Ready (Shared on Device)'
              : 'Download Offline Full Data (Quran • Hadees • Dua)'}
          </Text>
          <Text style={[styles.lastReadLabel, { marginTop: 1 }]} numberOfLines={1}>
            {quranOfflineReady
              ? '114 Surahs saved • Available on all accounts on this phone'
              : 'Download once • Shared across all accounts on this phone'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={quranOfflineReady ? '#166534' : '#1b6b3c'} />
      </TouchableOpacity>

      {/* Noorani Qaida & Aasan Tajweed Quick Access */}
      <TouchableOpacity
        style={[
          styles.lastReadPill,
          {
            marginTop: 8,
            paddingVertical: 9,
            backgroundColor: '#fef9ec',
            borderColor: '#edd79a',
          },
        ]}
        onPress={() => navigation.navigate('NooraniQaida')}
        activeOpacity={0.8}
      >
        <View style={[styles.lastReadIconCircle, { backgroundColor: '#f6e8be' }]}>
          <Ionicons name="school-outline" size={15} color="#8f680d" />
        </View>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.lastReadText, { fontSize: 12.5, color: '#6b4e09', flexShrink: 1 }]} numberOfLines={1}>
              Noorani Qaida & Aasan Tajweed
            </Text>
            <View
              style={{
                backgroundColor: '#fef3c7',
                borderColor: '#f59e0b',
                borderWidth: 1,
                borderRadius: 6,
                paddingHorizontal: 5,
                paddingVertical: 1,
              }}
            >
              <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#92400e' }}>SOON</Text>
            </View>
          </View>
          <Text style={[styles.lastReadLabel, { marginTop: 1, color: '#7c6222' }]} numberOfLines={1}>
            Coming Soon • نورانی قاعدہ جلد آ رہا ہے
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#8f680d" />
      </TouchableOpacity>

      {/* Filter Tabs */}
      <View style={styles.filtersContainer}>
        {[
          { key: 'all', label: 'All 114' },
          { key: 'meccan', label: 'Meccan' },
          { key: 'medinan', label: 'Medinan' },
          { key: 'bookmarked', label: `Saved (${currentBookmarks.length})` },
        ].map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, selectedFilter === f.key && styles.filterChipActive]}
            onPress={() => setSelectedFilter(f.key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, selectedFilter === f.key && styles.filterChipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {getTotalMistakeCount(mistakesState) > 0 && (
        <TouchableOpacity
          style={styles.totalMistakesTip}
          onPress={() => setShowMistakesModal(true)}
          activeOpacity={0.75}
        >
          <Ionicons name="alert-circle" size={14} color="#dc2626" />
          <Text style={styles.totalMistakesTipText}>
            {getTotalMistakeCount(mistakesState)} Hifz mistake{getTotalMistakeCount(mistakesState) === 1 ? '' : 's'} counted & saved (Tap to view)
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Surahs List with Top Slider Header */}
      <FlatList
        data={filteredSurahs}
        keyExtractor={(item) => String(item.number)}
        renderItem={renderSurahItem}
        ListHeaderComponent={renderHeader()}
        contentContainerStyle={[styles.listContent, audioStatus?.url ? { paddingBottom: 110 } : null]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={true}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="search-outline" size={48} color="#ccc" />
            <Text style={styles.emptyText}>No Surahs match "{searchQuery}"</Text>
          </View>
        }
      />

      {/* Floating Bottom Mini Player with Seek Slider */}
      {!!audioStatus?.url ? (
        <View style={styles.miniPlayer}>
          {/* Progress Seek Slider on top */}
          <View style={styles.miniPlayerSliderRow}>
            <Text style={styles.miniPlayerTimeText}>{formatTime(audioStatus.currentTime)}</Text>
            <View style={{ flex: 1, marginHorizontal: 8 }}>
              <CustomSlider
                value={audioStatus.currentTime || 0}
                minimumValue={0}
                maximumValue={audioStatus.duration > 0 ? audioStatus.duration : 100}
                onSlidingComplete={(val) => {
                  quranAudioService.seek(val);
                }}
                minimumTrackTintColor="#1b6b3c"
                maximumTrackTintColor="#e2e8f0"
                thumbTintColor="#1b6b3c"
                thumbSize={12}
                trackHeight={3}
                style={{ height: 16 }}
              />
            </View>
            <Text style={styles.miniPlayerTimeText}>{formatTime(audioStatus.duration)}</Text>
          </View>

          {/* Mini Player Body */}
          <View style={styles.miniPlayerBody}>
            <View style={styles.miniPlayerInfo}>
              <View style={styles.miniPlayerIcon}>
                <Ionicons name="musical-notes" size={18} color="#1b6b3c" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.miniPlayerTitle} numberOfLines={1}>
                    Surah {audioStatus.metadata?.surahName || 'Recitation'}
                  </Text>
                  {audioStatus.metadata?.surahNumber ? (() => {
                    const miniCalligraphy = getSurahCalligraphyProps(audioStatus.metadata.surahNumber, surahFontStyle);
                    return (
                      <Text
                        style={[styles.miniCalligraphyName, { fontFamily: miniCalligraphy.fontFamily }]}
                        allowFontScaling={false}
                      >
                        {miniCalligraphy.text}
                      </Text>
                    );
                  })() : null}
                </View>
                <Text style={styles.miniPlayerSubtitle} numberOfLines={1}>
                  {audioStatus.metadata?.reciter || 'Sheikh Mishary Alafasy'}
                </Text>
              </View>
            </View>

            <View style={styles.miniPlayerControls}>
              <TouchableOpacity
                onPress={() => {
                  if (audioStatus.isPlaying) {
                    quranAudioService.pause();
                  } else {
                    quranAudioService.resume();
                  }
                }}
                style={styles.miniPlayBtn}
                activeOpacity={0.7}
              >
                {audioStatus.isBuffering ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons
                    name={audioStatus.isPlaying ? 'pause' : 'play'}
                    size={18}
                    color="#fff"
                  />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => quranAudioService.stop()}
                style={styles.miniCloseBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={20} color="#777" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      {/* Unified Quran Settings Modal */}
      <QuranSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        arabicFontSize={arabicFontSize}
        onFontSliderChange={(val) => setArabicFontSize(val)}
        onUpdateFontSize={async (val) => {
          setArabicFontSize(val);
          try {
            await AsyncStorage.setItem('quran_arabic_font_size', String(val));
          } catch (_) { }
        }}
        selectedFont={selectedFont}
        onUpdateFont={async (ff) => {
          setSelectedFont(ff);
          try {
            await AsyncStorage.setItem('quran_arabic_font_family', ff);
          } catch (_) { }
        }}
        scriptType={scriptType}
        onUpdateScriptType={async (sc) => {
          setScriptType(sc);
          const nextFont = sc === 'uthmani' ? 'Amiri-Regular' : 'IndoPak-Nastaleeq';
          setSelectedFont(nextFont);
          try {
            await AsyncStorage.setItem(QURAN_SCRIPT_STORAGE_KEY, sc);
            await AsyncStorage.setItem('quran_arabic_font_family', nextFont);
          } catch (_) { }
        }}
        showRomanEnglish={showRomanEnglish || selectedTranslations.includes('en.transliteration')}
        onUpdateRomanEnglish={async (nextVal) => {
          const enabled = Boolean(nextVal);
          setShowRomanEnglish(enabled);
          try {
            await AsyncStorage.setItem(ROMAN_ENGLISH_STORAGE_KEY, enabled ? 'true' : 'false');
          } catch (_) { }
          const hasTranslit = selectedTranslations.includes('en.transliteration');
          if ((enabled && !hasTranslit) || (!enabled && hasTranslit && selectedTranslations.length > 1)) {
            await toggleQuranScreenTranslation('en.transliteration');
          }
        }}
        surahFontStyle={surahFontStyle}
        onUpdateSurahFontStyle={updateSurahFontStyle}
        selectedReciter={selectedReciter}
        onUpdateReciter={async (recId) => {
          setSelectedReciter(recId);
          selectedReciterRef.current = recId;
          try {
            await AsyncStorage.setItem(RECITER_STORAGE_KEY, recId);
          } catch (_) { }
        }}
        playWithTranslation={playWithTranslation}
        onUpdatePlayWithTranslation={async (nextVal) => {
          const enabled = Boolean(nextVal);
          setPlayWithTranslation(enabled);
          playWithTranslationRef.current = enabled;
          try {
            await AsyncStorage.setItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY, enabled ? 'true' : 'false');
          } catch (_) { }
        }}
        playbackRate={playbackRate}
        onUpdatePlaybackRate={async (spd) => {
          setPlaybackRate(spd);
          await quranAudioService.setPlaybackRate(spd);
        }}
        selectedTranslations={selectedTranslations}
        onToggleTranslation={toggleQuranScreenTranslation}
        tafseerEdition={tafseerEdition}
        onUpdateTafseerEdition={async (ed) => {
          setTafseerEdition(ed);
          try {
            await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
          } catch (_) { }
        }}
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
        }}
        onJumpToMistake={(item) => {
          setShowMistakesModal(false);
          const surahMeta = SURAHS_LIST.find((s) => s.number === Number(item.surahNumber));
          if (surahMeta) {
            navigation.navigate('SurahDetail', {
              surahNumber: surahMeta.number,
              surahName: surahMeta.englishName,
              arabicName: surahMeta.name,
              totalAyahs: surahMeta.numberOfAyahs,
            });
          }
        }}
      />

      <OfflineLibraryModal
        visible={showOfflineModal}
        onClose={() => {
          setShowOfflineModal(false);
          refreshOfflineReady();
        }}
        selectedTafseerId={tafseerEdition}
        onStatusUpdated={(st) => {
          setQuranOfflineReady(Boolean(st?.quranText?.downloaded));
        }}
      />
    </View>
  );
}

export default function QuranScreen(props) {
  return (
    <ErrorBoundary title="Quran Screen Error">
      <QuranScreenComponent {...props} />
    </ErrorBoundary>
  );
}
