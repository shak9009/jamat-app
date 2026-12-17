import { AppState, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getAzanAlertEnabled,
  getAzanAlertOffset,
  parseTimeToMinutes,
} from './AzanAlertService';
import { supabase } from '../config/supabaseClient';

let Notifications = null;
// Android 8+ caches NotificationChannel sound permanently by ID; bump channel ID from legacy channels
const LEGACY_CHANNEL_IDS = [
  'azan_alerts',
  'azan_alerts_v2',
  'azan_alerts_v3',
  'azan_alerts_v4',
  'azan_alerts_v5',
];
const CHANNEL_ID = 'azan_alerts_v6';
const CHAT_CHANNEL_ID = 'chat_messages_v1';
const AZAN_SOUND_FILE = 'azan.mp3';
const CACHED_MASJIDS_KEY = 'cache_masjids_v1';
const STALE_RESPONSE_WINDOW_MS = 15 * 60 * 1000;

let scheduleQueue = Promise.resolve(false);
let activeNotificationHandlerToken = null;

async function getNotifications() {
  if (Notifications !== null) return Notifications;
  try {
    Notifications = await import('expo-notifications');
    if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
      Notifications.setNotificationHandler({
        handleNotification: async (notification) => {
          const data = notification?.request?.content?.data;
          const isAzan = data?.type === 'azan_alert';
          if (!isAzan) {
            return {
              shouldShowBanner: true,
              shouldShowList: true,
              shouldPlaySound: true,
              shouldSetBadge: false,
            };
          }

          const isTest = Boolean(data?.isTest);
          const enabled = isTest ? true : await getAzanAlertEnabled();
          if (!enabled) {
            return {
              shouldShowBanner: false,
              shouldShowList: false,
              shouldPlaySound: false,
              shouldSetBadge: false,
            };
          }

          // Try verified background-capable Azan playback first (both active & locked/backgrounded JS states);
          // only let OS NotificationChannel play res/raw/azan.mp3 if JS/native playback did not start.
          let shouldPlayOsSound = false;
          try {
            const {
              playAzanSound,
              isAzanActuallyPlaying,
            } = require('./AzanAlertService');
            if (isAzanActuallyPlaying()) {
              shouldPlayOsSound = false;
            } else {
              const token = `${notification?.request?.identifier || 'azan'}:${Date.now()}`;
              activeNotificationHandlerToken = token;
              const startedInApp = await playAzanSound({
                verifyPlayback: true,
                timeoutMs: 900,
                alertMeta: data,
              });
              if (activeNotificationHandlerToken === token) {
                activeNotificationHandlerToken = null;
              }
              shouldPlayOsSound = !startedInApp;
            }
          } catch (_) {
            shouldPlayOsSound = true;
          }

          return {
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: shouldPlayOsSound,
            shouldSetBadge: false,
          };
        },
      });
    }
  } catch (e) {
    console.warn('[NotificationService] expo-notifications not available:', e?.message);
    Notifications = false;
  }
  return Notifications;
}

export const getNotificationPermissionStatus = async () => {
  try {
    const notif = await getNotifications();
    if (!notif || typeof notif.getPermissionsAsync !== 'function') return 'unavailable';
    const { status } = await notif.getPermissionsAsync();
    return status;
  } catch (_) {
    return 'unknown';
  }
};

export const requestPermissions = async () => {
  try {
    const notif = await getNotifications();
    if (!notif) return false;

    const { status: existingStatus } = await notif.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await notif.requestPermissionsAsync();
      finalStatus = status;
    }
    return finalStatus === 'granted';
  } catch (err) {
    console.warn('[NotificationService] permission error:', err?.message);
    return false;
  }
};

export const setupNotificationChannel = async () => {
  if (Platform.OS === 'android') {
    try {
      const notif = await getNotifications();
      if (!notif || !notif.setNotificationChannelAsync) return;

      // Clean up legacy channels locked to older sound/audio attributes
      if (typeof notif.deleteNotificationChannelAsync === 'function') {
        await Promise.all(
          LEGACY_CHANNEL_IDS.map((legacyId) =>
            notif.deleteNotificationChannelAsync(legacyId).catch(() => {})
          )
        );
      }

      const createdChannel = await notif.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Prayer & Azan Voice Alerts',
        description: 'Plays Azan voice alert on Alarm channel even when locked.',
        importance: notif.AndroidImportance?.HIGH ?? 6,
        vibrationPattern: [0, 300, 200, 300],
        lightColor: '#0a3d1f',
        sound: AZAN_SOUND_FILE,
        audioAttributes: {
          usage: notif.AndroidAudioUsage?.ALARM ?? 4,
          contentType: notif.AndroidAudioContentType?.SONIFICATION ?? 4,
          flags: {
            enforceAudibility: true,
          },
        },
        enableVibrate: true,
        bypassDnd: true,
        showBadge: true,
        lockscreenVisibility: notif.AndroidNotificationVisibility?.PUBLIC ?? 1,
      });
      if (createdChannel && createdChannel.sound && createdChannel.sound !== 'custom') {
        console.warn('[NotificationService] Azan channel custom sound missing, resolved:', createdChannel.sound);
      }
    } catch (err) {
      console.warn('[NotificationService] channel error:', err?.message);
    }
  }
};

export const setupChatNotificationChannel = async () => {
  if (Platform.OS === 'android') {
    try {
      const notif = await getNotifications();
      if (!notif || !notif.setNotificationChannelAsync) return;
      await notif.setNotificationChannelAsync(CHAT_CHANNEL_ID, {
        name: 'Chat & Master Admin Replies',
        description: 'Instant alerts when Master Admin or users send a message.',
        importance: notif.AndroidImportance?.HIGH ?? 6,
        vibrationPattern: [0, 250, 150, 250],
        lightColor: '#1b6b3c',
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
        lockscreenVisibility: notif.AndroidNotificationVisibility?.PUBLIC ?? 1,
      });
    } catch (err) {
      console.warn('[NotificationService] chat channel error:', err?.message);
    }
  }
};

export const showChatMessageNotification = async ({ title, body, data = {} }) => {
  try {
    const notif = await getNotifications();
    if (!notif || typeof notif.scheduleNotificationAsync !== 'function') return false;
    await setupChatNotificationChannel();
    const { status } = await notif.getPermissionsAsync();
    if (status !== 'granted') return false;

    await notif.scheduleNotificationAsync({
      identifier: `chat_${data?.messageId || Date.now()}`,
      content: {
        title: title || 'New Message',
        body: body || 'You have a new chat message.',
        sound: 'default',
        priority: notif.AndroidNotificationPriority?.HIGH || 'high',
        autoDismiss: true,
        vibrate: [0, 250, 150, 250],
        data: {
          ...data,
          type: 'chat_message',
        },
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: CHAT_CHANNEL_ID }
          : null,
    });
    return true;
  } catch (err) {
    console.warn('[NotificationService] showChatMessageNotification error:', err?.message);
    return false;
  }
};

export const initializeNotifications = async () => {
  await setupNotificationChannel();
  await setupChatNotificationChannel();
  await requestPermissions();
};

/**
 * Schedules a 3-second test Azan notification so users can verify both
 * notification delivery and automatic 30s Azan voice playback.
 */
export const scheduleTestAzanNotification = async (delaySeconds = 3) => {
  try {
    const safeDelay = Math.max(2, Number(delaySeconds) || 3);
    const nativeMod = Platform.OS === 'android' ? NativeModules?.AzanNativeModule : null;
    if (nativeMod && typeof nativeMod.scheduleTestAzan === 'function') {
      await requestPermissions();
      await nativeMod.scheduleTestAzan(safeDelay);
      return true;
    }

    const notif = await getNotifications();
    if (!notif || typeof notif.scheduleNotificationAsync !== 'function') return false;

    const granted = await requestPermissions();
    if (!granted) return false;
    await setupNotificationChannel();

    const intervalType = notif.SchedulableTriggerInputTypes?.TIME_INTERVAL || 'timeInterval';
    await notif.scheduleNotificationAsync({
      identifier: `azan_test_${Date.now()}`,
      content: {
        title: '🕌 Test Azaan Alert',
        body: 'Azaan voice ab chalegi (Test notification).',
        sound: AZAN_SOUND_FILE,
        priority: notif.AndroidNotificationPriority?.MAX || 'max',
        autoDismiss: true,
        vibrate: [0, 300, 200, 300],
        data: {
          type: 'azan_alert',
          isTest: true,
          prayerName: 'Azaan Test',
          masjidName: 'Jamait App',
          timeStr: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          offsetMinutes: 0,
          isExactTime: true,
        },
      },
      trigger: {
        type: intervalType,
        seconds: safeDelay,
        repeats: false,
        channelId: CHANNEL_ID,
      },
    });
    return true;
  } catch (err) {
    console.warn('[NotificationService] test notification error:', err?.message);
    return false;
  }
};

export const dismissAzanNotifications = async (specificIdentifier = null) => {
  try {
    const notif = await getNotifications();
    if (!notif) return;

    if (specificIdentifier && typeof notif.dismissNotificationAsync === 'function') {
      await notif.dismissNotificationAsync(specificIdentifier).catch(() => {});
      return;
    }

    if (typeof notif.getPresentedNotificationsAsync === 'function' && typeof notif.dismissNotificationAsync === 'function') {
      const presented = await notif.getPresentedNotificationsAsync();
      const azanNotifs = (presented || []).filter(
        (item) => item?.request?.content?.data?.type === 'azan_alert'
      );
      await Promise.all(
        azanNotifs.map((item) => notif.dismissNotificationAsync(item.request.identifier).catch(() => {}))
      );
    }
  } catch (_) {}
};

async function runScheduleAzanNotifications(
  masjidsListInput = null,
  overrideEnabled = null,
  overrideOffset = null
) {
  try {
    const notif = await getNotifications();
    if (!notif || !notif.scheduleNotificationAsync) return false;

    let masjidsList = Array.isArray(masjidsListInput) && masjidsListInput.length > 0
      ? masjidsListInput
      : null;

    if (masjidsList) {
      try {
        await AsyncStorage.setItem(CACHED_MASJIDS_KEY, JSON.stringify(masjidsList));
      } catch (_) {}
    } else {
      try {
        const cachedRaw = await AsyncStorage.getItem(CACHED_MASJIDS_KEY);
        if (cachedRaw) masjidsList = JSON.parse(cachedRaw);
      } catch (_) {}
    }

    // Fallback fetch so background notifications still schedule even before visiting HomeScreen
    if (!Array.isArray(masjidsList) || masjidsList.length === 0) {
      try {
        const { data, error } = await supabase.from('masjids').select('*');
        if (!error && Array.isArray(data) && data.length > 0) {
          masjidsList = data;
          await AsyncStorage.setItem(CACHED_MASJIDS_KEY, JSON.stringify(data)).catch(() => {});
        }
      } catch (_) {}
    }

    const enabled =
      overrideEnabled !== null ? Boolean(overrideEnabled) : await getAzanAlertEnabled();

    // Cancel scheduled daily Azan alerts without wiping any active short test notification
    if (
      typeof notif.getAllScheduledNotificationsAsync === 'function' &&
      typeof notif.cancelScheduledNotificationAsync === 'function'
    ) {
      try {
        const existing = await notif.getAllScheduledNotificationsAsync();
        await Promise.all(
          (existing || [])
            .filter((item) => !item?.content?.data?.isTest)
            .map((item) => notif.cancelScheduledNotificationAsync(item.identifier).catch(() => {}))
        );
      } catch (_) {
        if (notif.cancelAllScheduledNotificationsAsync) {
          await notif.cancelAllScheduledNotificationsAsync();
        }
      }
    } else if (notif.cancelAllScheduledNotificationsAsync) {
      await notif.cancelAllScheduledNotificationsAsync();
    }

    if (!enabled || !Array.isArray(masjidsList) || masjidsList.length === 0) {
      const nativeModOff = Platform.OS === 'android' ? NativeModules?.AzanNativeModule : null;
      if (nativeModOff && typeof nativeModOff.scheduleAlarms === 'function') {
        await nativeModOff.scheduleAlarms('[]', false).catch(() => {});
      }
      return false;
    }

    const hasPermission = await requestPermissions();
    if (!hasPermission) return false;

    await setupNotificationChannel();

    const offsetMinutes =
      overrideOffset !== null ? Number(overrideOffset) : await getAzanAlertOffset();

    const prayers = [
      { name: 'Fajr', key: 'fajr' },
      { name: 'Dhuhr', key: 'dhuhr', fallbackKey: 'jumuah' },
      { name: 'Asr', key: 'asr' },
      { name: 'Maghrib', key: 'maghrib' },
      { name: 'Isha', key: 'isha' },
    ];

    const dailyType = notif.SchedulableTriggerInputTypes?.DAILY || 'daily';
    const nativeAlarmsPayload = [];
    const nativeMod = Platform.OS === 'android' ? NativeModules?.AzanNativeModule : null;
    const useNativeAlarmService = Boolean(
      nativeMod && typeof nativeMod.scheduleAlarms === 'function'
    );

    // Pick the earliest Masjid's Azan time for each of the 5 daily prayers
    for (const p of prayers) {
      try {
        let earliest = null;

        for (const masjid of masjidsList) {
          const timings = masjid?.timings_json;
          if (!timings) continue;

          let timeObj = timings[p.key] || (p.fallbackKey ? timings[p.fallbackKey] : null);
          if (typeof timeObj === 'string') {
            timeObj = { jamat: timeObj, azaan: '' };
          }
          if (!timeObj) continue;

          const targetTimeStr = timeObj.azaan || timeObj.jamat;
          const targetMins = parseTimeToMinutes(targetTimeStr);
          if (targetMins === null) continue;

          if (!earliest || targetMins < earliest.targetMins) {
            earliest = {
              targetMins,
              timeStr: targetTimeStr,
              masjidName: masjid.name || 'Masjid',
            };
          }
        }

        if (!earliest) continue;

        // Subtract configured offset (default 2 minutes BEFORE Azan)
        const alertTotalMins = ((earliest.targetMins - offsetMinutes) % 1440 + 1440) % 1440;
        const alertHour = Math.floor(alertTotalMins / 60);
        const alertMinute = alertTotalMins % 60;

        if (
          Number.isNaN(alertHour) ||
          Number.isNaN(alertMinute) ||
          alertHour < 0 ||
          alertHour > 23 ||
          alertMinute < 0 ||
          alertMinute > 59
        ) {
          continue;
        }

        if (useNativeAlarmService) {
          nativeAlarmsPayload.push({
            key: p.key,
            prayerName: p.name,
            masjidName: earliest.masjidName,
            timeStr: earliest.timeStr,
            offsetMinutes,
            isExactTime: offsetMinutes === 0,
            hour: alertHour,
            minute: alertMinute,
          });
          continue;
        }

        const content = {
          title:
            offsetMinutes > 0
              ? `🕌 ${p.name} Azan in ${offsetMinutes} min`
              : `🕌 ${p.name} Azan Time`,
          body:
            offsetMinutes > 0
              ? `${p.name} Azan at ${earliest.masjidName} (${earliest.timeStr}) in ${offsetMinutes} minutes.`
              : `It is time for ${p.name} Azan at ${earliest.masjidName} (${earliest.timeStr}).`,
          sound: AZAN_SOUND_FILE,
          priority: notif.AndroidNotificationPriority?.MAX || 'max',
          autoDismiss: true,
          vibrate: [0, 300, 200, 300],
          data: {
            type: 'azan_alert',
            prayerName: p.name,
            masjidName: earliest.masjidName,
            timeStr: earliest.timeStr,
            offsetMinutes,
            isExactTime: offsetMinutes === 0,
          },
        };

        try {
          await notif.scheduleNotificationAsync({
            identifier: `azan_daily_${p.key}`,
            content,
            trigger: {
              type: dailyType,
              hour: alertHour,
              minute: alertMinute,
              delivery: 'alarmClock',
              channelId: CHANNEL_ID,
            },
          });
        } catch (_) {
          // Fallback cleanly if exact alarmClock permission isn't granted on Android 13+
          await notif.scheduleNotificationAsync({
            identifier: `azan_daily_${p.key}`,
            content,
            trigger: {
              type: dailyType,
              hour: alertHour,
              minute: alertMinute,
              channelId: CHANNEL_ID,
            },
          });
        }
      } catch (prayerErr) {
        console.warn(`[NotificationService] Failed to schedule ${p.name}:`, prayerErr?.message);
      }
    }

    if (useNativeAlarmService) {
      await nativeMod.scheduleAlarms(JSON.stringify(nativeAlarmsPayload), true);
    }

    return true;
  } catch (err) {
    console.warn('[NotificationService] schedule error:', err?.message);
    return false;
  }
}

/**
 * Serialized wrapper around daily background/closed-app local Azan notification scheduling
 * so concurrent callers at startup never cancel each other's notifications.
 */
export const scheduleAzanNotifications = (
  masjidsListInput = null,
  overrideEnabled = null,
  overrideOffset = null
) => {
  const run = scheduleQueue.then(() =>
    runScheduleAzanNotifications(masjidsListInput, overrideEnabled, overrideOffset)
  );
  scheduleQueue = run.catch(() => false);
  return run;
};

export const subscribeAzanNotificationEvents = (onAlertTriggered) => {
  let active = true;
  let receivedSub = null;
  let responseSub = null;
  let appStateSub = null;
  const handledIds = new Set();
  let lastDispatchedPrayer = { key: '', ts: 0 };

  const extractAlert = (notification) => {
    const data = notification?.request?.content?.data;
    if (data?.type !== 'azan_alert') return null;
    return {
      notificationId: notification?.request?.identifier || null,
      prayerName: data.prayerName || 'Prayer',
      masjidName: data.masjidName || 'Masjid',
      timeStr: data.timeStr || '',
      offsetMinutes: typeof data.offsetMinutes === 'number' ? data.offsetMinutes : 0,
      isExactTime: Boolean(data.isExactTime),
      isTest: Boolean(data.isTest),
    };
  };

  const getNotificationTimestampMs = (notification) => {
    const raw = notification?.date;
    if (!raw) return null;
    const num = Number(raw);
    if (Number.isNaN(num)) return null;
    return num < 1e12 ? num * 1000 : num;
  };

  const dispatchAlert = (alertData, source) => {
    if (!active || !alertData) return;
    if (alertData.notificationId) {
      if (handledIds.has(alertData.notificationId)) return;
      handledIds.add(alertData.notificationId);
    }
    if (!alertData.isTest) {
      const prayerKey = `${alertData.prayerName}:${alertData.timeStr}`;
      const now = Date.now();
      if (lastDispatchedPrayer.key === prayerKey && now - lastDispatchedPrayer.ts < 90000) {
        return;
      }
      lastDispatchedPrayer = { key: prayerKey, ts: now };
    }

    if (typeof onAlertTriggered === 'function') {
      onAlertTriggered(alertData, source);
    }
  };

  const checkPendingAzanNotifications = async (notif) => {
    if (!active || !notif) return;

    if (typeof notif.getLastNotificationResponseAsync === 'function') {
      try {
        const lastResponse = await notif.getLastNotificationResponseAsync();
        const notifDateMs = getNotificationTimestampMs(lastResponse?.notification);
        const isRecent = !notifDateMs || (Date.now() - notifDateMs <= STALE_RESPONSE_WINDOW_MS);
        const alertData = isRecent ? extractAlert(lastResponse?.notification) : null;
        if (active && alertData) {
          if (alertData.notificationId) {
            dismissAzanNotifications(alertData.notificationId);
          }
          dispatchAlert(alertData, 'response');
        }
      } catch (_) {}
    }

    if (typeof notif.getPresentedNotificationsAsync === 'function') {
      try {
        const presented = await notif.getPresentedNotificationsAsync();
        for (const item of presented || []) {
          const alertData = extractAlert(item);
          if (!alertData) continue;
          const notifDateMs = getNotificationTimestampMs(item);
          const isRecent = !notifDateMs || (Date.now() - notifDateMs <= STALE_RESPONSE_WINDOW_MS);
          if (isRecent && active) {
            if (alertData.notificationId) {
              dismissAzanNotifications(alertData.notificationId);
            }
            dispatchAlert(alertData, 'presented');
          }
        }
      } catch (_) {}
    }
  };

  (async () => {
    try {
      const notif = await getNotifications();
      if (!active || !notif) return;

      if (typeof notif.addNotificationReceivedListener === 'function') {
        receivedSub = notif.addNotificationReceivedListener((notification) => {
          const alertData = extractAlert(notification);
          if (alertData) {
            dispatchAlert(alertData, 'received');
          }
        });
      }

      if (typeof notif.addNotificationResponseReceivedListener === 'function') {
        responseSub = notif.addNotificationResponseReceivedListener((response) => {
          const alertData = extractAlert(response?.notification);
          if (alertData) {
            if (alertData.notificationId) {
              dismissAzanNotifications(alertData.notificationId);
            }
            dispatchAlert(alertData, 'response');
          }
        });
      }

      await checkPendingAzanNotifications(notif);

      appStateSub = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') {
          checkPendingAzanNotifications(notif).catch(() => {});
        }
      });
    } catch (subErr) {
      console.warn('[NotificationService] subscribe error:', subErr?.message);
    }
  })();

  return () => {
    active = false;
    try {
      receivedSub?.remove?.();
    } catch (_) {}
    try {
      responseSub?.remove?.();
    } catch (_) {}
    try {
      appStateSub?.remove?.();
    } catch (_) {}
  };
};
