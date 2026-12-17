import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Linking,
  Vibration,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Magnetometer, Accelerometer } from 'expo-sensors';
import Svg, {
  Circle,
  Line,
  Polygon,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import Toast from 'react-native-toast-message';
import CustomSlider from '../../components/CustomSlider';
import { URDU_FONT_FAMILY } from '../../constants/fonts';
import styles from '../../styles/QiblaScreen.styles';
import {
  DEFAULT_QIBLA_LOCATION,
  PRESET_CITIES,
  QIBLA_LOCATION_STORAGE_KEY,
  QIBLA_HEADING_STORAGE_KEY,
  calculateQiblaBearing,
  calculateDistanceToKaabaKm,
  getCardinalDirection,
  normalizeAngle,
  getShortestAngleDelta,
  fetchIpLocation,
  searchCitiesByName,
  formatCoords,
} from '../../utils/qiblaUtils';

const ALIGN_THRESHOLD_DEG = 5;
const GOOGLE_QIBLA_FINDER_URL = 'https://qiblafinder.withgoogle.com/';

function polarToCartesian(cx, cy, radius, angleDeg) {
  // 0° = top (North), 90° = right (East), 180° = bottom (South), 270° = left (West)
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * 3D tilt-compensated azimuth from Android Accelerometer (g) and Magnetometer (µT).
 * Matches Android SensorManager.getRotationMatrix + getOrientation for portrait phones.
 */
function computeTiltCompensatedHeading(gravity, mag) {
  const [ax, ay, az] = gravity;
  const [mx, my, mz] = mag;

  let hx = my * az - mz * ay;
  let hy = mz * ax - mx * az;
  let hz = mx * ay - my * ax;
  const normH = Math.hypot(hx, hy, hz);
  if (normH < 0.0001) return null;
  hx /= normH;
  hy /= normH;
  hz /= normH;

  const normA = Math.hypot(ax, ay, az);
  if (normA < 0.0001) return null;
  const ux = ax / normA;
  const uz = az / normA;

  const myNorth = uz * hx - ux * hz;
  return normalizeAngle((Math.atan2(hy, myNorth) * 180) / Math.PI);
}

export default function QiblaScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const compassSize = Math.min(290, Math.max(232, windowWidth - 78));
  const center = compassSize / 2;
  const outerRadius = center - 10;
  const dialRadius = outerRadius - 8;
  const labelRadius = dialRadius - 24;

  const [location, setLocation] = useState(DEFAULT_QIBLA_LOCATION);
  const [phoneHeading, setPhoneHeading] = useState(0);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isDraggingDial, setIsDraggingDial] = useState(false);

  // Live hardware compass sensor state
  const [useLiveSensor, setUseLiveSensor] = useState(true);
  const [sensorRetryCount, setSensorRetryCount] = useState(0);
  // 'starting' | 'live_3d' | 'live_flat' | 'live_fused' | 'manual' | 'unavailable'
  const [sensorStatus, setSensorStatus] = useState('starting');
  const [sensorMessage, setSensorMessage] = useState('');
  const [headingAccuracy, setHeadingAccuracy] = useState(null);

  const [showCityModal, setShowCityModal] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchingCity, setIsSearchingCity] = useState(false);

  const wasAlignedRef = useRef(false);
  const compassStageRef = useRef(null);
  const stageLeftRef = useRef(0);
  const stageTopRef = useRef(0);
  const stageMeasuredRef = useRef(false);
  const dragStartAngleRef = useRef(0);
  const dragStartHeadingRef = useRef(0);
  const headingRef = useRef(0);
  const smoothedHeadingRef = useRef(null);
  const liveActiveRef = useRef(false);
  const gravityRef = useRef(null);
  const magRef = useRef(null);
  const declinationRef = useRef(0);
  headingRef.current = phoneHeading;

  const urduTextStyle = useMemo(
    () => ({
      fontFamily: URDU_FONT_FAMILY,
      fontWeight: 'normal',
      writingDirection: 'rtl',
      includeFontPadding: true,
    }),
    []
  );

  // Load saved city (and manual heading only if live sensor hasn't started emitting)
  useEffect(() => {
    let mounted = true;
    const loadSaved = async () => {
      try {
        const [savedLocRaw, savedHeadingRaw] = await Promise.all([
          AsyncStorage.getItem(QIBLA_LOCATION_STORAGE_KEY),
          AsyncStorage.getItem(QIBLA_HEADING_STORAGE_KEY),
        ]);
        if (!mounted) return;
        if (savedLocRaw) {
          const parsed = JSON.parse(savedLocRaw);
          if (
            parsed &&
            Number.isFinite(Number(parsed.latitude)) &&
            Number.isFinite(Number(parsed.longitude))
          ) {
            setLocation({
              name: parsed.name || DEFAULT_QIBLA_LOCATION.name,
              latitude: Number(parsed.latitude),
              longitude: Number(parsed.longitude),
              source: parsed.source || 'saved',
            });
          }
        }
        if (savedHeadingRaw !== null && !liveActiveRef.current) {
          const parsedHeading = parseFloat(savedHeadingRaw);
          if (Number.isFinite(parsedHeading)) {
            setPhoneHeading(normalizeAngle(parsedHeading));
          }
        }
      } catch (_) {
        // Ignore storage read errors safely
      }
    };
    loadSaved();
    return () => {
      mounted = false;
    };
  }, []);

  const persistHeading = useCallback((deg) => {
    const clean = Math.round(normalizeAngle(deg));
    setPhoneHeading(clean);
    AsyncStorage.setItem(QIBLA_HEADING_STORAGE_KEY, String(clean)).catch(() => {});
  }, []);

  const saveLocation = useCallback(async (loc) => {
    setLocation(loc);
    try {
      await AsyncStorage.setItem(QIBLA_LOCATION_STORAGE_KEY, JSON.stringify(loc));
    } catch (_) {}
  }, []);

  const applyLiveHeading = useCallback((rawHeading, sourceStatus, accuracy = null) => {
    if (!Number.isFinite(rawHeading)) return;
    liveActiveRef.current = true;
    const cleanRaw = normalizeAngle(rawHeading);
    if (smoothedHeadingRef.current === null) {
      smoothedHeadingRef.current = cleanRaw;
    } else {
      const delta = getShortestAngleDelta(smoothedHeadingRef.current, cleanRaw);
      smoothedHeadingRef.current = normalizeAngle(smoothedHeadingRef.current + delta * 0.3);
    }
    const nextHeading = Math.round(smoothedHeadingRef.current);
    setPhoneHeading((prev) => (prev === nextHeading ? prev : nextHeading));
    setSensorStatus((prev) => (prev === sourceStatus ? prev : sourceStatus));
    setSensorMessage('');
    if (accuracy !== null && accuracy !== undefined) {
      setHeadingAccuracy((prev) => (prev === accuracy ? prev : accuracy));
    }
  }, []);

  // Automatic GPS location lookup helper (falls back to IP geolocation if GPS/permission unavailable)
  const detectGpsOrIpLocation = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setIsDetecting(true);
      try {
        let gpsLocation = null;
        try {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm?.status === 'granted') {
            const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
            if (servicesEnabled) {
              const pos =
                (await Location.getLastKnownPositionAsync({ maxAge: 300000 }).catch(() => null)) ||
                (await Location.getCurrentPositionAsync({
                  accuracy: Location.Accuracy.Balanced,
                }));
              if (pos?.coords) {
                const { latitude, longitude } = pos.coords;
                let label = 'GPS Location';
                try {
                  const places = await Location.reverseGeocodeAsync({ latitude, longitude });
                  const first = Array.isArray(places) ? places[0] : null;
                  const composed = [
                    first?.city || first?.subregion || first?.district,
                    first?.region,
                    first?.country,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  if (composed) label = composed;
                } catch (_) {}
                gpsLocation = {
                  name: label,
                  latitude,
                  longitude,
                  source: 'gps',
                };
              }
            }
          }
        } catch (_) {
          // Fall back to IP lookup below
        }

        if (gpsLocation) {
          await saveLocation(gpsLocation);
          if (!silent) {
            Toast.show({
              type: 'success',
              text1: 'GPS Location Updated',
              text2: gpsLocation.name,
            });
          }
          return;
        }

        if (silent) return;
        const ipDetected = await fetchIpLocation();
        await saveLocation(ipDetected);
        Toast.show({
          type: 'success',
          text1: 'Location Updated',
          text2: `${ipDetected.name} (approx. via network)`,
        });
      } catch (err) {
        if (!silent) {
          Toast.show({
            type: 'error',
            text1: 'Auto-Detect Failed',
            text2: err?.message || 'Please choose a city manually.',
          });
        }
      } finally {
        if (!silent) setIsDetecting(false);
      }
    },
    [saveLocation]
  );

  // Live hardware compass:
  // 1) Runs Magnetometer + Accelerometer (3D tilt-compensated, 20Hz, works WITHOUT location permission or GPS).
  // 2) Also listens to Location.watchHeadingAsync when location permission is granted to apply True North declination.
  useEffect(() => {
    if (!useLiveSensor) {
      liveActiveRef.current = false;
      setSensorStatus('manual');
      setSensorMessage('');
      smoothedHeadingRef.current = null;
      return;
    }

    let cancelled = false;
    let magSub = null;
    let accelSub = null;
    let headingSub = null;
    let receivedAnyMag = false;
    let receivedFused = false;
    let magTimeout = null;

    const handleMagSample = ({ x, y, z }) => {
      if (cancelled) return;
      if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return;
      if (x === 0 && y === 0 && z === 0) return;

      receivedAnyMag = true;
      if (magTimeout) {
        clearTimeout(magTimeout);
        magTimeout = null;
      }

      if (!magRef.current) {
        magRef.current = [x, y, z];
      } else {
        const prev = magRef.current;
        const a = 0.22;
        magRef.current = [
          prev[0] + (x - prev[0]) * a,
          prev[1] + (y - prev[1]) * a,
          prev[2] + (z - prev[2]) * a,
        ];
      }

      const g = gravityRef.current;
      let rawHeading = null;
      let mode = 'live_flat';

      if (g) {
        rawHeading = computeTiltCompensatedHeading(g, magRef.current);
        if (rawHeading !== null) mode = 'live_3d';
      }

      if (rawHeading === null) {
        rawHeading = normalizeAngle((Math.atan2(-magRef.current[0], magRef.current[1]) * 180) / Math.PI);
        mode = 'live_flat';
      }

      applyLiveHeading(rawHeading + declinationRef.current, mode, null);
    };

    const startSensors = async () => {
      setSensorStatus('starting');
      setSensorMessage('');
      smoothedHeadingRef.current = null;
      gravityRef.current = null;
      magRef.current = null;
      declinationRef.current = 0;

      // Step 1: Start Magnetometer + Accelerometer immediately (no permission dialog blocking!)
      let magAvailable = false;
      try {
        magAvailable = await Magnetometer.isAvailableAsync();
      } catch (_) {
        magAvailable = false;
      }

      if (cancelled) return;

      if (magAvailable) {
        try {
          const accelAvailable = await Accelerometer.isAvailableAsync().catch(() => false);
          if (!cancelled && accelAvailable) {
            Accelerometer.setUpdateInterval(60);
            accelSub = Accelerometer.addListener(({ x, y, z }) => {
              if (cancelled) return;
              if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return;
              if (!gravityRef.current) {
                gravityRef.current = [x, y, z];
              } else {
                const prev = gravityRef.current;
                const a = 0.2;
                gravityRef.current = [
                  prev[0] + (x - prev[0]) * a,
                  prev[1] + (y - prev[1]) * a,
                  prev[2] + (z - prev[2]) * a,
                ];
              }
            });
          }

          Magnetometer.setUpdateInterval(60);
          magSub = Magnetometer.addListener(handleMagSample);
        } catch (err) {
          if (!cancelled) {
            setSensorMessage(err?.message || 'Could not start compass sensor.');
          }
        }
      }

      // Step 2: Request location permission for True North declination + automatic GPS city update
      try {
        const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
        if (cancelled) return;
        if (perm?.status === 'granted') {
          detectGpsOrIpLocation({ silent: true });

          headingSub = await Location.watchHeadingAsync(
            (headingObj) => {
              if (cancelled || !headingObj) return;
              const magH = headingObj.magHeading;
              const trueH = headingObj.trueHeading;
              if (typeof headingObj.accuracy === 'number') {
                setHeadingAccuracy(headingObj.accuracy);
              }
              if (typeof magH === 'number' && typeof trueH === 'number' && trueH >= 0) {
                // Save magnetic declination so 20Hz magnetometer stream points to True North
                declinationRef.current = getShortestAngleDelta(magH, trueH);
              }
              receivedFused = true;
              // If raw magnetometer isn't emitting, use Expo's fused heading directly
              if (!receivedAnyMag) {
                const chosen = typeof trueH === 'number' && trueH >= 0 ? trueH : magH;
                if (typeof chosen === 'number' && Number.isFinite(chosen)) {
                  applyLiveHeading(chosen, 'live_fused', headingObj.accuracy);
                }
              }
            },
            () => {}
          );
        }
      } catch (_) {
        // Magnetometer stream keeps working without location permission
      }

      if (cancelled) return;

      // If no magnetometer reported available and no fused heading arrived, show clear fallback
      if (!magAvailable) {
        magTimeout = setTimeout(() => {
          if (!cancelled && !receivedAnyMag && !receivedFused) {
            liveActiveRef.current = false;
            setSensorStatus('unavailable');
            setSensorMessage(
              'No compass (magnetometer) sensor reported on this device. You can drag the dial manually or open Live Camera Qibla Finder below.'
            );
          }
        }, 2000);
      } else {
        // Safety timeout in case sensor is present but stalled
        magTimeout = setTimeout(() => {
          if (!cancelled && !receivedAnyMag && !receivedFused) {
            liveActiveRef.current = false;
            setSensorStatus('unavailable');
            setSensorMessage(
              'Compass sensor is not sending data yet. Try moving your phone in a figure-8, tap Retry, or use Manual mode.'
            );
          }
        }, 3500);
      }
    };

    startSensors();

    return () => {
      cancelled = true;
      if (magTimeout) clearTimeout(magTimeout);
      if (magSub?.remove) {
        try {
          magSub.remove();
        } catch (_) {}
      }
      if (accelSub?.remove) {
        try {
          accelSub.remove();
        } catch (_) {}
      }
      if (headingSub?.remove) {
        try {
          headingSub.remove();
        } catch (_) {}
      }
    };
  }, [useLiveSensor, sensorRetryCount, applyLiveHeading, detectGpsOrIpLocation]);

  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(location.latitude, location.longitude),
    [location.latitude, location.longitude]
  );

  const distanceKm = useMemo(
    () => calculateDistanceToKaabaKm(location.latitude, location.longitude),
    [location.latitude, location.longitude]
  );

  const cardinal = useMemo(() => getCardinalDirection(qiblaBearing), [qiblaBearing]);
  const turnDelta = useMemo(
    () => getShortestAngleDelta(phoneHeading, qiblaBearing),
    [phoneHeading, qiblaBearing]
  );
  const absDelta = Math.abs(turnDelta);
  const isAligned = absDelta <= ALIGN_THRESHOLD_DEG;

  // Brief haptic pulse when entering alignment zone
  useEffect(() => {
    if (isAligned && !wasAlignedRef.current) {
      try {
        Vibration.vibrate(45);
      } catch (_) {}
    }
    wasAlignedRef.current = isAligned;
  }, [isAligned]);

  // Direct finger-drag rotation on the compass dial (page coordinates avoid Android SVG offset quirks)
  const getTouchAngle = useCallback(
    (evt, isGrant = false) => {
      const ne = evt.nativeEvent;
      let relX;
      let relY;
      if (isGrant && typeof ne.pageX === 'number' && typeof ne.locationX === 'number') {
        stageLeftRef.current = ne.pageX - ne.locationX;
        stageTopRef.current = ne.pageY - ne.locationY;
        stageMeasuredRef.current = true;
        relX = ne.locationX;
        relY = ne.locationY;
      } else if (stageMeasuredRef.current && typeof ne.pageX === 'number') {
        relX = ne.pageX - stageLeftRef.current;
        relY = ne.pageY - stageTopRef.current;
      } else {
        relX = ne.locationX;
        relY = ne.locationY;
      }
      return (Math.atan2(relY - center, relX - center) * 180) / Math.PI;
    },
    [center]
  );

  const allowManualDrag = !useLiveSensor || sensorStatus === 'unavailable';
  const allowManualDragRef = useRef(allowManualDrag);
  allowManualDragRef.current = allowManualDrag;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => allowManualDragRef.current,
        onMoveShouldSetPanResponder: (_, gs) =>
          allowManualDragRef.current && (Math.abs(gs.dx) > 2 || Math.abs(gs.dy) > 2),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          setIsDraggingDial(true);
          dragStartAngleRef.current = getTouchAngle(evt, true);
          dragStartHeadingRef.current = headingRef.current;
        },
        onPanResponderMove: (evt) => {
          const currentAngle = getTouchAngle(evt, false);
          const deltaAngle = currentAngle - dragStartAngleRef.current;
          const nextHeading = normalizeAngle(dragStartHeadingRef.current - deltaAngle);
          setPhoneHeading(Math.round(nextHeading));
        },
        onPanResponderRelease: () => {
          setIsDraggingDial(false);
          persistHeading(headingRef.current);
        },
        onPanResponderTerminate: () => {
          setIsDraggingDial(false);
          persistHeading(headingRef.current);
        },
      }),
    [getTouchAngle, persistHeading]
  );

  const handleAutoDetect = () => detectGpsOrIpLocation({ silent: false });

  const handleCitySearch = async () => {
    const q = cityQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearchingCity(true);
    try {
      const results = await searchCitiesByName(q);
      setSearchResults(results);
      if (results.length === 0) {
        Toast.show({
          type: 'info',
          text1: 'No matching city found',
          text2: 'Try a broader city name or pick from the list below.',
        });
      }
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Search Error',
        text2: err?.message || 'Check your internet connection.',
      });
    } finally {
      setIsSearchingCity(false);
    }
  };

  const handleOpenGoogleQibla = async () => {
    try {
      await Linking.openURL(GOOGLE_QIBLA_FINDER_URL);
    } catch (_) {
      Toast.show({
        type: 'error',
        text1: 'Could not open browser',
        text2: 'Please visit qiblafinder.withgoogle.com in your browser.',
      });
    }
  };

  const filteredPresets = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return PRESET_CITIES;
    return PRESET_CITIES.filter((c) => c.name.toLowerCase().includes(q));
  }, [cityQuery]);

  // Precompute 72 tick marks around the compass rose
  const ticks = useMemo(() => {
    const list = [];
    for (let deg = 0; deg < 360; deg += 5) {
      const isCardinal = deg % 90 === 0;
      const isMajor = deg % 30 === 0;
      const tickLen = isCardinal ? 14 : isMajor ? 10 : 5;
      const p1 = polarToCartesian(center, center, dialRadius, deg);
      const p2 = polarToCartesian(center, center, dialRadius - tickLen, deg);
      list.push({ deg, isCardinal, isMajor, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    }
    return list;
  }, [center, dialRadius]);

  const cardLabels = useMemo(
    () => [
      { label: 'N', deg: 0, color: '#dc2626' },
      { label: 'E', deg: 90, color: '#144428' },
      { label: 'S', deg: 180, color: '#144428' },
      { label: 'W', deg: 270, color: '#144428' },
    ],
    []
  );

  // Precompute Qibla ray, arrowhead triangle, and Kaaba badge coords (zero SVG <G rotation>!)
  const kaabaPoint = useMemo(
    () => polarToCartesian(center, center, dialRadius - 36, qiblaBearing),
    [center, dialRadius, qiblaBearing]
  );
  const needleTip = useMemo(
    () => polarToCartesian(center, center, dialRadius - 12, qiblaBearing),
    [center, dialRadius, qiblaBearing]
  );
  const needleTail = useMemo(
    () => polarToCartesian(center, center, 26, normalizeAngle(qiblaBearing + 180)),
    [center, qiblaBearing]
  );
  const arrowPoints = useMemo(() => {
    const tip = polarToCartesian(center, center, dialRadius - 8, qiblaBearing);
    const left = polarToCartesian(center, center, dialRadius - 25, normalizeAngle(qiblaBearing - 5.5));
    const right = polarToCartesian(center, center, dialRadius - 25, normalizeAngle(qiblaBearing + 5.5));
    return `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`;
  }, [center, dialRadius, qiblaBearing]);

  const dialRotation = (360 - normalizeAngle(phoneHeading)) % 360;
  const roundedBearing = Math.round(qiblaBearing);
  const roundedHeading = Math.round(normalizeAngle(phoneHeading));
  const roundedDelta = Math.round(absDelta);

  const turnDirectionText = isAligned
    ? 'Aligned with Qibla!'
    : turnDelta > 0
      ? `Turn ${roundedDelta}° Right`
      : `Turn ${roundedDelta}° Left`;
  const turnDirectionUrdu = isAligned
    ? 'قبلہ رخ بالکل درست ہے'
    : turnDelta > 0
      ? `دائیں طرف ${roundedDelta}° مڑیں`
      : `بائیں طرف ${roundedDelta}° مڑیں`;

  const isSensorLive =
    sensorStatus === 'live_3d' ||
    sensorStatus === 'live_flat' ||
    sensorStatus === 'live_fused';
  const liveBadgeLabel =
    sensorStatus === 'live_3d' || sensorStatus === 'live_fused'
      ? 'LIVE COMPASS'
      : sensorStatus === 'live_flat'
        ? 'LIVE (HOLD FLAT)'
        : sensorStatus === 'starting'
          ? 'STARTING SENSOR...'
          : sensorStatus === 'unavailable'
            ? 'NO SENSOR (MANUAL)'
            : 'MANUAL MODE';
  const showCalibrationHint = isSensorLive && headingAccuracy !== null && headingAccuracy <= 1;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      scrollEnabled={!isDraggingDial}
    >
      {/* Header Banner */}
      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <Text style={styles.headerTitle}>Qibla Direction</Text>
            <Text style={styles.headerSubtitle}>Holy Kaaba • Makkah Al-Mukarramah</Text>
          </View>
          <View style={styles.headerUrduCol}>
            <Text style={[styles.headerUrdu, urduTextStyle]} allowFontScaling={false}>
              قبلہ رخ
            </Text>
            <Text style={[styles.headerUrduSub, urduTextStyle]} allowFontScaling={false}>
              مکہ مکرمہ
            </Text>
          </View>
        </View>

        <View style={[styles.statusPill, isAligned && styles.statusPillAligned]}>
          <Ionicons
            name={isAligned ? 'checkmark-circle' : 'compass-outline'}
            size={17}
            color={isAligned ? '#0a3d1f' : '#ffd76a'}
          />
          <Text style={[styles.statusPillText, isAligned && styles.statusPillTextAligned]}>
            {turnDirectionText}
          </Text>
        </View>

        <View style={styles.modeRow}>
          <View style={styles.liveBadge}>
            <View style={[styles.liveDot, isSensorLive && styles.liveDotActive]} />
            <Text style={styles.liveBadgeText}>{liveBadgeLabel}</Text>
          </View>
          <TouchableOpacity
            style={styles.modeToggleBtn}
            onPress={() => setUseLiveSensor((prev) => !prev)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={useLiveSensor ? 'hand-left-outline' : 'radio-outline'}
              size={13}
              color="#0e4d29"
            />
            <Text style={styles.modeToggleText}>
              {useLiveSensor ? 'Manual' : 'Live Compass'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Compass Dial Card */}
      <View style={[styles.compassCard, isAligned && styles.compassCardAligned]}>
        {showCalibrationHint ? (
          <View style={styles.calibrationPill}>
            <Ionicons name="sync-outline" size={13} color="#7c5c0c" />
            <Text style={styles.calibrationText}>
              Move phone in a figure-8 to calibrate compass
            </Text>
          </View>
        ) : null}

        {sensorStatus === 'unavailable' && sensorMessage ? (
          <View style={styles.sensorWarningBox}>
            <Text style={styles.sensorWarningText}>{sensorMessage}</Text>
            <TouchableOpacity
              style={styles.retrySensorBtn}
              onPress={() => {
                setUseLiveSensor(true);
                setSensorRetryCount((c) => c + 1);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={13} color="#0e4d29" />
              <Text style={styles.retrySensorText}>Retry Sensor</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.pointerLabelRow}>
          <Ionicons name="triangle" size={11} color={isAligned ? '#1b6b3c' : '#d4af37'} />
          <Text style={styles.pointerLabel}>Top of Phone ({roundedHeading}°)</Text>
        </View>

        <View
          ref={compassStageRef}
          style={[styles.compassStage, { width: compassSize, height: compassSize }]}
          {...panResponder.panHandlers}
        >
          {/* Fixed Outer Ring + Top Phone Pointer */}
          <View
            pointerEvents="none"
            style={[styles.svgLayer, { width: compassSize, height: compassSize }]}
          >
            <Svg
              width={compassSize}
              height={compassSize}
              viewBox={`0 0 ${compassSize} ${compassSize}`}
            >
              <Circle
                cx={center}
                cy={center}
                r={outerRadius}
                fill="#f8fbf9"
                stroke={isAligned ? '#1b6b3c' : '#b7d4c0'}
                strokeWidth={isAligned ? 4 : 2.5}
              />
              <Circle
                cx={center}
                cy={center}
                r={dialRadius}
                fill="#ffffff"
                stroke="#dbe8df"
                strokeWidth={1.5}
              />
              <Polygon
                points={`${center},${center - outerRadius + 1} ${center - 7},${
                  center - outerRadius - 8
                } ${center + 7},${center - outerRadius - 8}`}
                fill={isAligned ? '#1b6b3c' : '#d4af37'}
              />
            </Svg>
          </View>

          {/* Hardware-Accelerated Rotating Compass Rose + Qibla Needle */}
          <View
            pointerEvents="none"
            style={[
              styles.svgLayer,
              {
                width: compassSize,
                height: compassSize,
                transform: [{ rotate: `${dialRotation}deg` }],
              },
            ]}
          >
            <Svg
              width={compassSize}
              height={compassSize}
              viewBox={`0 0 ${compassSize} ${compassSize}`}
            >
              <Circle
                cx={center}
                cy={center}
                r={dialRadius - 48}
                fill="none"
                stroke="#edf4ef"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />

              {ticks.map((t) => (
                <Line
                  key={t.deg}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={t.deg === 0 ? '#dc2626' : t.isCardinal ? '#0e4d29' : '#90aa99'}
                  strokeWidth={t.isCardinal ? 2.4 : t.isMajor ? 1.6 : 1}
                />
              ))}

              {cardLabels.map((c) => {
                const pos = polarToCartesian(center, center, labelRadius, c.deg);
                return (
                  <SvgText
                    key={c.label}
                    x={pos.x}
                    y={pos.y + 5}
                    fontSize={c.label === 'N' ? 17 : 14}
                    fontWeight="bold"
                    fill={c.color}
                    textAnchor="middle"
                  >
                    {c.label}
                  </SvgText>
                );
              })}

              <Line
                x1={needleTail.x}
                y1={needleTail.y}
                x2={needleTip.x}
                y2={needleTip.y}
                stroke={isAligned ? '#1b6b3c' : '#d4af37'}
                strokeWidth={3.5}
                strokeLinecap="round"
              />

              <Polygon
                points={arrowPoints}
                fill={isAligned ? '#1b6b3c' : '#d4af37'}
              />

              <Rect
                x={kaabaPoint.x - 11}
                y={kaabaPoint.y - 11}
                width={22}
                height={22}
                rx={4}
                fill="#111827"
                stroke="#ffd76a"
                strokeWidth={1.6}
              />
              <Rect
                x={kaabaPoint.x - 11}
                y={kaabaPoint.y - 6}
                width={22}
                height={3.5}
                fill="#ffd76a"
              />
            </Svg>
          </View>

          {/* Fixed Center Pivot Hub */}
          <View pointerEvents="none" style={styles.centerHub}>
            <View style={styles.centerHubInner} />
          </View>
        </View>

        <View style={styles.readoutRow}>
          <Text style={styles.readoutAngle}>
            {roundedBearing}° {cardinal.code}
          </Text>
          <Text style={styles.readoutSub}>
            From True North • {cardinal.english}
          </Text>
          <Text style={[styles.readoutUrdu, urduTextStyle]} allowFontScaling={false}>
            {turnDirectionUrdu}
          </Text>
        </View>

        <Text style={styles.dialHint}>
          {isSensorLive
            ? sensorStatus === 'live_flat'
              ? 'Hold phone flat and turn until the gold Kaaba marker lines up at the top.'
              : 'Rotate your phone until the gold Kaaba marker lines up at the top.'
            : sensorStatus === 'unavailable'
              ? 'No active compass sensor. Drag the dial to align North manually.'
              : 'Drag the dial or use the controls below to align “N” with North.'}
        </Text>

        {/* Manual Dial Alignment Controls (shown in manual mode or when sensor is unavailable) */}
        {!isSensorLive ? (
          <View style={styles.controlsBox}>
            <View style={styles.controlsHeader}>
              <Text style={styles.controlsLabel}>Align North (Phone Heading)</Text>
              <Text style={styles.controlsValue}>{roundedHeading}°</Text>
            </View>

            <CustomSlider
              value={roundedHeading}
              minimumValue={0}
              maximumValue={360}
              step={1}
              onValueChange={(val) => setPhoneHeading(normalizeAngle(val))}
              onSlidingComplete={(val) => persistHeading(val)}
              minimumTrackTintColor="#1b6b3c"
              maximumTrackTintColor="#d7e6dc"
              thumbTintColor="#d4af37"
              thumbSize={22}
              trackHeight={6}
            />

            <View style={styles.stepRow}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => persistHeading(phoneHeading - 15)}
                activeOpacity={0.75}
              >
                <Text style={styles.stepBtnText}>-15°</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => persistHeading(phoneHeading - 1)}
                activeOpacity={0.75}
              >
                <Text style={styles.stepBtnText}>-1°</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.stepBtn, styles.stepBtnPrimary]}
                onPress={() => persistHeading(qiblaBearing)}
                activeOpacity={0.8}
              >
                <Text style={[styles.stepBtnText, styles.stepBtnTextPrimary]}>Face Qibla</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => persistHeading(phoneHeading + 1)}
                activeOpacity={0.75}
              >
                <Text style={styles.stepBtnText}>+1°</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => persistHeading(phoneHeading + 15)}
                activeOpacity={0.75}
              >
                <Text style={styles.stepBtnText}>+15°</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>

      {/* Key Metrics */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Ionicons name="navigate-circle-outline" size={20} color="#1b6b3c" />
          <Text style={styles.metricValue}>{roundedBearing}°</Text>
          <Text style={styles.metricLabel}>Qibla Angle</Text>
        </View>
        <View style={styles.metricCard}>
          <Ionicons name="compass-outline" size={20} color="#8f680d" />
          <Text style={styles.metricValue}>{cardinal.code}</Text>
          <Text style={styles.metricLabel}>Direction</Text>
        </View>
        <View style={styles.metricCard}>
          <Ionicons name="earth-outline" size={20} color="#1b6b3c" />
          <Text style={styles.metricValue}>{Math.round(distanceKm).toLocaleString()} km</Text>
          <Text style={styles.metricLabel}>To Kaaba</Text>
        </View>
      </View>

      {/* Location Selector Card */}
      <View style={styles.locationCard}>
        <View style={styles.locationTopRow}>
          <View style={styles.locationIconCircle}>
            <Ionicons name="location" size={20} color="#1b6b3c" />
          </View>
          <View style={styles.locationTextCol}>
            <Text style={styles.locationLabel}>Selected City</Text>
            <Text style={styles.locationName} numberOfLines={2}>
              {location.name}
            </Text>
            <Text style={styles.locationCoords}>
              {formatCoords(location.latitude, location.longitude)}
            </Text>
          </View>
        </View>

        <View style={styles.locationBtnRow}>
          <TouchableOpacity
            style={styles.locBtn}
            onPress={handleAutoDetect}
            disabled={isDetecting}
            activeOpacity={0.8}
          >
            {isDetecting ? (
              <ActivityIndicator size="small" color="#145c33" />
            ) : (
              <Ionicons name="locate-outline" size={16} color="#145c33" />
            )}
            <Text style={styles.locBtnText}>
              {isDetecting ? 'Detecting...' : 'Auto Detect'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.locBtn, styles.locBtnPrimary]}
            onPress={() => setShowCityModal(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="search-outline" size={16} color="#ffffff" />
            <Text style={[styles.locBtnText, styles.locBtnTextPrimary]}>Change City</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Google Live AR / Compass Qibla Finder Shortcut */}
      <TouchableOpacity
        style={styles.arBtn}
        onPress={handleOpenGoogleQibla}
        activeOpacity={0.85}
      >
        <View style={styles.arBtnLeft}>
          <View style={styles.arIconWrap}>
            <Ionicons name="camera-outline" size={20} color="#ffd76a" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.arTitle}>Open Live Camera Qibla Finder</Text>
            <Text style={styles.arSubtitle}>
              Uses phone compass & AR in browser (qiblafinder.withgoogle.com)
            </Text>
          </View>
        </View>
        <Ionicons name="open-outline" size={18} color="#ffd76a" />
      </TouchableOpacity>

      {/* Usage Info Notice */}
      <View style={styles.infoBanner}>
        <Ionicons name="information-circle" size={20} color="#9a720f" />
        <View style={styles.infoTextCol}>
          <Text style={styles.infoTitle}>How to use live Qibla compass</Text>
          <Text style={styles.infoBody}>
            Hold your phone flat away from magnets or metal objects and turn slowly until the gold
            Kaaba marker lines up with the top pointer ({roundedBearing}° {cardinal.english} from
            True North). Tap “Auto Detect” for exact GPS coordinates.
          </Text>
          <Text style={[styles.infoUrdu, urduTextStyle]} allowFontScaling={false}>
            فون کو سیدھا رکھیں (لوہے یا مقناطیس سے دور) اور آہستہ گھمائیں جب تک سنہری کعبہ نشان اوپر
            تیر کے بالکل سامنے نہ آ جائے ({roundedBearing}° {cardinal.urdu})۔
          </Text>
        </View>
      </View>

      {/* City Picker Modal */}
      <Modal
        visible={showCityModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCityModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select City</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowCityModal(false)}
              >
                <Ionicons name="close" size={20} color="#0e4d29" />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color="#5a7a65" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search any city (e.g. Makkah, Kurnool, Mumbai)..."
                placeholderTextColor="#7c9685"
                value={cityQuery}
                onChangeText={setCityQuery}
                onSubmitEditing={handleCitySearch}
                returnKeyType="search"
              />
              <TouchableOpacity
                style={styles.searchActionBtn}
                onPress={handleCitySearch}
                disabled={isSearchingCity}
              >
                {isSearchingCity ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.searchActionText}>Search</Text>
                )}
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {searchResults.length > 0 ? (
                <>
                  <Text style={styles.citySectionLabel}>Search Results</Text>
                  {searchResults.map((city, idx) => (
                    <TouchableOpacity
                      key={`sr-${idx}-${city.latitude}`}
                      style={styles.cityItem}
                      onPress={() => {
                        saveLocation(city);
                        setShowCityModal(false);
                        setSearchResults([]);
                        setCityQuery('');
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cityName}>{city.name}</Text>
                        <Text style={styles.cityCoords}>
                          {formatCoords(city.latitude, city.longitude)}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color="#6b8072" />
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}

              <Text style={styles.citySectionLabel}>Popular Cities (Offline)</Text>
              {filteredPresets.map((city) => {
                const isSelected = location.name === city.name;
                return (
                  <TouchableOpacity
                    key={city.name}
                    style={[styles.cityItem, isSelected && styles.cityItemActive]}
                    onPress={() => {
                      saveLocation({ ...city, source: 'preset' });
                      setShowCityModal(false);
                      setCityQuery('');
                      setSearchResults([]);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cityName}>{city.name}</Text>
                      <Text style={styles.cityCoords}>
                        {formatCoords(city.latitude, city.longitude)}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={20} color="#1b6b3c" />
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color="#6b8072" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
