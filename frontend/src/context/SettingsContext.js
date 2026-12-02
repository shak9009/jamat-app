import React, { createContext, useState, useEffect, useContext } from 'react';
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
    // Ensure background 2-min pre-Azan OS notifications stay scheduled for all roles at startup
    scheduleAzanNotifications().catch(() => {});
  }, []);

  return (
    <SettingsContext.Provider value={{ globalSettings, refreshSettings: fetchSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => useContext(SettingsContext);
