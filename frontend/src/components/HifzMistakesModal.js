import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Alert,
} from 'react-native';
import styles from '../styles/HifzMistakesModal.styles';
import { Ionicons } from '@expo/vector-icons';
import { SURAHS_LIST } from '../data/quranData';
import {
  getMistakeBreakdown,
  getAllMistakesList,
} from '../services/hifzStorageService';

export default function HifzMistakesModal({
  visible,
  onClose,
  mistakesState,
  onAdjustItemCount,
  onAdjustManualCount,
  onClearAll,
  onClearSurah,
  filterSurahNumber = null,
  onJumpToMistake,
}) {
  const breakdown = getMistakeBreakdown(mistakesState);
  const items = getAllMistakesList(mistakesState, filterSurahNumber);

  const confirmClearAll = () => {
    Alert.alert(
      'Clear All Hifz Mistakes?',
      `Reset all ${breakdown.total} saved mistake counts?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => onClearAll?.(),
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={styles.headerBadge}>
                <Ionicons name="alert-circle" size={18} color="#dc2626" />
              </View>
              <View>
                <Text style={styles.title}>Hifz Mistake Counter</Text>
                <Text style={styles.subtitle}>
                  Total Saved Mistakes: {breakdown.total}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color="#333" />
            </TouchableOpacity>
          </View>

          {/* Counter Summary Row */}
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{breakdown.wordMistakes}</Text>
              <Text style={styles.statLabel}>Words</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{breakdown.ayahMistakes}</Text>
              <Text style={styles.statLabel}>Ayahs</Text>
            </View>
            <View style={styles.statBox}>
              <View style={styles.manualTallyRow}>
                <TouchableOpacity
                  onPress={() => onAdjustManualCount?.(-1)}
                  style={styles.tallyBtn}
                  activeOpacity={0.7}
                >
                  <Text style={styles.tallyBtnText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.statNumber}>{breakdown.manualCount}</Text>
                <TouchableOpacity
                  onPress={() => onAdjustManualCount?.(1)}
                  style={styles.tallyBtn}
                  activeOpacity={0.7}
                >
                  <Text style={styles.tallyBtnText}>+</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.statLabel}>Quick Tally</Text>
            </View>
            <View style={[styles.statBox, styles.statBoxTotal]}>
              <Text style={[styles.statNumber, { color: '#ffffff' }]}>{breakdown.total}</Text>
              <Text style={[styles.statLabel, { color: '#fee2e2' }]}>Total</Text>
            </View>
          </View>

          {/* Mistakes List */}
          <FlatList
            data={items}
            keyExtractor={(item) => `${item.type}-${item.key}`}
            style={{ maxHeight: 360 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="checkmark-circle-outline" size={34} color="#1b6b3c" />
                <Text style={styles.emptyTitle}>No word/ayah marks yet</Text>
                <Text style={styles.emptySub}>
                  Enable Hifz Mode and tap any word or Ayah to mark & count mistakes. You can also use + / - Quick Tally above.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const surahMeta = SURAHS_LIST.find((s) => s.number === Number(item.surahNumber));
              return (
                <View style={styles.itemRow}>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => onJumpToMistake?.(item)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {surahMeta?.englishName || `Surah ${item.surahNumber}`} ({item.surahNumber}:{item.ayahNumber})
                    </Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      {item.type === 'word'
                        ? `Word: ${item.wordText}`
                        : 'Full Ayah Marked'}
                      {item.pageNumber ? ` • Page ${item.pageNumber}` : ''}
                    </Text>
                  </TouchableOpacity>

                  {/* Repeat Mistake Counter Stepper (- count +) */}
                  <View style={styles.stepperWrap}>
                    <TouchableOpacity
                      onPress={() => onAdjustItemCount?.(item.type, item.key, -1)}
                      style={styles.stepperBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.stepperBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepperCount}>×{item.count}</Text>
                    <TouchableOpacity
                      onPress={() => onAdjustItemCount?.(item.type, item.key, 1)}
                      style={styles.stepperBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.stepperBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={() => onAdjustItemCount?.(item.type, item.key, -item.count)}
                    style={styles.trashBtn}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={16} color="#dc2626" />
                  </TouchableOpacity>
                </View>
              );
            }}
          />

          {/* Footer Actions */}
          <View style={styles.footerRow}>
            {filterSurahNumber && items.length > 0 && (
              <TouchableOpacity
                onPress={() => onClearSurah?.(filterSurahNumber)}
                style={styles.clearSurahBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.clearSurahText}>Clear Surah</Text>
              </TouchableOpacity>
            )}
            {breakdown.total > 0 && (
              <TouchableOpacity
                onPress={confirmClearAll}
                style={styles.clearAllBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.clearAllText}>Clear All ({breakdown.total})</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onClose} style={styles.doneBtn} activeOpacity={0.85}>
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
