import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from '../styles/SwipePageView.styles';

/**
 * Wraps a Mushaf page view so a single-finger horizontal drag smoothly
 * slides and turns to the previous or next page without blocking taps,
 * vertical scrolling, or two-finger pinch-to-zoom.
 */
export default function SwipePageView({
  canGoPrev = false,
  canGoNext = false,
  onPrevPage,
  onNextPage,
  prevLabel = 'Prev Page',
  nextLabel = 'Next Page',
  disabled = false,
  style,
  children,
}) {
  const { width: windowWidth } = useWindowDimensions();
  const translateX = useRef(new Animated.Value(0)).current;
  const isAnimatingRef = useRef(false);
  const [dragDirection, setDragDirection] = useState(null); // 'prev' | 'next' | null

  const stateRef = useRef({
    canGoPrev,
    canGoNext,
    onPrevPage,
    onNextPage,
    disabled,
    windowWidth,
  });
  stateRef.current = {
    canGoPrev,
    canGoNext,
    onPrevPage,
    onNextPage,
    disabled,
    windowWidth,
  };

  const resetPosition = () => {
    setDragDirection(null);
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      tension: 120,
      friction: 14,
    }).start();
  };

  const triggerTurn = (direction) => {
    const { onPrevPage: prevCb, onNextPage: nextCb, windowWidth: w } = stateRef.current;
    const width = Math.max(280, w);
    isAnimatingRef.current = true;
    setDragDirection(null);

    const exitTo = direction === 'next' ? -width * 0.42 : width * 0.42;
    const enterFrom = direction === 'next' ? width * 0.28 : -width * 0.28;

    Animated.timing(translateX, {
      toValue: exitTo,
      duration: 110,
      useNativeDriver: true,
    }).start(() => {
      if (direction === 'next') {
        nextCb?.();
      } else {
        prevCb?.();
      }
      translateX.setValue(enterFrom);
      Animated.spring(translateX, {
        toValue: 0,
        useNativeDriver: true,
        tension: 110,
        friction: 14,
      }).start(() => {
        isAnimatingRef.current = false;
      });
    });
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (evt, gestureState) => {
          const { disabled: isDis } = stateRef.current;
          if (isDis || isAnimatingRef.current) return false;
          const touchCount = evt.nativeEvent?.touches?.length || 1;
          if (touchCount >= 2) return false;
          const absDx = Math.abs(gestureState.dx);
          const absDy = Math.abs(gestureState.dy);
          return absDx > 14 && absDx > absDy * 1.25;
        },
        onPanResponderGrant: () => {
          translateX.stopAnimation();
        },
        onPanResponderMove: (evt, gestureState) => {
          const { canGoPrev: hasPrev, canGoNext: hasNext } = stateRef.current;
          const touchCount = evt.nativeEvent?.touches?.length || 1;
          if (touchCount >= 2) {
            resetPosition();
            return;
          }
          const dx = gestureState.dx;
          if (dx < 0) {
            translateX.setValue(hasNext ? dx : dx * 0.24);
            if (dx < -22) setDragDirection('next');
          } else {
            translateX.setValue(hasPrev ? dx : dx * 0.24);
            if (dx > 22) setDragDirection('prev');
          }
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, gestureState) => {
          const { canGoPrev: hasPrev, canGoNext: hasNext, windowWidth: w } = stateRef.current;
          const threshold = Math.min(72, Math.max(46, w * 0.16));
          const { dx, vx } = gestureState;

          if ((dx < -threshold || (dx < -24 && vx < -0.35)) && hasNext) {
            triggerTurn('next');
          } else if ((dx > threshold || (dx > 24 && vx > 0.35)) && hasPrev) {
            triggerTurn('prev');
          } else {
            resetPosition();
          }
        },
        onPanResponderTerminate: () => {
          resetPosition();
        },
      }),
    [translateX]
  );

  const pageOpacity = translateX.interpolate({
    inputRange: [-windowWidth * 0.5, 0, windowWidth * 0.5],
    outputRange: [0.65, 1, 0.65],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.container, style]} {...panResponder.panHandlers}>
      <Animated.View
        style={[
          styles.animatedPage,
          {
            opacity: pageOpacity,
            transform: [{ translateX }],
          },
        ]}
      >
        {children}
      </Animated.View>

      {dragDirection === 'prev' && (
        <View
          pointerEvents="none"
          style={[styles.dragCuePill, styles.dragCueLeft]}
        >
          <Ionicons name="chevron-back" size={14} color="#ffd700" />
          <Text style={styles.dragCueText}>
            {canGoPrev ? prevLabel : 'First Page'}
          </Text>
        </View>
      )}

      {dragDirection === 'next' && (
        <View
          pointerEvents="none"
          style={[styles.dragCuePill, styles.dragCueRight]}
        >
          <Text style={styles.dragCueText}>
            {canGoNext ? nextLabel : 'Last Page'}
          </Text>
          <Ionicons name="chevron-forward" size={14} color="#ffd700" />
        </View>
      )}
    </View>
  );
}
