import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';
import Toast from 'react-native-toast-message';

let currentPlayer = null;
let currentSubscription = null;
let isAudioPlaying = false;
let isPlaybackStarting = false;
let lastMemoryAlertKey = null;
let listeners = new Set();

const STORAGE_KEY_ENABLED = 'azan_alert_enabled';
const STORAGE_KEY_OFFSET = 'azan_alert_offset_minutes'; // 2 or 5
const STORAGE_KEY_LAST_ALERTED = 'azan_alert_last_key';

export const AZAN_DURATION_SECONDS = 30;
let autoStopTimer = null;
let countdownInterval = null;
let playbackRemainingSeconds = 0;

let expoAudioModule = null;

/**
 * Get current remaining playback seconds (0 if not playing)
 */
export function getAzanRemainingSeconds() {
  return playbackRemainingSeconds;
}

/**
 * Safely get the expo-audio module if available in the current runtime
 */
function getAudioModule() {
  if (expoAudioModule !== null) return expoAudioModule;
  try {
    expoAudioModule = require('expo-audio');
  } catch (err) {
    console.warn('expo-audio is not available in this environment:', err?.message || err);
    expoAudioModule = false;
  }
  return expoAudioModule;
}

/**
 * Configure global audio mode for playback
 */
async function configureAudio() {
  try {
    const audio = getAudioModule();
    if (audio && typeof audio.setAudioModeAsync === 'function') {
      await audio.setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
        shouldPlayInBackground: true,
      });
    }
    if (audio && typeof audio.setIsAudioActiveAsync === 'function') {
      await audio.setIsAudioActiveAsync(true);
    }
  } catch (err) {
    console.warn('Audio mode config error:', err?.message || err);
  }
}

function getLocalDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function markAzanPrayerAlerted(prayerName) {
  if (!prayerName) return;
  try {
    const todayDateStr = getLocalDateKey();
    const lower = String(prayerName).toLowerCase();
    const prayerKey = lower.includes('jumu') ? 'jumuah' : lower;
    const key = `${todayDateStr}_${prayerKey}`;
    lastMemoryAlertKey = key;
    await AsyncStorage.setItem(STORAGE_KEY_LAST_ALERTED, key);
  } catch (_) {}
}

/**
 * Check if Azan Alert is enabled (defaults to true)
 */
export async function getAzanAlertEnabled() {
  try {
    const val = await AsyncStorage.getItem(STORAGE_KEY_ENABLED);
    return val === null ? true : val === 'true';
  } catch (e) {
    return true;
  }
}

/**
 * Toggle Azan Alert ON or OFF
 */
export async function setAzanAlertEnabled(enabled) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_ENABLED, enabled ? 'true' : 'false');
    if (!enabled) {
      await stopAzanSound();
    }
    notifyListeners();
    try {
      const { scheduleAzanNotifications } = require('./NotificationService');
      scheduleAzanNotifications(null, enabled, null).catch(() => {});
    } catch (_) {}
    return enabled;
  } catch (e) {
    return false;
  }
}

/**
 * Get alert timing offset in minutes (default: 2 mins before)
 */
export async function getAzanAlertOffset() {
  try {
    const val = await AsyncStorage.getItem(STORAGE_KEY_OFFSET);
    return val ? parseInt(val, 10) : 2; // Default 2 minutes before
  } catch (e) {
    return 2;
  }
}

/**
 * Set alert timing offset in minutes (e.g. 2 or 5)
 */
export async function setAzanAlertOffset(minutes) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_OFFSET, String(minutes));
    notifyListeners();
    try {
      const { scheduleAzanNotifications } = require('./NotificationService');
      scheduleAzanNotifications(null, null, minutes).catch(() => {});
    } catch (_) {}
    return minutes;
  } catch (e) {
    return 2;
  }
}

let activeNudgeTimer = null;

async function resolveLocalAzanSource() {
  const moduleAsset = require('../../assets/azan.mp3');
  try {
    const asset = Asset.fromModule(moduleAsset);
    if (!asset.localUri) {
      await asset.downloadAsync();
    }
    const uri = asset.localUri || asset.uri;
    if (uri) {
      return { uri };
    }
  } catch (err) {
    console.warn('Azan local asset resolve warning:', err?.message || err);
  }
  return moduleAsset;
}

/**
 * Play Azan voice audio (auto-stops strictly at 30 seconds)
 */
export async function playAzanSound() {
  if (isPlaybackStarting) return true;
  isPlaybackStarting = true;
  try {
    await stopAzanSound({ dismissNotifications: false });
    await configureAudio();

    const audio = getAudioModule();
    if (!audio || typeof audio.createAudioPlayer !== 'function') {
      console.warn('Audio player not available; visual alert will still show.');
      isAudioPlaying = false;
      playbackRemainingSeconds = 0;
      notifyListeners();
      return false;
    }

    const audioSource = await resolveLocalAzanSource();
    const player = audio.createAudioPlayer(audioSource, {
      updateInterval: 250,
      keepAudioSessionActive: true,
    });
    currentPlayer = player;
    try {
      player.muted = false;
      player.volume = 1.0;
    } catch (_) {}

    if (player && typeof player.addListener === 'function') {
      currentSubscription = player.addListener('playbackStatusUpdate', (status) => {
        // Guard: only stop if this player is still the active one (not already released)
        if (status?.didJustFinish && currentPlayer === player) {
          stopAzanSound();
        }
      });
    }

    if (player && typeof player.play === 'function') {
      player.play();
    }

    if (activeNudgeTimer) {
      clearTimeout(activeNudgeTimer);
    }
    activeNudgeTimer = setTimeout(() => {
      try {
        if (currentPlayer === player && !player.playing && typeof player.play === 'function') {
          player.muted = false;
          player.volume = 1.0;
          player.play();
        }
      } catch (_) {}
    }, 180);

    isAudioPlaying = true;
    playbackRemainingSeconds = AZAN_DURATION_SECONDS;
    notifyListeners();

    // 1-second countdown tick for UI indicators
    countdownInterval = setInterval(() => {
      if (playbackRemainingSeconds > 0) {
        playbackRemainingSeconds -= 1;
        notifyListeners();
      } else {
        if (countdownInterval) {
          clearInterval(countdownInterval);
          countdownInterval = null;
        }
      }
    }, 1000);

    // Hard auto-stop after exactly 30 seconds
    autoStopTimer = setTimeout(async () => {
      console.log(`[AzanAlertService] ${AZAN_DURATION_SECONDS}s auto-stop triggered.`);
      await stopAzanSound();
    }, AZAN_DURATION_SECONDS * 1000);

    return true;
  } catch (err) {
    console.error('Error playing Azan sound:', err);
    isAudioPlaying = false;
    playbackRemainingSeconds = 0;
    notifyListeners();
    return false;
  } finally {
    isPlaybackStarting = false;
  }
}

/**
 * Immediately stop and release Azan audio, clearing 30s timers.
 * Pauses and mutes player immediately so playback halts instantly on click.
 */
export async function stopAzanSound({ dismissNotifications = true } = {}) {
  // Clear auto-stop timers
  if (activeNudgeTimer) {
    clearTimeout(activeNudgeTimer);
    activeNudgeTimer = null;
  }
  if (autoStopTimer) {
    clearTimeout(autoStopTimer);
    autoStopTimer = null;
  }
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
  playbackRemainingSeconds = 0;

  // 1. Stop any active OS Azan notification sound when dismissed by user
  if (dismissNotifications) {
    try {
      const { dismissAzanNotifications } = require('./NotificationService');
      if (typeof dismissAzanNotifications === 'function') {
        dismissAzanNotifications().catch(() => {});
      }
    } catch (_) {}
  }

  // 2. Grab and immediately null the module-level refs so any concurrent
  //    calls or 'didJustFinish' callbacks exit early via the guard check.
  const playerToRelease = currentPlayer;
  const subToRemove = currentSubscription;
  currentPlayer = null;
  currentSubscription = null;

  // 3. Update state synchronously so the UI reflects stopped immediately.
  isAudioPlaying = false;
  notifyListeners();

  // 4. Immediately halt playback, mute, and silence volume on the native player
  if (playerToRelease) {
    try {
      if (typeof playerToRelease.pause === 'function') {
        playerToRelease.pause();
      }
    } catch (_) {}
    try {
      playerToRelease.muted = true;
    } catch (_) {}
    try {
      playerToRelease.volume = 0;
    } catch (_) {}
  }

  // 5. Remove the status subscription listener
  if (subToRemove) {
    try {
      subToRemove.remove();
    } catch (_) {}
  }

  // 6. Defer remove() to the next tick so the pause call can settle natively
  setTimeout(() => {
    try {
      if (playerToRelease && typeof playerToRelease.remove === 'function') {
        playerToRelease.remove();
      }
    } catch (_) {}
  }, 100);
}

export function isAzanAudioPlaying() {
  return isAudioPlaying;
}

/**
 * Register listener for sound state changes
 */
export function subscribeAzanState(callback) {
  listeners.add(callback);
  try {
    callback({ isPlaying: isAudioPlaying, remainingSeconds: playbackRemainingSeconds });
  } catch (e) {}
  return () => listeners.delete(callback);
}

function notifyListeners() {
  listeners.forEach((cb) => {
    try {
      cb({ isPlaying: isAudioPlaying, remainingSeconds: playbackRemainingSeconds });
    } catch (e) {}
  });
}

/**
 * Parse time string ("05:30 AM", "5:30", "17:30") to minutes from midnight
 */
export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const str = timeStr.trim().toLowerCase().replace(/\./g, '');
  const isPM = str.includes('pm');
  const isAM = str.includes('am');
  const cleaned = str.replace(/[apm\s]/g, '');
  const [hStr, mStr] = cleaned.split(':');
  if (!hStr || mStr === undefined) return null;

  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > 59) return null;

  if (isPM && h !== 12) h += 12;
  else if (isAM && h === 12) h = 0;

  if (h < 0 || h > 23) return null;

  return h * 60 + m;
}

/**
 * Evaluate prayer timings and trigger Azan alert if within alert window
 *
 * @param {Array} masjidsList List of all masjids
 * @param {Function} onTrigger Callback when alert triggers
 */
export async function checkAndTriggerEarliestAzan(masjidsList = [], onTrigger = null) {
  const enabled = await getAzanAlertEnabled();
  if (!enabled) return null;

  const offsetMinutes = await getAzanAlertOffset(); // 2 or 5 minutes before
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const currentDay = now.getDay();
  const todayDateStr = getLocalDateKey(now);

  const prayers = [
    { name: 'Fajr', key: 'fajr' },
    { name: currentDay === 5 ? "Jumu'ah" : 'Dhuhr', key: currentDay === 5 ? 'jumuah' : 'dhuhr' },
    { name: 'Asr', key: 'asr' },
    { name: 'Maghrib', key: 'maghrib' },
    { name: 'Isha', key: 'isha' },
  ];

  let earliestPrayer = null;

  for (const masjid of masjidsList) {
    const timings = masjid.timings_json;
    if (!timings) continue;

    for (const p of prayers) {
      let timeObj = timings[p.key];
      if (typeof timeObj === 'string') {
        timeObj = { jamat: timeObj, azaan: '' };
      }
      if (!timeObj) continue;

      // Use azaan time if available, otherwise jamat time
      const targetTimeStr = timeObj.azaan || timeObj.jamat;
      const targetMins = parseTimeToMinutes(targetTimeStr);
      if (targetMins === null) continue;

      // If prayer is today and upcoming
      if (targetMins >= currentMinutes) {
        if (!earliestPrayer || targetMins < earliestPrayer.targetMins) {
          earliestPrayer = {
            prayerName: p.name,
            prayerKey: p.key,
            masjidName: masjid.name,
            masjidId: masjid.id,
            targetTimeStr,
            targetMins,
            isAzaanTime: !!timeObj.azaan,
          };
        }
      }
    }
  }

  if (!earliestPrayer) return null;

  // Alert trigger time = Azan time minus offset
  const alertMinutes = earliestPrayer.targetMins - offsetMinutes;
  // Keyed by date and prayerKey so only the earliest masjid alerts for that prayer session
  const alertUniqueKey = `${todayDateStr}_${earliestPrayer.prayerKey}`;

  // Check if current time is within alert window (exact minute or +1 min leeway)
  const isTimeForAlert = currentMinutes >= alertMinutes && currentMinutes <= earliestPrayer.targetMins;

  if (isTimeForAlert) {
    if (lastMemoryAlertKey === alertUniqueKey) {
      return null;
    }
    // Check if already dismissed today
    const lastAlertedKey = await AsyncStorage.getItem(STORAGE_KEY_LAST_ALERTED);
    if (lastAlertedKey === alertUniqueKey) {
      lastMemoryAlertKey = alertUniqueKey;
      return null; // Already dismissed / triggered for this prayer today
    }

    // Mark as alerted so it never triggers repeatedly ("ek baar off kar diya to band ho jana wo")
    lastMemoryAlertKey = alertUniqueKey;
    await AsyncStorage.setItem(STORAGE_KEY_LAST_ALERTED, alertUniqueKey);

    // Play Azan voice if not already started by notification listener
    if (!isAudioPlaying && !isPlaybackStarting) {
      await playAzanSound();
    }

    const alertData = {
      prayerName: earliestPrayer.prayerName,
      masjidName: earliestPrayer.masjidName,
      timeStr: earliestPrayer.targetTimeStr,
      offsetMinutes,
      isExactTime: currentMinutes >= earliestPrayer.targetMins,
    };

    if (typeof onTrigger === 'function') {
      onTrigger(alertData);
    }

    return alertData;
  }

  return null;
}
