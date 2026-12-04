import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabaseClient';
import { scheduleAzanNotifications } from '../services/NotificationService';

const SettingsContext = createContext({});
const SETTINGS_CACHE_KEY = 'cache_app_settings_v1';

export const SettingsProvider = ({ children }) => {
  const [globalSettings, setGlobalSettings] = useState({
    app_name: 'JamaitApp',
    splash_text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    logo_url: null
  });
  const lastScheduleSyncRef = useRef(0);

  const fetchSettings = async () => {
    try {
      const cached = await AsyncStorage.getItem(SETTINGS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          setGlobalSettings(parsed);
        }
      }
    } catch (_) {}

    try {
      const { data: docSnap, error } = await supabase
        .from('app_settings')
        .select('*')
        .eq('id', '1')
        .single();

      if (!error && docSnap) {
        const nextSettings = { id: docSnap.id, ...docSnap };
        setGlobalSettings(nextSettings);
        AsyncStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(nextSettings)).catch(() => {});
      }
    } catch (err) {
      console.warn('Error fetching global settings:', err);
    }
  };

  useEffect(() => {
    fetchSettings();
    // Ensure background pre-Azan OS notifications stay scheduled for all roles at startup
    lastScheduleSyncRef.current = Date.now();
    scheduleAzanNotifications().catch(() => {});

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const now = Date.now();
        if (now - lastScheduleSyncRef.current >= 60 * 1000) {
          lastScheduleSyncRef.current = now;
          scheduleAzanNotifications().catch(() => {});
        }
      }
    });

    return () => {
      try {
        appStateSub?.remove?.();
      } catch (_) {}
    };
  }, []);

  return (
    <SettingsContext.Provider value={{ globalSettings, refreshSettings: fetchSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => useContext(SettingsContext);
