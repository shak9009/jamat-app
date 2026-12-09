// 13-Line & 15-Line Mushaf code commented out per user request.
// import React, { useState, useEffect, useRef } from 'react';
// import {
//   View,
//   Text,
//   TextInput,
//   TouchableOpacity,
//   ScrollView,
//   ActivityIndicator,
//   Modal,
//   FlatList,
//   Alert,
//   KeyboardAvoidingView,
//   Platform,
// } from 'react-native';
// import styles from '../../styles/MushafScreen.styles';
// import { Ionicons } from '@expo/vector-icons';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// import Toast from 'react-native-toast-message';
// import {
//   QURAN_FONTS,
//   DEFAULT_QURAN_FONT,
//   DEFAULT_QURAN_SCRIPT,
//   QURAN_SCRIPT_STORAGE_KEY,
//   ROMAN_ENGLISH_STORAGE_KEY,
//   SURAH_CALLIGRAPHY_FONTS,
//   DEFAULT_SURAH_CALLIGRAPHY_FONT,
//   SURAH_CALLIGRAPHY_STORAGE_KEY,
//   getSurahCalligraphyProps,
// } from '../../constants/fonts';
// import { SURAHS_LIST } from '../../data/quranData';
// import {
//   DEFAULT_RECITER_ID,
//   RECITER_STORAGE_KEY,
//   AUDIO_WITH_TRANSLATION_STORAGE_KEY,
//   getAyahAudioUrlForReciter,
//   getArabicQariId,
//   getUrduTranslationAyahAudioUrl,
//   getReciterById,
// } from '../../data/quranReciters';
// import {
//   fetchMushaf15Page,
//   getInstantMushaf15Page,
//   fetchJuzWordsFor13Line,
//   JUZ_START_PAGES,
//   SURAH_PAGE_RANGES,
//   TOTAL_15LINE_PAGES,
// } from '../../services/mushafService';
// import {
//   loadHifzMistakes,
//   toggleWordMistake,
//   toggleAyahMistake,
//   adjustMistakeCount,
//   adjustManualMistakeCount,
//   clearAllHifzMistakes,
//   getPageMistakeCount,
//   getTotalMistakeCount,
// } from '../../services/hifzStorageService';
// import { quranAudioService } from '../../services/quranAudioService';
// import {
//   DEFAULT_TAFSEER_ID,
//   TAFSEER_EDITION_STORAGE_KEY,
// } from '../../services/tafseerService';
// import MushafPageView from '../../components/MushafPageView';
// import QuranSettingsModal from '../../components/QuranSettingsModal';
// import TafseerModal from '../../components/TafseerModal';
// import HifzMistakesModal from '../../components/HifzMistakesModal';
// import WordTranslationBanner from '../../components/WordTranslationBanner';
// import {
//   lookupTappedWordMeaning,
//   playWordVoice,
//   stopWordVoice,
//   getWordAutoVoiceEnabled,
//   setWordAutoVoiceEnabled,
//   getAyahEnglishAudioUrl,
// } from '../../services/wordTranslationService';
// import PinchZoomView from '../../components/PinchZoomView';
// import SwipePageView from '../../components/SwipePageView';
// import ErrorBoundary from '../../components/ErrorBoundary';
//
// function MushafScreenComponent({ route, navigation }) {
//   const initialMode = route?.params?.initialMode === '13' ? '13' : '15';
//   const initialPage = route?.params?.initialPage || 1;
//   const initialJuz = route?.params?.initialJuz || 1;
//
//   const [mushafMode, setMushafMode] = useState(initialMode); // '15' | '13'
//   const [page15, setPage15] = useState(initialPage);
//   const [page15Data, setPage15Data] = useState(null);
//
//   const [juz13, setJuz13] = useState(initialJuz);
//   const [juz13Pages, setJuz13Pages] = useState([]);
//   const [juz13PageIndex, setJuz13PageIndex] = useState(0);
//
//   const [loading, setLoading] = useState(true);
//   const [hifzMode, setHifzMode] = useState(false);
//   const [mistakesState, setMistakesState] = useState({ words: {}, ayahs: {} });
//   const [showJumpModal, setShowJumpModal] = useState(false);
//   const [jumpTab, setJumpTab] = useState('surah'); // 'surah' | 'juz' | 'page'
//   const [pageInputText, setPageInputText] = useState('');
//   const [showSettingsModal, setShowSettingsModal] = useState(false);
//   const [showMistakesModal, setShowMistakesModal] = useState(false);
//
//   // Settings shared with SurahDetailScreen via AsyncStorage
//   const [arabicFontSize, setArabicFontSize] = useState(24);
//   const [isPinching, setIsPinching] = useState(false);
//   const [stageHeight, setStageHeight] = useState(0);
//   const jumpToLast13PageRef = useRef(false);
//   const swipePageRef = useRef(null);
//   const [selectedFont, setSelectedFont] = useState(DEFAULT_QURAN_FONT);
//   const [scriptType, setScriptType] = useState(DEFAULT_QURAN_SCRIPT);
//   const [showRomanEnglish, setShowRomanEnglish] = useState(false);
//   const [surahFontStyle, setSurahFontStyle] = useState(DEFAULT_SURAH_CALLIGRAPHY_FONT);
//   const [selectedReciter, setSelectedReciter] = useState(DEFAULT_RECITER_ID);
//   const [playWithTranslation, setPlayWithTranslation] = useState(false);
//   const playWithTranslationRef = useRef(false);
//   const mushafPlayTargetRef = useRef(null);
//   const [playbackRate, setPlaybackRate] = useState(1.0);
//   const [tafseerEdition, setTafseerEdition] = useState(DEFAULT_TAFSEER_ID);
//
//   // Selected Ayah quick sheet & word-by-word top translation banner
//   const [tafseerTarget, setTafseerTarget] = useState(null);
//   const [tappedWordData, setTappedWordData] = useState(null);
//   const [loadingWordMeaning, setLoadingWordMeaning] = useState(false);
//   const [selectedWordKey, setSelectedWordKey] = useState(null);
//   const [autoWordVoice, setAutoWordVoice] = useState(true);
//   const autoWordVoiceRef = useRef(true);
//   const wordLookupIdRef = useRef(0);
//   const [activeAyahKey, setActiveAyahKey] = useState(null);
//   const [selectedAyahAction, setSelectedAyahAction] = useState(null);
//   const [mushafAudioStatus, setMushafAudioStatus] = useState({
//     url: null,
//     isPlaying: false,
//     isBuffering: false,
//     metadata: null,
//   });
//
//   useEffect(() => {
//     loadPreferences();
//     loadHifzMistakes().then(setMistakesState);
//
//     const unsubscribeFocus = navigation?.addListener?.('focus', () => {
//       loadPreferences();
//       loadHifzMistakes().then(setMistakesState);
//     });
//
//     const unsubscribeAudio = quranAudioService.subscribeStatus((status) => {
//       if (!status || typeof status !== 'object') return;
//       if (status.metadata?.type === 'tafseer' || status.metadata?.type === 'word_voice') return;
//       setMushafAudioStatus(status);
//       if (status.isEnded) {
//         const activeTarget = mushafPlayTargetRef.current;
//         if (
//           activeTarget &&
//           playWithTranslationRef.current &&
//           activeTarget.phase === 'arabic'
//         ) {
//           const urduUrl = getUrduTranslationAyahAudioUrl(
//             activeTarget.surahNum,
//             activeTarget.ayahNum
//           );
//           mushafPlayTargetRef.current = { ...activeTarget, phase: 'urdu' };
//           quranAudioService.play(urduUrl, {
//             surahNumber: activeTarget.surahNum,
//             surahName: activeTarget.surahName,
//             ayahNumber: activeTarget.ayahNum,
//             reciter: 'Fateh M. Jalandhari (Urdu)',
//           });
//           return;
//         }
//         mushafPlayTargetRef.current = null;
//         setActiveAyahKey(null);
//       }
//     });
//
//     return () => {
//       if (typeof unsubscribeFocus === 'function') unsubscribeFocus();
//       if (typeof unsubscribeAudio === 'function') unsubscribeAudio();
//       stopWordVoice();
//       quranAudioService.stop();
//     };
//   }, []);
//
//   useEffect(() => {
//     if (mushafMode === '15') {
//       load15LinePage(page15);
//     } else {
//       load13LineJuz(juz13);
//     }
//   }, [mushafMode, page15, juz13]);
//
//   const loadPreferences = async () => {
//     try {
//       const [sz, ff, sf, rec, withTrans, taf, sc, rom] = await Promise.all([
//         AsyncStorage.getItem('quran_arabic_font_size'),
//         AsyncStorage.getItem('quran_arabic_font_family'),
//         AsyncStorage.getItem(SURAH_CALLIGRAPHY_STORAGE_KEY),
//         AsyncStorage.getItem(RECITER_STORAGE_KEY),
//         AsyncStorage.getItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY),
//         AsyncStorage.getItem(TAFSEER_EDITION_STORAGE_KEY),
//         AsyncStorage.getItem(QURAN_SCRIPT_STORAGE_KEY),
//         AsyncStorage.getItem(ROMAN_ENGLISH_STORAGE_KEY),
//       ]);
//       if (sz) {
//         const parsed = parseInt(sz, 10);
//         if (parsed >= 16 && parsed <= 44) setArabicFontSize(parsed);
//       }
//       if (ff && QURAN_FONTS.some((f) => f.fontFamily === ff)) setSelectedFont(ff);
//       if (sf && SURAH_CALLIGRAPHY_FONTS.some((f) => f.id === sf)) setSurahFontStyle(sf);
//       if (rec) setSelectedReciter(rec);
//       if (withTrans !== null) {
//         const enabled = withTrans === 'true';
//         setPlayWithTranslation(enabled);
//         playWithTranslationRef.current = enabled;
//       }
//       if (taf) setTafseerEdition(taf);
//       if (sc === 'uthmani' || sc === 'indopak') setScriptType(sc);
//       if (rom !== null) setShowRomanEnglish(rom === 'true');
//       const rate = await quranAudioService.loadSavedPlaybackRate();
//       setPlaybackRate(rate);
//       const wordVoicePref = await getWordAutoVoiceEnabled();
//       setAutoWordVoice(wordVoicePref);
//       autoWordVoiceRef.current = wordVoicePref;
//     } catch (_) { }
//   };
//
//   const updateScriptType = async (nextScript) => {
//     setScriptType(nextScript);
//     const nextFont = nextScript === 'uthmani' ? 'Amiri-Regular' : 'IndoPak-Nastaleeq';
//     setSelectedFont(nextFont);
//     try {
//       await AsyncStorage.setItem(QURAN_SCRIPT_STORAGE_KEY, nextScript);
//       await AsyncStorage.setItem('quran_arabic_font_family', nextFont);
//     } catch (_) { }
//   };
//
//   const updateShowRomanEnglish = async (nextVal) => {
//     setShowRomanEnglish(Boolean(nextVal));
//     try {
//       await AsyncStorage.setItem(ROMAN_ENGLISH_STORAGE_KEY, nextVal ? 'true' : 'false');
//     } catch (_) { }
//   };
//
//   const load15LinePage = async (targetPage) => {
//     const instantData = getInstantMushaf15Page(targetPage);
//     if (instantData) {
//       setPage15Data(instantData);
//       setLoading(false);
//     } else {
//       setLoading(true);
//     }
//     try {
//       const data = await fetchMushaf15Page(targetPage);
//       setPage15Data(data);
//     } catch (_) {
//       if (!instantData) {
//         Toast.show({
//           type: 'error',
//           text1: 'Network Error',
//           text2: 'Could not load Mushaf page. Check your internet connection.',
//         });
//       }
//     } finally {
//       setLoading(false);
//     }
//   };
//
//   const load13LineJuz = async (targetJuz) => {
//     setLoading(true);
//     let settled = false;
//     try {
//       const pages = await fetchJuzWordsFor13Line(targetJuz, (partialPages) => {
//         if (!Array.isArray(partialPages) || partialPages.length === 0) return;
//         setJuz13Pages(partialPages);
//         if (!settled) {
//           settled = true;
//           setLoading(false);
//           if (jumpToLast13PageRef.current) {
//             setJuz13PageIndex(Math.max(0, partialPages.length - 1));
//           } else {
//             setJuz13PageIndex(0);
//           }
//         }
//       });
//       setJuz13Pages(pages);
//       if (jumpToLast13PageRef.current) {
//         setJuz13PageIndex(Math.max(0, pages.length - 1));
//         jumpToLast13PageRef.current = false;
//       } else if (!settled) {
//         setJuz13PageIndex(0);
//       }
//     } catch (_) {
//       jumpToLast13PageRef.current = false;
//       Toast.show({
//         type: 'error',
//         text1: 'Network Error',
//         text2: 'Could not load 13-Line Para. Check your internet connection.',
//       });
//     } finally {
//       setLoading(false);
//     }
//   };
//
//   const handleToggleWord = async (payload) => {
//     const next = await toggleWordMistake(mistakesState, payload);
//     setMistakesState(next);
//   };
//
//   const handleToggleAyah = async (payload) => {
//     const next = await toggleAyahMistake(mistakesState, payload);
//     setMistakesState(next);
//   };
//
//   const playAyahByNumber = (surahNum, ayahNum) => {
//     const surahMeta = SURAHS_LIST.find((s) => s.number === Number(surahNum));
//     const effectiveReciterId = playWithTranslationRef.current
//       ? getArabicQariId(selectedReciter)
//       : selectedReciter;
//     const reciter = getReciterById(effectiveReciterId);
//     const audioUrl = getAyahAudioUrlForReciter(surahNum, ayahNum, effectiveReciterId);
//     const key = `${surahNum}:${ayahNum}`;
//     const sName = surahMeta?.englishName || `Surah ${surahNum}`;
//     const recName = playWithTranslationRef.current
//       ? `${reciter.shortName} + Urdu (Jalandhari)`
//       : reciter.shortName;
//
//     setActiveAyahKey(key);
//     mushafPlayTargetRef.current = {
//       surahNum: Number(surahNum),
//       surahName: sName,
//       ayahNum: Number(ayahNum),
//       phase: 'arabic',
//     };
//     if (playWithTranslationRef.current) {
//       quranAudioService.preload([getUrduTranslationAyahAudioUrl(surahNum, ayahNum)]);
//     }
//     quranAudioService.play(audioUrl, {
//       surahNumber: Number(surahNum),
//       surahName: sName,
//       ayahNumber: Number(ayahNum),
//       reciter: recName,
//     });
//   };
//
//   const assembleAyahTextFromPage = (surahNum, ayahNum) => {
//     const sNum = Number(surahNum);
//     const aNum = Number(ayahNum);
//     const lines = activePageObj?.lines || activePageObj?.rows || [];
//     const words = [];
//     for (const ln of lines) {
//       for (const tk of ln?.tokens || []) {
//         if (!tk?.isEndMarker && Number(tk.surahNumber) === sNum && Number(tk.ayahNumber) === aNum) {
//           const w = tk.displayWord || tk.textIndopak || tk.textUthmani || tk.text || '';
//           if (w) words.push(w);
//         }
//       }
//     }
//     return words.join(' ').trim();
//   };
//
//   const openAyahActionSheet = (surahNum, ayahNum, token = null) => {
//     const sNum = Number(surahNum);
//     const aNum = Number(ayahNum);
//     const surahMeta = SURAHS_LIST.find((s) => s.number === sNum);
//     const sName = surahMeta?.englishName || `Surah ${sNum}`;
//     const effectiveReciterId = playWithTranslationRef.current
//       ? getArabicQariId(selectedReciter)
//       : selectedReciter;
//     const reciter = getReciterById(effectiveReciterId);
//     const audioUrl = getAyahAudioUrlForReciter(sNum, aNum, effectiveReciterId);
//     const key = `${sNum}:${aNum}`;
//     const ayahText = assembleAyahTextFromPage(sNum, aNum);
//
//     setSelectedAyahAction({
//       surahNum: sNum,
//       ayahNum: aNum,
//       surahName: sName,
//       ayahText,
//       wordToken: token && !token.isEndMarker ? token : null,
//       reciterName: playWithTranslationRef.current
//         ? `${reciter.shortName} + Urdu (Jalandhari)`
//         : reciter.shortName,
//       audioUrl,
//       key,
//     });
//   };
//
//   const handleLongPressAyah = (surahNum, ayahNum, token = null) => {
//     openAyahActionSheet(surahNum, ayahNum, token);
//   };
//
//   const handlePressAyah = async (surahNum, ayahNum, token = null) => {
//     const sNum = Number(surahNum);
//     const aNum = Number(ayahNum);
//     const surahMeta = SURAHS_LIST.find((s) => s.number === sNum);
//     const sName = surahMeta?.englishName || `Surah ${sNum}`;
//
//     if (token && !token.isEndMarker) {
//       const lookupId = wordLookupIdRef.current + 1;
//       wordLookupIdRef.current = lookupId;
//       const wKey = token.wordKey || `${sNum}:${aNum}:${token.wordIndex}`;
//       const arabicWord = token.displayWord || token.arabic || token.text || '';
//
//       setSelectedWordKey(wKey);
//       setLoadingWordMeaning(true);
//       setTappedWordData({
//         surahNumber: sNum,
//         ayahNumber: aNum,
//         surahName: sName,
//         arabic: arabicWord,
//         transliteration: token.roman || '',
//         english: '',
//         urdu: '',
//       });
//
//       const meaning = await lookupTappedWordMeaning({
//         surahNumber: sNum,
//         ayahNumber: aNum,
//         wordIndex: token.wordIndex,
//         wordText: arabicWord,
//       });
//
//       if (wordLookupIdRef.current !== lookupId) return;
//       setLoadingWordMeaning(false);
//       const resolvedData = {
//         surahNumber: sNum,
//         ayahNumber: aNum,
//         surahName: sName,
//         arabic: arabicWord || meaning.arabic || '',
//         transliteration: meaning.transliteration || token.roman || '',
//         english: meaning.english || '',
//         urdu: meaning.urdu || '',
//         audioUrl: meaning.audioUrl || null,
//         offlineUnavailable: Boolean(meaning.offlineUnavailable),
//       };
//       setTappedWordData(resolvedData);
//       if (autoWordVoiceRef.current && !resolvedData.offlineUnavailable) {
//         mushafPlayTargetRef.current = null;
//         setActiveAyahKey(null);
//         playWordVoice({ wordData: resolvedData, mode: 'auto' }).catch(() => {});
//       }
//       return;
//     }
//
//     openAyahActionSheet(sNum, aNum, null);
//   };
//
//   const handlePlaySelectedAyah = () => {
//     if (!selectedAyahAction) return;
//     const { key, audioUrl, surahNum, surahName, ayahNum, reciterName } = selectedAyahAction;
//     setSelectedAyahAction(null);
//     setActiveAyahKey(key);
//     mushafPlayTargetRef.current = {
//       surahNum,
//       surahName,
//       ayahNum,
//       phase: 'arabic',
//     };
//     if (playWithTranslationRef.current) {
//       quranAudioService.preload([getUrduTranslationAyahAudioUrl(surahNum, ayahNum)]);
//     }
//     quranAudioService.play(audioUrl, {
//       surahNumber: surahNum,
//       surahName,
//       ayahNumber: ayahNum,
//       reciter: reciterName,
//     });
//   };
//
//   const handleToggleMushafAudio = async () => {
//     if (mushafAudioStatus.isPlaying) {
//       await quranAudioService.pause();
//     } else if (mushafAudioStatus.url) {
//       await quranAudioService.resume();
//     }
//   };
//
//   const handleStopMushafAudio = async () => {
//     mushafPlayTargetRef.current = null;
//     await quranAudioService.stop();
//     setActiveAyahKey(null);
//     setMushafAudioStatus((prev) => ({
//       ...prev,
//       url: null,
//       isPlaying: false,
//       isBuffering: false,
//       metadata: null,
//     }));
//   };
//
//   const handleJumpToSurah = (surah) => {
//     setShowJumpModal(false);
//     if (mushafMode === '15') {
//       const startPage = SURAH_PAGE_RANGES[surah.number - 1]?.[0] || 1;
//       setPage15(startPage);
//     } else {
//       // Navigate into SurahDetailScreen directly in 13-Line mode for exact Surah jump
//       navigation.navigate('SurahDetail', {
//         surahNumber: surah.number,
//         surahName: surah.englishName,
//         arabicName: surah.name,
//         totalAyahs: surah.numberOfAyahs,
//         initialViewMode: '13line',
//       });
//     }
//   };
//
//   const handleJumpToJuz = (juzNum) => {
//     setShowJumpModal(false);
//     if (mushafMode === '15') {
//       setPage15(JUZ_START_PAGES[juzNum - 1] || 1);
//     } else {
//       setJuz13(juzNum);
//     }
//   };
//
//   const handleClearMistakesPrompt = () => {
//     const total = getTotalMistakeCount(mistakesState);
//     if (!total) {
//       Toast.show({ type: 'info', text1: 'No Hifz marks saved yet' });
//       return;
//     }
//     Alert.alert(
//       'Clear Saved Hifz Marks?',
//       `This will remove all ${total} red underlined Hifz marks.`,
//       [
//         { text: 'Cancel', style: 'cancel' },
//         {
//           text: 'Clear All',
//           style: 'destructive',
//           onPress: async () => {
//             const cleared = await clearAllHifzMistakes();
//             setMistakesState(cleared);
//             Toast.show({ type: 'success', text1: 'Hifz marks cleared' });
//           },
//         },
//       ]
//     );
//   };
//
//   const current13Page = juz13Pages[juz13PageIndex] || null;
//   const activePageObj =
//     mushafMode === '15'
//       ? page15Data
//       : current13Page
//         ? { ...current13Page, juzNumber: juz13 }
//         : null;
//
//   const activePageFirstToken =
//     activePageObj?.lines?.[0]?.tokens?.[0] ||
//     activePageObj?.rows?.find((r) => r.tokens?.length)?.tokens?.[0] ||
//     null;
//   const activePageSurahNumber = activePageFirstToken?.surahNumber || 1;
//
//   const canGoPrev = mushafMode === '15' ? page15 > 1 : juz13PageIndex > 0 || juz13 > 1;
//   const canGoNext =
//     mushafMode === '15'
//       ? page15 < TOTAL_15LINE_PAGES
//       : juz13PageIndex + 1 < juz13Pages.length || juz13 < 30;
//
//   const goPrevPage = () => {
//     if (mushafMode === '15') {
//       if (page15 > 1) setPage15((p) => p - 1);
//     } else if (juz13PageIndex > 0) {
//       setJuz13PageIndex((i) => i - 1);
//     } else if (juz13 > 1) {
//       jumpToLast13PageRef.current = true;
//       setJuz13((j) => j - 1);
//     }
//   };
//
//   const goNextPage = () => {
//     if (mushafMode === '15') {
//       if (page15 < TOTAL_15LINE_PAGES) setPage15((p) => p + 1);
//     } else if (juz13PageIndex + 1 < juz13Pages.length) {
//       setJuz13PageIndex((i) => i + 1);
//     } else if (juz13 < 30) {
//       setJuz13((j) => j + 1);
//     }
//   };
//
//   const openJumpModal = (tab = 'surah') => {
//     setPageInputText(String(mushafMode === '15' ? page15 : juz13PageIndex + 1));
//     setJumpTab(tab);
//     setShowJumpModal(true);
//   };
//
//   const handleJumpToPageNumber = (rawNum) => {
//     const num = parseInt(String(rawNum || pageInputText), 10);
//     if (isNaN(num) || num < 1) {
//       Toast.show({ type: 'error', text1: 'Enter a valid page number' });
//       return;
//     }
//     if (mushafMode === '15') {
//       const clamped = Math.max(1, Math.min(TOTAL_15LINE_PAGES, num));
//       setPage15(clamped);
//     } else {
//       const max13 = Math.max(1, juz13Pages.length);
//       const clamped = Math.max(1, Math.min(max13, num));
//       setJuz13PageIndex(clamped - 1);
//     }
//     setShowJumpModal(false);
//   };
//
//   const totalMistakes = getTotalMistakeCount(mistakesState);
//
//   return (
//     <View style={styles.container}>
//       {/* Top Toolbar */}
//       <View style={styles.toolbar}>
//         {/* 15-Line vs 13-Line Segmented Switcher */}
//         <View style={styles.modeSwitch}>
//           <TouchableOpacity
//             style={[styles.modeBtn, mushafMode === '15' && styles.modeBtnActive]}
//             onPress={() => setMushafMode('15')}
//             activeOpacity={0.8}
//           >
//             <Text style={[styles.modeBtnText, mushafMode === '15' && styles.modeBtnTextActive]}>
//               15-Line
//             </Text>
//           </TouchableOpacity>
//           <TouchableOpacity
//             style={[styles.modeBtn, mushafMode === '13' && styles.modeBtnActive]}
//             onPress={() => setMushafMode('13')}
//             activeOpacity={0.8}
//           >
//             <Text style={[styles.modeBtnText, mushafMode === '13' && styles.modeBtnTextActive]}>
//               13-Line
//             </Text>
//           </TouchableOpacity>
//         </View>
//
//         <View style={styles.toolbarActions}>
//           {/* Surah / Para / Page Index Jump */}
//           <TouchableOpacity
//             style={styles.toolBtn}
//             onPress={() => openJumpModal('surah')}
//             activeOpacity={0.8}
//           >
//             <Ionicons name="list-outline" size={16} color="#0a3d1f" />
//             <Text style={styles.toolBtnText}>Surah / Para</Text>
//           </TouchableOpacity>
//
//           {/* Unified Settings (Roman English, Script, Size, Qari, Hifz, Word Voice) */}
//           <TouchableOpacity
//             style={styles.settingsIconBtn}
//             onPress={() => setShowSettingsModal(true)}
//             activeOpacity={0.8}
//           >
//             <Ionicons name="settings-outline" size={18} color="#ffffff" />
//           </TouchableOpacity>
//         </View>
//       </View>
//
//       <WordTranslationBanner
//         wordData={tappedWordData}
//         loading={loadingWordMeaning}
//         arabicFontFamily={selectedFont}
//         autoVoice={autoWordVoice}
//         onToggleAutoVoice={async () => {
//           const next = !autoWordVoiceRef.current;
//           autoWordVoiceRef.current = next;
//           setAutoWordVoice(next);
//           await setWordAutoVoiceEnabled(next);
//           if (!next) {
//             stopWordVoice();
//             quranAudioService.stop();
//           }
//         }}
//         onPlayWordVoice={() => {
//           if (!tappedWordData) return;
//           mushafPlayTargetRef.current = null;
//           setActiveAyahKey(null);
//           playWordVoice({ wordData: tappedWordData, mode: 'word' }).catch(() => {});
//         }}
//         onPlayEnglishVoice={() => {
//           if (!tappedWordData) return;
//           mushafPlayTargetRef.current = null;
//           setActiveAyahKey(null);
//           playWordVoice({ wordData: tappedWordData, mode: 'english' }).catch(() => {});
//         }}
//         onPlayRomanVoice={() => {
//           if (!tappedWordData) return;
//           mushafPlayTargetRef.current = null;
//           setActiveAyahKey(null);
//           playWordVoice({ wordData: tappedWordData, mode: 'roman' }).catch(() => {});
//         }}
//         onPlayAyah={() => {
//           if (!tappedWordData) return;
//           stopWordVoice();
//           playAyahByNumber(tappedWordData.surahNumber, tappedWordData.ayahNumber);
//         }}
//         onPlayAyahEnglish={() => {
//           if (!tappedWordData) return;
//           stopWordVoice();
//           const sNum = Number(tappedWordData.surahNumber);
//           const aNum = Number(tappedWordData.ayahNumber);
//           setActiveAyahKey(`${sNum}:${aNum}`);
//           mushafPlayTargetRef.current = {
//             surahNum: sNum,
//             surahName: tappedWordData.surahName,
//             ayahNum: aNum,
//             phase: 'english',
//           };
//           quranAudioService.play(getAyahEnglishAudioUrl(sNum, aNum), {
//             surahNumber: sNum,
//             surahName: tappedWordData.surahName,
//             ayahNumber: aNum,
//             reciter: 'Sahih Intl (English)',
//           });
//         }}
//         onOpenTafseer={() => {
//           if (!tappedWordData) return;
//           setTafseerTarget({
//             surahNumber: tappedWordData.surahNumber,
//             ayahNumber: tappedWordData.ayahNumber,
//           });
//         }}
//         onClose={() => {
//           stopWordVoice();
//           setTappedWordData(null);
//           setSelectedWordKey(null);
//           setLoadingWordMeaning(false);
//         }}
//       />
//
//       {/* Active Hifz Mode & Live Mistake Counter Banner (only when Hifz ON in Settings) */}
//       {hifzMode && (
//         <View style={styles.hifzBanner}>
//           <TouchableOpacity
//             style={{ flex: 1 }}
//             onPress={() => setShowMistakesModal(true)}
//             activeOpacity={0.75}
//           >
//             <Text style={styles.hifzBannerTitle}>
//               {hifzMode ? 'Hifz Listening ON' : 'Hifz Mistake Counter'} • Total: {totalMistakes}
//             </Text>
//             <Text style={styles.hifzBannerSub}>
//               {hifzMode
//                 ? `Page ${mushafMode === '15' ? page15 : juz13PageIndex + 1}: ${getPageMistakeCount(mistakesState, mushafMode === '15' ? page15 : juz13PageIndex + 1)} • Tap word or use +1`
//                 : 'Tap here to view / count mistakes'}
//             </Text>
//           </TouchableOpacity>
//
//           <View style={styles.counterTallyGroup}>
//             <TouchableOpacity
//               onPress={async () => setMistakesState(await adjustManualMistakeCount(mistakesState, -1))}
//               style={styles.counterStepBtn}
//               activeOpacity={0.75}
//             >
//               <Text style={styles.counterStepText}>-1</Text>
//             </TouchableOpacity>
//             <TouchableOpacity
//               onPress={async () => setMistakesState(await adjustManualMistakeCount(mistakesState, 1))}
//               style={styles.counterStepBtn}
//               activeOpacity={0.75}
//             >
//               <Text style={styles.counterStepText}>+1</Text>
//             </TouchableOpacity>
//           </View>
//
//           <TouchableOpacity
//             onPress={() => setShowMistakesModal(true)}
//             style={styles.clearBtn}
//             activeOpacity={0.75}
//           >
//             <Text style={styles.clearBtnText}>List ({totalMistakes})</Text>
//           </TouchableOpacity>
//         </View>
//       )}
//
//       {/* Mushaf Page Content with Finger Pinch-to-Zoom & Finger-Drag Page Turn */}
//       <View
//         style={{ flex: 1 }}
//         onLayout={(e) => {
//           const h = e.nativeEvent?.layout?.height;
//           if (h && Math.abs(h - stageHeight) > 4) {
//             setStageHeight(h);
//           }
//         }}
//       >
//         {loading ? (
//           <View style={styles.centerBox}>
//             <ActivityIndicator size="large" color="#1b6b3c" />
//             <Text style={styles.loadingText}>
//               Loading {mushafMode}-Line Mushaf...
//             </Text>
//           </View>
//         ) : (
//           <PinchZoomView
//             fontSize={arabicFontSize}
//             onPinchStateChange={setIsPinching}
//             onZoomChange={(val) => setArabicFontSize(val)}
//             onZoomEnd={async (val) => {
//               setArabicFontSize(val);
//               try {
//                 await AsyncStorage.setItem('quran_arabic_font_size', String(val));
//               } catch (_) { }
//             }}
//           >
//             <SwipePageView
//               ref={swipePageRef}
//               canGoPrev={canGoPrev}
//               canGoNext={canGoNext}
//               onPrevPage={goPrevPage}
//               onNextPage={goNextPage}
//               rtl
//               prevLabel={
//                 mushafMode === '15'
//                   ? `Page ${Math.max(1, page15 - 1)}`
//                   : juz13PageIndex > 0
//                     ? `Page ${juz13PageIndex}`
//                     : `Para ${Math.max(1, juz13 - 1)}`
//               }
//               nextLabel={
//                 mushafMode === '15'
//                   ? `Page ${Math.min(TOTAL_15LINE_PAGES, page15 + 1)}`
//                   : juz13PageIndex + 1 < juz13Pages.length
//                     ? `Page ${juz13PageIndex + 2}`
//                     : `Para ${Math.min(30, juz13 + 1)}`
//               }
//               disabled={isPinching || loading}
//             >
//               <ScrollView
//                 scrollEnabled={!isPinching}
//                 contentContainerStyle={styles.scrollContent}
//                 showsVerticalScrollIndicator={false}
//               >
//                 <MushafPageView
//                   mode={mushafMode}
//                   pageData={activePageObj}
//                   selectedFont={selectedFont}
//                   scriptType={scriptType}
//                   showRomanEnglish={showRomanEnglish}
//                   arabicFontSize={arabicFontSize}
//                   surahFontStyle={surahFontStyle}
//                   minPageHeight={stageHeight > 0 ? Math.max(420, stageHeight - 16) : 0}
//                   hifzMode={hifzMode}
//                   mistakesState={mistakesState}
//                   onToggleWordMistake={handleToggleWord}
//                   onToggleAyahMistake={handleToggleAyah}
//                   onPressAyah={handlePressAyah}
//                   onLongPressAyah={handleLongPressAyah}
//                   onPressMistakeBadge={() => setShowMistakesModal(true)}
//                   onPressHeaderPage={() => openJumpModal('page')}
//                   onPressHeaderSurah={() => openJumpModal('surah')}
//                   onPressHeaderJuz={() => openJumpModal('juz')}
//                   activeAyahKey={activeAyahKey}
//                   selectedWordKey={selectedWordKey}
//                 />
//               </ScrollView>
//             </SwipePageView>
//           </PinchZoomView>
//         )}
//       </View>
//
//       {/* Active Ayah Audio Mini-Player with Close Button */}
//       {(activeAyahKey || mushafAudioStatus.isPlaying) && (
//         <View style={styles.audioPlayerStrip}>
//           <View style={{ flex: 1 }}>
//             <Text style={styles.audioPlayerTitle} numberOfLines={1}>
//               {mushafAudioStatus?.metadata?.surahName
//                 ? `${mushafAudioStatus.metadata.surahName} • Ayah ${mushafAudioStatus.metadata.ayahNumber || ''}`
//                 : `Ayah ${activeAyahKey || ''} Playing`}
//             </Text>
//             <Text style={styles.audioPlayerSub} numberOfLines={1}>
//               {mushafAudioStatus.isBuffering
//                 ? 'Loading audio...'
//                 : mushafAudioStatus.isPlaying
//                   ? `Reciting • ${mushafAudioStatus?.metadata?.reciter || 'Quran'}`
//                   : 'Paused'}
//             </Text>
//           </View>
//
//           <TouchableOpacity
//             onPress={handleToggleMushafAudio}
//             style={styles.audioStripBtn}
//             activeOpacity={0.8}
//           >
//             {mushafAudioStatus.isBuffering ? (
//               <ActivityIndicator size="small" color="#ffffff" />
//             ) : (
//               <Ionicons
//                 name={mushafAudioStatus.isPlaying ? 'pause' : 'play'}
//                 size={16}
//                 color="#ffffff"
//               />
//             )}
//           </TouchableOpacity>
//
//           <TouchableOpacity
//             onPress={handleStopMushafAudio}
//             style={styles.audioCloseBtn}
//             activeOpacity={0.8}
//           >
//             <Ionicons name="close" size={16} color="#ffffff" />
//             <Text style={styles.audioCloseBtnText}>Close</Text>
//           </TouchableOpacity>
//         </View>
//       )}
//
//       {/* Bottom Page Navigation Bar */}
//       <View style={styles.pagerBar}>
//         <TouchableOpacity
//           onPress={() =>
//             swipePageRef.current ? swipePageRef.current.turnPrev() : goPrevPage()
//           }
//           disabled={!canGoPrev}
//           style={[styles.pagerBtn, !canGoPrev && styles.pagerBtnDisabled]}
//           activeOpacity={0.75}
//         >
//           <Ionicons name="chevron-back" size={18} color={canGoPrev ? '#1b6b3c' : '#9ca3af'} />
//           <Text style={[styles.pagerBtnText, !canGoPrev && { color: '#9ca3af' }]}>Prev</Text>
//         </TouchableOpacity>
//
//         <TouchableOpacity
//           onPress={() => openJumpModal('page')}
//           style={styles.pagerCenterPill}
//           activeOpacity={0.75}
//         >
//           <Text style={styles.pagerCenterText}>
//             {mushafMode === '15'
//               ? `Page ${page15} / ${TOTAL_15LINE_PAGES}`
//               : `Para ${juz13} • Page ${juz13PageIndex + 1} / ${juz13Pages.length || 1}`}
//           </Text>
//         </TouchableOpacity>
//
//         <TouchableOpacity
//           onPress={() =>
//             swipePageRef.current ? swipePageRef.current.turnNext() : goNextPage()
//           }
//           disabled={!canGoNext}
//           style={[styles.pagerBtn, !canGoNext && styles.pagerBtnDisabled]}
//           activeOpacity={0.75}
//         >
//           <Text style={[styles.pagerBtnText, !canGoNext && { color: '#9ca3af' }]}>Next</Text>
//           <Ionicons name="chevron-forward" size={18} color={canGoNext ? '#1b6b3c' : '#9ca3af'} />
//         </TouchableOpacity>
//       </View>
//
//       {/* Dismissible Ayah Tap Action Modal (with explicit Close buttons) */}
//       <Modal
//         visible={Boolean(selectedAyahAction)}
//         transparent
//         animationType="fade"
//         onRequestClose={() => setSelectedAyahAction(null)}
//       >
//         <TouchableOpacity
//           style={styles.actionOverlay}
//           activeOpacity={1}
//           onPress={() => setSelectedAyahAction(null)}
//         >
//           <TouchableOpacity
//             style={styles.actionSheet}
//             activeOpacity={1}
//             onPress={(e) => e.stopPropagation()}
//           >
//             <View style={styles.actionHeader}>
//               <View style={{ flex: 1 }}>
//                 <Text style={styles.actionTitle}>
//                   Surah {selectedAyahAction?.surahName} ({selectedAyahAction?.key})
//                 </Text>
//                 <Text style={styles.actionSub}>
//                   Reciter: {selectedAyahAction?.reciterName}
//                 </Text>
//               </View>
//               <TouchableOpacity
//                 onPress={() => setSelectedAyahAction(null)}
//                 style={styles.modalCloseBtn}
//                 activeOpacity={0.75}
//               >
//                 <Ionicons name="close" size={20} color="#333" />
//               </TouchableOpacity>
//             </View>
//
//             <TouchableOpacity
//               style={[styles.actionBtn, styles.actionBtnPrimary]}
//               onPress={() => {
//                 if (!selectedAyahAction) return;
//                 const { surahNum, surahName, ayahNum, ayahText } = selectedAyahAction;
//                 setSelectedAyahAction(null);
//                 setTafseerTarget({
//                   surahNumber: surahNum,
//                   surahName,
//                   ayah: { numberInSurah: ayahNum, text: ayahText || '' },
//                 });
//               }}
//               activeOpacity={0.8}
//             >
//               <Ionicons name="book-outline" size={20} color="#ffffff" />
//               <Text style={styles.actionBtnPrimaryText}>Read Tafseer</Text>
//             </TouchableOpacity>
//
//             {!!selectedAyahAction?.wordToken && (
//               <TouchableOpacity
//                 style={styles.actionBtn}
//                 onPress={() => {
//                   const act = selectedAyahAction;
//                   setSelectedAyahAction(null);
//                   if (act?.wordToken) {
//                     handlePressAyah(act.surahNum, act.ayahNum, act.wordToken);
//                   }
//                 }}
//                 activeOpacity={0.8}
//               >
//                 <Ionicons name="language-outline" size={19} color="#0a3d1f" />
//                 <Text style={styles.actionBtnText}>Word Meaning & Voice</Text>
//               </TouchableOpacity>
//             )}
//
//             <TouchableOpacity
//               style={styles.actionBtn}
//               onPress={handlePlaySelectedAyah}
//               activeOpacity={0.8}
//             >
//               <Ionicons name="play-circle-outline" size={20} color="#0a3d1f" />
//               <Text style={styles.actionBtnText}>Play Ayah</Text>
//             </TouchableOpacity>
//
//             <TouchableOpacity
//               style={styles.actionBtn}
//               onPress={() => {
//                 if (!selectedAyahAction) return;
//                 const { surahNum, ayahNum } = selectedAyahAction;
//                 setSelectedAyahAction(null);
//                 handleToggleAyah({
//                   surahNumber: surahNum,
//                   ayahNumber: ayahNum,
//                   pageNumber: mushafMode === '15' ? page15 : juz13PageIndex + 1,
//                 });
//               }}
//               activeOpacity={0.8}
//             >
//               <Ionicons name="alert-circle-outline" size={19} color="#dc2626" />
//               <Text style={[styles.actionBtnText, { color: '#b91c1c' }]}>
//                 {selectedAyahAction && mistakesState?.ayahs?.[selectedAyahAction.key]
//                   ? 'Unmark Hifz Mistake'
//                   : 'Mark Hifz Mistake'}
//               </Text>
//             </TouchableOpacity>
//
//             <TouchableOpacity
//               style={styles.actionCancelBtn}
//               onPress={() => setSelectedAyahAction(null)}
//               activeOpacity={0.75}
//             >
//               <Text style={styles.actionCancelBtnText}>Close</Text>
//             </TouchableOpacity>
//           </TouchableOpacity>
//         </TouchableOpacity>
//       </Modal>
//
//       {/* Surah & Para Index Jump Modal */}
//       <Modal
//         visible={showJumpModal}
//         animationType="slide"
//         transparent
//         onRequestClose={() => setShowJumpModal(false)}
//       >
//         <KeyboardAvoidingView
//           style={styles.modalOverlay}
//           behavior={Platform.OS === 'ios' ? 'padding' : undefined}
//         >
//           <View style={styles.modalSheet}>
//             <View style={styles.modalHeader}>
//               <Text style={styles.modalTitle}>Jump to Page / Surah / Para</Text>
//               <TouchableOpacity
//                 onPress={() => setShowJumpModal(false)}
//                 style={styles.modalCloseBtn}
//               >
//                 <Ionicons name="close" size={20} color="#333" />
//               </TouchableOpacity>
//             </View>
//
//             <View style={styles.jumpTabs}>
//               <TouchableOpacity
//                 style={[styles.jumpTab, jumpTab === 'page' && styles.jumpTabActive]}
//                 onPress={() => setJumpTab('page')}
//               >
//                 <Text style={[styles.jumpTabText, jumpTab === 'page' && styles.jumpTabTextActive]}>
//                   Page No.
//                 </Text>
//               </TouchableOpacity>
//               <TouchableOpacity
//                 style={[styles.jumpTab, jumpTab === 'surah' && styles.jumpTabActive]}
//                 onPress={() => setJumpTab('surah')}
//               >
//                 <Text style={[styles.jumpTabText, jumpTab === 'surah' && styles.jumpTabTextActive]}>
//                   Surahs (114)
//                 </Text>
//               </TouchableOpacity>
//               <TouchableOpacity
//                 style={[styles.jumpTab, jumpTab === 'juz' && styles.jumpTabActive]}
//                 onPress={() => setJumpTab('juz')}
//               >
//                 <Text style={[styles.jumpTabText, jumpTab === 'juz' && styles.jumpTabTextActive]}>
//                   Para (30)
//                 </Text>
//               </TouchableOpacity>
//             </View>
//
//             {jumpTab === 'page' ? (
//               <View style={{ flex: 1 }}>
//                 <View style={styles.pageJumpInputRow}>
//                   <TextInput
//                     style={styles.pageJumpInput}
//                     value={pageInputText}
//                     onChangeText={setPageInputText}
//                     keyboardType="number-pad"
//                     placeholder={
//                       mushafMode === '15'
//                         ? `Enter Page (1 - ${TOTAL_15LINE_PAGES})`
//                         : `Enter Page (1 - ${juz13Pages.length || 1})`
//                     }
//                     placeholderTextColor="#888"
//                     returnKeyType="go"
//                     onSubmitEditing={() => handleJumpToPageNumber()}
//                   />
//                   <TouchableOpacity
//                     style={styles.pageJumpGoBtn}
//                     onPress={() => handleJumpToPageNumber()}
//                     activeOpacity={0.8}
//                   >
//                     <Text style={styles.pageJumpGoBtnText}>Open</Text>
//                   </TouchableOpacity>
//                 </View>
//
//                 <FlatList
//                   style={{ flex: 1 }}
//                   keyboardShouldPersistTaps="handled"
//                   initialNumToRender={40}
//                   maxToRenderPerBatch={40}
//                   data={Array.from(
//                     {
//                       length:
//                         mushafMode === '15'
//                           ? TOTAL_15LINE_PAGES
//                           : Math.max(1, juz13Pages.length),
//                     },
//                     (_, i) => i + 1
//                   )}
//                   keyExtractor={(p) => `pg-${p}`}
//                   numColumns={4}
//                   columnWrapperStyle={{ gap: 8, marginBottom: 8 }}
//                   renderItem={({ item: pNum }) => {
//                     const isCurrent =
//                       mushafMode === '15'
//                         ? page15 === pNum
//                         : juz13PageIndex + 1 === pNum;
//                     return (
//                       <TouchableOpacity
//                         style={[
//                           styles.pageGridChip,
//                           isCurrent && styles.pageGridChipActive,
//                         ]}
//                         onPress={() => handleJumpToPageNumber(pNum)}
//                         activeOpacity={0.75}
//                       >
//                         <Text
//                           style={[
//                             styles.pageGridChipText,
//                             isCurrent && styles.pageGridChipTextActive,
//                           ]}
//                         >
//                           p.{pNum}
//                         </Text>
//                       </TouchableOpacity>
//                     );
//                   }}
//                 />
//               </View>
//             ) : jumpTab === 'surah' ? (
//               <FlatList
//                 data={SURAHS_LIST}
//                 keyExtractor={(item) => String(item.number)}
//                 renderItem={({ item }) => {
//                   const calligraphy = getSurahCalligraphyProps(item.number, surahFontStyle);
//                   return (
//                     <TouchableOpacity
//                       style={styles.indexRow}
//                       onPress={() => handleJumpToSurah(item)}
//                       activeOpacity={0.7}
//                     >
//                       <View style={styles.indexBadge}>
//                         <Text style={styles.indexBadgeText}>{item.number}</Text>
//                       </View>
//                       <View style={{ flex: 1, marginLeft: 10 }}>
//                         <Text style={styles.indexTitle}>{item.englishName}</Text>
//                         <Text style={styles.indexSub}>
//                           Page {SURAH_PAGE_RANGES[item.number - 1]?.[0] || 1} • {item.numberOfAyahs} Ayahs
//                         </Text>
//                       </View>
//                       <Text
//                         style={[styles.indexCalligraphy, { fontFamily: calligraphy.fontFamily }]}
//                         allowFontScaling={false}
//                       >
//                         {calligraphy.text}
//                       </Text>
//                     </TouchableOpacity>
//                   );
//                 }}
//               />
//             ) : (
//               <FlatList
//                 data={Array.from({ length: 30 }, (_, i) => i + 1)}
//                 keyExtractor={(j) => String(j)}
//                 renderItem={({ item: juzNum }) => (
//                   <TouchableOpacity
//                     style={styles.indexRow}
//                     onPress={() => handleJumpToJuz(juzNum)}
//                     activeOpacity={0.7}
//                   >
//                     <View style={styles.indexBadge}>
//                       <Text style={styles.indexBadgeText}>{juzNum}</Text>
//                     </View>
//                     <View style={{ flex: 1, marginLeft: 10 }}>
//                       <Text style={styles.indexTitle}>Para / Juz {juzNum}</Text>
//                       <Text style={styles.indexSub}>
//                         Starts Page {JUZ_START_PAGES[juzNum - 1]}
//                       </Text>
//                     </View>
//                     <Ionicons name="chevron-forward" size={18} color="#1b6b3c" />
//                   </TouchableOpacity>
//                 )}
//               />
//             )}
//           </View>
//         </KeyboardAvoidingView>
//       </Modal>
//
//       {/* Unified Settings Modal */}
//       <QuranSettingsModal
//         visible={showSettingsModal}
//         onClose={() => setShowSettingsModal(false)}
//         arabicFontSize={arabicFontSize}
//         onFontSliderChange={(val) => setArabicFontSize(val)}
//         onUpdateFontSize={async (val) => {
//           setArabicFontSize(val);
//           try {
//             await AsyncStorage.setItem('quran_arabic_font_size', String(val));
//           } catch (_) { }
//         }}
//         selectedFont={selectedFont}
//         onUpdateFont={async (fontFamily) => {
//           setSelectedFont(fontFamily);
//           try {
//             await AsyncStorage.setItem('quran_arabic_font_family', fontFamily);
//           } catch (_) { }
//         }}
//         scriptType={scriptType}
//         onUpdateScriptType={updateScriptType}
//         showRomanEnglish={showRomanEnglish}
//         onUpdateRomanEnglish={updateShowRomanEnglish}
//         autoWordVoice={autoWordVoice}
//         onToggleAutoWordVoice={async (nextVal) => {
//           const enabled = Boolean(nextVal);
//           autoWordVoiceRef.current = enabled;
//           setAutoWordVoice(enabled);
//           await setWordAutoVoiceEnabled(enabled);
//           if (!enabled) stopWordVoice();
//         }}
//         hifzMode={hifzMode}
//         onToggleHifzMode={(nextVal) => setHifzMode(Boolean(nextVal))}
//         totalMistakes={totalMistakes}
//         onOpenMistakesModal={() => {
//           setShowSettingsModal(false);
//           setShowMistakesModal(true);
//         }}
//         surahFontStyle={surahFontStyle}
//         onUpdateSurahFontStyle={async (fontId) => {
//           setSurahFontStyle(fontId);
//           try {
//             await AsyncStorage.setItem(SURAH_CALLIGRAPHY_STORAGE_KEY, fontId);
//           } catch (_) { }
//         }}
//         selectedReciter={selectedReciter}
//         onUpdateReciter={async (recId) => {
//           setSelectedReciter(recId);
//           try {
//             await AsyncStorage.setItem(RECITER_STORAGE_KEY, recId);
//           } catch (_) { }
//         }}
//         playWithTranslation={playWithTranslation}
//         onUpdatePlayWithTranslation={async (nextVal) => {
//           const enabled = Boolean(nextVal);
//           setPlayWithTranslation(enabled);
//           playWithTranslationRef.current = enabled;
//           try {
//             await AsyncStorage.setItem(AUDIO_WITH_TRANSLATION_STORAGE_KEY, enabled ? 'true' : 'false');
//           } catch (_) { }
//         }}
//         playbackRate={playbackRate}
//         onUpdatePlaybackRate={async (spd) => {
//           setPlaybackRate(spd);
//           await quranAudioService.setPlaybackRate(spd);
//         }}
//         tafseerEdition={tafseerEdition}
//         onUpdateTafseerEdition={async (ed) => {
//           setTafseerEdition(ed);
//           try {
//             await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
//           } catch (_) { }
//         }}
//         showTranslationsSection={false}
//       />
//
//       {/* Tafseer Ibn Kathir Modal */}
//       <TafseerModal
//         visible={Boolean(tafseerTarget)}
//         onClose={() => setTafseerTarget(null)}
//         surahNumber={tafseerTarget?.surahNumber || 1}
//         surahName={tafseerTarget?.surahName || ''}
//         ayah={tafseerTarget?.ayah}
//         tafseerEdition={tafseerEdition}
//         onChangeEdition={async (ed) => {
//           setTafseerEdition(ed);
//           try {
//             await AsyncStorage.setItem(TAFSEER_EDITION_STORAGE_KEY, ed);
//           } catch (_) { }
//         }}
//         arabicFontFamily={selectedFont}
//       />
//
//       {/* Hifz Mistake Counter Modal */}
//       <HifzMistakesModal
//         visible={showMistakesModal}
//         onClose={() => setShowMistakesModal(false)}
//         mistakesState={mistakesState}
//         onAdjustItemCount={async (type, key, delta) => {
//           const next = await adjustMistakeCount(mistakesState, type, key, delta);
//           setMistakesState(next);
//         }}
//         onAdjustManualCount={async (delta) => {
//           const next = await adjustManualMistakeCount(mistakesState, delta);
//           setMistakesState(next);
//         }}
//         onClearAll={async () => {
//           const cleared = await clearAllHifzMistakes();
//           setMistakesState(cleared);
//           Toast.show({ type: 'success', text1: 'Hifz mistakes cleared' });
//         }}
//         onJumpToMistake={(item) => {
//           setShowMistakesModal(false);
//           if (mushafMode === '15' && item.pageNumber) {
//             setPage15(item.pageNumber);
//           } else {
//             const surahMeta = SURAHS_LIST.find((s) => s.number === Number(item.surahNumber));
//             if (surahMeta) {
//               navigation.navigate('SurahDetail', {
//                 surahNumber: surahMeta.number,
//                 surahName: surahMeta.englishName,
//                 arabicName: surahMeta.name,
//                 totalAyahs: surahMeta.numberOfAyahs,
//               });
//             }
//           }
//         }}
//       />
//     </View>
//   );
// }
//
// export default function MushafScreen(props) {
//   return (
//     <ErrorBoundary title="Mushaf Reader Error">
//       <MushafScreenComponent {...props} />
//     </ErrorBoundary>
//   );
// }
//