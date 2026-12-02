import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getAzanAlertEnabled,
  getAzanAlertOffset,
  parseTimeToMinutes,
} from './AzanAlertService';

let Notifications = null;
const CHANNEL_ID = 'azan_alerts';
const CACHED_MASJIDS_KEY = 'cache_masjids_v1';

async function getNotifications() {
  if (Notifications !== null) return Notifications;
  try {
    Notifications = await import('expo-notifications');
    if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
  } catch (e) {
    console.warn('[NotificationService] expo-notifications not available:', e?.message);
    Notifications = false;
  }
  return Notifications;
}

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

      await notif.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Prayer & Azan Alerts (2 Min Before)',
        importance: notif.AndroidImportance.MAX,
        vibrationPattern: [0, 300, 200, 300],
        lightColor: '#0a3d1f',
        sound: 'default',
        enableVibrate: true,
        bypassDnd: true,
        lockscreenVisibility: notif.AndroidNotificationVisibility?.PUBLIC ?? 1,
      });
    } catch (err) {
      console.warn('[NotificationService] channel error:', err?.message);
    }
  }
};

export const initializeNotifications = async () => {
  await setupNotificationChannel();
  await requestPermissions();
};

/**
 * Schedules daily background/closed-app local notifications `offsetMinutes` (default: 2 min)
 * before the earliest Masjid's Azan time for every daily Salah, so Android delivers alerts
 * even when the app is completely closed or in background.
 */
export const scheduleAzanNotifications = async (
  masjidsListInput = null,
  overrideEnabled = null,
  overrideOffset = null
) => {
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

    const enabled =
      overrideEnabled !== null ? Boolean(overrideEnabled) : await getAzanAlertEnabled();

    if (notif.cancelAllScheduledNotificationsAsync) {
      await notif.cancelAllScheduledNotificationsAsync();
    }

    if (!enabled || !Array.isArray(masjidsList) || masjidsList.length === 0) {
      return false;
    }

    const hasPermission = await requestPermissions();
    if (!hasPermission) return false;

    await setupNotificationChannel();

    const offsetMinutes =
      overrideOffset !== null ? Number(overrideOffset) : await getAzanAlertOffset();

    const prayers = [
      { name: 'Fajr', key: 'fajr' },
      { name: 'Dhuhr', key: 'dhuhr' },
      { name: 'Asr', key: 'asr' },
      { name: 'Maghrib', key: 'maghrib' },
      { name: 'Isha', key: 'isha' },
    ];

    const dailyType = notif.SchedulableTriggerInputTypes?.DAILY || 'daily';

    // Pick the earliest Masjid's Azan time for each of the 5 daily prayers
    for (const p of prayers) {
      let earliest = null;

      for (const masjid of masjidsList) {
        const timings = masjid?.timings_json;
        if (!timings) continue;

        let timeObj = timings[p.key];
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

      const content = {
        title:
          offsetMinutes > 0
            ? `🕌 ${p.name} Azan in ${offsetMinutes} min`
            : `🕌 ${p.name} Azan Time`,
        body:
          offsetMinutes > 0
            ? `${p.name} Azan at ${earliest.masjidName} (${earliest.timeStr}) in ${offsetMinutes} minutes.`
            : `It is time for ${p.name} Azan at ${earliest.masjidName} (${earliest.timeStr}).`,
        sound: 'default',
        priority: notif.AndroidNotificationPriority?.MAX || 'max',
        channelId: CHANNEL_ID,
      };

      try {
        await notif.scheduleNotificationAsync({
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
          content,
          trigger: {
            type: dailyType,
            hour: alertHour,
            minute: alertMinute,
            channelId: CHANNEL_ID,
          },
        });
      }
    }

    return true;
  } catch (err) {
    console.warn('[NotificationService] schedule error:', err?.message);
    return false;
  }
};
