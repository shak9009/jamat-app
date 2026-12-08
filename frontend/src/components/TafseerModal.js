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

  const activeEdition =
    TAFSEER_EDITIONS.find((e) => e.id === tafseerEdition) || TAFSEER_EDITIONS[0];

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
                        lineHeight:
                          arabicFontFamily === 'IndoPak-Nastaleeq'
                            ? undefined
                            : Math.round(tafseerFontSize * 2.3),
                        includeFontPadding: true,
                        paddingVertical: 6,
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
