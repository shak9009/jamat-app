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
import { Magnetometer } from 'expo-sensors';
import Svg, {
  Circle,
  Line,
  G,
  Path,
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
  const [sensorStatus, setSensorStatus] = useState('starting'); // 'starting' | 'live_fused' | 'live_mag' | 'manual' | 'unavailable'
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

  // Load saved city and manual dial heading on mount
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
        if (savedHeadingRaw !== null) {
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
    const isSensorLive = sensorStatus === 'live_fused' || sensorStatus === 'live_mag';
  const liveBadgeLabel =
    sensorStatus === 'live_fused'
      ? 'LIVE COMPASS'
      : sensorStatus === 'live_mag'
        ? 'LIVE (FLAT)'
        : sensorStatus === 'starting'
          ? 'STARTING SENSOR...'
          : sensorStatus === 'unavailable'
            ? 'NO SENSOR (MANUAL)'
            : 'MANUAL MODE';
  const showCalibrationHint =
    sensorStatus === 'live_fused' && headingAccuracy !== null && headingAccuracy <= 1;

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
    const cleanRaw = normalizeAngle(rawHeading);
    if (smoothedHeadingRef.current === null) {
      smoothedHeadingRef.current = cleanRaw;
    } else {
      const delta = getShortestAngleDelta(smoothedHeadingRef.current, cleanRaw);
      smoothedHeadingRef.current = normalizeAngle(smoothedHeadingRef.current + delta * 0.28);
    }
    const nextHeading = Math.round(smoothedHeadingRef.current);
    setPhoneHeading((prev) => (prev === nextHeading ? prev : nextHeading));
    setSensorStatus(sourceStatus);
    if (accuracy !== null && accuracy !== undefined) {
      setHeadingAccuracy(accuracy);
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
                let label = `GPS Location`;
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

  // Live hardware compass subscription (fused tilt-compensated heading -> Magnetometer fallback)
  useEffect(() => {
    if (!useLiveSensor) {
      setSensorStatus('manual');
      smoothedHeadingRef.current = null;
      return;
    }

    let cancelled = false;
    let headingSub = null;
    let magSub = null;
    let fallbackTimer = null;
    let receivedFusedHeading = false;

    const startMagnetometerFallback = async () => {
      if (cancelled || receivedFusedHeading) return;
      try {
        const available = await Magnetometer.isAvailableAsync();
        if (cancelled || receivedFusedHeading) return;
        if (!available) {
          setSensorStatus('unavailable');
          return;
        }
        Magnetometer.setUpdateInterval(80);
        magSub = Magnetometer.addListener(({ x, y }) => {
          if (cancelled || receivedFusedHeading) return;
          if (typeof x !== 'number' || typeof y !== 'number') return;
          if (x === 0 && y === 0) return;
          // Android portrait coords: +y = top (North -> 0°), -x = left (East -> 90°)
          const headingDeg = normalizeAngle((Math.atan2(-x, y) * 180) / Math.PI);
          applyLiveHeading(headingDeg, 'live_mag', null);
        });
        setSensorStatus('live_mag');
      } catch (_) {
        if (!cancelled && !receivedFusedHeading) {
          setSensorStatus('unavailable');
        }
      }
    };

    const startLiveCompass = async () => {
      setSensorStatus('starting');
      smoothedHeadingRef.current = null;

      try {
        // Request foreground permission so Android provides True North (declination-corrected)
        const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
        if (cancelled) return;
        if (perm?.status === 'granted') {
          detectGpsOrIpLocation({ silent: true });
        }

        headingSub = await Location.watchHeadingAsync(
          (headingObj) => {
            if (cancelled || !headingObj) return;
            const raw =
              typeof headingObj.trueHeading === 'number' && headingObj.trueHeading >= 0
                ? headingObj.trueHeading
                : headingObj.magHeading;
            if (typeof raw !== 'number' || !Number.isFinite(raw)) return;

            receivedFusedHeading = true;
            if (fallbackTimer) {
              clearTimeout(fallbackTimer);
              fallbackTimer = null;
            }
            if (magSub) {
              magSub.remove();
              magSub = null;
            }
            applyLiveHeading(raw, 'live_fused', headingObj.accuracy);
          },
          () => {
            startMagnetometerFallback();
          }
        );

        // If fused heading emits nothing within 2.5s, fall back to raw magnetometer
        fallbackTimer = setTimeout(() => {
          if (!receivedFusedHeading) {
            startMagnetometerFallback();
          }
        }, 2500);
      } catch (_) {
        startMagnetometerFallback();
      }
    };

    startLiveCompass();

    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (headingSub?.remove) {
        try {
          headingSub.remove();
        } catch (_) {}
      }
      if (magSub?.remove) {
        try {
          magSub.remove();
        } catch (_) {}
      }
    };
  }, [useLiveSensor, applyLiveHeading, detectGpsOrIpLocation]);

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

  // Direct finger-drag rotation on the compass dial (page coordinates avoid Android SVG child offset quirks)
  const getTouchAngle = (evt, isGrant = false) => {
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
    const isSensorLive = sensorStatus === 'live_fused' || sensorStatus === 'live_mag';
  const liveBadgeLabel =
    sensorStatus === 'live_fused'
      ? 'LIVE COMPASS'
      : sensorStatus === 'live_mag'
        ? 'LIVE (FLAT)'
        : sensorStatus === 'starting'
          ? 'STARTING SENSOR...'
          : sensorStatus === 'unavailable'
            ? 'NO SENSOR (MANUAL)'
            : 'MANUAL MODE';
  const showCalibrationHint =
    sensorStatus === 'live_fused' && headingAccuracy !== null && headingAccuracy <= 1;

  return (Math.atan2(relY - center, relX - center) * 180) / Math.PI;
  };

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
          // Dragging dial clockwise moves North clockwise, which corresponds to decreasing phoneHeading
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
    [center, persistHeading]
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

  const kaabaPoint = polarToCartesian(center, center, dialRadius - 36, qiblaBearing);
  const needleTip = polarToCartesian(center, center, dialRadius - 12, qiblaBearing);
  const needleTail = polarToCartesian(center, center, 26, normalizeAngle(qiblaBearing + 180));

  const isSensorLive = sensorStatus === 'live_fused' || sensorStatus === 'live_mag';
  const liveBadgeLabel =
    sensorStatus === 'live_fused'
      ? 'LIVE COMPASS'
      : sensorStatus === 'live_mag'
        ? 'LIVE (FLAT)'
        : sensorStatus === 'starting'
          ? 'STARTING SENSOR...'
          : sensorStatus === 'unavailable'
            ? 'NO SENSOR (MANUAL)'
            : 'MANUAL MODE';
  const showCalibrationHint =
    sensorStatus === 'live_fused' && headingAccuracy !== null && headingAccuracy <= 1;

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

        <View style={styles.pointerLabelRow}>
          <Ionicons name="triangle" size={11} color={isAligned ? '#1b6b3c' : '#d4af37'} />
          <Text style={styles.pointerLabel}>Top of Phone ({roundedHeading}°)</Text>
        </View>

        <View
          ref={compassStageRef}
          style={[styles.compassStage, { width: compassSize, height: compassSize }]}
          {...panResponder.panHandlers}
        >
          <View pointerEvents="none" style={{ width: compassSize, height: compassSize }}>
          <Svg
            width={compassSize}
            height={compassSize}
            viewBox={`0 0 ${compassSize} ${compassSize}`}
          >
            {/* Fixed outer decorative ring */}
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

            {/* Fixed top reference pointer (phone heading) */}
            <Polygon
              points={`${center},${center - outerRadius + 1} ${center - 7},${
                center - outerRadius - 8
              } ${center + 7},${center - outerRadius - 8}`}
              fill={isAligned ? '#1b6b3c' : '#d4af37'}
            />

            {/* Rotating Compass Card + Qibla Needle */}
            <G rotation={dialRotation} originX={center} originY={center}>
              {/* Subtle inner rings */}
              <Circle
                cx={center}
                cy={center}
                r={dialRadius - 48}
                fill="none"
                stroke="#edf4ef"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />

              {/* Degree Tick Marks */}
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

              {/* Cardinal Labels (N, E, S, W) */}
              {cardLabels.map((c) => {
                const pos = polarToCartesian(center, center, labelRadius, c.deg);
                const isSensorLive = sensorStatus === 'live_fused' || sensorStatus === 'live_mag';
  const liveBadgeLabel =
    sensorStatus === 'live_fused'
      ? 'LIVE COMPASS'
      : sensorStatus === 'live_mag'
        ? 'LIVE (FLAT)'
        : sensorStatus === 'starting'
          ? 'STARTING SENSOR...'
          : sensorStatus === 'unavailable'
            ? 'NO SENSOR (MANUAL)'
            : 'MANUAL MODE';
  const showCalibrationHint =
    sensorStatus === 'live_fused' && headingAccuracy !== null && headingAccuracy <= 1;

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

              {/* Golden Qibla Direction Line */}
              <Line
                x1={needleTail.x}
                y1={needleTail.y}
                x2={needleTip.x}
                y2={needleTip.y}
                stroke={isAligned ? '#1b6b3c' : '#d4af37'}
                strokeWidth={3.5}
                strokeLinecap="round"
              />

              {/* Arrowhead pointing straight toward Kaaba */}
              <G rotation={qiblaBearing} originX={center} originY={center}>
                <Path
                  d={`M ${center} ${center - dialRadius + 9} L ${center - 9} ${
                    center - dialRadius + 25
                  } L ${center + 9} ${center - dialRadius + 25} Z`}
                  fill={isAligned ? '#1b6b3c' : '#d4af37'}
                />
              </G>

              {/* Kaaba Badge along the Qibla ray */}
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
            </G>

            {/* Fixed Center Pivot Hub */}
            <Circle cx={center} cy={center} r={10} fill="#0e4d29" />
            <Circle cx={center} cy={center} r={4.5} fill="#ffd76a" />
          </Svg>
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
            ? sensorStatus === 'live_mag'
              ? 'Hold phone flat and turn until the gold Kaaba marker lines up at the top.'
              : 'Rotate your phone until the gold Kaaba marker lines up at the top.'
            : sensorStatus === 'unavailable'
              ? 'No magnetic sensor detected on this device. Drag the dial to align North manually.'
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

      {/* Honest Sensor / Usage Info Notice */}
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
                const isSensorLive = sensorStatus === 'live_fused' || sensorStatus === 'live_mag';
  const liveBadgeLabel =
    sensorStatus === 'live_fused'
      ? 'LIVE COMPASS'
      : sensorStatus === 'live_mag'
        ? 'LIVE (FLAT)'
        : sensorStatus === 'starting'
          ? 'STARTING SENSOR...'
          : sensorStatus === 'unavailable'
            ? 'NO SENSOR (MANUAL)'
            : 'MANUAL MODE';
  const showCalibrationHint =
    sensorStatus === 'live_fused' && headingAccuracy !== null && headingAccuracy <= 1;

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
