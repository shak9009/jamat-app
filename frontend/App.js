import 'react-native-get-random-values';
import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from './src/context/AuthContext';
import { SettingsProvider } from './src/context/SettingsContext';
import { RefreshProvider, useRefresh } from './src/context/RefreshContext';
import RootNavigator from './src/navigation/RootNavigator';
import { useFonts } from 'expo-font';
import { Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';
import * as Updates from 'expo-updates';
import ErrorBoundary from './src/components/ErrorBoundary';
import GlobalAzanFloatingBanner from './src/components/GlobalAzanFloatingBanner';
import ChatNotificationWatcher from './src/components/ChatNotificationWatcher';
import { AzanAlertPopup } from './src/components/AzanAlertModal';
import {
  initializeNotifications,
  scheduleAzanNotifications,
  subscribeAzanNotificationEvents,
} from './src/services/NotificationService';
import {
  playAzanSound,
  isAzanAudioPlaying,
  getAzanAlertEnabled,
  checkAndTriggerEarliestAzan,
  markAzanPrayerAlerted,
  syncNativeAzanState,
  subscribeNativeAzanEvents,
} from './src/services/AzanAlertService';

import Toast from 'react-native-toast-message';

function AppContent() {
  const { refreshKey } = useRefresh();

  return (
    <ErrorBoundary title="App Navigation Error">
      <AuthProvider key={`auth-${refreshKey}`}>
        <SettingsProvider key={`settings-${refreshKey}`}>
          <ChatNotificationWatcher />
          <RootNavigator key={`nav-${refreshKey}`} />
        </SettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default function App() {
  const [activeAzanAlert, setActiveAzanAlert] = useState(null);

  const [fontsLoaded, fontError] = useFonts({
    Amiri_400Regular,
    Amiri_700Bold,
    'IndoPak-Nastaleeq': require('./assets/fonts/IndoPak-Nastaleeq.ttf'),
    'IndoPak': require('./assets/fonts/IndoPak-Nastaleeq.ttf'),
    'IndoPak-DigitalKhatt': require('./assets/fonts/IndoPak-DigitalKhatt.ttf'),
    'Amiri-Regular': require('./assets/fonts/Amiri-Regular.ttf'),
    'ArabQuranIslamic140-K7n4W': require('./assets/fonts/ArabQuranIslamic140-K7n4W.ttf'),
    'ArabQuranIslamic140-vnmnZ': require('./assets/fonts/ArabQuranIslamic140-vnmnZ.ttf'),
    'ArabQuranIslamic': require('./assets/fonts/ArabQuranIslamic140-K7n4W.ttf'),
    'JameelNooriNastaleeq': require('./assets/fonts/JameelNooriNastaleeq.ttf'),
  });

  useEffect(() => {
    let isMounted = true;
    async function checkForOtaUpdate() {
      if (__DEV__ || !Updates?.isEnabled) return;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (isMounted && result?.isAvailable) {
          await Updates.fetchUpdateAsync();
          if (isMounted) {
            await Updates.reloadAsync();
          }
        }
      } catch (err) {
        console.warn('[OTA] Update check skipped:', err?.message);
      }
    }
    checkForOtaUpdate();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    initializeNotifications()
      .then(() => scheduleAzanNotifications().catch(() => {}))
      .catch(() => {});

    const unsubscribe = subscribeAzanNotificationEvents(async (alertData) => {
      if (!alertData) return;
      setActiveAzanAlert(alertData);
      if (!alertData.isTest) {
        await markAzanPrayerAlerted(alertData.prayerName);
      }
      try {
        const enabled = alertData.isTest ? true : await getAzanAlertEnabled();
        if (enabled && !isAzanAudioPlaying()) {
          await playAzanSound({ alertMeta: alertData });
        }
      } catch (err) {
        console.warn('[Azan] Failed to start Azan playback:', err?.message);
      }
    });

    const unsubNative = subscribeNativeAzanEvents((nativeAlert) => {
      if (nativeAlert) {
        setActiveAzanAlert((prev) => prev || nativeAlert);
      }
    });

    syncNativeAzanState((nativeAlert) => {
      if (nativeAlert) setActiveAzanAlert(nativeAlert);
    }).catch(() => {});

    const runWindowCheck = async () => {
      try {
        const cachedRaw = await AsyncStorage.getItem('cache_masjids_v1');
        if (!cachedRaw) return;
        const masjids = JSON.parse(cachedRaw);
        if (!Array.isArray(masjids) || masjids.length === 0) return;
        await checkAndTriggerEarliestAzan(masjids, (alertData) => {
          if (alertData) setActiveAzanAlert(alertData);
        });
      } catch (_) {}
    };

    runWindowCheck();
    const interval = setInterval(runWindowCheck, 25000);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncNativeAzanState((nativeAlert) => {
          if (nativeAlert) setActiveAzanAlert(nativeAlert);
        }).catch(() => {});
        runWindowCheck();
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
      if (typeof unsubNative === 'function') unsubNative();
      clearInterval(interval);
      appStateSub?.remove?.();
    };
  }, []);

  if (!fontsLoaded && !fontError) {
    return (
      <View style={{ flex: 1, backgroundColor: '#ffffff', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#1b6b3c" />
      </View>
    );
  }

  return (
    <ErrorBoundary title="Application Error">
      <RefreshProvider>
        <AppContent />
        <AzanAlertPopup
          visible={!!activeAzanAlert}
          alertData={activeAzanAlert}
          onClose={() => setActiveAzanAlert(null)}
        />
        <GlobalAzanFloatingBanner />
        <Toast />
      </RefreshProvider>
    </ErrorBoundary>
  );
}
