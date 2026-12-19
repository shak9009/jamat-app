import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { URDU_FONT_FAMILY } from '../constants/fonts';
import { DEFAULT_TAFSEER_ID, TAFSEER_EDITIONS } from '../services/tafseerService';
import {
  getOfflineLibraryStatus,
  downloadFullQuranTextOffline,
  // downloadFullMushafOffline,
  downloadFullTafseerOffline,
  downloadAllDuaAudioOffline,
  downloadAllHadithBooksWithCancel,
  downloadCompleteIslamicLibrary,
  clearOfflinePack,
} from '../services/offlineLibraryService';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  const mb = n / (1024 * 1024);
  return mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export default function OfflineLibraryModal({
  visible,
  onClose,
  selectedTafseerId = DEFAULT_TAFSEER_ID,
  onStatusUpdated,
}) {
  const [status, setStatus] = useState(null);
  const [busyTask, setBusyTask] = useState(null); // { key, label, percent, message }
  const cancelRef = useRef(false);

  const tafseerMeta =
    TAFSEER_EDITIONS.find((e) => e.id === selectedTafseerId) || TAFSEER_EDITIONS[0];

  const refreshStatus = async () => {
    try {
      const next = await getOfflineLibraryStatus();
      setStatus(next);
      onStatusUpdated?.(next);
    } catch (_) {}
  };

  useEffect(() => {
    if (visible) {
      cancelRef.current = false;
      refreshStatus();
    }
  }, [visible]);

  const runTask = async (key, title, runner) => {
    if (busyTask) return;
    cancelRef.current = false;
    setBusyTask({ key, label: title, percent: 2, message: `Starting ${title}...` });
    try {
      await runner((pct, msg) => {
        setBusyTask({
          key,
          label: title,
          percent: Math.max(1, Math.min(100, pct || 0)),
          message: msg || title,
        });
      });
      await refreshStatus();
      Toast.show({
        type: 'success',
        text1: 'Offline Ready',
        text2: `${title} saved permanently offline.`,
      });
    } catch (err) {
      if (err?.message === 'Cancelled') {
        Toast.show({ type: 'info', text1: 'Download Paused', text2: 'Completed items remain saved.' });
        await refreshStatus();
      } else {
        Toast.show({
          type: 'error',
          text1: 'Download Failed',
          text2: err?.message || 'Please check your internet connection.',
        });
      }
    } finally {
      setBusyTask(null);
    }
  };

  const handleCancel = () => {
    cancelRef.current = true;
    setBusyTask((prev) => (prev ? { ...prev, message: 'Stopping safely...' } : null));
  };

  const handleClear = async (packKey, label) => {
    if (busyTask) return;
    await clearOfflinePack(packKey);
    await refreshStatus();
    Toast.show({ type: 'info', text1: 'Cleared', text2: `${label} offline data removed.` });
  };

  const allDownloaded =
    Boolean(status?.quranText?.downloaded) &&
    // Boolean(status?.quranMushaf?.downloaded) &&
    Boolean(status?.duaAudio?.downloaded) &&
    Boolean(status?.hadith?.allDownloaded);

  const renderPackRow = ({
    key,
    icon,
    title,
    urduTitle,
    subtitle,
    isDone,
    doneDetail,
    onDownload,
    onRemove,
  }) => {
    const isRunningThis = busyTask?.key === key || busyTask?.key === 'all';
    return (
      <View
        key={key}
        style={{
          backgroundColor: '#fff',
          borderRadius: 14,
          padding: 13,
          marginBottom: 10,
          borderWidth: 1,
          borderColor: isDone ? '#bbf7d0' : '#e2ede5',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: isDone ? '#dcfce7' : '#eef6f0',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={icon} size={20} color="#1b6b3c" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: '#0a3d1f', flex: 1 }}>
                {title}
              </Text>
              {!!urduTitle && (
                <Text
                  style={{
                    fontFamily: URDU_FONT_FAMILY,
                    fontSize: 14,
                    color: '#1b6b3c',
                    writingDirection: 'rtl',
                  }}
                >
                  {urduTitle}
                </Text>
              )}
            </View>
            <Text style={{ fontSize: 11.5, color: '#6b7280', marginTop: 2 }}>{subtitle}</Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 10,
            paddingTop: 9,
            borderTopWidth: 1,
            borderTopColor: '#f1f5f9',
          }}
        >
          {isDone ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="checkmark-circle" size={16} color="#16a34a" />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>
                {doneDetail}
              </Text>
            </View>
          ) : (
            <Text style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: '600' }}>
              Not downloaded yet
            </Text>
          )}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {isDone && onRemove && !busyTask && (
              <TouchableOpacity
                onPress={onRemove}
                style={{ padding: 6, borderRadius: 8, backgroundColor: '#fef2f2' }}
              >
                <Ionicons name="trash-outline" size={15} color="#dc2626" />
              </TouchableOpacity>
            )}
            {(!isDone || key === 'quranTafseer') && (
              <TouchableOpacity
                disabled={Boolean(busyTask)}
                onPress={onDownload}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: busyTask ? '#e5e7eb' : '#1b6b3c',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 10,
                }}
              >
                {isRunningThis ? (
                  <ActivityIndicator size="small" color="#1b6b3c" />
                ) : (
                  <Ionicons name="cloud-download-outline" size={15} color="#fff" />
                )}
                <Text style={{ fontSize: 12, fontWeight: '700', color: busyTask ? '#6b7280' : '#fff' }}>
                  {isDone ? 'Re-Sync' : 'Download'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={() => !busyTask && onClose?.()}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: '#f4f9f5',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            maxHeight: '88%',
            paddingBottom: 20,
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
                Offline Data Library (Quran • Hadees • Dua)
              </Text>
              <Text style={{ color: '#ccebd7', fontSize: 11.5, marginTop: 2 }}>
                Download once — shared permanently offline across all accounts on this device
              </Text>
            </View>
            <TouchableOpacity
              disabled={Boolean(busyTask)}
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

          <ScrollView contentContainerStyle={{ padding: 14 }}>
            {/* Active Progress Banner */}
            {busyTask ? (
              <View
                style={{
                  backgroundColor: '#eef6f0',
                  borderColor: '#1b6b3c',
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 14,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0a3d1f' }}>
                    {busyTask.label} ({busyTask.percent}%)
                  </Text>
                  <TouchableOpacity
                    onPress={handleCancel}
                    style={{
                      backgroundColor: '#fee2e2',
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 8,
                    }}
                  >
                    <Text style={{ color: '#dc2626', fontSize: 11.5, fontWeight: '700' }}>Stop</Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={{
                    height: 8,
                    backgroundColor: '#cde4d4',
                    borderRadius: 6,
                    marginTop: 8,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      height: '100%',
                      width: `${busyTask.percent}%`,
                      backgroundColor: '#1b6b3c',
                    }}
                  />
                </View>
                <Text style={{ fontSize: 11.5, color: '#375a45', marginTop: 6 }}>
                  {busyTask.message}
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() =>
                  runTask('all', 'Full Offline Library', (cb) =>
                    downloadCompleteIslamicLibrary(
                      { includeTafseer: true, tafseerEditionId: tafseerMeta.id },
                      ({ stage, percent, message }) => cb(percent, `${stage}: ${message}`),
                      cancelRef
                    )
                  )
                }
                disabled={allDownloaded}
                activeOpacity={0.85}
                style={{
                  backgroundColor: allDownloaded ? '#dcfce7' : '#1b6b3c',
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                }}
              >
                <Ionicons
                  name={allDownloaded ? 'checkmark-done-circle' : 'download'}
                  size={22}
                  color={allDownloaded ? '#166534' : '#fff'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: allDownloaded ? '#166534' : '#fff', fontSize: 14.5, fontWeight: '800' }}>
                    {allDownloaded
                      ? 'Full Quran, Hadees & Dua Ready Offline'
                      : 'Download All Offline (Quran + Hadees + Dua)'}
                  </Text>
                  <Text style={{ color: allDownloaded ? '#15803d' : '#d9f2e1', fontSize: 11, marginTop: 1 }}>
                    {allDownloaded
                      ? 'Everything saved permanently on your device'
                      // Original: 'Saves all 114 Surahs, 604 Mushaf pages, 10 Hadith books & Dua audio'
                      : 'Saves all 114 Surahs, 10 Hadith books, Tafseer & Dua audio'}
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            {renderPackRow({
              key: 'quranText',
              icon: 'book',
              title: 'Full Quran (114 Surahs + Translations)',
              urduTitle: 'مکمل قرآن و ترجمہ',
              subtitle: 'Arabic Uthmani, English Sahih, Urdu Jalandhari, Urdu Junagarhi & Roman English',
              isDone: Boolean(status?.quranText?.downloaded),
              doneDetail: `114 Surahs Offline (${formatBytes(status?.quranText?.sizeBytes)})`,
              onDownload: () =>
                runTask('quranText', 'Full Quran & Translations', (cb) =>
                  downloadFullQuranTextOffline(cb, cancelRef)
                ),
              onRemove: () => handleClear('quranText', 'Quran Text'),
            })}

            {/* 15-Line & 13-Line Mushaf offline pack commented out
            {renderPackRow({
              key: 'quranMushaf',
              icon: 'reader',
              title: '15-Line & 13-Line Mushaf (All 604 Pages)',
              urduTitle: '۱۵ اور ۱۳ سطری قرآن',
              subtitle: 'Full word-by-word IndoPak & Uthmani Mushaf for all 30 Para / 604 pages',
              isDone: Boolean(status?.quranMushaf?.downloaded),
              doneDetail: `${status?.quranMushaf?.pagesCount || 604} Pages Offline (${formatBytes(
                status?.quranMushaf?.sizeBytes
              )})`,
              onDownload: () =>
                runTask('quranMushaf', '15/13-Line Mushaf', (cb) =>
                  downloadFullMushafOffline(cb, cancelRef)
                ),
              onRemove: () => handleClear('quranMushaf', 'Mushaf'),
            })}
            */}

            {renderPackRow({
              key: 'hadith',
              icon: 'library',
              title: 'All 10 Hadith Kutub (EN + UR + Roman + Zaeef)',
              urduTitle: 'تمام ۱۰ کتبِ احادیث',
              subtitle: 'Bukhari, Muslim, Abu Dawud, Tirmidhi, Nasai, Ibn Majah, Malik & 40 Collections',
              isDone: Boolean(status?.hadith?.allDownloaded),
              doneDetail: `${status?.hadith?.downloadedCount || 0}/10 Books (${formatBytes(
                status?.hadith?.sizeBytes
              )})`,
              onDownload: () =>
                runTask('hadith', 'All 10 Hadith Books', (cb) =>
                  downloadAllHadithBooksWithCancel(cb, cancelRef)
                ),
              onRemove: () => handleClear('hadith', 'Hadith Books'),
            })}

            {renderPackRow({
              key: 'quranTafseer',
              icon: 'document-text',
              title: `Tafseer Pack: ${tafseerMeta.label}`,
              urduTitle: 'مکمل تفسیر قرآن',
              subtitle: 'All 114 Surahs Tafseer for offline Ayah study',
              isDone:
                Boolean(status?.quranTafseer?.downloaded) &&
                status?.quranTafseer?.editionId === tafseerMeta.id,
              doneDetail: `${status?.quranTafseer?.label || 'Tafseer'} Saved (${formatBytes(
                status?.quranTafseer?.sizeBytes
              )})`,
              onDownload: () =>
                runTask('quranTafseer', `Tafseer (${tafseerMeta.label})`, (cb) =>
                  downloadFullTafseerOffline(tafseerMeta.id, cb, cancelRef)
                ),
              onRemove: () => handleClear('quranTafseer', 'Tafseer'),
            })}

            {renderPackRow({
              key: 'duaAudio',
              icon: 'heart',
              title: 'Full Masnoon Duas (34 Duas Text + Voice Audio)',
              urduTitle: 'مسنون دعائیں اور آڈیو',
              subtitle: 'Arabic, Urdu Title & Translation, Roman & English built-in + offline voice MP3s',
              isDone: Boolean(status?.duaAudio?.downloaded),
              doneDetail: `34 Duas + ${status?.duaAudio?.count || 0} Audio Files (${formatBytes(
                status?.duaAudio?.sizeBytes
              )})`,
              onDownload: () =>
                runTask('duaAudio', 'Dua Offline Audio', (cb) =>
                  downloadAllDuaAudioOffline(cb, cancelRef)
                ),
              onRemove: () => handleClear('duaAudio', 'Dua Audio'),
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
