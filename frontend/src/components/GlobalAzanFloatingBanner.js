import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import styles from '../styles/GlobalAzanFloatingBanner.styles';
import { Ionicons } from '@expo/vector-icons';
import {
  isAzanAudioPlaying,
  getAzanRemainingSeconds,
  subscribeAzanState,
  stopAzanSound,
  AZAN_DURATION_SECONDS,
} from '../services/AzanAlertService';
import Toast from 'react-native-toast-message';

export default function GlobalAzanFloatingBanner() {
  const [isPlaying, setIsPlaying] = useState(isAzanAudioPlaying());
  const [remainingSeconds, setRemainingSeconds] = useState(getAzanRemainingSeconds() || AZAN_DURATION_SECONDS);

  useEffect(() => {
    const unsub = subscribeAzanState(({ isPlaying, remainingSeconds: secs }) => {
      setIsPlaying(isPlaying);
      if (typeof secs === 'number') {
        setRemainingSeconds(secs);
      }
    });
    return unsub;
  }, []);

  const handleStop = async () => {
    await stopAzanSound();
    Toast.show({
      type: 'info',
      text1: 'Azaan Stopped',
      text2: 'Azaan voice playback silenced.',
      position: 'top',
    });
  };

  if (!isPlaying) {
    return null;
  }

  return (
    <View style={styles.floatingContainer} pointerEvents="box-none">
      <View style={styles.bannerCard}>
        <View style={styles.leftSection}>
          <View style={styles.iconCircle}>
            <Ionicons name="volume-high" size={22} color="#fff" />
          </View>
          <View style={styles.textContainer}>
            <Text style={styles.title}>Azaan Playing...</Text>
            <Text style={styles.subtitle}>
              Auto-stops in {remainingSeconds}s
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.stopButton}
          onPress={handleStop}
          activeOpacity={0.8}
        >
          <Ionicons name="stop-circle" size={18} color="#fff" style={{ marginRight: 6 }} />
          <Text style={styles.stopButtonText}>TURN OFF</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
