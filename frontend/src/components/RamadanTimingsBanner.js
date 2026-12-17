import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { URDU_FONT_FAMILY } from '../constants/fonts';
import { DEFAULT_QIBLA_LOCATION, QIBLA_LOCATION_STORAGE_KEY } from '../utils/qiblaUtils';
import {
  MOON_OFFSET_STORAGE_KEY,
  getHijriDate,
  formatHijriDate,
} from '../utils/islamicCalendar';
import {
  calculateSehriIftarTimes,
  getNextRamadanCountdown,
} from '../utils/prayerTimes';

/**
 * Automatically shows daily Sehri End & Iftar timings on Users, Admin, and Master Admin
 * dashboards as soon as Ramadan begins (Hijri month === 9, respecting local Moon Sighting offset).
 */
export default function RamadanTimingsBanner({ navigation, style }) {
  const [now, setNow] = useState(() => new Date());
  const [location, setLocation] = useState(DEFAULT_QIBLA_LOCATION);
  const [moonOffset, setMoonOffset] = useState(0);

  useEffect(() => {
    let mounted = true;
    const loadPrefs = async () => {
      try {
        const [locRaw, offsetRaw] = await Promise.all([
          AsyncStorage.getItem(QIBLA_LOCATION_STORAGE_KEY),
          AsyncStorage.getItem(MOON_OFFSET_STORAGE_KEY),
        ]);
        if (!mounted) return;
        if (locRaw) {
          const parsed = JSON.parse(locRaw);
          if (
            parsed &&
            Number.isFinite(Number(parsed.latitude)) &&
            Number.isFinite(Number(parsed.longitude))
          ) {
            setLocation({
              name: parsed.name || DEFAULT_QIBLA_LOCATION.name,
              latitude: Number(parsed.latitude),
              longitude: Number(parsed.longitude),
            });
          }
        }
        if (offsetRaw !== null) {
          const parsedOffset = parseInt(offsetRaw, 10);
          if (Number.isFinite(parsedOffset)) {
            setMoonOffset(Math.max(-2, Math.min(2, parsedOffset)));
          }
        }
      } catch (_) {}
    };

    loadPrefs();
    const focusUnsub = navigation?.addListener?.('focus', loadPrefs);
    const ticker = setInterval(() => setNow(new Date()), 30000);

    return () => {
      mounted = false;
      if (typeof focusUnsub === 'function') focusUnsub();
      clearInterval(ticker);
    };
  }, [navigation]);

  const hijri = useMemo(() => getHijriDate(now, moonOffset), [now, moonOffset]);

  const times = useMemo(
    () =>
      calculateSehriIftarTimes({
        date: now,
        latitude: location.latitude,
        longitude: location.longitude,
      }),
    [now.getFullYear(), now.getMonth(), now.getDate(), location.latitude, location.longitude]
  );

  const countdown = useMemo(() => getNextRamadanCountdown(now, times), [now, times]);

  // Only auto-appear on dashboards during Ramadan (Hijri month 9)
  if (!hijri.isRamadan) return null;

  return (
    <TouchableOpacity
      style={[styles.card, style]}
      activeOpacity={0.9}
      onPress={() => navigation?.navigate?.('IslamicCalendar')}
    >
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <Ionicons name="moon" size={14} color="#0a3d1f" />
          <Text style={styles.badgeText}>RAMADAN • ROZA {hijri.day}</Text>
        </View>
        <Text style={styles.urduTitle} allowFontScaling={false}>
          رمضان مبارک
        </Text>
      </View>

      <Text style={styles.hijriSub}>
        {formatHijriDate(hijri)} • {location.name}
      </Text>

      <View style={styles.timesRow}>
        <View style={styles.timeBox}>
          <View style={styles.timeHeader}>
            <Ionicons name="sunny-outline" size={15} color="#ffd76a" />
            <Text style={styles.timeLabel}>SEHRI END</Text>
          </View>
          <Text style={styles.timeValue}>{times.sehri}</Text>
          <Text style={styles.timeUrdu} allowFontScaling={false}>
            ختمِ سحر (فجر)
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.timeBox}>
          <View style={styles.timeHeader}>
            <Ionicons name="moon-outline" size={15} color="#ffd76a" />
            <Text style={styles.timeLabel}>IFTAR TIME</Text>
          </View>
          <Text style={styles.timeValue}>{times.iftar}</Text>
          <Text style={styles.timeUrdu} allowFontScaling={false}>
            افطار (مغرب)
          </Text>
        </View>
      </View>

      {countdown ? (
        <View style={styles.countdownPill}>
          <Ionicons name="time-outline" size={14} color="#0a3d1f" />
          <Text style={styles.countdownText}>
            {countdown.targetLabel}: {countdown.formatted}
          </Text>
          <Text style={styles.timetableLink}>Full Timetable →</Text>
        </View>
      ) : null}

      <Text style={styles.sunnahNote}>
        Ahle Hadees • Take Sehri & hasten Iftar at sunset (Bukhari 1923, 1957)
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#0e4d29',
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 14,
    marginTop: 12,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    shadowColor: '#0a3d1f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffd76a',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0a3d1f',
    letterSpacing: 0.4,
  },
  urduTitle: {
    fontFamily: URDU_FONT_FAMILY,
    fontSize: 18,
    color: '#ffd76a',
    fontWeight: 'normal',
    writingDirection: 'rtl',
    includeFontPadding: true,
  },
  hijriSub: {
    fontSize: 12,
    color: '#d9f2e1',
    marginTop: 5,
    fontWeight: '600',
  },
  timesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 13,
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  timeBox: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 46,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  timeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#d9f2e1',
    letterSpacing: 0.5,
  },
  timeValue: {
    fontSize: 21,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 2,
  },
  timeUrdu: {
    fontFamily: URDU_FONT_FAMILY,
    fontSize: 12.5,
    color: '#ffe8a3',
    fontWeight: 'normal',
    writingDirection: 'rtl',
    includeFontPadding: true,
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    backgroundColor: '#e8f5ee',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  countdownText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  timetableLink: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1b6b3c',
  },
  sunnahNote: {
    fontSize: 10.5,
    color: '#cbe8d5',
    marginTop: 7,
    textAlign: 'center',
  },
});
