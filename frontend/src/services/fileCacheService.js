import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const CACHE_DIR = FileSystem?.cacheDirectory
  ? `${FileSystem.cacheDirectory}jamat_cache/`
  : null;
const OFFLINE_DIR = FileSystem?.documentDirectory
  ? `${FileSystem.documentDirectory}jamat_offline/`
  : null;

const MEMORY_CACHE = new Map();
let dirReadyPromise = null;
let offlineDirReadyPromise = null;

const HEAVY_ASYNC_CACHE_PREFIXES = [
  'quran_mushaf15_p_',
  'quran_juz_',
  'quran_surah_',
  'quran_ayah_',
  'quran_tafseer_',
  'quran_daily_ayah_',
];

function sanitizeKey(key) {
  return String(key || 'cache').replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function ensureCacheDir() {
  if (!CACHE_DIR) return false;
  if (!dirReadyPromise) {
    dirReadyPromise = (async () => {
      try {
        const info = await FileSystem.getInfoAsync(CACHE_DIR);
        if (!info.exists) {
          await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
        }
        return true;
      } catch (_) {
        dirReadyPromise = null;
        return false;
      }
    })();
  }
  return dirReadyPromise;
}

async function ensureOfflineDir() {
  if (!OFFLINE_DIR) return false;
  if (!offlineDirReadyPromise) {
    offlineDirReadyPromise = (async () => {
      try {
        const info = await FileSystem.getInfoAsync(OFFLINE_DIR);
        if (!info.exists) {
          await FileSystem.makeDirectoryAsync(OFFLINE_DIR, { intermediates: true });
        }
        return true;
      } catch (_) {
        offlineDirReadyPromise = null;
        return false;
      }
    })();
  }
  return offlineDirReadyPromise;
}

export function getOfflineDirUri() {
  return OFFLINE_DIR;
}

export async function getFileCacheItem(key) {
  if (!key) return null;
  if (MEMORY_CACHE.has(key)) {
    return MEMORY_CACHE.get(key);
  }
  const safeName = `${sanitizeKey(key)}.txt`;
  try {
    // Prefer permanent documentDirectory offline store first
    if (await ensureOfflineDir()) {
      const offlinePath = `${OFFLINE_DIR}${safeName}`;
      const offInfo = await FileSystem.getInfoAsync(offlinePath);
      if (offInfo.exists) {
        const content = await FileSystem.readAsStringAsync(offlinePath);
        if (content) {
          if (MEMORY_CACHE.size > 60) {
            const firstKey = MEMORY_CACHE.keys().next().value;
            MEMORY_CACHE.delete(firstKey);
          }
          MEMORY_CACHE.set(key, content);
          return content;
        }
      }
    }

    const ready = await ensureCacheDir();
    if (!ready) return null;
    const path = `${CACHE_DIR}${safeName}`;
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return null;
    const content = await FileSystem.readAsStringAsync(path);
    if (content) {
      if (MEMORY_CACHE.size > 60) {
        const firstKey = MEMORY_CACHE.keys().next().value;
        MEMORY_CACHE.delete(firstKey);
      }
      MEMORY_CACHE.set(key, content);
    }
    return content || null;
  } catch (_) {
    return null;
  }
}

export async function setOfflineDataItem(key, value) {
  if (!key || typeof value !== 'string') return false;
  try {
    if (MEMORY_CACHE.size > 60) {
      const firstKey = MEMORY_CACHE.keys().next().value;
      MEMORY_CACHE.delete(firstKey);
    }
    MEMORY_CACHE.set(key, value);

    const ready = await ensureOfflineDir();
    if (!ready) return false;
    const path = `${OFFLINE_DIR}${sanitizeKey(key)}.txt`;
    await FileSystem.writeAsStringAsync(path, value);
    return true;
  } catch (_) {
    return false;
  }
}

export async function hasOfflineDataItem(key) {
  if (!key || !OFFLINE_DIR) return false;
  try {
    if (!(await ensureOfflineDir())) return false;
    const info = await FileSystem.getInfoAsync(`${OFFLINE_DIR}${sanitizeKey(key)}.txt`);
    return Boolean(info.exists);
  } catch (_) {
    return false;
  }
}

export async function setFileCacheItem(key, value) {
  if (!key || typeof value !== 'string') return false;
  try {
    if (MEMORY_CACHE.size > 60) {
      const firstKey = MEMORY_CACHE.keys().next().value;
      MEMORY_CACHE.delete(firstKey);
    }
    MEMORY_CACHE.set(key, value);

    const ready = await ensureCacheDir();
    if (!ready) return false;
    const path = `${CACHE_DIR}${sanitizeKey(key)}.txt`;
    await FileSystem.writeAsStringAsync(path, value);
    return true;
  } catch (_) {
    return false;
  }
}

let purgeInFlight = null;

/**
 * Purges bulky Quran/Mushaf/Tafseer API payload caches from Android AsyncStorage
 * (which has a 6 MB SQLite cap) while preserving auth tokens, user profile,
 * favorites, Hifz progress, Masjid cache, and app settings.
 */
export async function purgeHeavyAsyncStorageCaches() {
  if (purgeInFlight) return purgeInFlight;
  purgeInFlight = (async () => {
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      if (!Array.isArray(allKeys) || allKeys.length === 0) return 0;

      const heavyKeys = allKeys.filter((k) =>
        HEAVY_ASYNC_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix))
      );

      if (heavyKeys.length === 0) return 0;

      for (let i = 0; i < heavyKeys.length; i += 50) {
        await AsyncStorage.multiRemove(heavyKeys.slice(i, i + 50));
      }
      return heavyKeys.length;
    } catch (_) {
      return 0;
    } finally {
      purgeInFlight = null;
    }
  })();
  return purgeInFlight;
}
