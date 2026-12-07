import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import styles from '../styles/TafseerModal.styles';
import { Ionicons } from '@expo/vector-icons';
import PinchZoomView from './PinchZoomView';
import {
  TAFSEER_EDITIONS,
  DEFAULT_TAFSEER_ID,
  fetchAyahTafseer,
} from '../services/tafseerService';
import { tafseerAudioService } from '../services/tafseerAudioService';

const TAFSEER_FONT_SIZE_KEY = 'tafseer_font_size_v1';
const DEFAULT_TAFSEER_FONT_SIZE = 17;
const MIN_TAFSEER_FONT_SIZE = 12;
const MAX_TAFSEER_FONT_SIZE = 36;

export default function TafseerModal({
  visible,
  onClose,
  surahNumber,
  surahName,
  ayah,
  tafseerEdition = DEFAULT_TAFSEER_ID,
  onChangeEdition,
  arabicFontFamily,
}) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tafseerFontSize, setTafseerFontSize] = useState(DEFAULT_TAFSEER_FONT_SIZE);
  const [isPinching, setIsPinching] = useState(false);
  const [audioState, setAudioState] = useState(() => tafseerAudioService.getState());

  const activeEdition =
    TAFSEER_EDITIONS.find((e) => e.id === tafseerEdition) || TAFSEER_EDITIONS[0];

  useEffect(() => {
    const unsub = tafseerAudioService.subscribe(setAudioState);
    return unsub;
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(TAFSEER_FONT_SIZE_KEY)
      .then((saved) => {
        const parsed = parseInt(saved, 10);
        if (!Number.isNaN(parsed) && parsed >= MIN_TAFSEER_FONT_SIZE && parsed <= MAX_TAFSEER_FONT_SIZE) {
          setTafseerFontSize(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const persistTafseerFontSize = (nextSize) => {
    const clamped = Math.max(MIN_TAFSEER_FONT_SIZE, Math.min(MAX_TAFSEER_FONT_SIZE, Math.round(nextSize)));
    setTafseerFontSize(clamped);
    AsyncStorage.setItem(TAFSEER_FONT_SIZE_KEY, String(clamped)).catch(() => {});
  };

  useEffect(() => {
    if (!visible || !ayah?.numberInSurah) {
      return;
    }

    let isCancelled = false;

    const load = async () => {
      setLoading(true);
      setErrorMsg('');
      const text = await fetchAyahTafseer(
        surahNumber,
        ayah.numberInSurah,
        activeEdition.id
      );
      if (isCancelled) return;
      if (text) {
        setContent(text);
      } else {
        setContent('');
        setErrorMsg(
          'Tafseer for this Ayah is currently unavailable. Check your internet connection.'
        );
      }
      setLoading(false);
    };

    load();
    return () => {
      isCancelled = true;
    };
  }, [visible, surahNumber, ayah?.numberInSurah, activeEdition.id]);

  const isIbnKathirEdition =
    !activeEdition.id.includes('as-saadi') && !activeEdition.id.includes('taiseer');

  const isThisAyahPlaying =
    isIbnKathirEdition &&
    audioState.active &&
    audioState.mode === 'ayah_tts' &&
    Number(audioState.surahNumber) === Number(surahNumber) &&
    Number(audioState.ayahNumber) === Number(ayah?.numberInSurah) &&
    audioState.editionId === activeEdition.id;

  const isThisSurahMp3Playing =
    audioState.active &&
    audioState.mode === 'surah_mp3' &&
    Number(audioState.surahNumber) === Number(surahNumber);

  const formatAudioTime = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  };

  const handleToggleAyahAudio = async () => {
    if (isThisAyahPlaying) {
      if (audioState.isPlaying) await tafseerAudioService.pause();
      else await tafseerAudioService.resume();
      return;
    }
    await tafseerAudioService.playAyahTafseer({
      surahNumber,
      ayahNumber: ayah?.numberInSurah || 1,
      editionId: activeEdition.id,
      displayedText: content,
    });
  };

  const handleToggleSurahMp3 = async () => {
    if (isThisSurahMp3Playing) {
      if (audioState.isPlaying) await tafseerAudioService.pause();
      else await tafseerAudioService.resume();
      return;
    }
    await tafseerAudioService.playIbnKathirSurahMp3(surahNumber);
  };

  const handleCycleRate = async () => {
    const rates = [0.75, 1.0, 1.25, 1.5];
    const idx = rates.findIndex((r) => Math.abs(r - (audioState.playbackRate || 1)) < 0.05);
    const next = rates[(idx + 1) % rates.length];
    await tafseerAudioService.setRate(next);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {activeEdition.headerTitle || activeEdition.title}
              </Text>
              <Text style={styles.subtitle}>
                Surah {surahName} • Ayah {surahNumber}:{ayah?.numberInSurah || 1} • Pinch to zoom ({tafseerFontSize}px)
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={20} color="#333" />
            </TouchableOpacity>
          </View>

          {/* Tafseer Edition & Language Switcher */}
          <View style={styles.langRow}>
            {TAFSEER_EDITIONS.map((ed) => {
              const isSelected = activeEdition.id === ed.id;
              return (
                <TouchableOpacity
                  key={ed.id}
                  style={[styles.langChip, isSelected && styles.langChipActive]}
                  onPress={() => onChangeEdition?.(ed.id)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[styles.langChipText, isSelected && styles.langChipTextActive]}
                    numberOfLines={1}
                  >
                    {ed.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Tafseer Ibn Kathir Audio Player (Complete Surah Urdu MP3 & Spoken Ayah Audio) */}
          {isIbnKathirEdition && (
            <View style={styles.audioBar}>
              <View style={styles.audioActionsRow}>
                <TouchableOpacity
                  style={styles.audioPrimaryBtn}
                  onPress={handleToggleAyahAudio}
                  disabled={loading || !content}
                  activeOpacity={0.8}
                >
                  {isThisAyahPlaying && audioState.isLoading ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Ionicons
                      name={isThisAyahPlaying && audioState.isPlaying ? 'pause' : 'volume-high'}
                      size={16}
                      color="#ffffff"
                    />
                  )}
                  <Text style={styles.audioPrimaryBtnText} numberOfLines={1}>
                    {isThisAyahPlaying && audioState.isPlaying
                      ? 'Pause Ayah Audio'
                      : 'Listen Ibn Kathir Ayah'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.audioSecondaryBtn}
                  onPress={handleToggleSurahMp3}
                  activeOpacity={0.8}
                >
                  {isThisSurahMp3Playing && audioState.isLoading ? (
                    <ActivityIndicator size="small" color="#1b6b3c" />
                  ) : (
                    <Ionicons
                      name={isThisSurahMp3Playing && audioState.isPlaying ? 'pause' : 'headset-outline'}
                      size={15}
                      color="#1b6b3c"
                    />
                  )}
                  <Text style={styles.audioSecondaryBtnText} numberOfLines={1}>
                    {isThisSurahMp3Playing && audioState.isPlaying
                      ? 'Pause Surah Audio'
                      : 'Ibn Kathir Surah MP3'}
                  </Text>
                </TouchableOpacity>
              </View>

              {audioState.active && (
                <View style={styles.audioActivePanel}>
                  <TouchableOpacity
                    style={styles.audioCircleBtn}
                    onPress={() =>
                      audioState.isPlaying
                        ? tafseerAudioService.pause()
                        : tafseerAudioService.resume()
                    }
                  >
                    <Ionicons
                      name={audioState.isPlaying ? 'pause' : 'play'}
                      size={16}
                      color="#ffffff"
                    />
                  </TouchableOpacity>

                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0a3d1f' }} numberOfLines={1}>
                      {audioState.title}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: '#375a45' }} numberOfLines={1}>
                      {audioState.mode === 'surah_mp3'
                        ? `${formatAudioTime(audioState.currentTime)} / ${formatAudioTime(
                            audioState.duration
                          )} • Urdu Audiobook`
                        : audioState.subtitle}
                    </Text>
                  </View>

                  {audioState.mode === 'ayah_tts' && audioState.totalChunks > 1 && (
                    <>
                      <TouchableOpacity
                        style={styles.audioMiniChip}
                        onPress={() => tafseerAudioService.skipChunk(-1)}
                      >
                        <Ionicons name="play-skip-back" size={13} color="#0a3d1f" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.audioMiniChip}
                        onPress={() => tafseerAudioService.skipChunk(1)}
                      >
                        <Ionicons name="play-skip-forward" size={13} color="#0a3d1f" />
                      </TouchableOpacity>
                    </>
                  )}

                  {audioState.mode === 'surah_mp3' && (
                    <TouchableOpacity
                      style={styles.audioMiniChip}
                      onPress={() =>
                        tafseerAudioService.seekSeconds((audioState.currentTime || 0) + 15)
                      }
                    >
                      <Text style={styles.audioMiniChipText}>+15s</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity style={styles.audioMiniChip} onPress={handleCycleRate}>
                    <Text style={styles.audioMiniChipText}>
                      {Number(audioState.playbackRate || 1).toFixed(2).replace(/\.00$/, '.0')}x
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.audioMiniChip, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
                    onPress={() => tafseerAudioService.stop()}
                  >
                    <Ionicons name="stop" size={13} color="#dc2626" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          <PinchZoomView
            fontSize={tafseerFontSize}
            minFontSize={MIN_TAFSEER_FONT_SIZE}
            maxFontSize={MAX_TAFSEER_FONT_SIZE}
            onPinchStateChange={setIsPinching}
            onZoomChange={(val) => setTafseerFontSize(val)}
            onZoomEnd={persistTafseerFontSize}
            style={{ flex: 0, flexShrink: 1 }}
          >
            <ScrollView
              style={styles.body}
              contentContainerStyle={{ paddingBottom: 24 }}
              showsVerticalScrollIndicator={false}
              scrollEnabled={!isPinching}
            >
              {!!ayah?.text && (
                <View style={styles.ayahBox}>
                  <Text
                    style={[
                      styles.ayahText,
                      {
                        fontSize: Math.round(tafseerFontSize * 1.24),
                        lineHeight: Math.round(tafseerFontSize * 2.3),
                      },
                      arabicFontFamily ? { fontFamily: arabicFontFamily } : null,
                    ]}
                  >
                    {ayah.text}
                  </Text>
                </View>
              )}

              {loading ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="large" color="#1b6b3c" />
                  <Text style={styles.loadingText}>Loading {activeEdition.title}...</Text>
                </View>
              ) : errorMsg ? (
                <View style={styles.centerBox}>
                  <Ionicons name="cloud-offline-outline" size={32} color="#9ca3af" />
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : (
                <Text
                  style={[
                    styles.tafseerBody,
                    activeEdition.isRTL && styles.tafseerBodyRTL,
                    activeEdition.isUrdu && styles.tafseerBodyUrdu,
                    {
                      fontSize: tafseerFontSize,
                      lineHeight: Math.round(
                        tafseerFontSize * (activeEdition.isUrdu ? 1.92 : activeEdition.isRTL ? 1.75 : 1.62)
                      ),
                    },
                    activeEdition.isArabic && {
                      fontFamily: arabicFontFamily || 'Amiri-Regular',
                      fontWeight: 'normal',
                    },
                  ]}
                >
                  {content}
                </Text>
              )}
            </ScrollView>
          </PinchZoomView>
        </View>
      </View>
    </Modal>
  );
}
