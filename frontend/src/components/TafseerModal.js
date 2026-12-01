import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import styles from '../styles/TafseerModal.styles';
import { Ionicons } from '@expo/vector-icons';
import {
  TAFSEER_EDITIONS,
  DEFAULT_TAFSEER_ID,
  fetchAyahTafseer,
  prepareTafseerAudioSession,
} from '../services/tafseerService';
import { quranAudioService } from '../services/quranAudioService';

const TAFSEER_SPEEDS = [0.75, 1.0, 1.25, 1.5];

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

  // Audio playback state
  const [audioPreparing, setAudioPreparing] = useState(false);
  const [audioChunks, setAudioChunks] = useState([]);
  const [audioSources, setAudioSources] = useState([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);
  const [isAudioActive, setIsAudioActive] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isAudioBuffering, setIsAudioBuffering] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(quranAudioService.getPlaybackRate() || 1.0);

  const sessionIdRef = useRef(0);
  const audioSourcesRef = useRef([]);
  const chunkIndexRef = useRef(0);
  const isAudioActiveRef = useRef(false);

  const activeEdition =
    TAFSEER_EDITIONS.find((e) => e.id === tafseerEdition) || TAFSEER_EDITIONS[0];

  const stopTafseerAudio = async () => {
    const wasActive = isAudioActiveRef.current;
    sessionIdRef.current += 1;
    isAudioActiveRef.current = false;
    chunkIndexRef.current = 0;
    audioSourcesRef.current = [];
    setIsAudioActive(false);
    setIsAudioPlaying(false);
    setIsAudioBuffering(false);
    setCurrentChunkIndex(0);
    setAudioChunks([]);
    setAudioSources([]);
    if (wasActive) {
      await quranAudioService.stop();
    }
  };

  useEffect(() => {
    if (!visible || !ayah?.numberInSurah) {
      stopTafseerAudio();
      return;
    }

    let isCancelled = false;
    stopTafseerAudio();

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

  const playChunkAt = async (index, sourcesList, sessionId) => {
    if (!sourcesList || index < 0 || index >= sourcesList.length) {
      await stopTafseerAudio();
      return;
    }

    chunkIndexRef.current = index;
    setCurrentChunkIndex(index);
    setIsAudioActive(true);
    isAudioActiveRef.current = true;
    setIsAudioBuffering(true);

    // Preload next 2 spoken chunks for smooth continuity
    const toPreload = [];
    if (index + 1 < sourcesList.length) toPreload.push(sourcesList[index + 1]);
    if (index + 2 < sourcesList.length) toPreload.push(sourcesList[index + 2]);
    if (toPreload.length) {
      quranAudioService.preload(toPreload);
    }

    await quranAudioService.play(sourcesList[index], {
      type: 'tafseer',
      sessionId,
      chunkIndex: index,
      surahNumber,
      ayahNumber: ayah?.numberInSurah || 1,
      editionId: activeEdition.id,
    });
  };

  useEffect(() => {
    const unsubscribe = quranAudioService.subscribeStatus((status) => {
      if (!status || status.metadata?.type !== 'tafseer') return;
      if (status.metadata?.sessionId !== sessionIdRef.current) return;
      if (!isAudioActiveRef.current) return;

      setIsAudioPlaying(Boolean(status.isPlaying));
      setIsAudioBuffering(Boolean(status.isBuffering));

      if (status.isEnded) {
        const nextIdx = chunkIndexRef.current + 1;
        const list = audioSourcesRef.current;
        if (nextIdx < list.length) {
          playChunkAt(nextIdx, list, sessionIdRef.current);
        } else {
          stopTafseerAudio();
        }
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [surahNumber, ayah?.numberInSurah, activeEdition.id]);

  useEffect(() => {
    return () => {
      if (isAudioActiveRef.current) {
        quranAudioService.stop();
      }
    };
  }, []);

  const handleToggleAudio = async () => {
    if (!content || loading) return;

    if (isAudioActive && audioSources.length > 0) {
      if (isAudioPlaying) {
        await quranAudioService.pause();
      } else {
        await quranAudioService.resume();
      }
      return;
    }

    setAudioPreparing(true);
    try {
      const nextSessionId = sessionIdRef.current + 1;
      sessionIdRef.current = nextSessionId;
      const session = await prepareTafseerAudioSession(
        surahNumber,
        ayah?.numberInSurah || 1,
        activeEdition.id,
        content
      );

      if (sessionIdRef.current !== nextSessionId) return;

      if (!session?.sources?.length) {
        setAudioPreparing(false);
        return;
      }

      setAudioChunks(session.chunks);
      setAudioSources(session.sources);
      audioSourcesRef.current = session.sources;
      setPlaybackRate(quranAudioService.getPlaybackRate() || 1.0);
      await playChunkAt(0, session.sources, nextSessionId);
    } catch (_) {
      await stopTafseerAudio();
    } finally {
      setAudioPreparing(false);
    }
  };

  const handleStepChunk = async (delta) => {
    if (!audioSourcesRef.current.length) return;
    const nextIdx = Math.max(
      0,
      Math.min(audioSourcesRef.current.length - 1, chunkIndexRef.current + delta)
    );
    await playChunkAt(nextIdx, audioSourcesRef.current, sessionIdRef.current);
  };

  const handleCycleSpeed = async () => {
    const curIdx = TAFSEER_SPEEDS.findIndex((s) => Math.abs(s - playbackRate) < 0.01);
    const nextSpeed = TAFSEER_SPEEDS[(curIdx + 1) % TAFSEER_SPEEDS.length];
    setPlaybackRate(nextSpeed);
    await quranAudioService.setPlaybackRate(nextSpeed);
  };

  const handleCloseModal = () => {
    stopTafseerAudio();
    onClose?.();
  };

  const activeChunkPreview =
    isAudioActive && audioChunks[currentChunkIndex] ? audioChunks[currentChunkIndex] : '';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleCloseModal}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Tafseer Ibn Kathir</Text>
              <Text style={styles.subtitle}>
                Surah {surahName} • Ayah {surahNumber}:{ayah?.numberInSurah || 1}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleCloseModal}
              style={styles.closeBtn}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={20} color="#333" />
            </TouchableOpacity>
          </View>

          {/* Language Switcher */}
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

          {/* Tafseer Audio Player Bar */}
          {!loading && !errorMsg && !!content && (
            <View style={styles.audioBar}>
              <TouchableOpacity
                onPress={handleToggleAudio}
                disabled={audioPreparing}
                style={[styles.audioPlayBtn, isAudioActive && styles.audioPlayBtnActive]}
                activeOpacity={0.8}
              >
                {audioPreparing || isAudioBuffering ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons
                    name={isAudioPlaying ? 'pause' : 'volume-high'}
                    size={16}
                    color="#ffffff"
                  />
                )}
                <Text style={styles.audioPlayBtnText}>
                  {audioPreparing
                    ? 'Preparing...'
                    : isAudioPlaying
                      ? 'Pause Audio'
                      : isAudioActive
                        ? 'Resume Audio'
                        : 'Listen Tafseer Audio'}
                </Text>
              </TouchableOpacity>

              <View style={styles.audioRightControls}>
                {isAudioActive && audioSources.length > 1 && (
                  <>
                    <TouchableOpacity
                      onPress={() => handleStepChunk(-1)}
                      disabled={currentChunkIndex === 0}
                      style={[
                        styles.audioIconBtn,
                        currentChunkIndex === 0 && styles.audioIconBtnDisabled,
                      ]}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name="play-skip-back"
                        size={14}
                        color={currentChunkIndex === 0 ? '#9ca3af' : '#1b6b3c'}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleStepChunk(1)}
                      disabled={currentChunkIndex + 1 >= audioSources.length}
                      style={[
                        styles.audioIconBtn,
                        currentChunkIndex + 1 >= audioSources.length && styles.audioIconBtnDisabled,
                      ]}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name="play-skip-forward"
                        size={14}
                        color={
                          currentChunkIndex + 1 >= audioSources.length ? '#9ca3af' : '#1b6b3c'
                        }
                      />
                    </TouchableOpacity>
                  </>
                )}

                <TouchableOpacity
                  onPress={handleCycleSpeed}
                  style={styles.speedPill}
                  activeOpacity={0.75}
                >
                  <Text style={styles.speedPillText}>{playbackRate}x</Text>
                </TouchableOpacity>

                {isAudioActive && (
                  <TouchableOpacity
                    onPress={stopTafseerAudio}
                    style={styles.audioStopBtn}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="stop" size={14} color="#dc2626" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {isAudioActive && audioChunks.length > 0 && (
            <View style={styles.audioProgressBox}>
              <View style={styles.audioProgressHeader}>
                <Text style={styles.audioProgressLabel}>
                  Part {currentChunkIndex + 1} of {audioChunks.length}
                  {activeEdition.id === 'roman-tafsir-ibn-e-kaseer' ? ' • Urdu Voice' : ''}
                </Text>
                <Text style={styles.audioProgressPct}>
                  {Math.round(((currentChunkIndex + 1) / audioChunks.length) * 100)}%
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round(((currentChunkIndex + 1) / audioChunks.length) * 100)}%`,
                    },
                  ]}
                />
              </View>
              {!!activeChunkPreview && (
                <Text
                  style={[
                    styles.chunkPreviewText,
                    activeEdition.ttsLang !== 'en' &&
                      activeEdition.id !== 'roman-tafsir-ibn-e-kaseer' &&
                      styles.chunkPreviewRTL,
                  ]}
                  numberOfLines={2}
                >
                  “{activeChunkPreview}”
                </Text>
              )}
            </View>
          )}

          <ScrollView
            style={styles.body}
            contentContainerStyle={{ paddingBottom: 24 }}
            showsVerticalScrollIndicator={false}
          >
            {!!ayah?.text && (
              <View style={styles.ayahBox}>
                <Text
                  style={[
                    styles.ayahText,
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
                ]}
              >
                {content}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
