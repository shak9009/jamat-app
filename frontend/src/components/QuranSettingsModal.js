import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import styles from '../styles/QuranSettingsModal.styles';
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

function EasyToggleCard({
  icon,
  title,
  subtitle,
  isOn,
  onToggle,
  activeColor = '#1b6b3c',
}) {
  return (
    <TouchableOpacity
      style={[
        styles.chip,
        {
          width: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: 11,
          paddingHorizontal: 12,
          marginBottom: 8,
        },
        isOn && styles.chipActive,
      ]}
      onPress={onToggle}
      activeOpacity={0.78}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 8 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: isOn ? '#dcfce7' : '#e5e7eb',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={18} color={isOn ? activeColor : '#4b5563'} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.chipText, { fontSize: 13, fontWeight: '800' }, isOn && styles.chipTextActive]}>
            {title}
          </Text>
          {!!subtitle && (
            <Text style={[styles.reciterSubText, { fontSize: 11, marginTop: 2 }]} numberOfLines={2}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>

      <View
        style={{
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 14,
          backgroundColor: isOn ? activeColor : '#9ca3af',
        }}
      >
        <Text style={{ color: '#ffffff', fontSize: 11.5, fontWeight: '800' }}>
          {isOn ? 'ON ✓' : 'OFF'}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Simple, Easy-to-Understand Quran Settings Modal
 * Designed with clear icons, big ON/OFF switches, and simple labels so everyone can use it effortlessly.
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
  autoWordVoice = true,
  onToggleAutoWordVoice,
  hifzMode = false,
  onToggleHifzMode,
  totalMistakes = 0,
  onOpenMistakesModal,
  surahFontStyle,
  onUpdateSurahFontStyle,
  selectedReciter,
  onUpdateReciter,
  playWithTranslation = false,
  onUpdatePlayWithTranslation,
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
          {/* Simple Visual Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={styles.headerIconCircle}>
                <Ionicons name="settings" size={19} color="#1b6b3c" />
              </View>
              <View>
                <Text style={styles.title}>Quran Settings (آسان سیٹنگز)</Text>
                <Text style={styles.subtitle}>
                  Size • Roman English • Awaz • Qari • Tarjuma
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
            {/* 1. Easy Text Size (Chota / Bada) */}
            {typeof onUpdateFontSize === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="text-outline" size={16} color="#1b6b3c" />
                    <Text style={styles.sectionTitle}>Hurf ka Size (حروف چھوٹے / بڑے)</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{localSliderSize}px</Text>
                  </View>
                </View>

                <View style={styles.sliderRow}>
                  <TouchableOpacity
                    style={[styles.stepperBtn, { width: 52, borderRadius: 12 }]}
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
                      thumbSize={22}
                      trackHeight={6}
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.stepperBtn, { width: 52, borderRadius: 12 }]}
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

            {/* 2. Quick & Easy ON/OFF Switches (Roman English, Word Voice, Urdu Audio, Hifz) */}
            {(typeof onUpdateRomanEnglish === 'function' ||
              typeof onToggleAutoWordVoice === 'function' ||
              typeof onUpdatePlayWithTranslation === 'function' ||
              typeof onToggleHifzMode === 'function') && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="options-outline" size={16} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Asaan Reading & Awaz Options</Text>
                </View>

                {typeof onUpdateRomanEnglish === 'function' && (
                  <EasyToggleCard
                    icon="language"
                    title="Roman English (رومن انگلش)"
                    subtitle="Arabi ke neeche English letters me padhne ke liye ON karein"
                    isOn={showRomanEnglish}
                    onToggle={() => onUpdateRomanEnglish(!showRomanEnglish)}
                  />
                )}

                {typeof onToggleAutoWordVoice === 'function' && (
                  <EasyToggleCard
                    icon="volume-high"
                    title="Lafz Dabane Par Awaz (Word Voice)"
                    subtitle="Kisi bhi lafz par tap karne par Arabi aur English awaz sunaye"
                    isOn={autoWordVoice}
                    onToggle={() => onToggleAutoWordVoice(!autoWordVoice)}
                  />
                )}

                {typeof onUpdatePlayWithTranslation === 'function' && (
                  <EasyToggleCard
                    icon="headset"
                    title="Quran + Urdu Tarjuma Awaz"
                    subtitle="Har Ayat ki tilawat ke baad Urdu tarjuma sunaye"
                    isOn={playWithTranslation}
                    onToggle={() => onUpdatePlayWithTranslation(!playWithTranslation)}
                  />
                )}

                {typeof onToggleHifzMode === 'function' && (
                  <EasyToggleCard
                    icon="create"
                    title="Hifz Galti Check (حفظ چیک)"
                    subtitle="Yaad karte waqt galti mark aur count karne ke liye ON karein"
                    isOn={hifzMode}
                    onToggle={() => onToggleHifzMode(!hifzMode)}
                    activeColor="#dc2626"
                  />
                )}

                {typeof onOpenMistakesModal === 'function' && totalMistakes > 0 && (
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        width: '100%',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: '#fef2f2',
                        borderColor: '#fecaca',
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                      },
                    ]}
                    onPress={onOpenMistakesModal}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name="alert-circle" size={18} color="#dc2626" />
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#991b1b' }}>
                        Hifz Galtiyan Dekhein ({totalMistakes})
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#dc2626" />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* 3. Quran Likhai (Indo-Pak vs Uthmani) */}
            {typeof onUpdateScriptType === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="book-outline" size={16} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Quran Likhai (رسم الخط)</Text>
                </View>
                <View style={styles.twoColGrid}>
                  {QURAN_SCRIPT_TYPES.map((sc) => {
                    const isSelected = scriptType === sc.id;
                    return (
                      <TouchableOpacity
                        key={sc.id}
                        style={[styles.gridChip, isSelected && styles.chipActive, { minHeight: 46 }]}
                        onPress={() => onUpdateScriptType(sc.id)}
                        activeOpacity={0.75}
                      >
                        <Ionicons
                          name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                          size={16}
                          color={isSelected ? '#1b6b3c' : '#9ca3af'}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                            {sc.id === 'indopak' ? 'Indo-Pak (پاک و ہند)' : 'Uthmani (عربی)'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 4. Quran Font Style */}
            {typeof onUpdateFont === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="color-wand-outline" size={16} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Arabi Font Style (خط)</Text>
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

            {/* 5. Surah Name Calligraphy */}
            {typeof onUpdateSurahFontStyle === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="sparkles-outline" size={16} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Surah Heading Design</Text>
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

            {/* 6. Audio Speed */}
            {typeof onUpdatePlaybackRate === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="speedometer-outline" size={16} color="#1b6b3c" />
                    <Text style={styles.sectionTitle}>Tilawat ki Raftar (Speed)</Text>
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
                          {spd === 1 ? '1x (Normal)' : `${spd}x`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 7. Reciter / Qari selection */}
            {typeof onUpdateReciter === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="mic-outline" size={16} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Qari Sahab (قاری کی آواز)</Text>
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

            {/* 8. Multiple Translations */}
            {showTranslationsSection && typeof onToggleTranslation === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="chatbox-ellipses-outline" size={16} color="#1b6b3c" />
                    <Text style={styles.sectionTitle}>
                      Tarjuma / Translation ({selectedTranslations.length} ON)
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

            {/* 9. Tafseer Edition & Language */}
            {typeof onUpdateTafseerEdition === 'function' && (
              <View style={styles.section}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="library-outline" size={16} color="#1b6b3c" />
                  <Text style={styles.sectionTitle}>Tafseer Ibn Kathir (تفسیر)</Text>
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
            <Text style={styles.doneBtnText}>Theek Hai (Done)</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
