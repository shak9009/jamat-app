/**
 * Pure-JS solar calculation for daily fasting & prayer timings:
 * - Sehri End / Fajr (18° depression — Ahle Hadees / South Asia standard Subh Sadiq)
 * - Sunrise (0.833° atmospheric refraction) & Ishraq (+15 min)
 * - Dhuhr (solar noon + 1 min)
 * - Asr (Standard / Jumhur / Shafi'i / Ahle Hadees: shadow = 1x object height + noon shadow)
 * - Iftar / Maghrib (0.833° exact sunset — Sahih al-Bukhari 1957: hasten Iftar)
 * - Isha (18° twilight end)
 * Works 100% offline with zero native dependencies.
 */

const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

function normalizeHours(h) {
  return ((h % 24) + 24) % 24;
}

/**
 * Returns timezone offset in hours (e.g. +5.5 for IST).
 */
export function getLocalTimezoneOffsetHours(date = new Date()) {
  const offsetMin = -date.getTimezoneOffset();
  return Number.isFinite(offsetMin) ? offsetMin / 60 : 5.5;
}

/**
 * Computes Julian Day at 0h UTC for given Gregorian date.
 */
function getJulianDay(year, month, day) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

/**
 * Solar declination (deg) and Equation of Time (hours) for Julian Day.
 */
function solarPosition(jd) {
  const d = jd - 2451545.0;
  const g = ((357.529 + 0.98560028 * d) % 360 + 360) % 360;
  const q = ((280.459 + 0.98564736 * d) % 360 + 360) % 360;
  const l = ((q + 1.915 * Math.sin(toRad(g)) + 0.02 * Math.sin(toRad(2 * g))) % 360 + 360) % 360;
  const e = 23.439 - 0.00000036 * d;

  let ra = toDeg(Math.atan2(Math.cos(toRad(e)) * Math.sin(toRad(l)), Math.cos(toRad(l)))) / 15;
  ra = ((ra % 24) + 24) % 24;

  const decl = toDeg(Math.asin(Math.sin(toRad(e)) * Math.sin(toRad(l))));
  let eqT = q / 15 - ra;
  if (eqT > 12) eqT -= 24;
  if (eqT < -12) eqT += 24;

  return { decl, eqT };
}

function sunAngleTime(jd, lat, angleDeg, isMorning) {
  const { decl, eqT } = solarPosition(jd);
  const noon = 12 - eqT;
  const cosH =
    (-Math.sin(toRad(angleDeg)) - Math.sin(toRad(lat)) * Math.sin(toRad(decl))) /
    (Math.cos(toRad(lat)) * Math.cos(toRad(decl)));
  if (cosH < -1 || cosH > 1) return null;
  const h = toDeg(Math.acos(cosH)) / 15;
  return isMorning ? noon - h : noon + h;
}

function asrTime(jd, lat, shadowFactor = 1) {
  const { decl, eqT } = solarPosition(jd);
  const noon = 12 - eqT;
  const altDeg = toDeg(Math.atan(1 / (shadowFactor + Math.tan(toRad(Math.abs(lat - decl))))));
  const cosH =
    (Math.sin(toRad(altDeg)) - Math.sin(toRad(lat)) * Math.sin(toRad(decl))) /
    (Math.cos(toRad(lat)) * Math.cos(toRad(decl)));
  if (cosH < -1 || cosH > 1) return null;
  return noon + toDeg(Math.acos(cosH)) / 15;
}

export function formatHourToTime12(hourFloat) {
  if (!Number.isFinite(hourFloat)) return '--:--';
  const totalMinutes = Math.round(normalizeHours(hourFloat) * 60) % 1440;
  const hours24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  let hours12 = hours24 % 12;
  if (hours12 === 0) hours12 = 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function formatDurationHours(hoursFloat) {
  if (!Number.isFinite(hoursFloat) || hoursFloat <= 0) return '--';
  const totalMin = Math.round(hoursFloat * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Calculates daily Sehri End (Fajr 18°), Sunrise, Ishraq, Dhuhr, Asr (1x), Iftar/Maghrib, Isha,
 * plus total Roza duration.
 */
export function calculateSehriIftarTimes({
  date = new Date(),
  latitude = 15.8281,
  longitude = 78.0373,
  timezoneOffsetHours = null,
  fajrAngle = 18,
  ishaAngle = 18,
} = {}) {
  const tz =
    timezoneOffsetHours !== null && Number.isFinite(Number(timezoneOffsetHours))
      ? Number(timezoneOffsetHours)
      : getLocalTimezoneOffsetHours(date);

  const jd =
    getJulianDay(date.getFullYear(), date.getMonth() + 1, date.getDate()) -
    longitude / (15 * 24);
  const shift = tz - longitude / 15;

  const fajrRaw = sunAngleTime(jd + 0.25, latitude, fajrAngle, true);
  const sunriseRaw = sunAngleTime(jd + 0.25, latitude, 0.833, true);
  const noonPos = solarPosition(jd + 0.5);
  const dhuhrRaw = 12 - noonPos.eqT + 1 / 60; // +1 min past zenith
  const asrRaw = asrTime(jd + 0.625, latitude, 1); // Standard 1x shadow (Ahle Hadees / Jumhur)
  const sunsetRaw = sunAngleTime(jd + 0.75, latitude, 0.833, false);
  const ishaRaw = sunAngleTime(jd + 0.8, latitude, ishaAngle, false);

  const sehriHours = fajrRaw !== null ? normalizeHours(fajrRaw + shift) : null;
  const sunriseHours = sunriseRaw !== null ? normalizeHours(sunriseRaw + shift) : null;
  const ishraqHours = sunriseHours !== null ? normalizeHours(sunriseHours + 15 / 60) : null;
  const dhuhrHours = normalizeHours(dhuhrRaw + shift);
  const asrHours = asrRaw !== null ? normalizeHours(asrRaw + shift) : null;
  const iftarHours = sunsetRaw !== null ? normalizeHours(sunsetRaw + shift) : null;
  const ishaHours = ishaRaw !== null ? normalizeHours(ishaRaw + shift) : null;

  const fastHours =
    sehriHours !== null && iftarHours !== null
      ? iftarHours >= sehriHours
        ? iftarHours - sehriHours
        : 24 - sehriHours + iftarHours
      : null;

  return {
    sehriHours,
    sunriseHours,
    ishraqHours,
    dhuhrHours,
    asrHours,
    iftarHours,
    ishaHours,
    fastHours,
    sehri: formatHourToTime12(sehriHours),
    sunrise: formatHourToTime12(sunriseHours),
    ishraq: formatHourToTime12(ishraqHours),
    dhuhr: formatHourToTime12(dhuhrHours),
    asr: formatHourToTime12(asrHours),
    iftar: formatHourToTime12(iftarHours),
    isha: formatHourToTime12(ishaHours),
    fastDuration: formatDurationHours(fastHours),
    timezoneOffsetHours: tz,
  };
}

/**
 * Returns the next upcoming fasting milestone (Sehri End or Iftar), formatted countdown,
 * and daytime fasting progress ratio (0..1).
 */
export function getNextRamadanCountdown(now = new Date(), times = null) {
  if (!times || !Number.isFinite(times.sehriHours) || !Number.isFinite(times.iftarHours)) {
    return null;
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const sehriMinutes = Math.round(times.sehriHours * 60);
  const iftarMinutes = Math.round(times.iftarHours * 60);

  let targetLabel;
  let targetUrdu;
  let diffMinutes;
  let progressRatio = 0;
  let isFastingWindow = false;

  if (nowMinutes < sehriMinutes) {
    targetLabel = 'Sehri Ends In';
    targetUrdu = 'سحر ختم ہونے میں';
    diffMinutes = sehriMinutes - nowMinutes;
    progressRatio = 0;
  } else if (nowMinutes < iftarMinutes) {
    targetLabel = 'Iftar In';
    targetUrdu = 'افطار میں باقی وقت';
    diffMinutes = iftarMinutes - nowMinutes;
    isFastingWindow = true;
    const totalFastMin = Math.max(1, iftarMinutes - sehriMinutes);
    progressRatio = Math.min(1, Math.max(0, (nowMinutes - sehriMinutes) / totalFastMin));
  } else {
    targetLabel = 'Next Sehri In';
    targetUrdu = 'اگلی سحری ختم ہونے میں';
    diffMinutes = 1440 - nowMinutes + sehriMinutes;
    progressRatio = 1;
  }

  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  const formatted = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  return { targetLabel, targetUrdu, diffMinutes, formatted, progressRatio, isFastingWindow };
}
