import React, { useState, useEffect } from 'react';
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
import CustomSlider from './CustomSlider';
import {
  QURAN_FONTS,
  SURAH_CALLIGRAPHY_FONTS,
  QURAN_SCRIPT_TYPES,
} from '../constants/fonts';
import { QURAN_TRANSLATIONS } from '../data/quranData';
import { QURAN_RECITERS } from '../data/quranReciters';
import { PLAYBACK_SPEED_OPTIONS } from '../services/quranAudioService';
import { TAFSEER_EDITIONS } from '../services/tafseerService';

/**
 * Unified Quran Settings Modal combining:
 * - Arabic Text Size slider
 * - Quran Font Style
 * - Surah Name Calligraphy Style (K7n4W / vnmnZ)
 * - Popular Qari / Reciter selection (Alafasy, Sudais, Shuraim, etc.)
 * - Playback Speed (0.75x - 2.0x)
 * - Multiple Translations selector
 * - Tafseer Ibn Kathir language
 */
export default function QuranSettingsModal({
  visible,
  onClose,
  arabicFontSize,
  onFontSliderChange,
  onUpdateFontSize,
  selectedFont,
  onUpdateFont,
  scriptType = 'indopak',
  onUpdateScriptType,
  showRomanEnglish = false,
  onUpdateRomanEnglish,
  surahFontStyle,
  onUpdateSurahFontStyle,
  selectedReciter,
  onUpdateReciter,
  playbackRate = 1.0,
  onUpdatePlaybackRate,
  selectedTranslations = ['en.sahih'],
  onToggleTranslation,
  loadingTranslations = false,
  tafseerEdition,
  onUpdateTafseerEdition,
  showTranslationsSection = true,
}) {
  const [localSliderSize, setLocalSliderSize] = useState(arabicFontSize || 24);

  useEffect(() => {
    if (typeof arabicFontSize === 'number') {
      setLocalSliderSize(arabicFontSize);
    }
  }, [arabicFontSize]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={styles.headerIconCircle}>
                <Ionicons name="settings-outline" size={18} color="#1b6b3c" />
              </View>
              <View>
                <Text style={styles.title}>Quran Settings</Text>
                <Text style={styles.subtitle}>
                  Text Size • Font • Calligraphy • Qari • Speed • Translations
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color="#333" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={{ paddingBottom: 28 }}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. Arabic Text Size */}
            {typeof onUpdateFontSize === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="text-outline" size={15} color="#1b6b3c" />
                    <Text style={styles.sectionTitle}>Arabic Text Size</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{localSliderSize}px</Text>
                  </View>
                </View>

                <View style={styles.sliderRow}>
                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => {
                      const next = Math.max(16, localSliderSize - 2);
                      setLocalSliderSize(next);
                      onUpdateFontSize(next);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.stepperText}>A-</Text>
                  </TouchableOpacity>

                  <View style={{ flex: 1, marginHorizontal: 10 }}>
                    <CustomSlider
                      value={localSliderSize}
                      minimumValue={16}
                      maximumValue={44}
                      step={2}
                      onValueChange={(val) => {
                        const rounded = Math.round(val);
                        setLocalSliderSize(rounded);
                        onFontSliderChange?.(rounded);
                      }}
                      onSlidingComplete={(val) => {
                        const rounded = Math.round(val);
                        setLocalSliderSize(rounded);
                        onUpdateFontSize(rounded);
                      }}
                      minimumTrackTintColor="#1b6b3c"
                      maximumTrackTintColor="#dce5df"
                      thumbTintColor="#1b6b3c"
                      thumbSize={20}
                      trackHeight={5}
                    />
                  </View>

                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => {
                      const next = Math.min(44, localSliderSize + 2);
                      setLocalSliderSize(next);
                      onUpdateFontSize(next);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.stepperText}>A+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* 2. Quran Script (Indo-Pak vs Uthmani) & Roman English */}
            {(typeof onUpdateScriptType === 'function' || typeof onUpdateRomanEnglish === 'function') && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="globe-outline" size={15} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Quran Script & Roman English</Text>
                </View>
                <View style={styles.chipsWrap}>
                  {typeof onUpdateScriptType === 'function' &&
                    QURAN_SCRIPT_TYPES.map((sc) => {
                      const isSelected = scriptType === sc.id;
                      return (
                        <TouchableOpacity
                          key={sc.id}
                          style={[styles.chip, isSelected && styles.chipActive]}
                          onPress={() => onUpdateScriptType(sc.id)}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                            {sc.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}

                  {typeof onUpdateRomanEnglish === 'function' && (
                    <TouchableOpacity
                      style={[styles.chip, showRomanEnglish && styles.chipActive]}
                      onPress={() => onUpdateRomanEnglish(!showRomanEnglish)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, showRomanEnglish && styles.chipTextActive]}>
                        Roman English: {showRomanEnglish ? 'ON' : 'OFF'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {/* 3. Quran Font Style */}
            {typeof onUpdateFont === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="color-wand-outline" size={15} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Quran Script Font</Text>
                </View>
                <View style={styles.chipsWrap}>
                  {QURAN_FONTS.map((font) => {
                    const isSelected = selectedFont === font.fontFamily;
                    return (
                      <TouchableOpacity
                        key={font.id}
                        style={[styles.chip, isSelected && styles.chipActive]}
                        onPress={() => onUpdateFont(font.fontFamily)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                          {font.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 3. Surah Name Calligraphy */}
            {typeof onUpdateSurahFontStyle === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="sparkles-outline" size={15} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Surah Name Calligraphy</Text>
                </View>
                <View style={styles.chipsWrap}>
                  {SURAH_CALLIGRAPHY_FONTS.map((font) => {
                    const isSelected = surahFontStyle === font.id;
                    return (
                      <TouchableOpacity
                        key={font.id}
                        style={[styles.chip, isSelected && styles.chipActive]}
                        onPress={() => onUpdateSurahFontStyle(font.id)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                          {font.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 4. Audio Speed */}
            {typeof onUpdatePlaybackRate === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="speedometer-outline" size={15} color="#1b6b3c" />
                    <Text style={styles.sectionTitle}>Recitation Speed</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{playbackRate}x</Text>
                  </View>
                </View>
                <View style={styles.chipsWrap}>
                  {PLAYBACK_SPEED_OPTIONS.map((spd) => {
                    const isSelected = Math.abs(playbackRate - spd) < 0.01;
                    return (
                      <TouchableOpacity
                        key={spd}
                        style={[styles.chip, isSelected && styles.chipActive]}
                        onPress={() => onUpdatePlaybackRate(spd)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                          {spd}x
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 5. Reciter / Qari */}
            {typeof onUpdateReciter === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="mic-outline" size={15} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Reciter (Qari)</Text>
                </View>
                <View style={styles.twoColGrid}>
                  {QURAN_RECITERS.map((reciter) => {
                    const isSelected = selectedReciter === reciter.id;
                    return (
                      <TouchableOpacity
                        key={reciter.id}
                        style={[styles.gridChip, isSelected && styles.chipActive]}
                        onPress={() => onUpdateReciter(reciter.id)}
                        activeOpacity={0.7}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.chipText, isSelected && styles.chipTextActive]}
                            numberOfLines={1}
                          >
                            {reciter.shortName}
                          </Text>
                          <Text style={styles.reciterSubText} numberOfLines={1}>
                            {reciter.style}
                          </Text>
                        </View>
                        {isSelected && (
                          <Ionicons name="checkmark-circle" size={15} color="#1b6b3c" />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 6. Multiple Translations */}
            {showTranslationsSection && typeof onToggleTranslation === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="language-outline" size={15} color="#1b6b3c" />
                    <Text style={styles.sectionTitle}>
                      Translations ({selectedTranslations.length} active)
                    </Text>
                  </View>
                  {loadingTranslations && <ActivityIndicator size="small" color="#1b6b3c" />}
                </View>
                <View style={styles.twoColGrid}>
                  {QURAN_TRANSLATIONS.map((tr) => {
                    const isSelected = selectedTranslations.includes(tr.id);
                    return (
                      <TouchableOpacity
                        key={tr.id}
                        style={[styles.gridChip, isSelected && styles.chipActive]}
                        onPress={() => onToggleTranslation(tr.id)}
                        activeOpacity={0.7}
                      >
                        <Ionicons
                          name={isSelected ? 'checkmark-circle' : 'add-circle-outline'}
                          size={14}
                          color={isSelected ? '#1b6b3c' : '#888'}
                        />
                        <Text
                          style={[styles.chipText, isSelected && styles.chipTextActive, { flex: 1 }]}
                          numberOfLines={1}
                        >
                          {tr.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 7. Tafseer Ibn Kathir Language */}
            {typeof onUpdateTafseerEdition === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="book-outline" size={15} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Tafseer Ibn Kathir Language</Text>
                </View>
                <View style={styles.chipsWrap}>
                  {TAFSEER_EDITIONS.map((ed) => {
                    const isSelected = tafseerEdition === ed.id;
                    return (
                      <TouchableOpacity
                        key={ed.id}
                        style={[styles.chip, isSelected && styles.chipActive]}
                        onPress={() => onUpdateTafseerEdition(ed.id)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                          {ed.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.doneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#edf3ee',
  },
  headerIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#eaf4ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  subtitle: {
    fontSize: 10.5,
    color: '#6b7280',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    marginTop: 6,
  },
  section: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f2',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0a3d1f',
  },
  badge: {
    backgroundColor: '#eaf4ee',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginBottom: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1b6b3c',
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f0f5f2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  stepperText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1b6b3c',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#f4f7f4',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  chipActive: {
    backgroundColor: '#e8f5e9',
    borderColor: '#1b6b3c',
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#4b5563',
  },
  chipTextActive: {
    color: '#1b6b3c',
    fontWeight: '700',
  },
  twoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  gridChip: {
    width: '48.8%',
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#f4f7f4',
    borderWidth: 1,
    borderColor: '#dce5df',
  },
  reciterSubText: {
    fontSize: 9.5,
    color: '#6b7280',
    marginTop: 1,
  },
  doneBtn: {
    marginTop: 10,
    backgroundColor: '#1b6b3c',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
