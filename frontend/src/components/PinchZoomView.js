import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

const MIN_ZOOM_FONT_SIZE = 16;
const MAX_ZOOM_FONT_SIZE = 44;

function getTouchDistance(touches) {
  if (!touches || touches.length < 2) return 0;
  const dx = touches[1].pageX - touches[0].pageX;
  const dy = touches[1].pageY - touches[0].pageY;
  return Math.hypot(dx, dy);
}

/**
 * Wraps scrollable Quran views to support natural two-finger pinch-to-zoom.
 * Leaves single-finger scrolling untouched and captures two-finger pinch gestures cleanly.
 */
export default function PinchZoomView({
  fontSize = 24,
  minFontSize = MIN_ZOOM_FONT_SIZE,
  maxFontSize = MAX_ZOOM_FONT_SIZE,
  onZoomChange,
  onZoomEnd,
  onPinchStateChange,
  style,
  children,
}) {
  const [isPinching, setIsPinching] = useState(false);
  const [badgeSize, setBadgeSize] = useState(null);

  const startDistRef = useRef(0);
  const startSizeRef = useRef(fontSize);
  const latestSizeRef = useRef(fontSize);
  const activeRef = useRef(false);
  const hideBadgeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (hideBadgeTimerRef.current) clearTimeout(hideBadgeTimerRef.current);
    };
  }, []);

  const clampSize = (val) =>
    Math.max(minFontSize, Math.min(maxFontSize, Math.round(val)));

  const beginPinchIfReady = (touches) => {
    const dist = getTouchDistance(touches);
    if (dist <= 8) return;
    if (hideBadgeTimerRef.current) {
      clearTimeout(hideBadgeTimerRef.current);
      hideBadgeTimerRef.current = null;
    }
    startDistRef.current = dist;
    startSizeRef.current = fontSize;
    latestSizeRef.current = fontSize;
    activeRef.current = true;
    setIsPinching(true);
    setBadgeSize(fontSize);
    onPinchStateChange?.(true);
  };

  const updatePinch = (touches) => {
    if (!activeRef.current || !touches || touches.length < 2) return;
    const dist = getTouchDistance(touches);
    if (startDistRef.current <= 8 || dist <= 0) return;
    const nextSize = clampSize(startSizeRef.current * (dist / startDistRef.current));
    if (nextSize !== latestSizeRef.current) {
      latestSizeRef.current = nextSize;
      setBadgeSize(nextSize);
      onZoomChange?.(nextSize);
    }
  };

  const endPinch = () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    startDistRef.current = 0;
    setIsPinching(false);
    onPinchStateChange?.(false);
    onZoomEnd?.(latestSizeRef.current);

    if (hideBadgeTimerRef.current) clearTimeout(hideBadgeTimerRef.current);
    hideBadgeTimerRef.current = setTimeout(() => {
      setBadgeSize(null);
    }, 800);
  };

  const handleTouchStart = (e) => {
    const touches = e.nativeEvent?.touches;
    if (touches && touches.length >= 2) {
      beginPinchIfReady(touches);
    }
  };

  const handleTouchMove = (e) => {
    const touches = e.nativeEvent?.touches;
    if (touches && touches.length >= 2) {
      if (!activeRef.current) {
        beginPinchIfReady(touches);
      } else {
        updatePinch(touches);
      }
    }
  };

  const handleTouchEnd = (e) => {
    const touches = e.nativeEvent?.touches;
    if (!touches || touches.length < 2) {
      endPinch();
    }
  };

  return (
    <View
      style={[styles.wrapper, style]}
      onStartShouldSetResponderCapture={(e) => (e.nativeEvent?.touches?.length || 0) >= 2}
      onMoveShouldSetResponderCapture={(e) => (e.nativeEvent?.touches?.length || 0) >= 2}
      onResponderGrant={handleTouchStart}
      onResponderMove={handleTouchMove}
      onResponderRelease={endPinch}
      onResponderTerminate={endPinch}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={endPinch}
    >
      {children}
      {(isPinching || badgeSize !== null) && (
        <View pointerEvents="none" style={styles.zoomPill}>
          <Text style={styles.zoomPillText}>Zoom: {badgeSize ?? fontSize}px</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  zoomPill: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(10, 61, 31, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    zIndex: 20,
    elevation: 6,
  },
  zoomPillText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});
