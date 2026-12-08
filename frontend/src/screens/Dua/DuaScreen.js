import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Share,
} from 'react-native';
import styles from '../../styles/DuaScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DUA_CATEGORIES, DUAS_LIST, HISNUL_CHAPTERS } from '../../data/duaData';
import { quranAudioService } from '../../services/quranAudioService';
import { resolveDuaAudioUri, getOfflineLibraryStatus } from '../../services/offlineLibraryService';
import OfflineLibraryModal from '../../components/OfflineLibraryModal';
import Toast from 'react-native-toast-message';
import ErrorBoundary from '../../components/ErrorBoundary';

function DuaScreenComponent({ navigation }) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tasbihCounts, setTasbihCounts] = useState({});
  const [favorites, setFavorites] = useState([]);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [duaAudioOffline, setDuaAudioOffline] = useState(false);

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
    } catch (_) {}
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

  const handleToggleAudio = async (dua) => {
    if (!dua.audioUrl) return;
    const targetUri = await resolveDuaAudioUri(dua.audioUrl);
    const isSame =
      audioStatus.metadata?.duaId === dua.id ||
      audioStatus.url === dua.audioUrl ||
      audioStatus.url === targetUri;

    if (isSame && audioStatus.isPlaying) {
      await quranAudioService.pause();
    } else if (isSame && !audioStatus.isPlaying) {
      await quranAudioService.resume();
    } else {
      await quranAudioService.play(targetUri, {
        duaId: dua.id,
        title: dua.title,
        arabicTitle: dua.urduTitle || dua.arabicTitle,
        reciter: dua.isHisnulMuslim
          ? 'Hisnul Muslim • Arabic Voice'
          : 'Sheikh Mishary Rashid Alafasy',
      });
    }
  };

  const handleShareDua = async (dua) => {
    try {
      const message = `${dua.arabicTitle}${dua.urduTitle ? `\n${dua.urduTitle}` : ''}\n\n${dua.arabic}\n\nTransliteration:\n${dua.transliteration}\n\nEnglish:\n"${dua.translation}"${dua.urduTranslation ? `\n\nاردو:\n${dua.urduTranslation}` : ''}\n\nReference: ${dua.reference}\n\n— Jamait App`;
      await Share.share({ message });
    } catch (_) {}
  };

  const handleCopyDua = async (dua) => {
    const textToCopy = `${dua.arabic}\n\n"${dua.translation}"${dua.urduTranslation ? `\n\n${dua.urduTranslation}` : ''}\n(${dua.reference})`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      }
    } catch (_) {}

    Toast.show({
      type: 'success',
      text1: 'Dua Copied 📋',
      text2: 'Arabic, Urdu & English translation copied.',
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
      const matchRef = dua.reference?.toLowerCase().includes(q);
      const matchHisnulTag = dua.isHisnulMuslim && (q.includes('hisnul') || q.includes('hisn') || q.includes('ahle'));
      return (
        matchTitle ||
        matchChapter ||
        matchUrduTitle ||
        matchArabicTitle ||
        matchArabic ||
        matchRoman ||
        matchTrans ||
        matchUrduTrans ||
        matchRef ||
        matchHisnulTag
      );
    }

    return true;
  });

  const currentCounts = (tasbihCounts && typeof tasbihCounts === 'object') ? tasbihCounts : {};
  const renderDuaItem = ({ item }) => {
    const isSameTrack =
      audioStatus.metadata?.duaId === item.id || audioStatus.url === item.audioUrl;
    const isPlaying = isSameTrack && audioStatus.isPlaying;
    const isBuffering = isSameTrack && audioStatus.isBuffering;
    const isFav = currentFavs.includes(item.id);
    const count = currentCounts[item.id] || 0;
    const target = item.recommendedCount || 1;
    const isCompleted = count >= target && count > 0;

    return (
      <View style={[styles.duaCard, isPlaying && styles.duaCardActive]}>
        {/* Card Header */}
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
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

        {/* Arabic Text Box */}
        <View style={styles.arabicBox}>
          <Text style={styles.arabicText}>{item.arabic}</Text>
        </View>

        {/* Transliteration */}
        {item.transliteration ? (
          <View style={styles.transliterationBox}>
            <Text style={styles.transliterationLabel}>Transliteration:</Text>
            <Text style={styles.transliterationText}>{item.transliteration}</Text>
          </View>
        ) : null}

        {/* Translation */}
        <View style={styles.translationBox}>
          <Text style={styles.translationText}>"{item.translation}"</Text>
        </View>

        {/* Urdu Translation */}
        {!!item.urduTranslation && (
          <View style={styles.urduTranslationBox}>
            <Text style={styles.urduTranslationText}>{item.urduTranslation}</Text>
          </View>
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
              !item.audioUrl && styles.audioButtonDisabled,
            ]}
            onPress={() => handleToggleAudio(item)}
            activeOpacity={0.8}
            disabled={!item.audioUrl}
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
                onPress={() => setSelectedCategory(item.id)}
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

      {/* Offline Duas + Audio Manager Banner */}
      <TouchableOpacity
        onPress={() => setShowOfflineModal(true)}
        activeOpacity={0.8}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: duaAudioOffline ? '#dcfce7' : '#eef6f0',
          marginHorizontal: 14,
          marginTop: 10,
          marginBottom: 2,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: duaAudioOffline ? '#86efac' : '#c9e2d2',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <Ionicons
            name={duaAudioOffline ? 'checkmark-circle' : 'cloud-download-outline'}
            size={17}
            color="#1b6b3c"
          />
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#0a3d1f', flex: 1 }} numberOfLines={1}>
            {duaAudioOffline
              ? `All ${DUAS_LIST.length} Duas (${HISNUL_CHAPTERS.length} Hisnul Muslim Ch.) + Audio Offline`
              : `${DUAS_LIST.length} Duas (${HISNUL_CHAPTERS.length} Hisnul Muslim Ch.) Offline • Download Audio`}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color="#1b6b3c" />
      </TouchableOpacity>

      {/* Dua List */}
      <FlatList
        data={filteredDuas}
        keyExtractor={(item) => item.id}
        renderItem={renderDuaItem}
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
                {audioStatus.metadata?.arabicTitle || 'Sheikh Mishary Rashid Alafasy'}
              </Text>
            </View>
          </View>

          <View style={styles.playerControls}>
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
              onPress={() => quranAudioService.stop()}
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
