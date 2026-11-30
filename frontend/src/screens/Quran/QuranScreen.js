import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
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
} from '../../constants/fonts';
import {
  DEFAULT_RECITER_ID,
  RECITER_STORAGE_KEY,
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
  getSurahMistakeCount,
  getTotalMistakeCount,
} from '../../services/hifzStorageService';
import QuranSettingsModal from '../../components/QuranSettingsModal';
import HifzMistakesModal from '../../components/HifzMistakesModal';
import ErrorBoundary from '../../components/ErrorBoundary';
import CustomSlider from '../../components/CustomSlider';

function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function QuranScreenComponent({ navigation }) {
  const { width: windowWidth } = useWindowDimensions();
  const [sliderWidth, setSliderWidth] = useState(Math.max(260, windowWidth - 22));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('all'); // all, meccan, medinan, bookmarked
  const [bookmarks, setBookmarks] = useState([]);
  const [lastRead, setLastRead] = useState(null);
  const [surahFontStyle, setSurahFontStyle] = useState(DEFAULT_SURAH_CALLIGRAPHY_FONT);
  const [selectedReciter, setSelectedReciter] = useState(DEFAULT_RECITER_ID);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [arabicFontSize, setArabicFontSize] = useState(24);
  const [selectedFont, setSelectedFont] = useState(DEFAULT_QURAN_FONT);
  const [scriptType, setScriptType] = useState(DEFAULT_QURAN_SCRIPT);
  const [showRomanEnglish, setShowRomanEnglish] = useState(false);
  const [tafseerEdition, setTafseerEdition] = useState(DEFAULT_TAFSEER_ID);
  const [mistakesState, setMistakesState] = useState({ words: {}, ayahs: {}, manualCount: 0 });
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMistakesModal, setShowMistakesModal] = useState(false);

  // Slider State (Daily rotating Ayahs + Meanings)
  const [slides, setSlides] = useState(() => getDailyQuranSlides());
  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  const [selectedTranslations, setSelectedTranslations] = useState(DEFAULT_TRANSLATIONS);
  const [slideTranslationsMap, setSlideTranslationsMap] = useState({});
  const sliderRef = useRef(null);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const currentSlideIndexRef = useRef(0);
  const sliderWidthRef = useRef(sliderWidth);
  sliderWidthRef.current = sliderWidth;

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
    } catch (_) {}
    return DEFAULT_TRANSLATIONS;
  };

  useEffect(() => {
    loadSavedState();
    loadTranslationsPreference();

    const focusUnsub = navigation?.addListener?.('focus', () => {
      loadSavedState();
      loadTranslationsPreference();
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
    }).catch(() => {});

    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (status && typeof status === 'object') {
        setAudioStatus(status);
      }
    });

    // Auto-advance the slider every 4 seconds using exact measured width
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
    }, 4000);

    return () => {
      clearInterval(sliderTimer);
      if (typeof focusUnsub === 'function') {
        focusUnsub();
      }
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  // Load extra selected translations for the active slide so slider reflects multiple translations too
  useEffect(() => {
    const extraIds = selectedTranslations.filter((id) => id !== 'en.sahih');
    const activeSlide = slides[currentSlideIndex];
    if (!extraIds.length || !activeSlide?.surahNumber || !activeSlide?.ayahNumber) return;

    const slideKey = `${activeSlide.surahNumber}:${activeSlide.ayahNumber}`;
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
      .catch(() => {});
  }, [currentSlideIndex, slides, selectedTranslations]);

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

      const [recKey, szKey, ffKey, tafKey, mistakes, rate, scKey, romKey] = await Promise.all([
        AsyncStorage.getItem(RECITER_STORAGE_KEY),
        AsyncStorage.getItem('quran_arabic_font_size'),
        AsyncStorage.getItem('quran_arabic_font_family'),
        AsyncStorage.getItem(TAFSEER_EDITION_STORAGE_KEY),
        loadHifzMistakes(),
        quranAudioService.loadSavedPlaybackRate(),
        AsyncStorage.getItem(QURAN_SCRIPT_STORAGE_KEY),
        AsyncStorage.getItem(ROMAN_ENGLISH_STORAGE_KEY),
      ]);

      if (recKey) setSelectedReciter(recKey);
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
    } catch (_) {}
  };

  const updateSurahFontStyle = async (fontId) => {
    setSurahFontStyle(fontId);
    try {
      await AsyncStorage.setItem(SURAH_CALLIGRAPHY_STORAGE_KEY, fontId);
    } catch (_) {}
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
    } catch (_) {}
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
    } catch (_) {}
  };

  const handlePlaySurahAudio = async (surah) => {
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
  const filteredSurahs = (SURAHS_LIST || []).filter((surah) => {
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

  const renderSurahItem = ({ item }) => {
    const audioUrl = getSurahAudioUrl(item.number, selectedReciter);
    const isThisPlaying = audioStatus.url === audioUrl && audioStatus.isPlaying;
    const isThisBuffering = audioStatus.url === audioUrl && audioStatus.isBuffering;
    const isBookmarked = currentBookmarks.includes(item.number);
    const surahCalligraphy = getSurahCalligraphyProps(item.number, surahFontStyle);
    const surahMistakeCount = getSurahMistakeCount(mistakesState, item.number);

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
  };

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      {/* Top Slider Card */}
      <View
        style={styles.sliderWrapper}
        onLayout={(e) => {
          const innerWidth = Math.floor(e.nativeEvent.layout.width) - 2; // subtract 1px border on left & right
          if (innerWidth > 0 && Math.abs(innerWidth - sliderWidth) > 0.5) {
            setSliderWidth(innerWidth);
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
              onPress={() => handleOpenSlideSurah(slide)}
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
                            meta?.isRTL && { textAlign: 'right', writingDirection: 'rtl' },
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

      {/* Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchInputWrapper}>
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
      </View>

      {/* Mushaf 15-Line / 13-Line Quick Launch + Settings Row */}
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
          <Ionicons name="bookmark" size={13} color="#dc2626" />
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
          } catch (_) {}
        }}
        selectedFont={selectedFont}
        onUpdateFont={async (ff) => {
          setSelectedFont(ff);
          try {
            await AsyncStorage.setItem('quran_arabic_font_family', ff);
          } catch (_) {}
        }}
        scriptType={scriptType}
        onUpdateScriptType={async (sc) => {
          setScriptType(sc);
          const nextFont = sc === 'uthmani' ? 'Amiri-Regular' : 'IndoPak-Nastaleeq';
          setSelectedFont(nextFont);
          try {
            await AsyncStorage.setItem(QURAN_SCRIPT_STORAGE_KEY, sc);
            await AsyncStorage.setItem('quran_arabic_font_family', nextFont);
          } catch (_) {}
        }}
        showRomanEnglish={showRomanEnglish || selectedTranslations.includes('en.transliteration')}
        onUpdateRomanEnglish={async (nextVal) => {
          const enabled = Boolean(nextVal);
          setShowRomanEnglish(enabled);
          try {
            await AsyncStorage.setItem(ROMAN_ENGLISH_STORAGE_KEY, enabled ? 'true' : 'false');
          } catch (_) {}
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
        onToggleTranslation={toggleQuranScreenTranslation}
        tafseerEdition={tafseerEdition}
        onUpdateTafseerEdition={async (ed) => {
          setTafseerEdition(ed);
          try {
            await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
          } catch (_) {}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f6f9f7' },
  headerContainer: { paddingBottom: 6 },

  // Top Slider Card (full equal width aligned with all cards below)
  sliderWrapper: {
    width: '100%',
    marginTop: 12,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e8efe9',
  },
  slideCard: {
    padding: 16,
    minHeight: 245,
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
  },
  slideHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  slideBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  slideBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  slideRefChip: {
    backgroundColor: '#f1f6f3',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#dce8e0',
  },
  slideRefChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  slideIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  slideArabicText: {
    width: '100%',
    fontSize: 20,
    color: '#0a3d1f',
    textAlign: 'right',
    writingDirection: 'rtl',
    paddingTop: 8,
    paddingBottom: 6,
    lineHeight: 50,
    fontFamily: 'IndoPak-Nastaleeq',
  },
  slideTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1b6b3c',
    marginTop: 4,
    lineHeight: 21,
  },
  slideMeaningBox: {
    marginTop: 6,
    backgroundColor: '#f6faf7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#1b6b3c',
  },
  slideMeaningLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1b6b3c',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  slideMeaningLangTag: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1b6b3c',
    marginBottom: 1,
  },
  slideMeaningText: {
    fontSize: 12.5,
    color: '#374151',
    lineHeight: 18,
  },
  slideFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f0f5f1',
  },
  slideActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eaf5ee',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  slideActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  slideSurahMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  slideCalligraphyName: {
    fontSize: 22,
    lineHeight: 34,
    color: '#0a3d1f',
    includeFontPadding: false,
  },
  slideSurahMeta: {
    fontSize: 11,
    color: '#777',
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 10,
    paddingTop: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#d8e4db',
    marginHorizontal: 3,
  },
  activeDot: {
    backgroundColor: '#1b6b3c',
    width: 16,
  },

  // Last Read Pill
  lastReadPill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cce2d4',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 2,
  },
  lastReadIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#eaf4ee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lastReadLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#888',
    letterSpacing: 0.5,
  },
  lastReadText: {
    color: '#0a3d1f',
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  lastReadCalligraphy: {
    color: '#1b6b3c',
    fontSize: 22,
    lineHeight: 32,
    includeFontPadding: false,
  },

  // Search Section
  searchSection: { width: '100%', paddingTop: 12, paddingBottom: 6 },
  searchInputWrapper: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e1e8e4',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#333' },

  // Filters
  filtersContainer: {
    width: '100%',
    flexDirection: 'row',
    paddingVertical: 8,
    gap: 8,
  },
  filterChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  filterChipActive: { backgroundColor: '#1b6b3c', borderColor: '#1b6b3c' },
  filterChipText: { fontSize: 12, color: '#555', fontWeight: '600' },
  filterChipTextActive: { color: '#ffffff' },
  calligraphyBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 6,
    paddingHorizontal: 2,
    gap: 8,
  },
  mushafQuickRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 2,
  },
  mushafQuickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1b6b3c',
    paddingVertical: 10,
    borderRadius: 12,
  },
  mushafQuickBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  mushafQuickBtnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#1b6b3c',
    paddingVertical: 9,
    borderRadius: 12,
  },
  mushafQuickBtnOutlineText: {
    color: '#1b6b3c',
    fontSize: 12.5,
    fontWeight: '700',
  },
  quranSettingsBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dce5df',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalMistakesTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginBottom: 4,
  },
  totalMistakesTipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#991b1b',
  },
  mistakeCountBadge: {
    marginLeft: 6,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  mistakeCountBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#dc2626',
  },
  calligraphyBarLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  calligraphyChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  calligraphyChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  calligraphyChipActive: {
    backgroundColor: '#eaf4ee',
    borderColor: '#1b6b3c',
  },
  calligraphyChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#555',
  },
  calligraphyChipTextActive: {
    color: '#1b6b3c',
    fontWeight: '700',
  },

  // Surah List
  listContent: { paddingHorizontal: 10, paddingBottom: 40 },
  surahCard: {
    width: '100%',
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#eef2ee',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  surahCardActive: { borderColor: '#1b6b3c', backgroundColor: '#f1f8f3' },
  numberBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#eaf4ee',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cce2d4',
  },
  numberBadgeActive: { backgroundColor: '#1b6b3c', borderColor: '#1b6b3c' },
  numberText: { fontSize: 14, fontWeight: '800', color: '#1b6b3c' },
  numberTextActive: { color: '#ffffff' },
  surahInfo: { flex: 1, marginLeft: 14 },
  surahEnglishName: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
  surahTranslation: { fontSize: 12, color: '#666', marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  typeBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  meccanBadge: { backgroundColor: '#fef3e2' },
  medinanBadge: { backgroundColor: '#e8f5e9' },
  typeBadgeText: { fontSize: 10, fontWeight: '700', color: '#777' },
  rightSection: { alignItems: 'flex-end', justifyContent: 'center', minWidth: 96, marginLeft: 8 },
  surahArabicName: {
    fontSize: 30,
    color: '#0a3d1f',
    fontFamily: 'ArabQuranIslamic140-K7n4W',
    lineHeight: 46,
    paddingVertical: 2,
    includeFontPadding: false,
    textAlign: 'right',
  },
  actionButtonsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 10 },
  iconBtn: { padding: 4 },
  playBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#eaf4ee',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cce2d4',
  },
  playBtnActive: { backgroundColor: '#1b6b3c', borderColor: '#1b6b3c' },
  emptyContainer: { alignItems: 'center', marginTop: 60, paddingBottom: 40 },
  emptyText: { marginTop: 12, color: '#888', fontSize: 15 },

  // Floating Mini Player with Slider
  miniPlayer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 2,
    borderTopColor: '#1b6b3c',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 8,
  },
  miniPlayerSliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 2,
  },
  miniPlayerTimeText: {
    fontSize: 10,
    color: '#666',
    fontWeight: '600',
    minWidth: 42,
    textAlign: 'center',
    includeFontPadding: false,
  },
  miniPlayerBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  miniPlayerInfo: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  miniPlayerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#eaf4ee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniPlayerTitle: { fontSize: 13, fontWeight: '700', color: '#0a3d1f', flexShrink: 1 },
  miniCalligraphyName: { fontSize: 20, lineHeight: 30, color: '#1b6b3c', includeFontPadding: false },
  miniPlayerSubtitle: { fontSize: 11, color: '#777', marginTop: 1 },
  miniPlayerControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1b6b3c',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniCloseBtn: { padding: 6 },
});
