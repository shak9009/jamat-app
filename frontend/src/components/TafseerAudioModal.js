import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { SURAHS_LIST } from '../data/quranData';
import { URDU_FONT_FAMILY } from '../constants/fonts';
import {
  tafseerAudioService,
  downloadIbnKathirSurahAudioOffline,
  getOfflineIbnKathirSurahAudioPath,
} from '../services/tafseerAudioService';

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${m < 10 ? '0' : ''}${m}:${rem < 10 ? '0' : ''}${rem}`;
  }
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export default function TafseerAudioModal({
  visible,
  onClose,
  initialSurahNumber = 1,
}) {
  const [playModeTab, setPlayModeTab] = useState('surah_mp3'); // 'surah_mp3' | 'ayah_audio'
  const [searchQuery, setSearchQuery] = useState('');
  const [audioState, setAudioState] = useState(() => tafseerAudioService.getState());
  const [offlineMap, setOfflineMap] = useState({});
  const [downloadingSurah, setDownloadingSurah] = useState(null);
  const [ayahInputMap, setAyahInputMap] = useState({}); // { [surahNumber]: '1' }

  useEffect(() => {
    const unsub = tafseerAudioService.subscribe(setAudioState);
    return unsub;
  }, []);

  useEffect(() => {
    if (!visible) return;
    const scanOffline = async () => {
      const next = {};
      const sample = [0, initialSurahNumber, 1, 2, 18, 36, 55, 67, 78, 112, 113, 114];
      for (const sNum of sample) {
        const p = await getOfflineIbnKathirSurahAudioPath(sNum);
        if (p) next[sNum] = true;
      }
      setOfflineMap((prev) => ({ ...prev, ...next }));
    };
    scanOffline();
  }, [visible, initialSurahNumber]);

  const surahEntries = useMemo(() => {
    const base = [
      {
        number: 0,
        englishName: 'Introduction & Biography',
        name: 'مقدمہ تفسیر ابن کثیر',
        englishNameTranslation: 'Muqaddamah Ibn Kathir',
        numberOfAyahs: 0,
      },
      ...SURAHS_LIST,
    ];
    const items = playModeTab === 'surah_mp3' ? base : SURAHS_LIST;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (s) =>
        String(s.number) === q ||
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(searchQuery.trim())
    );
  }, [playModeTab, searchQuery]);

  const handlePlayIbnKathirSurah = async (surahNum) => {
    try {
      const isSame =
        audioState.active &&
        audioState.mode === 'surah_mp3' &&
        Number(audioState.surahNumber) === Number(surahNum);
      if (isSame) {
        if (audioState.isPlaying) await tafseerAudioService.pause();
        else await tafseerAudioService.resume();
        return;
      }
      await tafseerAudioService.playIbnKathirSurahMp3(surahNum);
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Audio Error',
        text2: err?.message || 'Could not play Tafseer Ibn Kathir audio.',
      });
    }
  };

  const handlePlayAyahIbnKathir = async (surahItem) => {
    const rawAyah = parseInt(ayahInputMap[surahItem.number] || '1', 10) || 1;
    const ayahNum = Math.max(1, Math.min(surahItem.numberOfAyahs || 1, rawAyah));
    try {
      const ok = await tafseerAudioService.playAyahTafseer({
        surahNumber: surahItem.number,
        ayahNumber: ayahNum,
        editionId: 'ur-tafseer-ibn-e-kaseer',
      });
      if (!ok) {
        Toast.show({
          type: 'info',
          text1: 'Unavailable',
          text2: `Tafseer Ibn Kathir audio unavailable for ${surahItem.englishName} (${surahItem.number}:${ayahNum}).`,
        });
      }
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Audio Error',
        text2: err?.message || 'Check internet connection and retry.',
      });
    }
  };

  const handleDownloadSurahOffline = async (surahNum) => {
    if (downloadingSurah !== null) return;
    setDownloadingSurah(surahNum);
    try {
      await downloadIbnKathirSurahAudioOffline(surahNum);
      setOfflineMap((prev) => ({ ...prev, [surahNum]: true }));
      Toast.show({
        type: 'success',
        text1: 'Saved Offline',
        text2: `Tafseer Ibn Kathir Surah ${surahNum} MP3 saved offline.`,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Download Failed',
        text2: err?.message || 'Could not save Surah MP3 offline.',
      });
    } finally {
      setDownloadingSurah(null);
    }
  };

  const handleCycleRate = async () => {
    const rates = [0.75, 1.0, 1.25, 1.5];
    const idx = rates.findIndex((r) => Math.abs(r - (audioState.playbackRate || 1)) < 0.05);
    await tafseerAudioService.setRate(rates[(idx + 1) % rates.length]);
  };

  const renderSurahItem = ({ item }) => {
    const isSurahMp3Playing =
      audioState.active &&
      audioState.mode === 'surah_mp3' &&
      Number(audioState.surahNumber) === Number(item.number);

    const isAyahAudioPlaying =
      audioState.active &&
      audioState.mode === 'ayah_tts' &&
      Number(audioState.surahNumber) === Number(item.number) &&
      audioState.editionId === 'ur-tafseer-ibn-e-kaseer';

    const ayahVal = ayahInputMap[item.number] ?? '1';
    const isDownloadingThis = downloadingSurah === item.number;
    const isSavedOffline = Boolean(offlineMap[item.number]);
    const isCurrentHighlight = Number(item.number) === Number(initialSurahNumber);

    return (
      <View
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 14,
          padding: 12,
          marginBottom: 10,
          borderWidth: 1,
          borderColor:
            isSurahMp3Playing || isAyahAudioPlaying || isCurrentHighlight ? '#1b6b3c' : '#e1ece4',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              backgroundColor: isCurrentHighlight ? '#1b6b3c' : '#eef6f0',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: isCurrentHighlight ? '#fff' : '#0a3d1f' }}>
              {item.number === 0 ? 'Intro' : item.number}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14.5, fontWeight: '800', color: '#0a3d1f' }} numberOfLines={1}>
              {item.englishName}
            </Text>
            <Text style={{ fontSize: 11.5, color: '#6b7280' }} numberOfLines={1}>
              {item.englishNameTranslation}
              {item.numberOfAyahs > 0 ? ` • ${item.numberOfAyahs} Ayahs` : ''}
            </Text>
          </View>

          <Text
            style={{
              fontFamily: item.number === 0 ? URDU_FONT_FAMILY : 'Amiri-Regular',
              fontSize: item.number === 0 ? 15 : 18,
              color: '#1b6b3c',
            }}
          >
            {item.name}
          </Text>
        </View>

        {playModeTab === 'surah_mp3' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <TouchableOpacity
              onPress={() => handlePlayIbnKathirSurah(item.number)}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: isSurahMp3Playing && audioState.isPlaying ? '#0a3d1f' : '#1b6b3c',
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 10,
              }}
            >
              {isSurahMp3Playing && audioState.isLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Ionicons
                  name={isSurahMp3Playing && audioState.isPlaying ? 'pause' : 'play'}
                  size={15}
                  color="#ffffff"
                />
              )}
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                {isSurahMp3Playing && audioState.isPlaying
                  ? 'Pause Urdu Audio'
                  : 'Play Ibn Kathir Audio (Urdu)'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={isDownloadingThis || isSavedOffline}
              onPress={() => handleDownloadSurahOffline(item.number)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: isSavedOffline ? '#dcfce7' : '#eef6f0',
                borderWidth: 1,
                borderColor: isSavedOffline ? '#86efac' : '#cde4d4',
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: 10,
              }}
            >
              {isDownloadingThis ? (
                <ActivityIndicator size="small" color="#1b6b3c" />
              ) : (
                <Ionicons
                  name={isSavedOffline ? 'checkmark-circle' : 'cloud-download-outline'}
                  size={15}
                  color="#1b6b3c"
                />
              )}
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1b6b3c' }}>
                {isSavedOffline ? 'Offline' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#f4f9f5',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#cde4d4',
                paddingHorizontal: 8,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#375a45' }}>Ayah:</Text>
              <TextInput
                keyboardType="number-pad"
                value={ayahVal}
                onChangeText={(txt) =>
                  setAyahInputMap((prev) => ({ ...prev, [item.number]: txt.replace(/[^0-9]/g, '') }))
                }
                style={{
                  width: 44,
                  paddingVertical: 5,
                  paddingHorizontal: 4,
                  fontSize: 13,
                  fontWeight: '700',
                  color: '#0a3d1f',
                  textAlign: 'center',
                }}
              />
            </View>

            <TouchableOpacity
              onPress={() => handlePlayAyahIbnKathir(item)}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: isAyahAudioPlaying && audioState.isPlaying ? '#0a3d1f' : '#1b6b3c',
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 10,
              }}
            >
              {isAyahAudioPlaying && audioState.isLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Ionicons
                  name={isAyahAudioPlaying && audioState.isPlaying ? 'pause' : 'volume-high'}
                  size={15}
                  color="#ffffff"
                />
              )}
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                {isAyahAudioPlaying && audioState.isPlaying
                  ? 'Pause Ayah Audio'
                  : 'Listen Ibn Kathir Ayah (Urdu)'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: '#f4f9f5',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            height: '88%',
          }}
        >
          {/* Header */}
          <View
            style={{
              backgroundColor: '#0a3d1f',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ color: '#fff', fontSize: 16.5, fontWeight: '800' }}>
                Tafseer Ibn Kathir Audio • تفسیر ابن کثیر
              </Text>
              <Text style={{ color: '#ccebd7', fontSize: 11.5, marginTop: 2 }}>
                Complete 114 Surah Urdu MP3s & Ayah-by-Ayah Tafseer Audio
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: 'rgba(255,255,255,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Mode Tabs (Surah MP3 vs Ayah Audio) */}
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 12 }}>
            <TouchableOpacity
              onPress={() => setPlayModeTab('surah_mp3')}
              style={{
                flex: 1,
                paddingVertical: 9,
                paddingHorizontal: 10,
                borderRadius: 12,
                backgroundColor: playModeTab === 'surah_mp3' ? '#1b6b3c' : '#e6f0e9',
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '800',
                  color: playModeTab === 'surah_mp3' ? '#fff' : '#0a3d1f',
                }}
              >
                Full Surah Audio (MP3)
              </Text>
              <Text
                style={{
                  fontFamily: URDU_FONT_FAMILY,
                  fontSize: 13.5,
                  color: playModeTab === 'surah_mp3' ? '#fde047' : '#1b6b3c',
                }}
              >
                مکمل سورت تفسیر آڈیو
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setPlayModeTab('ayah_audio')}
              style={{
                flex: 1,
                paddingVertical: 9,
                paddingHorizontal: 10,
                borderRadius: 12,
                backgroundColor: playModeTab === 'ayah_audio' ? '#1b6b3c' : '#e6f0e9',
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '800',
                  color: playModeTab === 'ayah_audio' ? '#fff' : '#0a3d1f',
                }}
              >
                Ayah-by-Ayah Audio
              </Text>
              <Text
                style={{
                  fontFamily: URDU_FONT_FAMILY,
                  fontSize: 13.5,
                  color: playModeTab === 'ayah_audio' ? '#fde047' : '#1b6b3c',
                }}
              >
                آیت بہ آیت تفسیر آڈیو
              </Text>
            </TouchableOpacity>
          </View>

          {/* Search Bar */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#fff',
              marginHorizontal: 14,
              marginTop: 10,
              marginBottom: 8,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#dce8df',
            }}
          >
            <Ionicons name="search" size={17} color="#6b7280" />
            <TextInput
              style={{ flex: 1, fontSize: 13.5, color: '#222', marginLeft: 8 }}
              placeholder="Search Surah (e.g. Baqarah, Yasin, 36)..."
              placeholderTextColor="#9ca3af"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {!!searchQuery && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={surahEntries}
            keyExtractor={(s) => `${playModeTab}-${s.number}`}
            renderItem={renderSurahItem}
            contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 100 }}
            initialNumToRender={12}
          />

          {/* Active Mini Player Dock */}
          {audioState.active && (
            <View
              style={{
                position: 'absolute',
                left: 12,
                right: 12,
                bottom: 14,
                backgroundColor: '#0a3d1f',
                borderRadius: 16,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                elevation: 8,
              }}
            >
              <TouchableOpacity
                onPress={() =>
                  audioState.isPlaying ? tafseerAudioService.pause() : tafseerAudioService.resume()
                }
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: '#1b6b3c',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={audioState.isPlaying ? 'pause' : 'play'} size={18} color="#fff" />
              </TouchableOpacity>

              <View style={{ flex: 1 }}>
                <Text style={{ color: '#fff', fontSize: 12.5, fontWeight: '800' }} numberOfLines={1}>
                  {audioState.title}
                </Text>
                <Text style={{ color: '#ccebd7', fontSize: 11 }} numberOfLines={1}>
                  {audioState.mode === 'surah_mp3'
                    ? `${formatClock(audioState.currentTime)} / ${formatClock(audioState.duration)}`
                    : audioState.subtitle}
                </Text>
              </View>

              {audioState.mode === 'surah_mp3' && (
                <TouchableOpacity
                  onPress={() => tafseerAudioService.seekSeconds((audioState.currentTime || 0) + 30)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 5,
                    borderRadius: 8,
                    backgroundColor: 'rgba(255,255,255,0.16)',
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>+30s</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={handleCycleRate}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                }}
              >
                <Text style={{ color: '#fde047', fontSize: 11, fontWeight: '800' }}>
                  {Number(audioState.playbackRate || 1).toFixed(2).replace(/\.00$/, '.0')}x
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => tafseerAudioService.stop()}
                style={{ padding: 6 }}
              >
                <Ionicons name="close-circle" size={20} color="#fecaca" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
