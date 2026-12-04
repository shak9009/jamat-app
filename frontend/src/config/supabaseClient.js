import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { purgeHeavyAsyncStorageCaches } from '../services/fileCacheService';

const rawUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_URL = (rawUrl && !rawUrl.includes('YOUR_') && rawUrl.startsWith('http'))
  ? rawUrl
  : '';

const rawKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_ANON_KEY = (rawKey && !rawKey.includes('YOUR_') && rawKey.startsWith('eyJ'))
  ? rawKey
  : '';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn('[Supabase] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY environment variable.');
}

const memoryAuthFallback = new Map();

const safeAuthStorage = {
  getItem: async (key) => {
    try {
      const val = await AsyncStorage.getItem(key);
      if (val !== null) return val;
    } catch (_) {}
    return memoryAuthFallback.has(key) ? memoryAuthFallback.get(key) : null;
  },
  setItem: async (key, value) => {
    memoryAuthFallback.set(key, value);
    try {
      await AsyncStorage.setItem(key, value);
    } catch (err) {
      // Automatically reclaim space from legacy Quran/Mushaf caches if Android RKStorage 6MB DB is full
      await purgeHeavyAsyncStorageCaches().catch(() => {});
      try {
        await AsyncStorage.setItem(key, value);
      } catch (_) {}
    }
  },
  removeItem: async (key) => {
    memoryAuthFallback.delete(key);
    try {
      await AsyncStorage.removeItem(key);
    } catch (_) {}
  },
};

export const supabase = (SUPABASE_URL && SUPABASE_ANON_KEY)
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: safeAuthStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

/**
 * Upserts a row into public.users and retries without `occupation`
 * when an older database schema has not migrated that column yet.
 */
export async function upsertUserProfileRow(row) {
  if (!supabase) {
    return new Error('Supabase client is not configured');
  }

  const { error } = await supabase.from('users').upsert(row);
  if (!error) return null;

  const isMissingOccupationCol =
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /occupation/i.test(error.message || '');

  if (isMissingOccupationCol && Object.prototype.hasOwnProperty.call(row, 'occupation')) {
    const { occupation: _omitted, ...fallbackRow } = row;
    const { error: retryErr } = await supabase.from('users').upsert(fallbackRow);
    return retryErr || null;
  }

  return error;
}
