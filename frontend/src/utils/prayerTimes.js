/**
 * Pure-JS solar calculation for daily Sehri End (Fajr 18°), Sunrise, and Iftar (Maghrib sunset).
 * Aligns with Ahle Hadees / Karachi-University 18° Fajr and immediate sunset Iftar
 * (Sahih al-Bukhari 1957). Works 100% offline with zero native dependencies.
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

export function formatHourToTime12(hourFloat) {
  if (!Number.isFinite(hourFloat)) return '--:--';
  const totalMinutes = Math.round(normalizeHours(hourFloat) * 60) % 1440;
  let hours24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  let hours12 = hours24 % 12;
  if (hours12 === 0) hours12 = 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Calculates daily Sehri End (Fajr 18°), Sunrise, and Iftar (Sunset 0.833°) in local hours.
 * Defaults to 18° Fajr angle (standard Ahle Hadees / South Asia timetable).
 */
export function calculateSehriIftarTimes({
  date = new Date(),
  latitude = 15.8281,
  longitude = 78.0373,
  timezoneOffsetHours = null,
  fajrAngle = 18,
} = {}) {
  const tz =
    timezoneOffsetHours !== null && Number.isFinite(Number(timezoneOffsetHours))
      ? Number(timezoneOffsetHours)
      : getLocalTimezoneOffsetHours(date);

  const jd = getJulianDay(date.getFullYear(), date.getMonth() + 1, date.getDate()) - longitude / (15 * 24);
  const shift = tz - longitude / 15;

  const fajrRaw = sunAngleTime(jd + 0.25, latitude, fajrAngle, true);
  const sunriseRaw = sunAngleTime(jd + 0.25, latitude, 0.833, true);
  const sunsetRaw = sunAngleTime(jd + 0.75, latitude, 0.833, false);

  const sehriHours = fajrRaw !== null ? normalizeHours(fajrRaw + shift) : null;
  const sunriseHours = sunriseRaw !== null ? normalizeHours(sunriseRaw + shift) : null;
  const iftarHours = sunsetRaw !== null ? normalizeHours(sunsetRaw + shift) : null;

  return {
    sehriHours,
    sunriseHours,
    iftarHours,
    sehri: formatHourToTime12(sehriHours),
    sunrise: formatHourToTime12(sunriseHours),
    iftar: formatHourToTime12(iftarHours),
    timezoneOffsetHours: tz,
  };
}

/**
 * Returns the next upcoming fasting milestone (Sehri End or Iftar) and a formatted countdown.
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

  if (nowMinutes < sehriMinutes) {
    targetLabel = 'Sehri Ends In';
    targetUrdu = 'سحر ختم ہونے میں';
    diffMinutes = sehriMinutes - nowMinutes;
  } else if (nowMinutes < iftarMinutes) {
    targetLabel = 'Iftar In';
    targetUrdu = 'افطار میں باقی وقت';
    diffMinutes = iftarMinutes - nowMinutes;
  } else {
    targetLabel = 'Next Sehri In';
    targetUrdu = 'اگلی سحری ختم ہونے میں';
    diffMinutes = 1440 - nowMinutes + sehriMinutes;
  }

  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  const formatted = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  return { targetLabel, targetUrdu, diffMinutes, formatted };
}
