import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  Share,
} from 'react-native';
import styles from '../../styles/DuaScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DUA_CATEGORIES, DUAS_LIST, HISNUL_CHAPTERS } from '../../data/duaData';
import { RUQYAH_SUBFILTERS, RUQYAH_MAHRAM_NOTICE } from '../../data/ruqyahData';
import { DEFAULT_QURAN_FONT, QURAN_FONTS } from '../../constants/fonts';
import { sanitizeQuranText } from '../../utils/quranText';
import { transliterateUrduToRoman } from '../../utils/romanTransliterator';
import { quranAudioService } from '../../services/quranAudioService';
import { resolveDuaAudioUri, getOfflineLibraryStatus } from '../../services/offlineLibraryService';
import OfflineLibraryModal from '../../components/OfflineLibraryModal';
import Toast from 'react-native-toast-message';
import ErrorBoundary from '../../components/ErrorBoundary';

const DUA_ARABIC_FONT_KEY = 'dua_arabic_font_v1';
const DUA_LANGS_KEY = 'dua_selected_langs_v1';
const DEFAULT_DUA_LANGS = {
  arabic: true,
  transliteration: true,
  english: true,
  roman: true,
  urdu: true,
};
const DUA_LANG_OPTIONS = [
  { key: 'arabic', label: 'Arabic' },
  { key: 'transliteration', label: 'Arabic Read' },
  { key: 'english', label: 'English' },
  { key: 'roman', label: 'Roman English' },
  { key: 'urdu', label: 'Urdu (اردو)' },
];

function getDuaTracks(dua) {
  if (!dua) return [];
  if (Array.isArray(dua.lines) && dua.lines.length > 0) {
    return dua.lines.map((l) => l.audioUrl).filter(Boolean);
  }
  if (Array.isArray(dua.audioUrls) && dua.audioUrls.length > 0) {
    return dua.audioUrls.filter(Boolean);
  }
  if (dua.audioUrl) return [dua.audioUrl];
  return [];
}

function DuaScreenComponent({ navigation }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [ruqyahSubfilter, setRuqyahSubfilter] = useState('all');
  const [autoContinueRuqyah, setAutoContinueRuqyah] = useState(true);
  const [activePlayback, setActivePlayback] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tasbihCounts, setTasbihCounts] = useState({});
  const [favorites, setFavorites] = useState([]);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [duaAudioOffline, setDuaAudioOffline] = useState(false);
  const [arabicFont, setArabicFont] = useState(DEFAULT_QURAN_FONT);
  const [enabledLangs, setEnabledLangs] = useState(DEFAULT_DUA_LANGS);

  const flatListRef = useRef(null);
  const playbackCursorRef = useRef(null);
  const advancerLockRef = useRef(null);
  const filteredDuasRef = useRef([]);
  const autoContinueRef = useRef(true);
  const startPlaybackRef = useRef(null);
  const findAdjacentRef = useRef(null);
  const romanCacheRef = useRef(new Map());

  autoContinueRef.current = autoContinueRuqyah;

  // Audio player state
  const [audioStatus, setAudioStatus] = useState({
    url: null,
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    metadata: null,
  });

  useEffect(() => {
    loadSavedState();
    getOfflineLibraryStatus()
      .then((st) => setDuaAudioOffline(Boolean(st?.duaAudio?.downloaded)))
      .catch(() => {});

    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (status && typeof status === 'object') {
        setAudioStatus(status);
        const cursor = playbackCursorRef.current;
        if (
          status.isEnded &&
          cursor &&
          status.metadata?.duaId === cursor.duaId
        ) {
          const metaIdx =
            typeof status.metadata?.trackIndex === 'number'
              ? status.metadata.trackIndex
              : cursor.lineIndex;
          if (metaIdx !== cursor.lineIndex) return;

          const lockKey = `${cursor.duaId}:${cursor.lineIndex}`;
          if (advancerLockRef.current === lockKey) return;
          advancerLockRef.current = lockKey;

          const nextLine = cursor.lineIndex + 1;
          if (nextLine < cursor.tracks.length) {
            startPlaybackRef.current?.(
              cursor.dua,
              nextLine,
              cursor.continuousAll,
              false
            );
          } else if (cursor.continuousAll) {
            const nextDua = findAdjacentRef.current?.(cursor.duaId, 1);
            if (nextDua) {
              startPlaybackRef.current?.(nextDua, 0, true, true);
            } else {
              playbackCursorRef.current = null;
              setActivePlayback(null);
              Toast.show({
                type: 'success',
                text1: 'Ruqyah Completed',
                text2: 'All playable Ruqyah verses and duas finished.',
                position: 'bottom',
                visibilityTime: 2500,
              });
            }
          } else {
            playbackCursorRef.current = null;
            setActivePlayback(null);
          }
        }
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  const loadSavedState = async () => {
    try {
      const favs = await AsyncStorage.getItem('dua_favorite_ids');
      if (favs) {
        const parsed = JSON.parse(favs);
        if (Array.isArray(parsed)) setFavorites(parsed);
      }

      const savedCounts = await AsyncStorage.getItem('dua_tasbih_counts');
      if (savedCounts) {
        const parsedCounts = JSON.parse(savedCounts);
        if (parsedCounts && typeof parsedCounts === 'object') setTasbihCounts(parsedCounts);
      }

      const savedFont = await AsyncStorage.getItem(DUA_ARABIC_FONT_KEY);
      if (savedFont && QURAN_FONTS.some((f) => f.fontFamily === savedFont)) {
        setArabicFont(savedFont);
      }

      const savedLangs = await AsyncStorage.getItem(DUA_LANGS_KEY);
      if (savedLangs) {
        const parsedLangs = JSON.parse(savedLangs);
        if (parsedLangs && typeof parsedLangs === 'object') {
          setEnabledLangs({ ...DEFAULT_DUA_LANGS, ...parsedLangs });
        }
      }
    } catch (_) {}
  };

  const handleToggleLang = (langKey) => {
    setEnabledLangs((prev) => {
      const next = { ...prev, [langKey]: !prev[langKey] };
      const activeCount = Object.values(next).filter(Boolean).length;
      if (activeCount === 0) return prev;
      AsyncStorage.setItem(DUA_LANGS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const getRomanMeaning = (cacheKey, urduText) => {
    if (!urduText) return '';
    if (romanCacheRef.current.has(cacheKey)) {
      return romanCacheRef.current.get(cacheKey);
    }
    const roman = transliterateUrduToRoman(urduText);
    romanCacheRef.current.set(cacheKey, roman);
    return roman;
  };

  const handleCycleArabicFont = () => {
    const idx = QURAN_FONTS.findIndex((f) => f.fontFamily === arabicFont);
    const nextFont = QURAN_FONTS[(idx + 1) % QURAN_FONTS.length].fontFamily;
    setArabicFont(nextFont);
    AsyncStorage.setItem(DUA_ARABIC_FONT_KEY, nextFont).catch(() => {});
  };

  const toggleFavorite = async (duaId) => {
    const currentFavs = Array.isArray(favorites) ? favorites : [];
    let updated;
    if (currentFavs.includes(duaId)) {
      updated = currentFavs.filter((id) => id !== duaId);
    } else {
      updated = [...currentFavs, duaId];
    }
    setFavorites(updated);
    try {
      await AsyncStorage.setItem('dua_favorite_ids', JSON.stringify(updated));
    } catch (_) {}
  };

  const handleTasbihIncrement = async (dua) => {
    const currentCounts = (tasbihCounts && typeof tasbihCounts === 'object') ? tasbihCounts : {};
    const current = currentCounts[dua.id] || 0;
    const target = dua.recommendedCount || 1;
    const next = current >= target ? 1 : current + 1;

    const updated = { ...currentCounts, [dua.id]: next };
    setTasbihCounts(updated);

    if (next === target) {
      Toast.show({
        type: 'success',
        text1: 'MashaAllah! ✨',
        text2: `Completed ${target} recitation${target > 1 ? 's' : ''} of ${dua.title}`,
        position: 'top',
        visibilityTime: 2000,
      });
    }

    try {
      await AsyncStorage.setItem('dua_tasbih_counts', JSON.stringify(updated));
    } catch (_) {}
  };

  const handleTasbihReset = async (duaId) => {
    const currentCounts = (tasbihCounts && typeof tasbihCounts === 'object') ? tasbihCounts : {};
    const updated = { ...currentCounts, [duaId]: 0 };
    setTasbihCounts(updated);
    try {
      await AsyncStorage.setItem('dua_tasbih_counts', JSON.stringify(updated));
    } catch (_) {}
  };

  const scrollToDuaCard = (duaId) => {
    const idx = filteredDuasRef.current.findIndex((d) => d.id === duaId);
    if (idx < 0 || !flatListRef.current) return;
    try {
      flatListRef.current.scrollToIndex({
        index: idx,
        animated: true,
        viewPosition: 0.05,
      });
    } catch (_) {}
  };

  const findAdjacentPlayableDua = (currentDuaId, direction = 1) => {
    const visibleList = filteredDuasRef.current || [];
    const activeList = visibleList.some((d) => d.id === currentDuaId)
      ? visibleList
      : (DUAS_LIST || []).filter((d) => d.isRuqyah);
    const startIdx = activeList.findIndex((d) => d.id === currentDuaId);
    if (startIdx < 0) return null;
    for (let i = startIdx + direction; i >= 0 && i < activeList.length; i += direction) {
      if (getDuaTracks(activeList[i]).length > 0) {
        return activeList[i];
      }
    }
    return null;
  };
  findAdjacentRef.current = findAdjacentPlayableDua;

  const startDuaPlayback = async (
    dua,
    startLineIndex = 0,
    forceContinuous,
    shouldScroll = false
  ) => {
    const tracks = getDuaTracks(dua);
    if (!tracks.length) return false;
    const safeIdx = Math.max(0, Math.min(startLineIndex, tracks.length - 1));
    const continuousAll =
      typeof forceContinuous === 'boolean'
        ? forceContinuous
        : Boolean(dua.isRuqyah && autoContinueRef.current);

    playbackCursorRef.current = {
      duaId: dua.id,
      dua,
      tracks,
      lineIndex: safeIdx,
      continuousAll,
    };
    advancerLockRef.current = null;
    setActivePlayback({
      duaId: dua.id,
      lineIndex: safeIdx,
      totalLines: tracks.length,
    });

    if (shouldScroll) {
      scrollToDuaCard(dua.id);
    }

    const baseReciter = dua.isRuqyah
      ? dua.ruqyahSection === 'hadith'
        ? 'Ruqyah Shariyyah • Arabic Voice'
        : 'Sheikh Mishary Rashid Alafasy'
      : dua.isHisnulMuslim
        ? 'Hisnul Muslim • Arabic Voice'
        : 'Sheikh Mishary Rashid Alafasy';
    const progressTag =
      tracks.length > 1
        ? ` • Line ${safeIdx + 1}/${tracks.length}`
        : continuousAll
          ? ' • Auto-Next'
          : '';
    const meta = {
      duaId: dua.id,
      trackIndex: safeIdx,
      totalTracks: tracks.length,
      title: tracks.length > 1 ? `${dua.title} (${safeIdx + 1}/${tracks.length})` : dua.title,
      arabicTitle: dua.urduTitle || dua.arabicTitle,
      reciter: `${baseReciter}${progressTag}`,
    };

    try {
      const nextInCard = tracks[safeIdx + 1];
      if (nextInCard) {
        quranAudioService.preload(nextInCard);
      } else if (continuousAll) {
        const nextCard = findAdjacentPlayableDua(dua.id, 1);
        const nextCardFirst = nextCard ? getDuaTracks(nextCard)[0] : null;
        if (nextCardFirst) quranAudioService.preload(nextCardFirst);
      }

      const resolvedUri = await resolveDuaAudioUri(tracks[safeIdx]);
      await quranAudioService.play(resolvedUri, meta);
      return true;
    } catch (_) {
      advancerLockRef.current = null;
      return false;
    }
  };
  startPlaybackRef.current = startDuaPlayback;

  const handleToggleAudio = async (dua) => {
    const tracks = getDuaTracks(dua);
    if (!tracks.length) return;

    const isSame =
      audioStatus.metadata?.duaId === dua.id ||
      playbackCursorRef.current?.duaId === dua.id;

    if (isSame && audioStatus.isPlaying) {
      await quranAudioService.pause();
    } else if (isSame && !audioStatus.isPlaying && !audioStatus.isEnded) {
      await quranAudioService.resume();
    } else {
      await startDuaPlayback(dua, 0, Boolean(dua.isRuqyah && autoContinueRef.current), false);
    }
  };

  const handleStepTrack = async (direction = 1) => {
    const cursor = playbackCursorRef.current;
    if (!cursor) return;
    if (direction > 0) {
      if (cursor.lineIndex + 1 < cursor.tracks.length) {
        await startDuaPlayback(cursor.dua, cursor.lineIndex + 1, cursor.continuousAll, false);
        return;
      }
      const nextDua = findAdjacentPlayableDua(cursor.duaId, 1);
      if (nextDua) {
        await startDuaPlayback(nextDua, 0, cursor.continuousAll, true);
      }
      return;
    }
    if (cursor.lineIndex > 0) {
      await startDuaPlayback(cursor.dua, cursor.lineIndex - 1, cursor.continuousAll, false);
      return;
    }
    const prevDua = findAdjacentPlayableDua(cursor.duaId, -1);
    if (prevDua) {
      const prevTracks = getDuaTracks(prevDua);
      await startDuaPlayback(
        prevDua,
        Math.max(0, prevTracks.length - 1),
        cursor.continuousAll,
        true
      );
    }
  };

  const handlePlayAllRuqyah = async () => {
    const isRuqyahPlaying =
      playbackCursorRef.current?.dua?.isRuqyah && audioStatus.isPlaying;
    const isRuqyahPaused =
      playbackCursorRef.current?.dua?.isRuqyah &&
      !audioStatus.isPlaying &&
      !audioStatus.isEnded &&
      Boolean(audioStatus.url);

    if (isRuqyahPlaying) {
      await quranAudioService.pause();
      return;
    }
    if (isRuqyahPaused) {
      if (playbackCursorRef.current) {
        playbackCursorRef.current.continuousAll = autoContinueRef.current;
      }
      await quranAudioService.resume();
      return;
    }

    const firstPlayable = (filteredDuasRef.current || []).find(
      (d) => getDuaTracks(d).length > 0
    );
    if (firstPlayable) {
      if (!autoContinueRuqyah) setAutoContinueRuqyah(true);
      await startDuaPlayback(firstPlayable, 0, true, true);
    }
  };

  const handleShareDua = async (dua) => {
    try {
      const romanMeaning = getRomanMeaning(dua.id, dua.urduTranslation);
      const message = `${dua.arabicTitle}${dua.urduTitle ? `\n${dua.urduTitle}` : ''}\n\n${dua.arabic}${dua.transliteration ? `\n\nArabic Read:\n${dua.transliteration}` : ''}${dua.translation ? `\n\nEnglish:\n"${dua.translation}"` : ''}${romanMeaning ? `\n\nRoman English:\n${romanMeaning}` : ''}${dua.urduTranslation ? `\n\nاردو:\n${dua.urduTranslation}` : ''}\n\nReference: ${dua.reference}\n\n— Jamait App`;
      await Share.share({ message });
    } catch (_) {}
  };

  const handleCopyDua = async (dua) => {
    const romanMeaning = getRomanMeaning(dua.id, dua.urduTranslation);
    const textToCopy = `${dua.arabic}${dua.translation ? `\n\n"${dua.translation}"` : ''}${romanMeaning ? `\n\n${romanMeaning}` : ''}${dua.urduTranslation ? `\n\n${dua.urduTranslation}` : ''}\n(${dua.reference})`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      }
    } catch (_) {}

    Toast.show({
      type: 'success',
      text1: 'Dua Copied 📋',
      text2: 'Arabic, Roman, Urdu & English translation copied.',
      position: 'top',
      visibilityTime: 1800,
    });
  };

  // Filter list
  const currentFavs = Array.isArray(favorites) ? favorites : [];
  const filteredDuas = (DUAS_LIST || []).filter((dua) => {
    // Category filter
    if (selectedCategory === 'hisnul_muslim') {
      if (!dua.isHisnulMuslim) return false;
    } else if (selectedCategory === 'ruqyah') {
      if (!dua.isRuqyah && dua.category !== 'ruqyah') return false;
      if (ruqyahSubfilter !== 'all' && dua.ruqyahSection !== ruqyahSubfilter) {
        return false;
      }
    } else if (selectedCategory === 'favorites') {
      if (!currentFavs.includes(dua.id)) return false;
    } else if (selectedCategory !== 'all') {
      if (dua.category !== selectedCategory) return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const rawQ = searchQuery.trim();
      const q = rawQ.toLowerCase();
      const matchTitle = dua.title?.toLowerCase().includes(q);
      const matchChapter = dua.chapterTitle?.toLowerCase().includes(q);
      const matchUrduTitle = dua.urduTitle?.includes(rawQ);
      const matchArabicTitle = dua.arabicTitle?.includes(rawQ);
      const matchArabic = dua.arabic?.includes(rawQ);
      const matchRoman = dua.transliteration?.toLowerCase().includes(q);
      const matchTrans = dua.translation?.toLowerCase().includes(q);
      const matchUrduTrans = dua.urduTranslation?.includes(rawQ);
      const matchRomanMeaning = dua.urduTranslation
        ? getRomanMeaning(dua.id, dua.urduTranslation).toLowerCase().includes(q)
        : false;
      const matchRef = dua.reference?.toLowerCase().includes(q);
      const matchHisnulTag = dua.isHisnulMuslim && (q.includes('hisnul') || q.includes('hisn') || q.includes('ahle'));
      const matchRuqyahTag =
        dua.isRuqyah &&
        (q.includes('ruqyah') ||
          q.includes('ruqya') ||
          q.includes('dam') ||
          q.includes('jadu') ||
          q.includes('magic') ||
          q.includes('sihr') ||
          q.includes('nazar') ||
          q.includes('evil eye') ||
          q.includes('jinn') ||
          q.includes('shifa') ||
          rawQ.includes('رقیہ') ||
          rawQ.includes('دم') ||
          rawQ.includes('جادو') ||
          rawQ.includes('نظر'));
      return (
        matchTitle ||
        matchChapter ||
        matchUrduTitle ||
        matchArabicTitle ||
        matchArabic ||
        matchRoman ||
        matchTrans ||
        matchUrduTrans ||
        matchRomanMeaning ||
        matchRef ||
        matchHisnulTag ||
        matchRuqyahTag
      );
    }

    return true;
  });

  filteredDuasRef.current = filteredDuas;
  const isNastaleeq = arabicFont === 'IndoPak-Nastaleeq';
  const formatArabicText = (raw) =>
    raw
      ? sanitizeQuranText(raw, {
          normalizeNastaleeq: isNastaleeq,
          normalizeSukun: !isNastaleeq,
        })
      : '';
  const currentCounts = (tasbihCounts && typeof tasbihCounts === 'object') ? tasbihCounts : {};
  const renderDuaItem = ({ item }) => {
    const cardTracks = getDuaTracks(item);
    const hasAudio = cardTracks.length > 0;
    const isSameTrack =
      audioStatus.metadata?.duaId === item.id ||
      activePlayback?.duaId === item.id ||
      (Boolean(item.audioUrl) && audioStatus.url === item.audioUrl);
    const isPlaying = isSameTrack && audioStatus.isPlaying;
    const isBuffering = isSameTrack && audioStatus.isBuffering;
    const isFav = currentFavs.includes(item.id);
    const count = currentCounts[item.id] || 0;
    const target = item.recommendedCount || 1;
    const isCompleted = count >= target && count > 0;
    const hasLineByLine = Array.isArray(item.lines) && item.lines.length > 1;

    return (
      <View style={[styles.duaCard, isPlaying && styles.duaCardActive]}>
        {/* Card Header */}
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
            {item.isRuqyah && (
              <View style={styles.ruqyahBadge}>
                <Text style={styles.ruqyahBadgeText}>
                  {item.ruqyahBadge || 'Ruqyah Shariyyah'}
                </Text>
              </View>
            )}
            {item.isHisnulMuslim && (
              <View
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: '#eef6f0',
                  borderColor: '#b9d8c3',
                  borderWidth: 1,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: 6,
                  marginBottom: 4,
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0a3d1f' }}>
                  Hisnul Muslim • Ch. {item.chapterId}
                </Text>
              </View>
            )}
            <Text style={styles.duaTitle}>{item.title}</Text>
            {!!item.urduTitle && (
              <Text style={styles.duaUrduTitle}>{item.urduTitle}</Text>
            )}
            <Text style={styles.duaArabicTitle}>{item.arabicTitle}</Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => toggleFavorite(item.id)}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={isFav ? 'heart' : 'heart-outline'}
                size={22}
                color={isFav ? '#e74c3c' : '#7f8c8d'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleShareDua(item)}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="share-social-outline" size={20} color="#555" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleCopyDua(item)}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="copy-outline" size={19} color="#555" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Arabic + Line-by-Line Verses OR Standard Dua Card Layout */}
        {hasLineByLine ? (
          <View>
            {enabledLangs.arabic && item.startsWithBismillah ? (
              <View style={styles.bismillahBanner}>
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.bismillahText,
                    {
                      fontFamily: arabicFont,
                      ...(isNastaleeq ? { fontSize: 23 } : { fontSize: 20, lineHeight: 34 }),
                    },
                  ]}
                >
                  {formatArabicText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ')}
                </Text>
              </View>
            ) : null}
            <View style={styles.verseListWrap}>
              {item.lines.map((line, lIdx) => {
                const isLineActive =
                  isSameTrack &&
                  activePlayback?.lineIndex === lIdx &&
                  !audioStatus.isEnded;
                const lineRomanMeaning = enabledLangs.roman
                  ? getRomanMeaning(`${item.id}_l_${line.ayah}`, line.urduTranslation)
                  : '';
                return (
                  <TouchableOpacity
                    key={`${item.id}_line_${line.ayah}`}
                    activeOpacity={0.8}
                    onPress={() =>
                      startDuaPlayback(
                        item,
                        lIdx,
                        Boolean(item.isRuqyah && autoContinueRef.current),
                        false
                      )
                    }
                    style={[styles.verseRow, isLineActive && styles.verseRowActive]}
                  >
                    <View style={styles.verseRowHeader}>
                      <View
                        style={[
                          styles.verseNumBadge,
                          isLineActive && styles.verseNumBadgeActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.verseNumText,
                            isLineActive && styles.verseNumTextActive,
                          ]}
                        >
                          Ayat {line.ayah} • {lIdx + 1}/{item.lines.length}
                        </Text>
                      </View>
                      <View style={styles.verseStatusWrap}>
                        {isLineActive ? (
                          <Text style={styles.versePlayingTag}>
                            {isPlaying ? 'Playing' : isBuffering ? 'Loading...' : 'Paused'}
                          </Text>
                        ) : null}
                        <Ionicons
                          name={
                            isLineActive && isPlaying
                              ? 'volume-high'
                              : 'play-circle-outline'
                          }
                          size={18}
                          color={isLineActive ? '#0a3d1f' : '#64748b'}
                        />
                      </View>
                    </View>
                    {enabledLangs.arabic && (
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.verseArabicText,
                          {
                            fontFamily: arabicFont,
                            ...(isNastaleeq ? { fontSize: 24 } : { fontSize: 21, lineHeight: 40 }),
                          },
                        ]}
                      >
                        {formatArabicText(line.arabic)}
                      </Text>
                    )}
                    {enabledLangs.transliteration && !!line.transliteration && (
                      <Text style={styles.verseRomanText}>{line.transliteration}</Text>
                    )}
                    {enabledLangs.english && !!line.translation && (
                      <Text style={styles.verseEnglishText}>"{line.translation}"</Text>
                    )}
                    {enabledLangs.roman && !!lineRomanMeaning && (
                      <Text style={styles.verseRomanMeaningText}>Roman: {lineRomanMeaning}</Text>
                    )}
                    {enabledLangs.urdu && !!line.urduTranslation && (
                      <Text style={styles.verseUrduText}>{line.urduTranslation}</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <>
            {/* Arabic Text Box */}
            {enabledLangs.arabic && !!item.arabic && (
              <View style={styles.arabicBox}>
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.arabicText,
                    {
                      fontFamily: arabicFont,
                      ...(isNastaleeq ? { fontSize: 25 } : { fontSize: 22, lineHeight: 44 }),
                    },
                  ]}
                >
                  {formatArabicText(item.arabic)}
                </Text>
              </View>
            )}

            {/* Arabic Pronunciation (Transliteration) */}
            {enabledLangs.transliteration && item.transliteration ? (
              <View style={styles.transliterationBox}>
                <Text style={styles.transliterationLabel}>Arabic Pronunciation:</Text>
                <Text style={styles.transliterationText}>{item.transliteration}</Text>
              </View>
            ) : null}

            {/* English Translation */}
            {enabledLangs.english && item.translation ? (
              <View style={styles.translationBox}>
                <Text style={styles.translationLabel}>English Translation</Text>
                <Text style={styles.translationText}>"{item.translation}"</Text>
              </View>
            ) : null}

            {/* Roman English Meaning Translation */}
            {enabledLangs.roman && !!item.urduTranslation && (
              <View style={styles.romanTranslationBox}>
                <Text style={styles.romanTranslationLabel}>Roman English Translation</Text>
                <Text style={styles.romanTranslationText}>
                  {getRomanMeaning(item.id, item.urduTranslation)}
                </Text>
              </View>
            )}

            {/* Urdu Translation */}
            {enabledLangs.urdu && !!item.urduTranslation && (
              <View style={styles.urduTranslationBox}>
                <Text style={styles.urduTranslationLabel}>اردو ترجمہ</Text>
                <Text style={styles.urduTranslationText}>{item.urduTranslation}</Text>
              </View>
            )}
          </>
        )}

        {/* Hadith / Quran Reference */}
        {item.reference ? (
          <View style={styles.referenceRow}>
            <Ionicons name="book-outline" size={13} color="#0a3d1f" />
            <Text style={styles.referenceText}>{item.reference}</Text>
          </View>
        ) : null}

        {/* Bottom Interactive Bar: Voice Audio & Tasbih Counter */}
        <View style={styles.interactiveBar}>
          {/* Audio Play Button */}
          <TouchableOpacity
            style={[
              styles.audioButton,
              isPlaying && styles.audioButtonPlaying,
              !hasAudio && styles.audioButtonDisabled,
            ]}
            onPress={() => handleToggleAudio(item)}
            activeOpacity={0.8}
            disabled={!hasAudio}
          >
            {isBuffering ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Ionicons
                name={isPlaying ? 'pause' : 'volume-high'}
                size={18}
                color={isPlaying ? '#ffffff' : '#0a3d1f'}
              />
            )}
            <Text
              style={[
                styles.audioButtonText,
                isPlaying && styles.audioButtonTextPlaying,
              ]}
            >
              {isBuffering ? 'Loading...' : isPlaying ? 'Pause Voice' : 'Listen Voice'}
            </Text>
          </TouchableOpacity>

          {/* Tasbih Counter Button */}
          <View style={styles.tasbihContainer}>
            <TouchableOpacity
              style={[
                styles.tasbihBtn,
                isCompleted && styles.tasbihBtnCompleted,
              ]}
              onPress={() => handleTasbihIncrement(item)}
              activeOpacity={0.8}
            >
              <Ionicons
                name={isCompleted ? 'checkmark-circle' : 'finger-print-outline'}
                size={16}
                color={isCompleted ? '#ffffff' : '#0a3d1f'}
              />
              <Text
                style={[
                  styles.tasbihBtnText,
                  isCompleted && styles.tasbihBtnTextCompleted,
                ]}
              >
                {isCompleted
                  ? `Completed (${target}/${target})`
                  : `Recite (${count}/${target})`}
              </Text>
            </TouchableOpacity>

            {count > 0 && (
              <TouchableOpacity
                onPress={() => handleTasbihReset(item.id)}
                style={styles.resetBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="refresh-outline" size={16} color="#7f8c8d" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header Search Bar */}
      <View style={styles.searchHeader}>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color="#7f8c8d" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search Duas (e.g. Throne, Istighfar, Sleep)..."
            placeholderTextColor="#95a5a6"
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#7f8c8d" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Category Horizontal Filter */}
      <View style={styles.categoryBar}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={[
            ...DUA_CATEGORIES,
            { id: 'favorites', label: 'Favorites', icon: 'heart-outline' },
          ]}
          keyExtractor={(cat) => cat.id}
          contentContainerStyle={styles.categoryList}
          renderItem={({ item }) => {
            const isSelected = selectedCategory === item.id;
            return (
              <TouchableOpacity
                style={[
                  styles.categoryChip,
                  isSelected && styles.categoryChipActive,
                ]}
                onPress={() => {
                  setSelectedCategory(item.id);
                  if (item.id === 'ruqyah') {
                    setRuqyahSubfilter('all');
                  }
                }}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={item.icon || 'star-outline'}
                  size={15}
                  color={isSelected ? '#ffffff' : '#0a3d1f'}
                />
                <Text
                  style={[
                    styles.categoryChipText,
                    isSelected && styles.categoryChipTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Offline Duas + Audio Manager Banner & Arabic Font Switcher */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          marginHorizontal: 14,
          marginTop: 10,
          marginBottom: 2,
        }}
      >
        <TouchableOpacity
          onPress={() => setShowOfflineModal(true)}
          activeOpacity={0.8}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: duaAudioOffline ? '#dcfce7' : '#eef6f0',
            paddingHorizontal: 11,
            paddingVertical: 8,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: duaAudioOffline ? '#86efac' : '#c9e2d2',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
            <Ionicons
              name={duaAudioOffline ? 'checkmark-circle' : 'cloud-download-outline'}
              size={16}
              color="#1b6b3c"
            />
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0a3d1f', flex: 1 }} numberOfLines={1}>
              {duaAudioOffline
                ? `All ${DUAS_LIST.length} Duas (${HISNUL_CHAPTERS.length} Ch. + Ruqyah) Offline`
                : `${DUAS_LIST.length} Duas Offline • Download Audio`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color="#1b6b3c" />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleCycleArabicFont}
          activeOpacity={0.8}
          style={{
            backgroundColor: '#eef6f0',
            borderColor: '#1b6b3c',
            borderWidth: 1,
            paddingHorizontal: 10,
            paddingVertical: 8,
            borderRadius: 10,
          }}
        >
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0a3d1f' }} numberOfLines={1}>
            {arabicFont === 'IndoPak-Nastaleeq'
              ? 'Font: IndoPak'
              : arabicFont === 'IndoPak-DigitalKhatt'
                ? 'Font: Khatt'
                : 'Font: Uthmani'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Translation Language Filter Chips */}
      <View style={styles.langBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.langBarRow}
        >
          {DUA_LANG_OPTIONS.map((lang) => {
            const active = enabledLangs[lang.key];
            return (
              <TouchableOpacity
                key={lang.key}
                onPress={() => handleToggleLang(lang.key)}
                activeOpacity={0.75}
                style={[styles.langToggleChip, active && styles.langToggleChipActive]}
              >
                <Text
                  style={[
                    styles.langToggleChipText,
                    active && styles.langToggleChipTextActive,
                  ]}
                >
                  {lang.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Dua List */}
      <FlatList
        ref={flatListRef}
        data={filteredDuas}
        extraData={`${activePlayback?.duaId}:${activePlayback?.lineIndex}:${audioStatus.isPlaying}:${audioStatus.isBuffering}:${autoContinueRuqyah}:${arabicFont}:${enabledLangs.arabic}:${enabledLangs.transliteration}:${enabledLangs.english}:${enabledLangs.roman}:${enabledLangs.urdu}`}
        keyExtractor={(item) => item.id}
        renderItem={renderDuaItem}
        onScrollToIndexFailed={(info) => {
          setTimeout(() => {
            try {
              flatListRef.current?.scrollToIndex({
                index: info.index,
                animated: true,
                viewPosition: 0.05,
              });
            } catch (_) {}
          }, 180);
        }}
        ListHeaderComponent={
          selectedCategory === 'ruqyah' ? (
            <View style={styles.ruqyahHeaderWrap}>
              <View style={styles.ruqyahPlayerCard}>
                <TouchableOpacity
                  onPress={handlePlayAllRuqyah}
                  activeOpacity={0.85}
                  style={styles.ruqyahPlayAllBtn}
                >
                  <View style={styles.ruqyahPlayAllIconWrap}>
                    <Ionicons
                      name={
                        activePlayback?.duaId?.startsWith('ruqyah_') && audioStatus.isPlaying
                          ? 'pause'
                          : 'play'
                      }
                      size={20}
                      color="#0a3d1f"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ruqyahPlayAllTitle} numberOfLines={1}>
                      {activePlayback?.duaId?.startsWith('ruqyah_') && audioStatus.isPlaying
                        ? 'Pause Continuous Ruqyah'
                        : 'Play Complete Ruqyah (Line by Line)'}
                    </Text>
                    <Text style={styles.ruqyahPlayAllUrdu} numberOfLines={1}>
                      مکمل رقیہ لائن بائی لائن مسلسل سنیں
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    const nextVal = !autoContinueRuqyah;
                    setAutoContinueRuqyah(nextVal);
                    if (playbackCursorRef.current) {
                      playbackCursorRef.current.continuousAll = nextVal;
                    }
                  }}
                  activeOpacity={0.8}
                  style={[
                    styles.autoNextToggle,
                    !autoContinueRuqyah && styles.autoNextToggleOff,
                  ]}
                >
                  <Text style={styles.autoNextToggleText}>
                    {autoContinueRuqyah ? 'Auto: ON' : 'Auto: OFF'}
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.ruqyahSubfilterRow}
              >
                {RUQYAH_SUBFILTERS.map((sf) => {
                  const active = ruqyahSubfilter === sf.id;
                  return (
                    <TouchableOpacity
                      key={sf.id}
                      onPress={() => setRuqyahSubfilter(sf.id)}
                      activeOpacity={0.75}
                      style={[
                        styles.ruqyahSubfilterChip,
                        active && styles.ruqyahSubfilterChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.ruqyahSubfilterText,
                          active && styles.ruqyahSubfilterTextActive,
                        ]}
                      >
                        {sf.label}
                      </Text>
                      <Text
                        style={[
                          styles.ruqyahSubfilterUrdu,
                          active && styles.ruqyahSubfilterUrduActive,
                        ]}
                      >
                        {sf.urduLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.ruqyahNoticeCard}>
                <View style={styles.ruqyahNoticeHeader}>
                  <Ionicons name="shield-checkmark" size={16} color="#b45309" />
                  <Text style={styles.ruqyahNoticeTitle}>
                    Important Ruqyah Etiquette (محرم کی شرعی ہدایت)
                  </Text>
                </View>
                <Text style={styles.ruqyahNoticeUrdu}>{RUQYAH_MAHRAM_NOTICE.urdu}</Text>
                <Text style={styles.ruqyahNoticeEnglish}>{RUQYAH_MAHRAM_NOTICE.english}</Text>
              </View>
            </View>
          ) : null
        }
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={9}
        contentContainerStyle={[
          styles.listContent,
          audioStatus?.isPlaying ? { paddingBottom: 110 } : null,
        ]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="search-outline" size={48} color="#bdc3c7" />
            <Text style={styles.emptyTitle}>No Duas Found</Text>
            <Text style={styles.emptySubtitle}>
              Try searching with another keyword or selecting "All Duas".
            </Text>
          </View>
        }
      />

      {/* Floating Bottom Audio Player (if playing/buffering) */}
      {!!audioStatus?.url ? (
        <View style={styles.floatingPlayer}>
          <View style={styles.playerInfo}>
            <Ionicons name="musical-notes" size={20} color="#d4af37" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.playerTitle} numberOfLines={1}>
                {audioStatus.metadata?.title || 'Playing Voice Recitation'}
              </Text>
              <Text style={styles.playerSubtitle} numberOfLines={1}>
                {audioStatus.metadata?.reciter || audioStatus.metadata?.arabicTitle || 'Sheikh Mishary Rashid Alafasy'}
              </Text>
            </View>
          </View>

          <View style={styles.playerControls}>
            <TouchableOpacity
              onPress={() => handleStepTrack(-1)}
              style={styles.playerNavBtn}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-back" size={16} color="#ffffff" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                if (audioStatus.isPlaying) {
                  quranAudioService.pause();
                } else {
                  quranAudioService.resume();
                }
              }}
              style={styles.playerPlayBtn}
            >
              <Ionicons
                name={audioStatus.isPlaying ? 'pause' : 'play'}
                size={20}
                color="#ffffff"
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleStepTrack(1)}
              style={styles.playerNavBtn}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-forward" size={16} color="#ffffff" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                playbackCursorRef.current = null;
                setActivePlayback(null);
                quranAudioService.stop();
              }}
              style={styles.playerCloseBtn}
            >
              <Ionicons name="close" size={20} color="#7f8c8d" />
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
      <OfflineLibraryModal
        visible={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
        onStatusUpdated={(st) => setDuaAudioOffline(Boolean(st?.duaAudio?.downloaded))}
      />
    </View>
  );
}

export default function DuaScreen(props) {
  return (
    <ErrorBoundary title="Dua Screen Error">
      <DuaScreenComponent {...props} />
    </ErrorBoundary>
  );
}
