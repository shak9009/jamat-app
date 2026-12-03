import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from '../styles/SwipePageView.styles';

const PAPER_GUIDE_ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/**
 * 3D Book Page-Turn wrapper for Mushaf pages.
 * Defaults to authentic RTL Quran direction:
 * - Dragging toward the right (dx > 0) turns to Next Page like flipping a physical Quran page.
 * - Dragging toward the left (dx < 0) flips back to Previous Page.
 */
const SwipePageView = forwardRef(function SwipePageView(
  {
    canGoPrev = false,
    canGoNext = false,
    onPrevPage,
    onNextPage,
    prevLabel = 'Prev Page',
    nextLabel = 'Next Page',
    rtl = true,
    disabled = false,
    style,
    children,
  },
  ref
) {
  const { width: windowWidth } = useWindowDimensions();
  const dragAnim = useRef(new Animated.Value(0)).current;
  const isAnimatingRef = useRef(false);
  const [dragDirection, setDragDirection] = useState(null); // 'prev' | 'next' | null

  const stateRef = useRef({
    canGoPrev,
    canGoNext,
    onPrevPage,
    onNextPage,
    rtl,
    disabled,
    windowWidth,
  });
  stateRef.current = {
    canGoPrev,
    canGoNext,
    onPrevPage,
    onNextPage,
    rtl,
    disabled,
    windowWidth,
  };

  const resetPosition = () => {
    setDragDirection(null);
    Animated.spring(dragAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 125,
      friction: 15,
    }).start();
  };

  const triggerTurn = (direction) => {
    const {
      onPrevPage: prevCb,
      onNextPage: nextCb,
      canGoPrev: hasPrev,
      canGoNext: hasNext,
      rtl: isRtl,
      windowWidth: w,
    } = stateRef.current;
    if (isAnimatingRef.current) return;
    if (direction === 'next' && !hasNext) {
      resetPosition();
      return;
    }
    if (direction === 'prev' && !hasPrev) {
      resetPosition();
      return;
    }

    const width = Math.max(280, w);
    isAnimatingRef.current = true;
    setDragDirection(null);

    // Physical sign of motion across the screen
    const sign = isRtl
      ? direction === 'next'
        ? 1
        : -1
      : direction === 'next'
      ? -1
      : 1;

    const exitTo = sign * width * 0.92;
    const enterFrom = -sign * width * 0.24;

    Animated.timing(dragAnim, {
      toValue: exitTo,
      duration: 185,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      if (direction === 'next') {
        nextCb?.();
      } else {
        prevCb?.();
      }
      dragAnim.setValue(enterFrom);
      Animated.timing(dragAnim, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        isAnimatingRef.current = false;
      });
    });
  };

  useImperativeHandle(ref, () => ({
    turnNext: () => triggerTurn('next'),
    turnPrev: () => triggerTurn('prev'),
  }));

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
          dragAnim.stopAnimation();
        },
        onPanResponderMove: (evt, gestureState) => {
          const { canGoPrev: hasPrev, canGoNext: hasNext, rtl: isRtl } = stateRef.current;
          const touchCount = evt.nativeEvent?.touches?.length || 1;
          if (touchCount >= 2) {
            resetPosition();
            return;
          }
          const dx = gestureState.dx;
          const intent = isRtl
            ? dx >= 0
              ? 'next'
              : 'prev'
            : dx <= 0
            ? 'next'
            : 'prev';
          const allowed = intent === 'next' ? hasNext : hasPrev;
          dragAnim.setValue(allowed ? dx : dx * 0.22);

          if (Math.abs(dx) > 22) {
            setDragDirection(intent);
          } else {
            setDragDirection(null);
          }
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, gestureState) => {
          const {
            canGoPrev: hasPrev,
            canGoNext: hasNext,
            rtl: isRtl,
            windowWidth: w,
          } = stateRef.current;
          const threshold = Math.min(72, Math.max(44, w * 0.15));
          const { dx, vx } = gestureState;

          const intent = isRtl
            ? dx >= 0
              ? 'next'
              : 'prev'
            : dx <= 0
            ? 'next'
            : 'prev';

          const movedEnough =
            Math.abs(dx) > threshold ||
            (Math.abs(dx) > 22 && Math.abs(vx) > 0.35 && Math.sign(dx) === Math.sign(vx));

          if (movedEnough && intent === 'next' && hasNext) {
            triggerTurn('next');
          } else if (movedEnough && intent === 'prev' && hasPrev) {
            triggerTurn('prev');
          } else {
            resetPosition();
          }
        },
        onPanResponderTerminate: () => {
          resetPosition();
        },
      }),
    [dragAnim]
  );

  const w = Math.max(280, windowWidth);

  const pageOpacity = dragAnim.interpolate({
    inputRange: [-w, -w * 0.65, 0, w * 0.65, w],
    outputRange: [0.18, 0.86, 1, 0.86, 0.18],
    extrapolate: 'clamp',
  });

  const rotateY = dragAnim.interpolate({
    inputRange: [-w, -w * 0.45, 0, w * 0.45, w],
    outputRange: ['-52deg', '-22deg', '0deg', '22deg', '52deg'],
    extrapolate: 'clamp',
  });

  const pageScale = dragAnim.interpolate({
    inputRange: [-w, 0, w],
    outputRange: [0.91, 1, 0.91],
    extrapolate: 'clamp',
  });

  const translatePageX = dragAnim.interpolate({
    inputRange: [-w, 0, w],
    outputRange: [-w * 0.85, 0, w * 0.85],
    extrapolate: 'clamp',
  });

  const underPageOpacity = dragAnim.interpolate({
    inputRange: [-w, -6, 0, 6, w],
    outputRange: [1, 0.85, 0, 0.85, 1],
    extrapolate: 'clamp',
  });

  const foldShadowOpacity = dragAnim.interpolate({
    inputRange: [-w, -w * 0.35, 0, w * 0.35, w],
    outputRange: [0.16, 0.1, 0, 0.1, 0.16],
    extrapolate: 'clamp',
  });

  const spineShadowOpacity = dragAnim.interpolate({
    inputRange: [-w, 0, w],
    outputRange: [0.05, 0.25, 0.05],
    extrapolate: 'clamp',
  });

  const showRightSideCue =
    (rtl && dragDirection === 'next') || (!rtl && dragDirection === 'prev');

  return (
    <View style={[styles.container, style]} {...panResponder.panHandlers}>
      {/* Under-page paper layer revealed as top page lifts and flips */}
      <Animated.View
        pointerEvents="none"
        style={[styles.underPageBackdrop, { opacity: underPageOpacity }]}
      >
        <View style={styles.underPageInnerBorder}>
          {PAPER_GUIDE_ROWS.map((row) => (
            <View key={row} style={styles.underPageRule} />
          ))}
        </View>
        <Animated.View
          style={[styles.spineFoldShadow, { opacity: spineShadowOpacity }]}
        />
      </Animated.View>

      {/* Active 3D Book Sheet */}
      <Animated.View
        style={[
          styles.animatedPage,
          {
            opacity: pageOpacity,
            transform: [
              { perspective: 1150 },
              { translateX: translatePageX },
              { rotateY },
              { scale: pageScale },
            ],
          },
        ]}
      >
        {children}

        {/* Tactile book spine edge & fold shading during drag */}
        <Animated.View
          pointerEvents="none"
          style={[styles.curlShadowOverlay, { opacity: foldShadowOpacity }]}
        />
        <View pointerEvents="none" style={styles.bookSpineEdge} />
      </Animated.View>

      {dragDirection && (
        <View
          pointerEvents="none"
          style={[
            styles.dragCuePill,
            showRightSideCue ? styles.dragCueLeft : styles.dragCueRight,
          ]}
        >
          {dragDirection === 'prev' && (
            <Ionicons name="chevron-back" size={14} color="#ffd700" />
          )}
          <Text style={styles.dragCueText}>
            {dragDirection === 'next'
              ? canGoNext
                ? nextLabel
                : 'Last Page'
              : canGoPrev
              ? prevLabel
              : 'First Page'}
          </Text>
          {dragDirection === 'next' && (
            <Ionicons name="chevron-forward" size={14} color="#ffd700" />
          )}
        </View>
      )}
    </View>
  );
});

export default SwipePageView;
