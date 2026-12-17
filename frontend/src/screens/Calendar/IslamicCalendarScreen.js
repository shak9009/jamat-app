import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { URDU_FONT_FAMILY } from '../../constants/fonts';
import { DEFAULT_QIBLA_LOCATION, QIBLA_LOCATION_STORAGE_KEY } from '../../utils/qiblaUtils';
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
import { calculateSehriIftarTimes } from '../../utils/prayerTimes';

export default function IslamicCalendarScreen() {
  const [today] = useState(() => new Date());
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [moonOffset, setMoonOffset] = useState(0);
  const [location, setLocation] = useState(DEFAULT_QIBLA_LOCATION);
  const [showTimetable, setShowTimetable] = useState(false);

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
    return () => {
      mounted = false;
    };
  }, []);

  const updateMoonOffset = useCallback((delta) => {
    setMoonOffset((prev) => {
      const next = Math.max(-2, Math.min(2, prev + delta));
      AsyncStorage.setItem(MOON_OFFSET_STORAGE_KEY, String(next)).catch(() => {});
      return next;
    });
  }, []);

  const todayHijri = useMemo(() => getHijriDate(today, moonOffset), [today, moonOffset]);
  const upcomingEvents = useMemo(
    () => getUpcomingAhleHadeesEvents(today, moonOffset),
    [today, moonOffset]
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
        date: today,
        latitude: location.latitude,
        longitude: location.longitude,
      }),
    [today, location.latitude, location.longitude]
  );

  const ramadanSchedule = useMemo(() => {
    if (!showTimetable) return [];
    const dates = getRamadanDatesList(today, moonOffset);
    return dates.map((entry) => {
      const t = calculateSehriIftarTimes({
        date: entry.date,
        latitude: location.latitude,
        longitude: location.longitude,
      });
      const isToday =
        entry.date.getFullYear() === today.getFullYear() &&
        entry.date.getMonth() === today.getMonth() &&
        entry.date.getDate() === today.getDate();
      return { ...entry, ...t, isToday };
    });
  }, [showTimetable, today, moonOffset, location.latitude, location.longitude]);

  const ramadanEvent = upcomingEvents.find((e) => e.id === 'ramadan-start');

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
              {today.toLocaleDateString('en-IN', {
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
            Ahle Hadees • Strictly Qur’an & Sahih Sunnah dates only (Ru’yat-e-Hilal / Moon Sighting based).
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

      {/* Daily Sehri / Iftar Card (and Ramadan Timetable) */}
      <View style={styles.ramadanCard}>
        <View style={styles.ramadanHeader}>
          <Text style={styles.ramadanTitle}>
            {todayHijri.isRamadan
              ? `Today • Roza ${todayHijri.day} of Ramadan`
              : ramadanEvent
                ? `Ramadan in ${ramadanEvent.daysUntil} day${ramadanEvent.daysUntil === 1 ? '' : 's'}`
                : 'Sehri & Iftar Timings'}
          </Text>
          <Text style={[styles.ramadanUrdu, urduStyle]} allowFontScaling={false}>
            سحر و افطار
          </Text>
        </View>

        <View style={styles.ramadanTimesRow}>
          <View style={styles.ramadanTimeBox}>
            <Text style={styles.ramadanTimeLabel}>SEHRI END (FAJR 18°)</Text>
            <Text style={styles.ramadanTimeVal}>{todayTimes.sehri}</Text>
          </View>
          <View style={styles.ramadanTimeBox}>
            <Text style={styles.ramadanTimeLabel}>IFTAR (SUNSET)</Text>
            <Text style={styles.ramadanTimeVal}>{todayTimes.iftar}</Text>
          </View>
        </View>

        <Text style={styles.ramadanCityNote}>
          {location.name} • Banner auto-appears daily on all dashboards as soon as Ramadan begins.
        </Text>

        <TouchableOpacity
          style={styles.toggleTimetableBtn}
          onPress={() => setShowTimetable((prev) => !prev)}
          activeOpacity={0.85}
        >
          <Ionicons name={showTimetable ? 'chevron-up' : 'list'} size={16} color="#ffffff" />
          <Text style={styles.toggleTimetableText}>
            {showTimetable
              ? 'Hide Ramadan Sehri/Iftar Timetable'
              : `View ${todayHijri.isRamadan ? 'Current' : 'Upcoming'} Ramadan Timetable`}
          </Text>
        </TouchableOpacity>

        {showTimetable && ramadanSchedule.length > 0 ? (
          <View>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableHeaderCell, { width: 42 }]}>Roza</Text>
              <Text style={[styles.tableHeaderCell, { flex: 1 }]}>Date</Text>
              <Text style={[styles.tableHeaderCell, { width: 72, textAlign: 'center' }]}>
                Sehri
              </Text>
              <Text style={[styles.tableHeaderCell, { width: 72, textAlign: 'center' }]}>
                Iftar
              </Text>
            </View>
            {ramadanSchedule.map((row) => (
              <View
                key={`rz-${row.rozaNumber}`}
                style={[styles.tableRow, row.isToday && styles.tableRowToday]}
              >
                <Text style={[styles.tableCell, { width: 42, fontWeight: '800' }]}>
                  {row.rozaNumber}
                </Text>
                <Text style={[styles.tableCell, { flex: 1 }]}>
                  {formatGregorianShort(row.date)}
                </Text>
                <Text style={[styles.tableCell, { width: 72, textAlign: 'center' }]}>
                  {row.sehri}
                </Text>
                <Text
                  style={[
                    styles.tableCell,
                    { width: 72, textAlign: 'center', color: '#0e4d29', fontWeight: '800' },
                  ]}
                >
                  {row.iftar}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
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
                  {ev.nextHijri ? `${ev.nextHijri.day} ${ev.nextHijri.monthName} ${ev.nextHijri.year} AH` : ''}{' '}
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
          Sighting Adjust control at the top to match your Masjid announcement. This calendar
          strictly excludes non-authentic or sectarian observances not established in the Qur’an
          or Sahih Sunnah.
        </Text>
        <Text style={[styles.disclaimerUrdu, urduStyle]} allowFontScaling={false}>
          نوٹ: تمام اسلامی مہینوں کا آغاز شرعی رویتِ ہلال سے ہوتا ہے، اس لیے تواریخ میں ±۱ دن کا فرق ہو
          سکتا ہے۔ اس تقویم میں صرف قرآن و صحیح احادیث سے ثابت شدہ ایام شامل کیے گئے ہیں۔
        </Text>
      </View>
    </ScrollView>
  );
}
