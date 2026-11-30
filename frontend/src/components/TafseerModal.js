import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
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

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf3ee',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  subtitle: {
    fontSize: 12,
    color: '#1b6b3c',
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    marginBottom: 8,
  },
  langChip: {
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#f4f7f4',
    borderWidth: 1,
    borderColor: '#dce5df',
    alignItems: 'center',
  },
  langChipActive: {
    backgroundColor: '#1b6b3c',
    borderColor: '#1b6b3c',
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4b5563',
  },
  langChipTextActive: {
    color: '#ffffff',
  },
  audioBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f0f7f2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbe3d3',
    padding: 8,
    marginBottom: 8,
    gap: 8,
  },
  audioPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1b6b3c',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  audioPlayBtnActive: {
    backgroundColor: '#0a3d1f',
  },
  audioPlayBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  audioRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  audioIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cde2d4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioIconBtnDisabled: {
    opacity: 0.45,
  },
  speedPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cde2d4',
  },
  speedPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  audioStopBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioProgressBox: {
    backgroundColor: '#f9fbf9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2ece5',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  audioProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  audioProgressLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1b6b3c',
  },
  audioProgressPct: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#dceae0',
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    backgroundColor: '#1b6b3c',
    borderRadius: 2,
  },
  chunkPreviewText: {
    fontSize: 11.5,
    color: '#4b5563',
    fontStyle: 'italic',
    marginTop: 5,
  },
  chunkPreviewRTL: {
    textAlign: 'right',
    writingDirection: 'rtl',
    fontStyle: 'normal',
  },
  body: {
    marginTop: 4,
  },
  ayahBox: {
    backgroundColor: '#f5faf6',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#dcebe0',
    marginBottom: 12,
  },
  ayahText: {
    fontSize: 21,
    lineHeight: 40,
    color: '#0a3d1f',
    textAlign: 'right',
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#6b7280',
  },
  errorText: {
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  tafseerBody: {
    fontSize: 14.5,
    lineHeight: 24,
    color: '#1f2937',
  },
  tafseerBodyRTL: {
    fontSize: 16,
    lineHeight: 28,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
