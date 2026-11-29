import React, { useEffect, useState } from 'react';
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
    if (!visible || !ayah?.numberInSurah) return;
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
        setErrorMsg('Tafseer for this Ayah is currently unavailable. Check your internet connection.');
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
              <Text style={styles.title}>Tafseer Ibn Kathir</Text>
              <Text style={styles.subtitle}>
                Surah {surahName} • Ayah {surahNumber}:{ayah?.numberInSurah || 1}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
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
                  <Text style={[styles.langChipText, isSelected && styles.langChipTextActive]}>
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
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  langChip: {
    flex: 1,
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
