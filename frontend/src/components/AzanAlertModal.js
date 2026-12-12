import React, { useState, useEffect } from 'react';
import { View, Text, Modal, TouchableOpacity, ActivityIndicator, Linking, Platform } from 'react-native';
import styles from '../styles/AzanAlertModal.styles';
import { Ionicons } from '@expo/vector-icons';
import {
  stopAzanSound,
  playAzanSound,
  isAzanAudioPlaying,
  getAzanRemainingSeconds,
  subscribeAzanState,
  getAzanAlertEnabled,
  setAzanAlertEnabled,
  getAzanAlertOffset,
  setAzanAlertOffset,
  getNativeAzanModule,
  AZAN_DURATION_SECONDS,
} from '../services/AzanAlertService';
import {
  getNotificationPermissionStatus,
  requestPermissions,
  scheduleTestAzanNotification,
} from '../services/NotificationService';
import Toast from 'react-native-toast-message';

/**
 * Active Azan Alert Modal (triggers with sound)
 */
export function AzanAlertPopup({ visible, alertData, onClose }) {
  const [isPlaying, setIsPlaying] = useState(isAzanAudioPlaying());
  const [remainingSeconds, setRemainingSeconds] = useState(getAzanRemainingSeconds() || AZAN_DURATION_SECONDS);

  useEffect(() => {
    const unsubscribe = subscribeAzanState(({ isPlaying, remainingSeconds: secs }) => {
      setIsPlaying(isPlaying);
      if (typeof secs === 'number') {
        setRemainingSeconds(secs);
      }
    });
    return unsubscribe;
  }, []);

  const handleStop = async () => {
    await stopAzanSound();
    Toast.show({
      type: 'info',
      text1: 'Azaan Turned Off',
      text2: 'Alert and voice stopped.',
      position: 'top',
    });
    if (onClose) onClose();
  };

  if (!visible || !alertData) return null;

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={handleStop}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name={isPlaying ? "volume-high" : "volume-mute"} size={38} color="#1b6b3c" />
          </View>

          <Text style={styles.arabicText}>حَيَّ عَلَى الصَّلَاةِ</Text>
          <Text style={styles.title}>Azaan Alert!</Text>

          <View style={styles.prayerBadge}>
            <Text style={styles.prayerName}>{alertData.prayerName}</Text>
          </View>

          <Text style={styles.timingMessage}>
            {alertData.isExactTime
              ? 'Time for Azaan now'
              : `Azaan in ${alertData.offsetMinutes} minute(s)`}
          </Text>

          <View style={styles.masjidBox}>
            <Ionicons name="moon" size={16} color="#1b6b3c" style={{ marginRight: 6 }} />
            <Text style={styles.masjidText} numberOfLines={2}>
              {alertData.masjidName} ({alertData.timeStr})
            </Text>
          </View>

          {isPlaying && (
            <View style={styles.playingBox}>
              <View style={styles.playingIndicator}>
                <ActivityIndicator size="small" color="#1b6b3c" style={{ marginRight: 6 }} />
                <Text style={styles.playingText}>Playing Azaan voice ({remainingSeconds}s)...</Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${Math.max(5, (remainingSeconds / AZAN_DURATION_SECONDS) * 100)}%` }]} />
              </View>
            </View>
          )}

          {/* Turn Off / Stop Button */}
          <TouchableOpacity style={[styles.stopButton, !isPlaying && styles.dismissButton]} onPress={handleStop} activeOpacity={0.85}>
            <Ionicons name={isPlaying ? "stop-circle" : "checkmark-circle"} size={24} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.stopButtonText}>
              {isPlaying ? `Turn Off Azaan (${remainingSeconds}s)` : 'Dismiss Alert'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Settings Modal for Azan Alert configuration (ON/OFF, 2 min vs 5 min, Test Voice)
 */
export function AzanSettingsModal({ visible, onClose }) {
  const [enabled, setEnabled] = useState(true);
  const [offset, setOffset] = useState(2);
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [notifPermissionDenied, setNotifPermissionDenied] = useState(false);
  const [exactAlarmDenied, setExactAlarmDenied] = useState(false);

  const [testRemainingSeconds, setTestRemainingSeconds] = useState(AZAN_DURATION_SECONDS);

  useEffect(() => {
    if (visible) {
      loadSettings();
    }
  }, [visible]);

  useEffect(() => {
    const unsub = subscribeAzanState(({ isPlaying, remainingSeconds: secs }) => {
      setIsPlayingTest(isPlaying);
      if (typeof secs === 'number') {
        setTestRemainingSeconds(secs);
      }
    });
    return unsub;
  }, []);

  const loadSettings = async () => {
    const nativeMod = getNativeAzanModule();
    const [isEn, off, permStatus, nativeState] = await Promise.all([
      getAzanAlertEnabled(),
      getAzanAlertOffset(),
      getNotificationPermissionStatus(),
      nativeMod?.getState ? nativeMod.getState().catch(() => null) : Promise.resolve(null),
    ]);
    setEnabled(isEn);
    setOffset(off);
    setNotifPermissionDenied(permStatus === 'denied');
    setExactAlarmDenied(
      Platform.OS === 'android' && Boolean(nativeState) && nativeState.canScheduleExactAlarms === false
    );
  };

  const handleEnableExactAlarm = async () => {
    const nativeMod = getNativeAzanModule();
    if (nativeMod?.openExactAlarmSettings) {
      await nativeMod.openExactAlarmSettings();
    } else {
      Linking.openSettings().catch(() => {});
    }
  };

  const handleEnableNotifPermission = async () => {
    const granted = await requestPermissions();
    if (granted) {
      setNotifPermissionDenied(false);
      await setAzanAlertEnabled(true);
      setEnabled(true);
      Toast.show({
        type: 'success',
        text1: 'Permission Granted',
        text2: 'Closed-app Azan voice alerts are now active.',
      });
    } else {
      Linking.openSettings().catch(() => {});
    }
  };

  const toggleEnabled = async () => {
    const next = !enabled;
    setEnabled(next);
    await setAzanAlertEnabled(next);
    if (!next) {
      await stopAzanSound();
    }
    Toast.show({
      type: 'success',
      text1: next ? 'Azaan Alert Enabled' : 'Azaan Alert Turned OFF',
      text2: next ? 'You will be alerted before Azaan time.' : 'Azaan voice and alerts turned off.',
    });
  };

  const handleSelectOffset = async (mins) => {
    setOffset(mins);
    await setAzanAlertOffset(mins);
    Toast.show({
      type: 'info',
      text1: 'Alert Timing Updated',
      text2: mins === 0 ? 'Alert will sound at exact Azaan time.' : `Alert will sound ${mins} minutes before Azaan.`,
    });
  };

  const handleTestAudio = async () => {
    if (isPlayingTest) {
      await stopAzanSound();
    } else {
      await playAzanSound();
    }
  };

  const handleTestNotification = async () => {
    const ok = await scheduleTestAzanNotification(3);
    if (ok) {
      Toast.show({
        type: 'success',
        text1: 'Test Azaan 3s me aayega',
        text2: 'Ab phone lock kar ke bhi check kar sakte hain (background Azaan chalegi).',
      });
    } else {
      Toast.show({
        type: 'error',
        text1: 'Notification Permission Required',
        text2: 'Please allow notifications first.',
      });
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.settingsCard}>
          <View style={styles.settingsHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="notifications" size={24} color="#1b6b3c" style={{ marginRight: 8 }} />
              <Text style={styles.settingsTitle}>Azaan Alert Settings</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#555" />
            </TouchableOpacity>
          </View>

          {/* Notification Permission Warning for Closed-App Alerts */}
          {notifPermissionDenied && (
            <TouchableOpacity
              onPress={handleEnableNotifPermission}
              activeOpacity={0.85}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#fef3c7',
                borderColor: '#f59e0b',
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
              }}
            >
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400e' }}>
                  Notification permission needed
                </Text>
                <Text style={{ fontSize: 11, color: '#78350f', marginTop: 1 }}>
                  Allow notifications so Azan plays when app is closed.
                </Text>
              </View>
              <View style={{ backgroundColor: '#d97706', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>Allow</Text>
              </View>
            </TouchableOpacity>
          )}

          {exactAlarmDenied && (
            <TouchableOpacity
              onPress={handleEnableExactAlarm}
              activeOpacity={0.85}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#fef3c7',
                borderColor: '#f59e0b',
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
              }}
            >
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400e' }}>
                  Exact Alarm Permission Needed
                </Text>
                <Text style={{ fontSize: 11, color: '#78350f', marginTop: 1 }}>
                  Allow exact alarms so Azan plays reliably while screen is locked.
                </Text>
              </View>
              <View style={{ backgroundColor: '#d97706', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>Enable</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Toggle Switch */}
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Azaan ki Awaz (Auto Alert)</Text>
              <Text style={styles.settingSub}>Har namaz se pehle khud Azaan bajegi (30s)</Text>
            </View>
            <TouchableOpacity
              style={[styles.toggleBtn, enabled ? styles.toggleOn : styles.toggleOff]}
              onPress={toggleEnabled}
              activeOpacity={0.8}
            >
              <Text style={styles.toggleText}>{enabled ? 'ON ✓' : 'OFF'}</Text>
            </TouchableOpacity>
          </View>

          {/* Timing Offset Options */}
          <View style={{ marginTop: 15 }}>
            <Text style={styles.settingLabel}>Kab Bajana Hai? (Alert Timing)</Text>
            <Text style={styles.settingSub}>Azaan se kitni der pehle awaz aaye:</Text>

            <View style={styles.offsetOptionsRow}>
              {[
                { label: '2 Min Pehle', val: 2 },
                { label: '5 Min Pehle', val: 5 },
                { label: 'Waqt Par', val: 0 },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.val}
                  style={[styles.offsetChip, offset === opt.val && styles.offsetChipActive]}
                  onPress={() => handleSelectOffset(opt.val)}
                >
                  <Text
                    style={[styles.offsetChipText, offset === opt.val && styles.offsetChipTextActive]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Test Voice / Stop Button */}
          <TouchableOpacity
            style={[styles.testBtn, isPlayingTest && styles.testBtnPlaying]}
            onPress={handleTestAudio}
            activeOpacity={0.8}
          >
            <Ionicons
              name={isPlayingTest ? 'stop-circle' : 'volume-high'}
              size={20}
              color="#fff"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.testBtnText}>
              {isPlayingTest ? `Band Karein (${testRemainingSeconds}s)` : 'Azaan Awaz Check Karein (30s)'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.testBtn, { backgroundColor: '#0f766e', marginTop: 8 }]}
            onPress={handleTestNotification}
            activeOpacity={0.8}
          >
            <Ionicons name="notifications-outline" size={19} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.testBtnText}>Notification + Azaan Test (3s)</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
