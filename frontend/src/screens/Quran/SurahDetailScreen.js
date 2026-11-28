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
  SURAH_CALLIGRAPHY_FONTS,
  DEFAULT_SURAH_CALLIGRAPHY_FONT,
  SURAH_CALLIGRAPHY_STORAGE_KEY,
  getSurahCalligraphyProps,
  toArabicDigits,
} from '../../constants/fonts';
import Toast from 'react-native-toast-message';
import ErrorBoundary from '../../components/ErrorBoundary';
import CustomSlider from '../../components/CustomSlider';

function SurahDetailScreenComponent({ route, navigation }) {
  const surahNumber = route?.params?.surahNumber || 1;
  const surahName = route?.params?.surahName || 'Al-Fatihah';
  const arabicName = route?.params?.arabicName || 'الفَاتِحَة';

  const [surahData, setSurahData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('ayahs'); // 'ayahs' | 'fullSurah'
  const [arabicFontSize, setArabicFontSize] = useState(24);
  const [sliderFontSize, setSliderFontSize] = useState(24);
  const fontSizeDebounceRef = useRef(null);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_QURAN_FONT);
  const [surahFontStyle, setSurahFontStyle] = useState(DEFAULT_SURAH_CALLIGRAPHY_FONT);
  const [selectedTranslations, setSelectedTranslations] = useState(DEFAULT_TRANSLATIONS);
  const [loadingTranslations, setLoadingTranslations] = useState(false);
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

  const fullSurahAudioUrl = getSurahAudioUrl(surahNumber);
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

  // Helper to get ayah audio URL with fallback for Surah 1 and offline data
  const getAyahAudioUrl = (ayah) => {
    const ayahGlobalNum = ayah?.number || (Number(surahNumber) === 1 ? ayah?.numberInSurah : ayah?.numberInSurah);
    return `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${ayahGlobalNum}.mp3`;
  };

  // Play an ayah by object and scroll to it
  const playAyah = async (ayah) => {
    if (!ayah) return;
    const ayahAudioUrl = getAyahAudioUrl(ayah);
    setPlayingAyahNumber(ayah.numberInSurah);
    playingAyahNumberRef.current = ayah.numberInSurah;

    const ayahs = surahDataRef.current?.ayahs || [];
    const idx = ayahs.findIndex((a) => a.numberInSurah === ayah.numberInSurah);
    if (idx !== -1) {
      scrollAyahIntoView(idx);
      if (idx + 1 < ayahs.length) {
        quranAudioService.preload(getAyahAudioUrl(ayahs[idx + 1]));
      }
    }

    await quranAudioService.play(ayahAudioUrl, {
      surahNumber,
      ayahNumber: ayah.numberInSurah,
      ayahText: ayah.text,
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
        if (num >= 18 && num <= 40) {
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
    } catch (_) { }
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
    try {
      const data = await fetchSurahDetails(surahNumber, translationIds);
      setSurahData(data);
      surahDataRef.current = data;
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Network Error',
        text2: 'Could not load Surah text. Please check your internet connection.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSavedTranslations().then((savedIds) => {
      loadSurah(savedIds);
    });
    saveLastRead();
    loadSavedFontSize();
    loadSavedFont();

    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (status && typeof status === 'object') {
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
        reciter: 'Sheikh Mishary Rashid Alafasy',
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
    await quranAudioService.play('https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3', {
      surahNumber,
      ayahNumber: 0,
      ayahText: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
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

    return (
      <View style={[styles.ayahCard, isThisAyahActive && styles.ayahCardActive]}>
        {/* Ayah Header Bar */}
        <View style={styles.ayahHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.ayahBadge, isThisAyahActive && styles.ayahBadgeActive]}>
              <Text style={[styles.ayahBadgeText, isThisAyahActive && styles.ayahBadgeTextActive]}>
                {item.numberInSurah}
              </Text>
            </View>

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

        {/* Arabic Ayah Text with synchronized word-by-word visual change when audio plays */}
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
                return (
                  <Text
                    key={`w-${item.numberInSurah}-${wIdx}`}
                    style={[
                      styles.wordText,
                      isWordActive && styles.wordTextActive,
                    ]}
                  >
                    {word}{' '}
                  </Text>
                );
              })}
              <Text style={[styles.ayahEndSymbol, { fontFamily: selectedFont, fontSize: arabicFontSize * 0.85 }]}>
                ۝{toArabicDigits(item.numberInSurah)}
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

      {/* Quick Play & View Mode Action Row */}
      <View style={styles.audioModesRow}>
        <TouchableOpacity
          style={[
            styles.audioModeBtn,
            viewMode === 'ayahs' && styles.audioModeBtnActive,
          ]}
          onPress={() => {
            setViewMode('ayahs');
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name="list-circle"
            size={18}
            color={viewMode === 'ayahs' ? '#0a3d1f' : '#ffffff'}
          />
          <Text
            style={[
              styles.audioModeBtnText,
              viewMode === 'ayahs' && styles.audioModeBtnTextActive,
            ]}
          >
            Ayah-by-Ayah
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.audioModeBtnOutline,
            viewMode === 'fullSurah' && styles.audioModeBtnOutlineActive,
          ]}
          onPress={async () => {
            setViewMode('fullSurah');
            if (!isFullSurahPlaying && audioStatus.url !== fullSurahAudioUrl) {
              await handleToggleFullSurahAudio();
            }
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name={isFullSurahPlaying ? 'volume-high' : 'book'}
            size={16}
            color={viewMode === 'fullSurah' ? '#ffd700' : '#1b6b3c'}
          />
          <Text
            style={[
              styles.audioModeBtnOutlineText,
              viewMode === 'fullSurah' && styles.audioModeBtnOutlineTextActive,
            ]}
          >
            {viewMode === 'fullSurah' ? 'Showing Full Surah' : 'Show Full Surah'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Bismillah Header (except Surah Al-Fatihah 1 and Surah At-Tawbah 9) */}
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

      {/* Arabic Font Size, Font Style & Multiple Translations Card */}
      <View style={styles.fontSizeCard}>
        <View style={styles.fontSizeHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="text-outline" size={16} color="#1b6b3c" />
            <Text style={styles.fontSizeTitle}>Arabic Text Size</Text>
          </View>
          <View style={styles.fontSizeBadge}>
            <Text style={styles.fontSizeBadgeText}>{sliderFontSize}px</Text>
          </View>
        </View>

        <View style={styles.fontSizeSliderRow}>
          <TouchableOpacity
            style={styles.fontStepperBtn}
            onPress={() => updateFontSize(Math.max(18, sliderFontSize - 2))}
            activeOpacity={0.7}
          >
            <Text style={styles.fontStepperText}>A-</Text>
          </TouchableOpacity>

          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <CustomSlider
              value={sliderFontSize}
              minimumValue={18}
              maximumValue={38}
              step={2}
              onValueChange={handleFontSliderChange}
              onSlidingComplete={updateFontSize}
              minimumTrackTintColor="#1b6b3c"
              maximumTrackTintColor="#dce5df"
              thumbTintColor="#1b6b3c"
              thumbSize={20}
              trackHeight={5}
            />
          </View>

          <TouchableOpacity
            style={styles.fontStepperBtn}
            onPress={() => updateFontSize(Math.min(38, sliderFontSize + 2))}
            activeOpacity={0.7}
          >
            <Text style={styles.fontStepperText}>A+</Text>
          </TouchableOpacity>
        </View>

        {/* Quran Typography Font Selector */}
        <View style={styles.fontFamilySection}>
          <View style={styles.fontFamilyHeader}>
            <Ionicons name="color-wand-outline" size={14} color="#1b6b3c" />
            <Text style={styles.fontFamilyTitle}>Quran Font Style</Text>
          </View>

          <View style={styles.fontFamilyChipsRow}>
            {QURAN_FONTS.map((font) => {
              const isSelected = selectedFont === font.fontFamily;
              return (
                <TouchableOpacity
                  key={font.id}
                  style={[
                    styles.fontFamilyChip,
                    isSelected && styles.fontFamilyChipActive,
                  ]}
                  onPress={() => updateFont(font.fontFamily)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.fontFamilyChipText,
                      isSelected && styles.fontFamilyChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {font.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Surah Name Calligraphy Font Selector */}
        <View style={styles.fontFamilySection}>
          <View style={styles.fontFamilyHeader}>
            <Ionicons name="sparkles-outline" size={14} color="#1b6b3c" />
            <Text style={styles.fontFamilyTitle}>Surah Name Calligraphy</Text>
          </View>

          <View style={styles.fontFamilyChipsRow}>
            {SURAH_CALLIGRAPHY_FONTS.map((font) => {
              const isSelected = surahFontStyle === font.id;
              return (
                <TouchableOpacity
                  key={font.id}
                  style={[
                    styles.fontFamilyChip,
                    isSelected && styles.fontFamilyChipActive,
                  ]}
                  onPress={() => updateSurahFontStyle(font.id)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.fontFamilyChipText,
                      isSelected && styles.fontFamilyChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {font.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Multi-Select Translations Selector */}
        <View style={styles.fontFamilySection}>
          <View style={styles.translationsHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="language-outline" size={14} color="#1b6b3c" />
              <Text style={styles.fontFamilyTitle}>
                Translations ({selectedTranslations.length} active)
              </Text>
            </View>
            {loadingTranslations && (
              <ActivityIndicator size="small" color="#1b6b3c" />
            )}
          </View>

          <View style={styles.translationsChipsWrap}>
            {QURAN_TRANSLATIONS.map((tr) => {
              const isSelected = selectedTranslations.includes(tr.id);
              return (
                <TouchableOpacity
                  key={tr.id}
                  style={[
                    styles.translationChip,
                    isSelected && styles.translationChipActive,
                  ]}
                  onPress={() => toggleTranslation(tr.id)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                    size={13}
                    color={isSelected ? '#1b6b3c' : '#888'}
                  />
                  <Text
                    style={[
                      styles.translationChipText,
                      isSelected && styles.translationChipTextActive,
                    ]}
                  >
                    {tr.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </View>
    );
  };

return (
  <View style={styles.container}>
    {/* Top Audio Player Banner with Progress Seek Slider */}
    <View style={styles.topPlayerBar}>
      <View style={styles.playerTopRow}>
        <View style={styles.playerMeta}>
          <Text style={styles.playerTitle} numberOfLines={1}>
            {viewMode === 'fullSurah'
              ? playingAyahNumber !== null
                ? `Surah ${surahNumber} • Ayah ${playingAyahNumber} of ${surahData?.numberOfAyahs || surahData?.ayahs?.length || ''}`
                : `Surah ${surahNumber}: ${surahName} (${surahData?.numberOfAyahs || surahData?.ayahs?.length || ''} Ayahs)`
              : playingAyahNumber !== null
                ? `Surah ${surahNumber} • Ayah ${playingAyahNumber} of ${surahData?.numberOfAyahs || surahData?.ayahs?.length || ''}`
                : `Surah ${surahNumber}: ${surahName} • Mishary Alafasy`}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 6 }}>
              <Text style={styles.playerSubtitle} numberOfLines={1}>
                {viewMode === 'fullSurah'
                  ? playingAyahNumber !== null
                    ? audioStatus.isPlaying
                      ? `Reciting Ayah ${playingAyahNumber} • Surah ${surahNumber}`
                      : `Ayah ${playingAyahNumber} paused • Surah ${surahNumber}`
                    : isFullSurahPlaying
                      ? `Playing Surah ${surahNumber} (${surahName}) • Full Recitation`
                      : `Surah ${surahNumber} • Full Mushaf View`
                  : playingAyahNumber !== null
                    ? audioStatus.isPlaying
                      ? `Reciting Ayah ${playingAyahNumber} of ${surahData?.numberOfAyahs || ''} • Surah ${surahNumber}`
                      : `Ayah ${playingAyahNumber} paused • Surah ${surahNumber}`
                    : audioStatus.url === fullSurahAudioUrl
                      ? isFullSurahPlaying
                        ? `Playing Surah ${surahNumber} Full Recitation`
                        : 'Audio paused'
                      : 'Sheikh Mishary Alafasy'}
              </Text>
          </View>
        </View>

        <View style={styles.audioControlsRow}>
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

    {/* Surah Content */}
    {loading ? (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1b6b3c" />
        <Text style={{ marginTop: 12, color: '#555' }}>Loading Surah {surahName}...</Text>
      </View>
    ) : viewMode === 'fullSurah' ? (
      <ScrollView
        contentContainerStyle={styles.fullSurahScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderSurahHeader()}

        {/* Full Surah Continuous Mushaf Text Card */}
        <View style={styles.mushafCard}>
          <View style={styles.mushafHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="book-outline" size={16} color="#1b6b3c" />
              <Text style={styles.mushafCardTitle} numberOfLines={1}>
                Surah {surahNumber} • Ayahs 1–{surahData?.numberOfAyahs || surahData?.ayahs?.length || ''}
              </Text>
            </View>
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
                {isFullSurahPlaying ? 'Playing' : 'Play Full Audio'}
              </Text>
            </TouchableOpacity>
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
              const words = cleanText.trim().split(/\s+/);
              const isAyahActive = playingAyahNumber === ayah.numberInSurah;
              const isAyahPlaying = isAyahActive && audioStatus.isPlaying;
              const activeWordIdx = (isAyahPlaying && audioStatus.duration > 0)
                ? getActiveWordIndex(words, audioStatus.currentTime || 0, audioStatus.duration || 1)
                : -1;

              return (
                <React.Fragment key={`full-ayah-${ayah.numberInSurah}`}>
                  <Text
                    style={[
                      styles.continuousAyahSpan,
                      isAyahActive && styles.continuousAyahActive,
                    ]}
                    onPress={() => handlePlayAyahAudio(ayah)}
                  >
                    {words.map((word, wIdx) => {
                      const isWordActive = wIdx === activeWordIdx;
                      return (
                        <Text
                          key={`fw-${ayah.numberInSurah}-${wIdx}`}
                          style={[
                            styles.wordText,
                            isWordActive && styles.wordTextActive,
                          ]}
                        >
                          {word}{' '}
                        </Text>
                      );
                    })}
                  </Text>
                  <Text
                    style={[
                      styles.ayahEndSymbol,
                      { fontFamily: selectedFont, fontSize: (arabicFontSize + 2) * 0.85 },
                      isAyahActive && { color: '#0a3d1f' },
                    ]}
                    onPress={() => handlePlayAyahAudio(ayah)}
                  >
                    ۝{toArabicDigits(ayah.numberInSurah)}{' '}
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

          {(surahData?.ayahs || []).map((ayah) => (
            <View key={`trans-${ayah.numberInSurah}`} style={styles.translationRowItem}>
              <View style={styles.translationAyahBadge}>
                <Text style={styles.translationAyahBadgeText} numberOfLines={1}>
                  {surahNumber}:{ayah.numberInSurah}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                {renderAyahTranslations(ayah, false)}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    ) : (
      <FlatList
        ref={flatListRef}
        data={surahData?.ayahs || []}
        keyExtractor={(item) => String(item.numberInSurah)}
        renderItem={renderAyahItem}
        extraData={`${playingAyahNumber}-${Math.floor((audioStatus.currentTime || 0) * 12)}-${audioStatus.isPlaying}-${selectedFont}-${arabicFontSize}-${selectedTranslations.join(',')}-${loadingTranslations}`}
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
    textAlign: 'right',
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
    paddingHorizontal: 10,
    paddingBottom: 60,
  },
  mushafCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginTop: 14,
    borderWidth: 1.5,
    borderColor: '#cce2d4',
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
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
    textAlign: 'right',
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
});
