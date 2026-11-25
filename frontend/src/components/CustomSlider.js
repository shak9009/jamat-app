import React, { useRef, useState, useEffect } from 'react';
import { View, StyleSheet, PanResponder } from 'react-native';

/**
 * Reusable touch-and-drag slider with zero native dependencies.
 * Works seamlessly in React Native, Expo Go, Web, and EAS updates.
 */
export default function CustomSlider({
  value = 0,
  minimumValue = 0,
  maximumValue = 100,
  step = 0,
  onValueChange,
  onSlidingComplete,
  minimumTrackTintColor = '#1b6b3c',
  maximumTrackTintColor = '#e2e8f0',
  thumbTintColor = '#1b6b3c',
  thumbSize = 18,
  trackHeight = 5,
  disabled = false,
  style,
}) {
  const containerRef = useRef(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [internalValue, setInternalValue] = useState(value);

  const trackLeftRef = useRef(0);
  const trackMeasuredRef = useRef(false);
  const trackWidthRef = useRef(0);
  const lastEmittedRef = useRef(value);

  // Keep latest props in a ref so PanResponder never uses stale closures
  const propsRef = useRef({
    minimumValue,
    maximumValue,
    step,
    disabled,
    onValueChange,
    onSlidingComplete,
  });
  propsRef.current = {
    minimumValue,
    maximumValue,
    step,
    disabled,
    onValueChange,
    onSlidingComplete,
  };

  trackWidthRef.current = trackWidth;

  useEffect(() => {
    if (!isDragging) {
      setInternalValue(value);
      lastEmittedRef.current = value;
    }
  }, [value, isDragging]);

  const measureTrack = () => {
    if (containerRef.current && containerRef.current.measureInWindow) {
      containerRef.current.measureInWindow((px, py, width) => {
        if (typeof px === 'number' && !isNaN(px)) {
          trackLeftRef.current = px;
          trackMeasuredRef.current = true;
        }
        if (typeof width === 'number' && width > 0) {
          trackWidthRef.current = width;
          setTrackWidth(width);
        }
      });
    } else if (containerRef.current && containerRef.current.measure) {
      containerRef.current.measure((fx, fy, width, height, px) => {
        if (typeof px === 'number' && !isNaN(px)) {
          trackLeftRef.current = px;
          trackMeasuredRef.current = true;
        }
        if (typeof width === 'number' && width > 0) {
          trackWidthRef.current = width;
          setTrackWidth(width);
        }
      });
    }
  };

  const snapValue = (relX, width) => {
    const { minimumValue: min, maximumValue: max, step: stp } = propsRef.current;
    if (width <= 0) return min;
    const clampedX = Math.max(0, Math.min(relX, width));
    const ratio = clampedX / width;
    let computed = min + ratio * (max - min);
    if (stp > 0) {
      computed = Math.round((computed - min) / stp) * stp + min;
    }
    return Math.max(min, Math.min(max, computed));
  };

  const calculateValueFromEvent = (nativeEvent, isGrant = false) => {
    const width = trackWidthRef.current;
    if (width <= 0) return propsRef.current.minimumValue;

    let relX;
    if (trackMeasuredRef.current && typeof nativeEvent.pageX === 'number') {
      relX = nativeEvent.pageX - trackLeftRef.current;
      // On grant, if pageX measurement drifted (e.g. after scroll), sync trackLeftRef using locationX
      if (isGrant && typeof nativeEvent.locationX === 'number') {
        trackLeftRef.current = nativeEvent.pageX - nativeEvent.locationX;
        relX = nativeEvent.locationX;
      }
    } else if (typeof nativeEvent.locationX === 'number') {
      if (typeof nativeEvent.pageX === 'number') {
        trackLeftRef.current = nativeEvent.pageX - nativeEvent.locationX;
        trackMeasuredRef.current = true;
      }
      relX = nativeEvent.locationX;
    } else {
      relX = 0;
    }

    return snapValue(relX, width);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !propsRef.current.disabled,
      onStartShouldSetPanResponderCapture: () => !propsRef.current.disabled,
      onMoveShouldSetPanResponder: () => !propsRef.current.disabled,
      onMoveShouldSetPanResponderCapture: () => !propsRef.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evt) => {
        setIsDragging(true);
        const newVal = calculateValueFromEvent(evt.nativeEvent, true);
        measureTrack();
        setInternalValue(newVal);
        if (newVal !== lastEmittedRef.current) {
          lastEmittedRef.current = newVal;
          if (propsRef.current.onValueChange) propsRef.current.onValueChange(newVal);
        }
      },
      onPanResponderMove: (evt) => {
        const newVal = calculateValueFromEvent(evt.nativeEvent, false);
        if (newVal !== lastEmittedRef.current) {
          lastEmittedRef.current = newVal;
          setInternalValue(newVal);
          if (propsRef.current.onValueChange) propsRef.current.onValueChange(newVal);
        }
      },
      onPanResponderRelease: (evt) => {
        setIsDragging(false);
        const finalVal = calculateValueFromEvent(evt.nativeEvent, false);
        lastEmittedRef.current = finalVal;
        setInternalValue(finalVal);
        if (propsRef.current.onSlidingComplete) {
          propsRef.current.onSlidingComplete(finalVal);
        }
      },
      onPanResponderTerminate: () => {
        setIsDragging(false);
        if (propsRef.current.onSlidingComplete) {
          propsRef.current.onSlidingComplete(lastEmittedRef.current);
        }
      },
    })
  ).current;

  const range = maximumValue - minimumValue || 1;
  const currentVal = isDragging ? internalValue : value;
  const progressRatio = Math.max(0, Math.min(1, (currentVal - minimumValue) / range));

  return (
    <View
      ref={containerRef}
      style={[styles.container, style]}
      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) {
          trackWidthRef.current = w;
          setTrackWidth(w);
        }
        measureTrack();
      }}
      {...panResponder.panHandlers}
    >
      {/* Background Track */}
      <View
        pointerEvents="none"
        style={[styles.track, { height: trackHeight, backgroundColor: maximumTrackTintColor }]}
      >
        {/* Filled Minimum Track */}
        <View
          pointerEvents="none"
          style={[
            styles.filledTrack,
            {
              width: `${(progressRatio * 100).toFixed(2)}%`,
              height: trackHeight,
              backgroundColor: minimumTrackTintColor,
            },
          ]}
        />
      </View>

      {/* Draggable Thumb */}
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          {
            left: `${(progressRatio * 100).toFixed(2)}%`,
            width: thumbSize,
            height: thumbSize,
            borderRadius: thumbSize / 2,
            backgroundColor: thumbTintColor,
            marginLeft: -thumbSize / 2,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 36,
    justifyContent: 'center',
    width: '100%',
  },
  track: {
    borderRadius: 3,
    width: '100%',
    overflow: 'hidden',
  },
  filledTrack: {
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
});

