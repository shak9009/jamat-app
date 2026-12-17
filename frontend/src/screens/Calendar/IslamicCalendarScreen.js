import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { URDU_FONT_FAMILY } from '../../constants/fonts';
import {
  DEFAULT_QIBLA_LOCATION,
  QIBLA_LOCATION_STORAGE_KEY,
  PRESET_CITIES,
} from '../../utils/qiblaUtils';
import styles from '../../styles/IslamicCalendarScreen.styles';
import {
  MOON_OFFSET_STORAGE_KEY,
  GREGORIAN_MONTHS,
  WEEKDAYS_SHORT,
  RECURRING_SUNNAH_OBSERVANCES,
  getHijriDate,
  formatHijriDate,
  formatHijriDateUrdu,
  formatGregorianShort,
  getUpcomingAhleHadeesEvents,
  buildMonthCalendarGrid,
  getRamadanDatesList,
} from '../../utils/islamicCalendar';
import {
  calculateSehriIftarTimes,
  getNextRamadanCountdown,
} from '../../utils/prayerTimes';

const QUICK_CITIES = PRESET_CITIES.filter((c) =>
  [
    'Kurnool, Andhra Pradesh',
    'Hyderabad, Telangana',
    'Nandyal, Andhra Pradesh',
    'Adoni, Andhra Pradesh',
    'Bengaluru, Karnataka',
    'Chennai, Tamil Nadu',
    'Mumbai, Maharashtra',
    'Delhi, India',
  ].includes(c.name)
);

const ODD_RAMADAN_NIGHTS = new Set([21, 23, 25, 27, 29]);

const ASHRA_TABS = [
  { key: 'all', label: 'All Days' },
  { key: '1', label: 'Days 1–10' },
  { key: '2', label: 'Days 11–20' },
  { key: '3', label: 'Last 10' },
];

export default function IslamicCalendarScreen() {
  const [now, setNow] = useState(() => new Date());
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [moonOffset, setMoonOffset] = useState(0);
  const [location, setLocation] = useState(DEFAULT_QIBLA_LOCATION);
  const [detectingGps, setDetectingGps] = useState(false);
  const [showTimetable, setShowTimetable] = useState(true);
  const [ashraFilter, setAshraFilter] = useState('all');

  const urduStyle = useMemo(
    () => ({
      fontFamily: URDU_FONT_FAMILY,
      fontWeight: 'normal',
      writingDirection: 'rtl',
      includeFontPadding: true,
    }),
    []
  );

  useEffect(() => {
    let mounted = true;
    const loadPrefs = async () => {
      try {
        const [savedOffset, savedLoc] = await Promise.all([
          AsyncStorage.getItem(MOON_OFFSET_STORAGE_KEY),
          AsyncStorage.getItem(QIBLA_LOCATION_STORAGE_KEY),
        ]);
        if (!mounted) return;
        if (savedOffset !== null) {
          const parsed = parseInt(savedOffset, 10);
          if (Number.isFinite(parsed)) {
            setMoonOffset(Math.max(-2, Math.min(2, parsed)));
          }
        }
        if (savedLoc) {
          const parsedLoc = JSON.parse(savedLoc);
          if (
            parsedLoc &&
            Number.isFinite(Number(parsedLoc.latitude)) &&
            Number.isFinite(Number(parsedLoc.longitude))
          ) {
            setLocation({
              name: parsedLoc.name || DEFAULT_QIBLA_LOCATION.name,
              latitude: Number(parsedLoc.latitude),
              longitude: Number(parsedLoc.longitude),
            });
          }
        }
      } catch (_) {}
    };
    loadPrefs();
    const ticker = setInterval(() => setNow(new Date()), 30000);
    return () => {
      mounted = false;
      clearInterval(ticker);
    };
  }, []);

  const saveLocation = useCallback((nextLoc) => {
    setLocation(nextLoc);
    AsyncStorage.setItem(QIBLA_LOCATION_STORAGE_KEY, JSON.stringify(nextLoc)).catch(() => {});
  }, []);

  const handleDetectGps = useCallback(async () => {
    setDetectingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Toast.show({
          type: 'info',
          text1: 'Location Permission Denied',
          text2: 'Pick a city chip below for accurate Sehri & Iftar times.',
          position: 'top',
        });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = pos.coords;
      let label = `GPS (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°)`;
      try {
        const geo = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (geo && geo[0]) {
          const g = geo[0];
          const parts = [g.city || g.subregion, g.region].filter(Boolean);
          if (parts.length > 0) label = parts.join(', ');
        }
      } catch (_) {}
      saveLocation({ name: label, latitude, longitude, source: 'gps' });
      Toast.show({
        type: 'success',
        text1: 'Timings Updated',
        text2: `Showing accurate times for ${label}.`,
        position: 'top',
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'GPS Unavailable',
        text2: 'Please choose your city manually below.',
        position: 'top',
      });
    } finally {
      setDetectingGps(false);
    }
  }, [saveLocation]);

  const updateMoonOffset = useCallback((delta) => {
    setMoonOffset((prev) => {
      const next = Math.max(-2, Math.min(2, prev + delta));
      AsyncStorage.setItem(MOON_OFFSET_STORAGE_KEY, String(next)).catch(() => {});
      return next;
    });
  }, []);

  const todayHijri = useMemo(() => getHijriDate(now, moonOffset), [now, moonOffset]);
  const upcomingEvents = useMemo(
    () => getUpcomingAhleHadeesEvents(now, moonOffset),
    [now, moonOffset]
  );

  const monthCells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth, moonOffset),
    [viewYear, viewMonth, moonOffset]
  );

  const monthWeeks = useMemo(() => {
    const weeks = [];
    for (let i = 0; i < monthCells.length; i += 7) {
      const row = monthCells.slice(i, i + 7);
      while (row.length < 7) {
        row.push({ empty: true, key: `pad-${i}-${row.length}` });
      }
      weeks.push(row);
    }
    return weeks;
  }, [monthCells]);

  const monthHijriSpan = useMemo(() => {
    const valid = monthCells.filter((c) => !c.empty);
    if (!valid.length) return '';
    const first = valid[0].hijri;
    const last = valid[valid.length - 1].hijri;
    if (first.month === last.month) {
      return `${first.monthName} ${first.year} AH`;
    }
    if (first.year === last.year) {
      return `${first.monthName} – ${last.monthName} ${first.year} AH`;
    }
    return `${first.monthName} ${first.year} – ${last.monthName} ${last.year} AH`;
  }, [monthCells]);

  const todayTimes = useMemo(
    () =>
      calculateSehriIftarTimes({
        date: now,
        latitude: location.latitude,
        longitude: location.longitude,
      }),
    [now.getFullYear(), now.getMonth(), now.getDate(), location.latitude, location.longitude]
  );

  const countdown = useMemo(() => getNextRamadanCountdown(now, todayTimes), [now, todayTimes]);

  const ramadanSchedule = useMemo(() => {
    const dates = getRamadanDatesList(now, moonOffset);
    return dates.map((entry) => {
      const t = calculateSehriIftarTimes({
        date: entry.date,
        latitude: location.latitude,
        longitude: location.longitude,
      });
      const isToday =
        entry.date.getFullYear() === now.getFullYear() &&
        entry.date.getMonth() === now.getMonth() &&
        entry.date.getDate() === now.getDate();
      const weekdayShort = WEEKDAYS_SHORT[entry.date.getDay()];
      return {
        ...entry,
        ...t,
        isToday,
        weekdayShort,
        isOddNight: ODD_RAMADAN_NIGHTS.has(entry.rozaNumber),
      };
    });
  }, [now.getFullYear(), now.getMonth(), now.getDate(), moonOffset, location.latitude, location.longitude]);

  const filteredRamadanRows = useMemo(() => {
    if (ashraFilter === '1') return ramadanSchedule.filter((r) => r.rozaNumber <= 10);
    if (ashraFilter === '2')
      return ramadanSchedule.filter((r) => r.rozaNumber >= 11 && r.rozaNumber <= 20);
    if (ashraFilter === '3') return ramadanSchedule.filter((r) => r.rozaNumber >= 21);
    return ramadanSchedule;
  }, [ramadanSchedule, ashraFilter]);

  const ramadanEvent = upcomingEvents.find((e) => e.id === 'ramadan-start');
  const ramadanHijriYear = ramadanSchedule[0]?.hijri?.year || todayHijri.year;

  const changeMonth = (delta) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setViewMonth(nextMonth);
    setViewYear(nextYear);
  };

  const ashraNote =
    ashraFilter === '3'
      ? 'Last 10 Nights: Seek Laylat-ul-Qadr in the odd nights (21, 23, 25, 27, 29 — ★). Sahih al-Bukhari 2017.'
      : ashraFilter === '1'
        ? 'First 10 days of Ramadan. Begin every fast with Suhoor (Bukhari 1923) and hasten Iftar at sunset (Bukhari 1957).'
        : ashraFilter === '2'
          ? 'Middle days of Ramadan. Maintain prayers, Qur’an recitation, charity, and guarding the tongue.'
          : `Ramadan ${ramadanHijriYear} AH • ${ramadanSchedule.length} days (subject to local Ru’yat-e-Hilal).`;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Hijri Date Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTextCol}>
            <Text style={styles.heroTitle}>{formatHijriDate(todayHijri)}</Text>
            <Text style={styles.heroGregorian}>
              {now.toLocaleDateString('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </Text>
            <Text style={[styles.heroUrdu, urduStyle]} allowFontScaling={false}>
              {formatHijriDateUrdu(todayHijri)}
            </Text>
          </View>
          <Ionicons name="calendar" size={32} color="#ffd76a" />
        </View>

        <View style={styles.manhajBadge}>
          <Ionicons name="shield-checkmark" size={16} color="#ffd76a" />
          <Text style={styles.manhajBadgeText}>
            Ahle Hadees • Strictly Qur’an & Sahih Sunnah dates only (Ru’yat-e-Hilal based).
          </Text>
        </View>

        <View style={styles.moonRow}>
          <Text style={styles.moonLabel}>Moon Sighting Adjust</Text>
          <View style={styles.moonBtnRow}>
            <TouchableOpacity style={styles.moonBtn} onPress={() => updateMoonOffset(-1)}>
              <Text style={styles.moonBtnText}>−1</Text>
            </TouchableOpacity>
            <Text style={styles.moonOffsetValue}>
              {moonOffset > 0 ? `+${moonOffset}d` : `${moonOffset}d`}
            </Text>
            <TouchableOpacity style={styles.moonBtn} onPress={() => updateMoonOffset(1)}>
              <Text style={styles.moonBtnText}>+1</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Advanced Ramadan & Daily Fasting Timetable Showcase */}
      <View style={styles.ramadanCard}>
        <View style={styles.ramadanTopBanner}>
          <View style={styles.ramadanHeader}>
            <View style={styles.ramadanPill}>
              <Ionicons name="moon" size={13} color="#0c4324" />
              <Text style={styles.ramadanPillText}>
                {todayHijri.isRamadan
                  ? `RAMADAN • ROZA ${todayHijri.day}`
                  : ramadanEvent
                    ? `RAMADAN IN ${ramadanEvent.daysUntil} DAY${ramadanEvent.daysUntil === 1 ? '' : 'S'}`
                    : `RAMADAN ${ramadanHijriYear} AH`}
              </Text>
            </View>
            <Text style={[styles.ramadanUrdu, urduStyle]} allowFontScaling={false}>
              رمضان ٹائم ٹیبل
            </Text>
          </View>

          <Text style={styles.ramadanHeadline}>
            Sehri, Prayer & Iftar Timings
          </Text>
          <Text style={styles.ramadanSubMeta}>
            {location.name} • Fast Duration: {todayTimes.fastDuration} • Fajr 18°
          </Text>

          {countdown ? (
            <View style={styles.countdownStrip}>
              <View style={styles.countdownStripTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="time-outline" size={15} color="#ffd76a" />
                  <Text style={styles.countdownStripLabel}>{countdown.targetLabel}</Text>
                </View>
                <Text style={styles.countdownStripValue}>{countdown.formatted}</Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.max(4, Math.round(countdown.progressRatio * 100))}%` },
                  ]}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.heroSplitRow}>
            <View style={styles.heroSplitBox}>
              <View style={styles.heroSplitIconRow}>
                <Ionicons name="sunny-outline" size={14} color="#0c4324" />
                <Text style={styles.heroSplitLabel}>SEHRI END (FAJR)</Text>
              </View>
              <Text style={styles.heroSplitTime}>{todayTimes.sehri}</Text>
              <Text style={[styles.heroSplitUrdu, urduStyle]} allowFontScaling={false}>
                ختمِ سحر
              </Text>
            </View>

            <View style={[styles.heroSplitBox, styles.heroSplitBoxIftar]}>
              <View style={styles.heroSplitIconRow}>
                <Ionicons name="moon-outline" size={14} color="#8f680d" />
                <Text style={[styles.heroSplitLabel, { color: '#8f680d' }]}>
                  IFTAR (MAGHRIB)
                </Text>
              </View>
              <Text style={[styles.heroSplitTime, { color: '#0c4324' }]}>{todayTimes.iftar}</Text>
              <Text style={[styles.heroSplitUrdu, urduStyle]} allowFontScaling={false}>
                افطار کا وقت
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.ramadanBody}>
          {/* City Picker + GPS */}
          <View style={styles.cityBar}>
            <View style={styles.cityLabelWrap}>
              <Ionicons name="location" size={15} color="#0e4d29" />
              <Text style={styles.cityLabelText} numberOfLines={1}>
                {location.name}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.gpsBtn}
              onPress={handleDetectGps}
              disabled={detectingGps}
              activeOpacity={0.8}
            >
              {detectingGps ? (
                <ActivityIndicator size="small" color="#0e4d29" />
              ) : (
                <Ionicons name="navigate" size={13} color="#0e4d29" />
              )}
              <Text style={styles.gpsBtnText}>{detectingGps ? 'Locating...' : 'Use GPS'}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cityChipsScroll}
          >
            {QUICK_CITIES.map((city) => {
              const short = city.name.split(',')[0];
              const isSelected =
                Math.abs(location.latitude - city.latitude) < 0.05 &&
                Math.abs(location.longitude - city.longitude) < 0.05;
              return (
                <TouchableOpacity
                  key={city.name}
                  style={[styles.cityChip, isSelected && styles.cityChipActive]}
                  onPress={() => saveLocation({ ...city, source: 'preset' })}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.cityChipText, isSelected && styles.cityChipTextActive]}>
                    {short}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 6 Daily Prayer Times Grid */}
          <View style={styles.prayerGrid}>
            <View style={[styles.prayerTile, styles.prayerTileHighlight]}>
              <Text style={styles.prayerTileLabel}>Fajr / Sehri</Text>
              <Text style={styles.prayerTileVal}>{todayTimes.sehri}</Text>
            </View>
            <View style={styles.prayerTile}>
              <Text style={styles.prayerTileLabel}>Sunrise</Text>
              <Text style={styles.prayerTileVal}>{todayTimes.sunrise}</Text>
            </View>
            <View style={styles.prayerTile}>
              <Text style={styles.prayerTileLabel}>Dhuhr</Text>
              <Text style={styles.prayerTileVal}>{todayTimes.dhuhr}</Text>
            </View>
            <View style={styles.prayerTile}>
              <Text style={styles.prayerTileLabel}>Asr (1x)</Text>
              <Text style={styles.prayerTileVal}>{todayTimes.asr}</Text>
            </View>
            <View style={[styles.prayerTile, styles.prayerTileHighlight]}>
              <Text style={styles.prayerTileLabel}>Maghrib / Iftar</Text>
              <Text style={styles.prayerTileVal}>{todayTimes.iftar}</Text>
            </View>
            <View style={styles.prayerTile}>
              <Text style={styles.prayerTileLabel}>Isha</Text>
              <Text style={styles.prayerTileVal}>{todayTimes.isha}</Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaPillText}>Ishraq: {todayTimes.ishraq}</Text>
            <Text style={styles.metaPillText}>Roza: {todayTimes.fastDuration}</Text>
            <Text style={styles.metaPillText}>Auto Banner: Active</Text>
          </View>

          {/* Toggle Full Timetable */}
          <TouchableOpacity
            style={styles.timetableToggleBtn}
            onPress={() => setShowTimetable((prev) => !prev)}
            activeOpacity={0.85}
          >
            <Ionicons name={showTimetable ? 'chevron-up' : 'list'} size={16} color="#ffffff" />
            <Text style={styles.timetableToggleText}>
              {showTimetable
                ? `Hide Ramadan ${ramadanHijriYear} Timetable`
                : `Show Full Ramadan ${ramadanHijriYear} Timetable`}
            </Text>
          </TouchableOpacity>

          {showTimetable && ramadanSchedule.length > 0 ? (
            <View style={{ gap: 8 }}>
              {/* Ashra Filter Tabs */}
              <View style={styles.ashraTabRow}>
                {ASHRA_TABS.map((tab) => {
                  const active = ashraFilter === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      style={[styles.ashraTab, active && styles.ashraTabActive]}
                      onPress={() => setAshraFilter(tab.key)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.ashraTabText, active && styles.ashraTabTextActive]}>
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.ashraBannerNote}>
                <Text style={styles.ashraBannerText}>{ashraNote}</Text>
              </View>

              {/* Table Header */}
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderCell, { width: 34, textAlign: 'center' }]}>#</Text>
                <Text style={[styles.tableHeaderCell, { flex: 1.2 }]}>Date</Text>
                <Text style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}>
                  Sehri
                </Text>
                <Text style={[styles.tableHeaderCell, { flex: 0.9, textAlign: 'center' }]}>
                  Sunrise
                </Text>
                <Text style={[styles.tableHeaderCell, { flex: 1.15, textAlign: 'center' }]}>
                  Iftar
                </Text>
              </View>

              {/* Table Rows */}
              {filteredRamadanRows.map((row, idx) => (
                <View
                  key={`rz-${row.rozaNumber}`}
                  style={[
                    styles.tableRow,
                    idx % 2 === 1 && styles.tableRowAlt,
                    row.isOddNight && styles.tableRowOddNight,
                    row.isToday && styles.tableRowToday,
                  ]}
                >
                  <View style={{ width: 34, alignItems: 'center' }}>
                    <View
                      style={[
                        styles.rozaBadge,
                        row.isOddNight && styles.rozaBadgeOdd,
                        row.isToday && styles.rozaBadgeToday,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rozaBadgeText,
                          row.isToday && { color: '#ffd76a' },
                          row.isOddNight && !row.isToday && { color: '#92400e' },
                        ]}
                      >
                        {row.rozaNumber}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flex: 1.2, paddingLeft: 4 }}>
                    <Text style={styles.tableDateMain}>
                      {formatGregorianShort(row.date)}
                      {row.isOddNight ? ' ★' : ''}
                    </Text>
                    <Text style={styles.tableDateSub}>
                      {row.weekdayShort}
                      {row.isToday ? ' • Today' : ''}
                    </Text>
                  </View>

                  <Text style={[styles.tableTimeText, { flex: 1 }]}>{row.sehri}</Text>

                  <Text style={[styles.tableTimeMuted, { flex: 0.9 }]}>
                    {row.sunrise.replace(' AM', '')}
                  </Text>

                  <View style={{ flex: 1.15, paddingLeft: 3 }}>
                    <View
                      style={[
                        styles.tableIftarPill,
                        row.isToday && { backgroundColor: '#0c4324' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tableIftarText,
                          row.isToday && { color: '#ffd76a' },
                        ]}
                      >
                        {row.iftar}
                      </Text>
                    </View>
                    <Text style={styles.tableDurText}>{row.fastDuration}</Text>
                  </View>
                </View>
              ))}

              <View style={styles.oddLegendRow}>
                <Text style={styles.oddLegendText}>★ Odd Night (Laylat-ul-Qadr)</Text>
                <Text style={styles.oddLegendText}>• Sunrise in AM</Text>
                <Text style={styles.oddLegendText}>• Verify with Masjid</Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>

      {/* Interactive Month Grid */}
      <View style={styles.calendarCard}>
        <View style={styles.monthNavRow}>
          <TouchableOpacity style={styles.monthNavBtn} onPress={() => changeMonth(-1)}>
            <Ionicons name="chevron-back" size={20} color="#0e4d29" />
          </TouchableOpacity>
          <View style={styles.monthTitleWrap}>
            <Text style={styles.monthTitle}>
              {GREGORIAN_MONTHS[viewMonth]} {viewYear}
            </Text>
            <Text style={styles.monthSubHijri}>{monthHijriSpan}</Text>
          </View>
          <TouchableOpacity style={styles.monthNavBtn} onPress={() => changeMonth(1)}>
            <Ionicons name="chevron-forward" size={20} color="#0e4d29" />
          </TouchableOpacity>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAYS_SHORT.map((w) => (
            <Text
              key={w}
              style={[styles.weekdayCell, w === 'Fri' && { color: '#0e4d29' }]}
            >
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {monthWeeks.map((week, wIdx) => (
            <View key={`wk-${wIdx}`} style={styles.calendarWeekRow}>
              {week.map((cell) => {
                if (cell.empty) {
                  return <View key={cell.key} style={styles.dayCellEmpty} />;
                }
                const isSpecial = cell.isEid || cell.isAshura || cell.isArafah;
                return (
                  <View
                    key={cell.key}
                    style={[
                      styles.dayCell,
                      cell.isRamadan && styles.dayCellRamadan,
                      isSpecial && styles.dayCellSpecial,
                      cell.isToday && styles.dayCellToday,
                    ]}
                  >
                    <Text
                      style={[styles.dayGregText, cell.isToday && styles.dayGregToday]}
                    >
                      {cell.gregDay}
                    </Text>
                    <Text
                      style={[styles.dayHijriText, cell.isToday && styles.dayHijriToday]}
                    >
                      {cell.hijri.day}
                      {cell.isAyyamBeed && !cell.isRamadan ? '•' : ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#0e4d29' }]} />
            <Text style={styles.legendText}>Today</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#86c99d' }]} />
            <Text style={styles.legendText}>Ramadan</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#d4af37' }]} />
            <Text style={styles.legendText}>Eid / Arafah / Ashura</Text>
          </View>
          <View style={styles.legendItem}>
            <Text style={[styles.legendText, { fontWeight: '800' }]}>•</Text>
            <Text style={styles.legendText}>Ayyam-ul-Beed (13-15)</Text>
          </View>
        </View>
      </View>

      {/* Upcoming Ahle Hadees Major Dates */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Upcoming Major Islamic Dates</Text>
        <Text style={[styles.sectionUrdu, urduStyle]} allowFontScaling={false}>
          قرآن و صحیح سنت سے ثابت شدہ اہم اسلامی ایام
        </Text>

        {upcomingEvents.map((ev) => (
          <View key={ev.id} style={styles.eventCard}>
            <View style={styles.eventTopRow}>
              <View style={[styles.eventIconWrap, { backgroundColor: `${ev.color}18` }]}>
                <Ionicons name={ev.icon} size={18} color={ev.color} />
              </View>
              <View style={styles.eventTextCol}>
                <Text style={styles.eventTitle}>{ev.title}</Text>
                <Text style={styles.eventMeta}>
                  {ev.nextHijri
                    ? `${ev.nextHijri.day} ${ev.nextHijri.monthName} ${ev.nextHijri.year} AH`
                    : ''}{' '}
                  • {ev.nextDate ? formatGregorianShort(ev.nextDate) : ''}
                </Text>
              </View>
              <View style={styles.daysBadge}>
                <Text style={styles.daysBadgeText}>
                  {ev.daysUntil === 0 ? 'Today' : `${ev.daysUntil}d`}
                </Text>
              </View>
            </View>
            <Text style={[styles.eventUrdu, urduStyle]} allowFontScaling={false}>
              {ev.urduTitle}
            </Text>
            <Text style={styles.eventNote}>{ev.note}</Text>
            <Text style={styles.eventRef}>{ev.reference}</Text>
          </View>
        ))}
      </View>

      {/* Regular Sunnah Observances */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Regular Sunnah Days</Text>
        {RECURRING_SUNNAH_OBSERVANCES.map((item) => (
          <View key={item.id} style={styles.eventCard}>
            <Text style={styles.eventTitle}>{item.title}</Text>
            <Text style={[styles.eventUrdu, urduStyle]} allowFontScaling={false}>
              {item.urduTitle}
            </Text>
            <Text style={styles.eventNote}>{item.note}</Text>
            <Text style={styles.eventRef}>{item.reference}</Text>
          </View>
        ))}
      </View>

      {/* Methodology Note */}
      <View style={styles.disclaimerBox}>
        <Text style={styles.disclaimerText}>
          Note: Islamic months start with verified local moon sighting (Ru’yat-e-Hilal). Dates
          above follow the Umm al-Qura calendar and may shift ±1 day locally — use the Moon
          Sighting Adjust control at the top to match your Masjid announcement. Prayer/fasting
          times use Fajr 18° (Subh Sadiq), Asr 1× shadow (Jumhur/Ahle Hadees), and Sunset Iftar
          (Sahih al-Bukhari 1957). This calendar strictly excludes non-authentic or sectarian
          observances.
        </Text>
        <Text style={[styles.disclaimerUrdu, urduStyle]} allowFontScaling={false}>
          نوٹ: تمام اسلامی مہینوں کا آغاز شرعی رویتِ ہلال سے ہوتا ہے، اس لیے تواریخ میں ±۱ دن کا فرق ہو
          سکتا ہے۔ اس تقویم میں صرف قرآن و صحیح احادیث سے ثابت شدہ ایام اور اوقات شامل کیے گئے ہیں۔
        </Text>
      </View>
    </ScrollView>
  );
}
