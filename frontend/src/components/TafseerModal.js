import React, { useEffect, useState } from 'react';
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
} from '../services/tafseerService';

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

  const activeEdition =
    TAFSEER_EDITIONS.find((e) => e.id === tafseerEdition) || TAFSEER_EDITIONS[0];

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
                Surah {surahName} • Ayah {surahNumber}:{ayah?.numberInSurah || 1}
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
                  activeEdition.isUrdu && styles.tafseerBodyUrdu,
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
        </View>
      </View>
    </Modal>
  );
}
