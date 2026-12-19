import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  Alert,
  RefreshControl,
  Image,
  Modal,
  Linking,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';
import { URDU_FONT_FAMILY } from '../../constants/fonts';
import { uploadImageToSupabase } from '../../services/imageUploadService';
import { API_URL } from '../../config/apiConfig';
import {
  exportRukuniyatExcel,
  exportRukuniyatPdf,
  exportRukuniyatIdCardPdf,
} from '../../services/rukuniyatExportService';
import RukuniyatIdCardModal, {
  RukuniyatIdCard,
} from '../../components/RukuniyatIdCardModal';
import styles from '../../styles/RukuniyatScreen.styles';

const PAGE_SIZE = 10; // Strict 10 rows per page in Master Admin (crash-proof at 1,00,000+ rows)
const MAX_EXCEL_EXPORT = 1200; // 20 exact printed pages x 60 members/page
const MAX_PDF_EXPORT = 1200; // 20 pages x EXACTLY 60 records/page
const LOCAL_EXTRAS_KEY = 'rukuniyat_local_extras_v1';
const CACHE_META_KEY = 'rukuniyat_screen_cache_v3';

const DEFAULT_CONFIG = {
  enabled: false,
  schedule_enabled: false,
  start_at: null,
  end_at: null,
  fee: 100, // Strictly paid (no free registrations)
  upi_id: '',
  title: 'Buy Rukuniyat',
  note: 'Coming Soon',
};

// Module-level memory cache so reopening the Rukuniyat screen/tab NEVER reloads repeatedly
const memoryCache = {
  byRoleKey: {},
};

function formatIndianNumber(n) {
  return (Number(n) || 0).toLocaleString('en-IN');
}

function isMissingTableError(error) {
  if (!error) return false;
  const msg = String(error.message || error.details || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function isMissingColumnError(error) {
  if (!error) return false;
  const msg = String(error.message || error.details || '').toLowerCase();
  return error.code === 'PGRST204' || error.code === '42703' || msg.includes('column');
}

function formatAadhaarGrouped(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 12);
  if (digits.length === 12) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  }
  return String(raw || '-');
}

function formatShortDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeShort(iso) {
  if (!iso) return 'Not Set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not Set';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusColors(status) {
  const key = String(status || 'pending').toLowerCase();
  if (key === 'approved' || key === 'verified') {
    return { bg: '#dcfce7', text: '#166534' };
  }
  if (key === 'rejected') {
    return { bg: '#fee2e2', text: '#991b1b' };
  }
  return { bg: '#fef3c7', text: '#92400e' };
}

function evaluateWindowState(cfg, nowDate = new Date()) {
  if (!cfg?.enabled) {
    return { isOpen: false, state: 'disabled', label: 'COMING SOON', detail: 'Currently disabled by Master Admin.' };
  }
  if (!cfg.schedule_enabled) {
    return { isOpen: true, state: 'open', label: 'OPEN', detail: 'Open for User & Admin registrations.' };
  }
  const nowMs = nowDate.getTime();
  const startMs = cfg.start_at ? new Date(cfg.start_at).getTime() : null;
  const endMs = cfg.end_at ? new Date(cfg.end_at).getTime() : null;

  if (startMs && nowMs < startMs) {
    return {
      isOpen: false,
      state: 'scheduled',
      label: 'SCHEDULED',
      detail: `Opens on ${formatDateTimeShort(cfg.start_at)}`,
    };
  }
  if (endMs && nowMs > endMs) {
    return {
      isOpen: false,
      state: 'ended',
      label: 'CLOSED',
      detail: `Window closed on ${formatDateTimeShort(cfg.end_at)}`,
    };
  }
  return {
    isOpen: true,
    state: 'open',
    label: 'OPEN',
    detail: endMs
      ? `Open until ${formatDateTimeShort(cfg.end_at)}`
      : 'Scheduled window is currently open.',
  };
}

function buildSearchFilter(rawQuery) {
  const clean = String(rawQuery || '')
    .trim()
    .replace(/[,()%*\\]/g, '');
  if (!clean) return null;
  const p = `%${clean}%`;
  return `name.ilike.${p},phone.ilike.${p},aadhaar.ilike.${p},door_no.ilike.${p},area.ilike.${p},status.ilike.${p}`;
}

export default function RukuniyatScreen() {
  const { user, role } = useAuth();
  const isMasterAdmin = role === 'master_admin';
  const cacheKey = `${role || 'user'}:${user?.id || 'anon'}`;
  const cached = memoryCache.byRoleKey[cacheKey];

  const [config, setConfig] = useState(() => cached?.config || DEFAULT_CONFIG);
  const [donationDetails, setDonationDetails] = useState(() => cached?.donationDetails || null);
  const [loading, setLoading] = useState(() => !cached);
  const [pageLoading, setPageLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);

  // Records & Strict 10/page Pagination
  const [records, setRecords] = useState(() => cached?.records || []);
  const [page, setPage] = useState(() => cached?.page || 1);
  const [stats, setStats] = useState(
    () => cached?.stats || { total: 0, pending: 0, approved: 0, rejected: 0, matching: 0 }
  );
  const [searchQuery, setSearchQuery] = useState(() => cached?.searchQuery || '');
  const [debouncedQuery, setDebouncedQuery] = useState(() => cached?.searchQuery || '');
  const [localExtrasMap, setLocalExtrasMap] = useState({});

  // Identity Card Modal
  const [selectedCardRecord, setSelectedCardRecord] = useState(null);

  // User & Admin Form State (Master Admin does NOT submit form; strictly own registered account only!)
  const lockedAccountName = !isMasterAdmin ? String(user?.name || '').trim() : '';
  const lockedAccountPhone = !isMasterAdmin ? String(user?.phone || '').replace(/\D/g, '').slice(0, 10) : '';
  const [name, setName] = useState(lockedAccountName);
  const [phone, setPhone] = useState(lockedAccountPhone);
  const [aadhaar, setAadhaar] = useState('');
  const [doorNo, setDoorNo] = useState('');
  const [area, setArea] = useState('');
  const [photo, setPhoto] = useState(null); // { uri, base64, mimeType, fileName }
  const [submitting, setSubmitting] = useState(false);

  // Payment Gateway Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [gatewayInfo, setGatewayInfo] = useState({ configured: false, gateway: 'upi_manual' });

  // Master Admin Config Draft State
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftScheduleEnabled, setDraftScheduleEnabled] = useState(false);
  const [draftStartAt, setDraftStartAt] = useState(() => new Date());
  const [draftEndAt, setDraftEndAt] = useState(() => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  const [draftFee, setDraftFee] = useState('100');
  const [draftUpiId, setDraftUpiId] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [pickerState, setPickerState] = useState(null); // { target: 'start'|'end', mode: 'date'|'time' }
  const [exportingType, setExportingType] = useState(null);
  const [downloadingCard, setDownloadingCard] = useState(false);

  const searchMountedRef = useRef(false);

  const urduStyle = useMemo(
    () => ({
      fontFamily: URDU_FONT_FAMILY,
      fontWeight: 'normal',
      writingDirection: 'rtl',
      includeFontPadding: true,
    }),
    []
  );

  const syncDraftFromConfig = useCallback((cfg) => {
    setDraftEnabled(Boolean(cfg?.enabled));
    setDraftScheduleEnabled(Boolean(cfg?.schedule_enabled));
    setDraftStartAt(cfg?.start_at ? new Date(cfg.start_at) : new Date());
    setDraftEndAt(
      cfg?.end_at ? new Date(cfg.end_at) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    );
    setDraftFee(String(Math.max(1, Number(cfg?.fee) || 100)));
    setDraftUpiId(String(cfg?.upi_id || ''));
  }, []);

  // Keep own account details locked to logged-in user profile
  useEffect(() => {
    if (!isMasterAdmin) {
      if (lockedAccountName) setName(lockedAccountName);
      if (lockedAccountPhone.length === 10) setPhone(lockedAccountPhone);
    }
  }, [isMasterAdmin, lockedAccountName, lockedAccountPhone]);

  // Check if live Razorpay Payment Gateway is configured on backend
  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    fetch(`${API_URL}/api/payments/config`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        if (active && j?.success) {
          setGatewayInfo({ configured: Boolean(j.configured), gateway: j.gateway || 'upi_manual' });
        }
      })
      .catch(() => {})
      .finally(() => clearTimeout(t));
    return () => {
      active = false;
      clearTimeout(t);
      ctrl.abort();
    };
  }, []);

  const persistMemory = useCallback(
    (patch) => {
      const next = {
        ...(memoryCache.byRoleKey[cacheKey] || {}),
        ...patch,
        ts: Date.now(),
      };
      memoryCache.byRoleKey[cacheKey] = next;
    },
    [cacheKey]
  );

  // Sync local photo/payment fallback cache once
  useEffect(() => {
    AsyncStorage.getItem(LOCAL_EXTRAS_KEY)
      .then((raw) => {
        if (raw) setLocalExtrasMap(JSON.parse(raw) || {});
      })
      .catch(() => {});
  }, []);

  // Load config & stats ONCE (skip reloading when returning to screen if already cached!)
  const fetchStats = useCallback(async () => {
    if (!isMasterAdmin) return null;
    const [totalRes, pendingRes, approvedRes, rejectedRes] = await Promise.all([
      supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true }),
      supabase
        .from('rukuniyat_applications')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
      supabase
        .from('rukuniyat_applications')
        .select('id', { count: 'exact', head: true })
        .in('status', ['approved', 'verified']),
      supabase
        .from('rukuniyat_applications')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'rejected'),
    ]);
    return {
      total: totalRes.count || 0,
      pending: pendingRes.count || 0,
      approved: approvedRes.count || 0,
      rejected: rejectedRes.count || 0,
    };
  }, [isMasterAdmin]);

  const fetchPage = useCallback(
    async ({ targetPage = 1, queryText = '', withExactCount = false } = {}) => {
      const from = (targetPage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const orFilter = isMasterAdmin ? buildSearchFilter(queryText) : null;

      let query = supabase
        .from('rukuniyat_applications')
        .select('*', withExactCount ? { count: 'exact' } : undefined)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (!isMasterAdmin) {
        if (!user?.id) {
          setRecords([]);
          return { list: [], count: 0 };
        }
        query = query.eq('user_id', user.id);
      }
      if (orFilter) {
        query = query.or(orFilter);
      }

      const { data: rows, error, count } = await query;
      if (error) {
        if (isMissingTableError(error)) {
          setTableMissing(true);
          setRecords([]);
          return { list: [], count: 0 };
        }
        throw error;
      }

      setTableMissing(false);
      const list = Array.isArray(rows) ? rows : [];
      setRecords(list);
      setPage(targetPage);
      persistMemory({ records: list, page: targetPage, searchQuery: queryText });
      return { list, count };
    },
    [isMasterAdmin, user?.id, persistMemory]
  );

  const loadAll = useCallback(
    async ({ force = false } = {}) => {
      if (!force && memoryCache.byRoleKey[cacheKey]?.loadedOnce) {
        syncDraftFromConfig(memoryCache.byRoleKey[cacheKey].config);
        setLoading(false);
        return;
      }
      try {
        // Hydrate persisted AsyncStorage snapshot on first cold load
        if (!force) {
          const snapRaw = await AsyncStorage.getItem(`${CACHE_META_KEY}_${cacheKey}`).catch(
            () => null
          );
          if (snapRaw) {
            try {
              const snap = JSON.parse(snapRaw);
              if (snap?.config) setConfig(snap.config);
              if (snap?.stats) setStats(snap.stats);
              if (Array.isArray(snap?.records)) setRecords(snap.records);
              setLoading(false);
            } catch (_) {}
          }
        }

        const [settingsRes, donationRes] = await Promise.all([
          supabase
            .from('app_settings')
            .select('value')
            .eq('id', 'rukuniyat_config')
            .maybeSingle(),
          supabase
            .from('app_settings')
            .select('value')
            .eq('id', 'donation_details')
            .maybeSingle(),
        ]);

        const nextConfig =
          settingsRes?.data?.value && typeof settingsRes.data.value === 'object'
            ? {
                ...DEFAULT_CONFIG,
                ...settingsRes.data.value,
                enabled: Boolean(settingsRes.data.value.enabled),
                schedule_enabled: Boolean(settingsRes.data.value.schedule_enabled),
              }
            : DEFAULT_CONFIG;

        setConfig(nextConfig);
        syncDraftFromConfig(nextConfig);

        const nextDonation = donationRes?.data?.value || null;
        setDonationDetails(nextDonation);

        const [nextStats, pageRes] = await Promise.all([
          fetchStats(),
          fetchPage({
            targetPage: 1,
            queryText: debouncedQuery,
            withExactCount: Boolean(isMasterAdmin && debouncedQuery.trim()),
          }),
        ]);

        const finalStats = nextStats
          ? {
              ...nextStats,
              matching:
                typeof pageRes?.count === 'number' ? pageRes.count : nextStats.total,
            }
          : {
              total: pageRes?.list?.length || 0,
              pending: 0,
              approved: 0,
              rejected: 0,
              matching: pageRes?.list?.length || 0,
            };

        setStats(finalStats);
        persistMemory({
          loadedOnce: true,
          config: nextConfig,
          donationDetails: nextDonation,
          stats: finalStats,
          records: pageRes?.list || [],
          page: 1,
          searchQuery: debouncedQuery,
        });

        AsyncStorage.setItem(
          `${CACHE_META_KEY}_${cacheKey}`,
          JSON.stringify({
            config: nextConfig,
            stats: finalStats,
            records: pageRes?.list || [],
          })
        ).catch(() => {});
      } catch (err) {
        console.warn('Rukuniyat load warning:', err?.message || err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey, debouncedQuery, fetchPage, fetchStats, isMasterAdmin, persistMemory, syncDraftFromConfig]
  );

  // Run ONLY ONCE per mount (uses memoryCache so tab/screen revisits show ZERO loading spinner)
  useEffect(() => {
    loadAll({ force: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced server-side search (skips initial mount so zero duplicate fetch!)
  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return undefined;
    }
    const timer = setTimeout(async () => {
      setDebouncedQuery(searchQuery);
      if (!isMasterAdmin) return;
      setPageLoading(true);
      try {
        const res = await fetchPage({
          targetPage: 1,
          queryText: searchQuery,
          withExactCount: true,
        });
        setStats((prev) => {
          const updated = {
            ...prev,
            matching: typeof res?.count === 'number' ? res.count : prev.total,
          };
          persistMemory({ stats: updated, searchQuery });
          return updated;
        });
      } catch (err) {
        console.warn('Rukuniyat search warning:', err?.message);
      } finally {
        setPageLoading(false);
      }
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAll({ force: true });
  };

  const handlePageChange = async (nextPage) => {
    const totalPages = Math.max(1, Math.ceil(stats.matching / PAGE_SIZE));
    if (nextPage < 1 || nextPage > totalPages || pageLoading) return;
    setPageLoading(true);
    try {
      await fetchPage({ targetPage: nextPage, queryText: debouncedQuery, withExactCount: false });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Load Failed', text2: err?.message });
    } finally {
      setPageLoading(false);
    }
  };

  const handleSaveMasterConfig = async () => {
    if (!isMasterAdmin) return;
    if (draftScheduleEnabled && draftEndAt.getTime() <= draftStartAt.getTime()) {
      Alert.alert('Invalid Time Window', 'End date/time must be after Start date/time.');
      return;
    }
    const numericFee = Number(draftFee) || 0;
    if (numericFee < 1) {
      Alert.alert(
        'Fee Required',
        'Free registration is disabled. Please set a Rukuniyat fee of at least ₹1.'
      );
      return;
    }
    setSavingConfig(true);
    const nextConfig = {
      ...config,
      enabled: draftEnabled,
      schedule_enabled: draftScheduleEnabled,
      start_at: draftScheduleEnabled ? draftStartAt.toISOString() : null,
      end_at: draftScheduleEnabled ? draftEndAt.toISOString() : null,
      fee: numericFee,
      upi_id: draftUpiId.trim(),
      note: draftEnabled ? 'Open for applications' : 'Coming Soon',
    };
    try {
      const { error } = await supabase.from('app_settings').upsert(
        {
          id: 'rukuniyat_config',
          value: nextConfig,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) throw error;
      setConfig(nextConfig);
      persistMemory({ config: nextConfig });
      Toast.show({
        type: 'success',
        text1: 'Settings Saved',
        text2: nextConfig.enabled
          ? nextConfig.schedule_enabled
            ? 'Rukuniyat time window saved.'
            : 'Buy Rukuniyat is now OPEN.'
          : 'Set to Coming Soon (Disabled).',
      });
    } catch (err) {
      Alert.alert('Update Failed', err?.message || 'Could not save settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const onDateTimePicked = (_event, selectedDate) => {
    const current = pickerState;
    setPickerState(null);
    if (!selectedDate || !current) return;

    const base = current.target === 'start' ? new Date(draftStartAt) : new Date(draftEndAt);
    if (current.mode === 'date') {
      base.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate()
      );
    } else {
      base.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    }

    if (current.target === 'start') {
      setDraftStartAt(base);
    } else {
      setDraftEndAt(base);
    }
  };

  const pickMemberPhoto = async (useCamera = false) => {
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Needed', 'Allow camera access to capture a member photo.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Needed', 'Allow gallery access to choose a member photo.');
          return;
        }
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [3, 4],
            quality: 0.65,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [3, 4],
            quality: 0.65,
            base64: true,
          });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setPhoto({
          uri: asset.uri,
          base64: asset.base64,
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName || `rukuniyat-${Date.now()}.jpg`,
        });
      }
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Photo Error', text2: err?.message });
    }
  };

  const windowState = useMemo(() => evaluateWindowState(config), [config]);
  const isFormDisabled = !windowState.isOpen;

  const activeFee = Math.max(1, Number(config.fee) || 100);
  const alreadyRegistered = !isMasterAdmin && records.length > 0;

  const handleOpenPaymentPrompt = () => {
    if (alreadyRegistered) {
      Toast.show({
        type: 'info',
        text1: 'Already Registered',
        text2: 'Each user can register Rukuniyat only once.',
      });
      return;
    }
    if (isFormDisabled) {
      Toast.show({ type: 'info', text1: windowState.label, text2: windowState.detail });
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanAadhaar = aadhaar.replace(/\D/g, '');
    const cleanDoor = doorNo.trim();
    const cleanArea = area.trim();

    if (cleanName.length < 2) {
      Toast.show({ type: 'error', text1: 'Invalid Name', text2: 'Please enter full name.' });
      return;
    }
    if (cleanPhone.length !== 10) {
      Toast.show({ type: 'error', text1: 'Invalid Phone', text2: 'Enter a 10-digit mobile number.' });
      return;
    }
    if (cleanAadhaar.length !== 12) {
      Toast.show({ type: 'error', text1: 'Invalid Aadhaar', text2: 'Enter a 12-digit Aadhaar number.' });
      return;
    }
    if (!cleanDoor || !cleanArea) {
      Toast.show({ type: 'error', text1: 'Address Required', text2: 'Enter both Door No. and Area.' });
      return;
    }
    if (!photo?.uri) {
      Toast.show({ type: 'error', text1: 'Photo Required', text2: 'Please upload a member photo for your ID Card.' });
      return;
    }

    setPaymentRef('');
    setShowPaymentModal(true);
  };

  const handleOpenUpiApp = async () => {
    const upiId = config.upi_id || donationDetails?.upi_id || '';
    if (!upiId) {
      Toast.show({ type: 'info', text1: 'UPI Not Set', text2: 'Use bank details shown below or pay offline.' });
      return;
    }
    const url = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      'Shahar Jamaat-e-Ahle Hadees Kurnool'
    )}&am=${activeFee}&cu=INR&tn=${encodeURIComponent('Rukuniyat Registration')}`;
    try {
      await Linking.openURL(url);
    } catch (_) {
      Alert.alert('UPI App Not Found', `Pay ₹${activeFee} to UPI ID: ${upiId}`);
    }
  };

  const handleConfirmPaymentAndSubmit = async ({ payLater = false } = {}) => {
    if (alreadyRegistered) {
      Alert.alert('Already Registered', 'Each user can register Rukuniyat only once.');
      return;
    }
    if (!payLater && paymentRef.trim().length < 6) {
      Toast.show({
        type: 'error',
        text1: 'Payment Verification Required',
        text2: 'Enter your UPI / UTR Transaction ID (min 6 chars) after paying ₹' + activeFee,
      });
      return;
    }

    setSubmitting(true);
    try {
      // 0. Server-side duplicate check: ONE user = ONE Rukuniyat registration!
      if (user?.id) {
        const { data: existingRows } = await supabase
          .from('rukuniyat_applications')
          .select('id')
          .eq('user_id', user.id)
          .limit(1);
        if (Array.isArray(existingRows) && existingRows.length > 0) {
          setShowPaymentModal(false);
          Alert.alert(
            'Already Registered',
            'Your account has already completed Rukuniyat registration.'
          );
          await loadAll({ force: true });
          return;
        }
      }

      // 1. Upload member photo to Supabase Storage
      let uploadedPhotoUrl = null;
      if (photo?.base64 || photo?.uri) {
        try {
          const uploaded = await uploadImageToSupabase({
            uri: photo.uri,
            base64Image: photo.base64,
            fileName: photo.fileName,
            mimeType: photo.mimeType,
            folder: 'rukuniyat',
            bucket: 'images',
          });
          uploadedPhotoUrl = uploaded?.url || null;
        } catch (upErr) {
          console.warn('Photo upload fallback:', upErr?.message);
        }
      }

      const nowIso = new Date().toISOString();
      const isPaid = !payLater;
      // Paid -> immediately PAID & APPROVED (NO "pending"!). Only unpaid ("Pay Later") is pending!
      const finalStatus = isPaid ? 'approved' : 'pending';
      const finalPaymentStatus = isPaid ? 'paid' : 'pending';

      const basePayload = {
        user_id: user?.id || null,
        name: name.trim(),
        phone: phone.replace(/\D/g, ''),
        aadhaar: aadhaar.replace(/\D/g, ''),
        door_no: doorNo.trim(),
        area: area.trim(),
        status: finalStatus,
      };
      const extendedPayload = {
        ...basePayload,
        photo_url: uploadedPhotoUrl,
        payment_status: finalPaymentStatus,
        payment_amount: activeFee,
        payment_ref: isPaid ? paymentRef.trim() : null,
      };

      let { data, error } = await supabase
        .from('rukuniyat_applications')
        .insert([extendedPayload])
        .select()
        .single();

      if (error && isMissingColumnError(error)) {
        const retry = await supabase
          .from('rukuniyat_applications')
          .insert([basePayload])
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        if (error.code === '23505') {
          setShowPaymentModal(false);
          Alert.alert('Already Registered', 'Each user account can register Rukuniyat only once.');
          await loadAll({ force: true });
          return;
        }
        if (isMissingTableError(error)) {
          Alert.alert('Setup Required', 'Buy Rukuniyat database setup is pending.');
          return;
        }
        throw error;
      }

      const insertedRow = {
        ...(data || extendedPayload),
        created_at: data?.created_at || nowIso,
        photo_url: data?.photo_url || uploadedPhotoUrl || photo?.uri || null,
        payment_status: finalPaymentStatus,
        payment_amount: activeFee,
        payment_ref: isPaid ? paymentRef.trim() : null,
        status: finalStatus,
      };

      if (insertedRow?.id) {
        const nextExtras = {
          ...localExtrasMap,
          [insertedRow.id]: {
            photo_url: insertedRow.photo_url,
            payment_status: insertedRow.payment_status,
            payment_amount: insertedRow.payment_amount,
            payment_ref: insertedRow.payment_ref,
          },
        };
        setLocalExtrasMap(nextExtras);
        AsyncStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(nextExtras)).catch(() => {});
      }

      setShowPaymentModal(false);
      setAadhaar('');
      setDoorNo('');
      setArea('');
      setPhoto(null);
      setPaymentRef('');

      setRecords([insertedRow]);
      persistMemory({ records: [insertedRow] });
      setSelectedCardRecord(insertedRow);

      Toast.show({
        type: 'success',
        text1: isPaid ? 'Payment Complete • Approved!' : 'Saved (Payment Pending)',
        text2: isPaid
          ? 'Your Rukuniyat Identity Card is ready.'
          : 'Complete payment to approve your registration.',
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Submission Failed',
        text2: err?.message || 'Could not submit Rukuniyat.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (recordId, nextStatus) => {
    if (!isMasterAdmin) return;
    try {
      const { error } = await supabase
        .from('rukuniyat_applications')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', recordId);
      if (error) throw error;
      const nextList = records.map((r) => (r.id === recordId ? { ...r, status: nextStatus } : r));
      setRecords(nextList);
      persistMemory({ records: nextList });
      const freshStats = await fetchStats();
      if (freshStats) {
        setStats((prev) => ({ ...prev, ...freshStats }));
        persistMemory({ stats: { ...stats, ...freshStats } });
      }
      Toast.show({
        type: 'success',
        text1: 'Status Updated',
        text2: `Marked as ${nextStatus.toUpperCase()}.`,
      });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Update Failed', text2: err?.message });
    }
  };

  const handleExport = async (type) => {
    if (!isMasterAdmin) return;
    if (stats.matching === 0 && records.length === 0) {
      Toast.show({ type: 'info', text1: 'No Records', text2: 'Nothing to export yet.' });
      return;
    }

    setExportingType(type);
    try {
      if (type === 'excel') {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token || null;

        // ALWAYS fetch full matching data chunks (never only the 10-row page!)
        const orFilter = buildSearchFilter(debouncedQuery);
        const fullRows = [];
        const chunkSize = 600;
        for (let off = 0; off < MAX_EXCEL_EXPORT; off += chunkSize) {
          let q = supabase
            .from('rukuniyat_applications')
            .select('*')
            .order('created_at', { ascending: false })
            .range(off, Math.min(MAX_EXCEL_EXPORT, off + chunkSize) - 1);
          if (orFilter) q = q.or(orFilter);
          const { data, error } = await q;
          if (error) throw error;
          if (!Array.isArray(data) || data.length === 0) break;
          fullRows.push(...data);
          if (data.length < chunkSize) break;
        }

        const res = await exportRukuniyatExcel(fullRows, {
          token,
          searchQuery: debouncedQuery,
          limit: MAX_EXCEL_EXPORT,
          totalCount: stats.matching,
        });
        Toast.show({
          type: 'success',
          text1: res.withLogo ? 'Excel Ready (Logo + 60/page)!' : 'Excel Ready (60/page)!',
          text2: `${formatIndianNumber(res.count)} member(s) across ${res.pages} printed page(s).`,
        });
      } else {
        // PDF: fetch up to 1,200 rows (= 20 pages x EXACTLY 60 rows per page!)
        const orFilter = buildSearchFilter(debouncedQuery);
        const exportRows = [];
        const chunkSize = 600;
        for (let off = 0; off < MAX_PDF_EXPORT; off += chunkSize) {
          let q = supabase
            .from('rukuniyat_applications')
            .select('*')
            .order('created_at', { ascending: false })
            .range(off, Math.min(MAX_PDF_EXPORT, off + chunkSize) - 1);
          if (orFilter) q = q.or(orFilter);
          const { data, error } = await q;
          if (error) throw error;
          if (!Array.isArray(data) || data.length === 0) break;
          exportRows.push(...data);
          if (data.length < chunkSize) break;
        }

        const res = await exportRukuniyatPdf(exportRows);
        Toast.show({
          type: 'success',
          text1: 'PDF Ready (60/page)!',
          text2: `${formatIndianNumber(res.count)} record(s) across ${res.pages} page(s).`,
        });
      }
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Export Failed',
        text2: err?.message || `Could not export ${type.toUpperCase()}.`,
      });
    } finally {
      setExportingType(null);
    }
  };

  const enrichRecord = useCallback(
    (rec) => {
      if (!rec) return rec;
      const extra = rec?.id ? localExtrasMap[rec.id] : null;
      const mergedPayStatusRaw =
        rec.payment_status ||
        extra?.payment_status ||
        (String(rec.status || '').toLowerCase() === 'approved' ||
        String(rec.status || '').toLowerCase() === 'verified'
          ? 'paid'
          : 'pending');
      const isRowPaid =
        String(mergedPayStatusRaw).toLowerCase() === 'paid' ||
        String(mergedPayStatusRaw).toLowerCase() === 'completed';
      return {
        ...rec,
        photo_url: rec.photo_url || extra?.photo_url || null,
        payment_status: isRowPaid ? 'paid' : 'pending',
        payment_amount: rec.payment_amount ?? extra?.payment_amount ?? activeFee,
        payment_ref: rec.payment_ref || extra?.payment_ref || null,
        status: isRowPaid ? 'approved' : rec.status || 'pending',
      };
    },
    [localExtrasMap, activeFee]
  );

  const handleDownloadOwnCard = async () => {
    if (!records.length || downloadingCard) return;
    setDownloadingCard(true);
    try {
      const res = await exportRukuniyatIdCardPdf(enrichRecord(records[0]));
      Toast.show({
        type: 'success',
        text1: 'ID Card Downloaded!',
        text2: `${res.fileName} ready to save/print.`,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Download Failed',
        text2: err?.message || 'Could not download ID Card PDF.',
      });
    } finally {
      setDownloadingCard(false);
    }
  };

  const activeUpiId = config.upi_id || donationDetails?.upi_id || '';
  const totalPages = Math.max(1, Math.ceil(stats.matching / PAGE_SIZE));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={['#0c4324']}
          tintColor="#0c4324"
        />
      }
    >
      {/* Hero Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Image
            source={require('../../../assets/JamatLogo.png')}
            style={styles.heroLogo}
            resizeMode="contain"
          />
          <View style={styles.heroTitleCol}>
            <Text style={styles.heroTitle}>Buy Rukuniyat</Text>
            <Text style={[styles.heroUrdu, urduStyle]} allowFontScaling={false}>
              رکنیت خریدنا — کرنول
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              windowState.isOpen
                ? styles.statusBadgeLive
                : windowState.state === 'ended'
                  ? styles.statusBadgeClosed
                  : styles.statusBadgeSoon,
            ]}
          >
            <Ionicons
              name={windowState.isOpen ? 'checkmark-circle' : 'lock-closed'}
              size={12}
              color={windowState.isOpen ? '#052e16' : '#451a03'}
            />
            <Text
              style={[
                styles.statusBadgeText,
                { color: windowState.isOpen ? '#052e16' : '#451a03' },
              ]}
            >
              {windowState.label}
            </Text>
          </View>
        </View>
        <Text style={styles.heroSubtitle}>
          Shahar Jamaat-e-Ahle Hadees, Kurnool — Digital Rukuniyat Registration & Identity Card.
        </Text>
        <View style={styles.windowBanner}>
          <Ionicons name="time-outline" size={14} color="#ffd76a" />
          <Text style={styles.windowBannerText}>{windowState.detail}</Text>
        </View>
      </View>

      {/* Closed / Scheduled Notice for Users & Admins */}
      {!isMasterAdmin && isFormDisabled ? (
        <View style={styles.comingSoonBanner}>
          <Ionicons name="time-outline" size={22} color="#b45309" />
          <View style={{ flex: 1 }}>
            <Text style={styles.comingSoonTitle}>{windowState.label}</Text>
            <Text style={styles.comingSoonText}>{windowState.detail}</Text>
            <Text style={[styles.comingSoonUrdu, urduStyle]} allowFontScaling={false}>
              یہ سہولت فی الحال بند ہے، مقررہ وقت پر کھلے گی۔
            </Text>
          </View>
        </View>
      ) : null}

      {/* Master Admin Controls: Enable/Disable + Start/End Time Window + Exports */}
      {isMasterAdmin ? (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Master Admin Controls</Text>
            <Ionicons name="shield-checkmark" size={20} color="#0c4324" />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Enable Buy Rukuniyat</Text>
              <Text style={styles.toggleDesc}>
                Turn ON to accept User & Admin registrations.
              </Text>
            </View>
            <Switch
              value={draftEnabled}
              onValueChange={setDraftEnabled}
              trackColor={{ false: '#cbd5e1', true: '#86c99d' }}
              thumbColor={draftEnabled ? '#0c4324' : '#f8fafc'}
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Schedule Time Window</Text>
              <Text style={styles.toggleDesc}>
                Auto-open from Start Time to End Time only.
              </Text>
            </View>
            <Switch
              value={draftScheduleEnabled}
              onValueChange={setDraftScheduleEnabled}
              trackColor={{ false: '#cbd5e1', true: '#86c99d' }}
              thumbColor={draftScheduleEnabled ? '#0c4324' : '#f8fafc'}
            />
          </View>

          {draftScheduleEnabled ? (
            <View style={styles.scheduleBox}>
              <Text style={styles.subLabel}>Start Date & Time</Text>
              <View style={styles.scheduleRow}>
                <TouchableOpacity
                  style={styles.scheduleBtn}
                  onPress={() => setPickerState({ target: 'start', mode: 'date' })}
                >
                  <Ionicons name="calendar" size={14} color="#0c4324" />
                  <Text style={styles.scheduleBtnText}>{formatShortDate(draftStartAt)}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.scheduleBtn}
                  onPress={() => setPickerState({ target: 'start', mode: 'time' })}
                >
                  <Ionicons name="time-outline" size={14} color="#0c4324" />
                  <Text style={styles.scheduleBtnText}>
                    {draftStartAt.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.subLabel, { marginTop: 4 }]}>End Date & Time</Text>
              <View style={styles.scheduleRow}>
                <TouchableOpacity
                  style={styles.scheduleBtn}
                  onPress={() => setPickerState({ target: 'end', mode: 'date' })}
                >
                  <Ionicons name="calendar" size={14} color="#b91c1c" />
                  <Text style={styles.scheduleBtnText}>{formatShortDate(draftEndAt)}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.scheduleBtn}
                  onPress={() => setPickerState({ target: 'end', mode: 'time' })}
                >
                  <Ionicons name="time-outline" size={14} color="#b91c1c" />
                  <Text style={styles.scheduleBtnText}>
                    {draftEndAt.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <View style={styles.doorAreaRow}>
            <View style={[styles.fieldGroup, { flex: 0.42 }]}>
              <Text style={styles.subLabel}>Fee (₹, Min ₹1) *</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={draftFee}
                  onChangeText={(v) => setDraftFee(v.replace(/\D/g, ''))}
                  placeholder="100"
                />
              </View>
            </View>
            <View style={[styles.fieldGroup, { flex: 0.58 }]}>
              <Text style={styles.subLabel}>UPI ID (Optional)</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  autoCapitalize="none"
                  value={draftUpiId}
                  onChangeText={setDraftUpiId}
                  placeholder="jamat@upi"
                />
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.saveConfigBtn}
            onPress={handleSaveMasterConfig}
            disabled={savingConfig}
            activeOpacity={0.85}
          >
            {savingConfig ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Ionicons name="checkmark-circle" size={16} color="#ffffff" />
            )}
            <Text style={styles.saveConfigBtnText}>
              {savingConfig ? 'Saving...' : 'Save Schedule & Fee Settings'}
            </Text>
          </TouchableOpacity>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{formatIndianNumber(stats.total)}</Text>
              <Text style={styles.statLbl}>Total</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#b45309' }]}>
                {formatIndianNumber(stats.pending)}
              </Text>
              <Text style={styles.statLbl}>Pending</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#16a34a' }]}>
                {formatIndianNumber(stats.approved)}
              </Text>
              <Text style={styles.statLbl}>Approved</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#b91c1c' }]}>
                {formatIndianNumber(stats.rejected)}
              </Text>
              <Text style={styles.statLbl}>Rejected</Text>
            </View>
          </View>

          <View style={styles.exportRow}>
            <TouchableOpacity
              style={styles.exportBtnExcel}
              onPress={() => handleExport('excel')}
              disabled={exportingType !== null}
              activeOpacity={0.85}
            >
              {exportingType === 'excel' ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="download" size={16} color="#fff" />
              )}
              <Text style={styles.exportBtnText}>Excel (60 / Page)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.exportBtnPdf}
              onPress={() => handleExport('pdf')}
              disabled={exportingType !== null}
              activeOpacity={0.85}
            >
              {exportingType === 'pdf' ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="document-text" size={16} color="#fff" />
              )}
              <Text style={styles.exportBtnText}>PDF (60 / Page)</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Registration Completed Banner OR Form (ONLY for Users & Admins — 1 registration per account!) */}
      {!isMasterAdmin && alreadyRegistered ? (
        <View style={styles.completedBanner}>
          <Ionicons name="checkmark-circle" size={26} color="#059669" />
          <View style={{ flex: 1 }}>
            <Text style={styles.completedTitle}>Registration Completed</Text>
            <Text style={[styles.completedUrdu, urduStyle]} allowFontScaling={false}>
              رکنیت رجسٹریشن مکمل ہو چکی ہے
            </Text>
            <Text style={styles.completedText}>
              You have already registered Rukuniyat for your account. Duplicate registration is not
              allowed. View or download your official Identity Card below.
            </Text>
          </View>
        </View>
      ) : null}

      {!isMasterAdmin && !alreadyRegistered ? (
        <View style={[styles.card, isFormDisabled && styles.cardDisabled]}>
          <Text style={styles.sectionTitle}>Rukuniyat Registration Form</Text>
          <Text style={[styles.sectionSubUrdu, urduStyle]} allowFontScaling={false}>
            رکنیت فارم اور فوٹو اپ لوڈ
          </Text>

          <View style={styles.ownAccountPill}>
            <Ionicons name="lock-closed" size={14} color="#0c4324" />
            <Text style={styles.ownAccountPillText} numberOfLines={1}>
              Own Account Only — Registering for: {user?.name || user?.email || 'Your Account'}
            </Text>
          </View>

          {/* Member Photo Upload */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Member Photo *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
                رکن کی تصویر
              </Text>
            </View>
            <View style={styles.photoPickerRow}>
              <View style={styles.photoPreviewBox}>
                {photo?.uri ? (
                  <Image
                    source={{ uri: photo.uri }}
                    style={styles.photoPreviewImg}
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="person" size={32} color="#7c9686" />
                )}
              </View>
              <View style={styles.photoBtnsCol}>
                <TouchableOpacity
                  style={styles.photoActionBtn}
                  onPress={() => pickMemberPhoto(false)}
                  disabled={isFormDisabled}
                >
                  <Ionicons name="image-outline" size={16} color="#0c4324" />
                  <Text style={styles.photoActionText}>Choose Gallery Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.photoActionBtn}
                  onPress={() => pickMemberPhoto(true)}
                  disabled={isFormDisabled}
                >
                  <Ionicons name="camera-outline" size={16} color="#0c4324" />
                  <Text style={styles.photoActionText}>Capture Camera Photo</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Full Name *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
                پورا نام
              </Text>
            </View>
            <View
              style={[
                styles.inputWrap,
                (isFormDisabled || Boolean(lockedAccountName)) && styles.inputWrapDisabled,
              ]}
            >
              <Ionicons
                name={lockedAccountName ? 'lock-closed' : 'person'}
                size={17}
                color={isFormDisabled || lockedAccountName ? '#6b7d72' : '#0c4324'}
              />
              <TextInput
                style={[
                  styles.input,
                  (isFormDisabled || Boolean(lockedAccountName)) && styles.inputDisabledText,
                ]}
                placeholder="Enter your full name"
                placeholderTextColor="#8a9a90"
                value={name}
                onChangeText={setName}
                editable={!isFormDisabled && !lockedAccountName}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Phone Number *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
                فون نمبر
              </Text>
            </View>
            <View
              style={[
                styles.inputWrap,
                (isFormDisabled || lockedAccountPhone.length === 10) && styles.inputWrapDisabled,
              ]}
            >
              <Ionicons
                name={lockedAccountPhone.length === 10 ? 'lock-closed' : 'call'}
                size={17}
                color={isFormDisabled || lockedAccountPhone.length === 10 ? '#6b7d72' : '#0c4324'}
              />
              <TextInput
                style={[
                  styles.input,
                  (isFormDisabled || lockedAccountPhone.length === 10) && styles.inputDisabledText,
                ]}
                placeholder="10-digit mobile number"
                placeholderTextColor="#8a9a90"
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
                editable={!isFormDisabled && lockedAccountPhone.length !== 10}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Aadhaar Number *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
                آدھار نمبر
              </Text>
            </View>
            <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
              <Ionicons name="card" size={17} color={isFormDisabled ? '#8a9a90' : '#0c4324'} />
              <TextInput
                style={[styles.input, isFormDisabled && styles.inputDisabledText]}
                placeholder="12-digit Aadhaar number"
                placeholderTextColor="#8a9a90"
                keyboardType="number-pad"
                maxLength={12}
                value={aadhaar}
                onChangeText={(v) => setAadhaar(v.replace(/\D/g, '').slice(0, 12))}
                editable={!isFormDisabled}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Door No. & Area *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
                ڈور نمبر اور ایریا
              </Text>
            </View>
            <View style={styles.doorAreaRow}>
              <View style={styles.doorCol}>
                <Text style={styles.subLabel}>Door No.</Text>
                <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
                  <Ionicons name="home" size={15} color={isFormDisabled ? '#8a9a90' : '#0c4324'} />
                  <TextInput
                    style={[styles.input, isFormDisabled && styles.inputDisabledText]}
                    placeholder="D.No"
                    placeholderTextColor="#8a9a90"
                    value={doorNo}
                    onChangeText={setDoorNo}
                    editable={!isFormDisabled}
                  />
                </View>
              </View>
              <View style={styles.areaCol}>
                <Text style={styles.subLabel}>Area / Locality</Text>
                <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
                  <Ionicons
                    name="location"
                    size={15}
                    color={isFormDisabled ? '#8a9a90' : '#0c4324'}
                  />
                  <TextInput
                    style={[styles.input, isFormDisabled && styles.inputDisabledText]}
                    placeholder="Enter area / street"
                    placeholderTextColor="#8a9a90"
                    value={area}
                    onChangeText={setArea}
                    editable={!isFormDisabled}
                  />
                </View>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, isFormDisabled && styles.submitBtnDisabled]}
            onPress={handleOpenPaymentPrompt}
            disabled={isFormDisabled || submitting}
            activeOpacity={0.85}
          >
            <Ionicons
              name={isFormDisabled ? 'lock-closed' : 'card'}
              size={18}
              color="#ffffff"
            />
            <Text style={styles.submitBtnText}>
              {isFormDisabled
                ? `${windowState.label} (Disabled)`
                : `Pay ₹${activeFee} & Register`}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Own Wide Landscape Identity Card Preview + Download Button */}
      {!isMasterAdmin && records.length > 0
        ? (() => {
            const ownRec = enrichRecord(records[0]);
            const ownPayRaw = String(ownRec?.payment_status || '').toLowerCase();
            const ownIsPaid = ownPayRaw === 'paid' || ownPayRaw === 'completed';
            return (
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>My Rukuniyat Identity Card</Text>
                  <Ionicons name="id-card" size={20} color="#0c4324" />
                </View>

                <View
                  style={[
                    styles.cardStatusStrip,
                    ownIsPaid
                      ? { backgroundColor: '#dcfce7', borderColor: '#86efac' }
                      : { backgroundColor: '#fef3c7', borderColor: '#fcd34d' },
                  ]}
                >
                  <Ionicons
                    name={ownIsPaid ? 'checkmark-circle' : 'time-outline'}
                    size={16}
                    color={ownIsPaid ? '#166534' : '#92400e'}
                  />
                  <Text
                    style={[
                      styles.cardStatusStripText,
                      { color: ownIsPaid ? '#166534' : '#92400e' },
                    ]}
                  >
                    {ownIsPaid
                      ? `PAYMENT COMPLETE (₹${Number(ownRec.payment_amount) || activeFee}) • APPROVED`
                      : `PAYMENT PENDING (₹${Number(ownRec.payment_amount) || activeFee})`}
                  </Text>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingVertical: 2 }}
                >
                  <TouchableOpacity
                    activeOpacity={0.92}
                    onPress={() => setSelectedCardRecord(ownRec)}
                  >
                    <RukuniyatIdCard record={ownRec} cardWidth={440} />
                  </TouchableOpacity>
                </ScrollView>

                <TouchableOpacity
                  style={styles.downloadCardBtn}
                  onPress={handleDownloadOwnCard}
                  disabled={downloadingCard}
                  activeOpacity={0.85}
                >
                  {downloadingCard ? (
                    <ActivityIndicator size="small" color="#0c4324" />
                  ) : (
                    <Ionicons name="download" size={17} color="#0c4324" />
                  )}
                  <Text style={styles.downloadCardBtnText}>
                    {downloadingCard ? 'Generating PDF...' : 'Download ID Card (PDF)'}
                  </Text>
                </TouchableOpacity>

                <Text
                  style={{
                    textAlign: 'center',
                    fontSize: 11,
                    color: '#5c7265',
                    marginTop: 7,
                    fontWeight: '600',
                  }}
                >
                  Tap card for fullscreen view • Swipe left/right if needed
                </Text>
              </View>
            );
          })()
        : null}

      {/* Master Admin Records List (Strict 10 per page — tap any row to open Identity Card!) */}
      {isMasterAdmin ? (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              Rukuniyat Records ({formatIndianNumber(stats.matching)})
            </Text>
            <Ionicons name="people" size={18} color="#0c4324" />
          </View>

          {tableMissing ? (
            <View style={styles.setupNotice}>
              <Ionicons name="alert-circle" size={18} color="#1d4ed8" />
              <Text style={styles.setupNoticeText}>
                Run backend/supabase/rukuniyat_migration.sql once in Supabase SQL Editor to enable
                saving and viewing Rukuniyat records.
              </Text>
            </View>
          ) : null}

          <View style={styles.searchWrap}>
            <Ionicons name="list" size={16} color="#5c7265" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search name, phone, Aadhaar, door no or area..."
              placeholderTextColor="#8a9a90"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close" size={16} color="#5c7265" />
              </TouchableOpacity>
            ) : null}
          </View>

          {loading || pageLoading ? (
            <ActivityIndicator size="small" color="#0c4324" style={{ marginVertical: 20 }} />
          ) : records.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="file-tray-full" size={30} color="#a4b8ac" />
              <Text style={styles.emptyText}>No matching records found.</Text>
            </View>
          ) : (
            records.map((rawRec, idx) => {
              const rec = enrichRecord(rawRec);
              const recPayRaw = String(rec.payment_status || '').toLowerCase();
              const isRowPaid = recPayRaw === 'paid' || recPayRaw === 'completed';
              const effectiveStatus = isRowPaid ? 'approved' : rec.status || 'pending';
              const badge = statusColors(effectiveStatus);
              const globalSno = (page - 1) * PAGE_SIZE + idx + 1;
              const combinedAddr = [rec.door_no ? `D.No ${rec.door_no}` : '', rec.area || '']
                .filter(Boolean)
                .join(', ');

              return (
                <TouchableOpacity
                  key={rec.id || `rk-${idx}`}
                  style={styles.recordCard}
                  activeOpacity={0.85}
                  onPress={() => setSelectedCardRecord(rec)}
                >
                  <View style={styles.recordTopRow}>
                    <View style={styles.recordThumb}>
                      {rec.photo_url ? (
                        <Image
                          source={{ uri: rec.photo_url }}
                          style={styles.recordThumbImg}
                          resizeMode="cover"
                        />
                      ) : (
                        <Ionicons name="person" size={22} color="#7c9686" />
                      )}
                    </View>
                    <View style={styles.recordInfoCol}>
                      <View style={styles.recordNameRow}>
                        <Text style={styles.recordName} numberOfLines={1}>
                          {formatIndianNumber(globalSno)}. {rec.name}
                        </Text>
                        <View style={[styles.recordStatusPill, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.recordStatusText, { color: badge.text }]}>
                            {String(effectiveStatus).toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.recordLineText} numberOfLines={1}>
                        {rec.phone || '-'} • {formatAadhaarGrouped(rec.aadhaar)}
                      </Text>
                      <Text style={styles.recordLineText} numberOfLines={1}>
                        {combinedAddr || '-'}
                      </Text>
                      <Text style={[styles.recordLineText, { color: '#5c7265', fontSize: 11 }]}>
                        {formatShortDate(rec.created_at)} •{' '}
                        {isRowPaid ? 'Payment Complete' : 'Payment Pending'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.recordActionsRow}>
                    <View style={styles.tapCardHint}>
                      <Ionicons name="id-card" size={14} color="#0c4324" />
                      <Text style={styles.tapCardHintText}>Tap to open ID Card</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {String(effectiveStatus).toLowerCase() !== 'approved' ? (
                        <TouchableOpacity
                          style={[styles.miniActionBtn, { backgroundColor: '#16a34a' }]}
                          onPress={() => handleUpdateStatus(rec.id, 'approved')}
                        >
                          <Text style={styles.miniActionText}>Approve</Text>
                        </TouchableOpacity>
                      ) : null}
                      {!isRowPaid && String(effectiveStatus).toLowerCase() !== 'pending' ? (
                        <TouchableOpacity
                          style={[styles.miniActionBtn, { backgroundColor: '#d97706' }]}
                          onPress={() => handleUpdateStatus(rec.id, 'pending')}
                        >
                          <Text style={styles.miniActionText}>Pending</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {/* Strict 10/page Pagination Controls */}
          {stats.matching > PAGE_SIZE ? (
            <View style={styles.paginationBar}>
              <TouchableOpacity
                style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
                onPress={() => handlePageChange(page - 1)}
                disabled={page <= 1 || pageLoading}
              >
                <Ionicons name="chevron-back" size={15} color="#fff" />
                <Text style={styles.pageBtnText}>Prev</Text>
              </TouchableOpacity>

              <View style={styles.pageInfoCol}>
                <Text style={styles.pageInfoMain}>
                  Page {formatIndianNumber(page)} of {formatIndianNumber(totalPages)}
                </Text>
                <Text style={styles.pageInfoSub}>10 records per page</Text>
              </View>

              <TouchableOpacity
                style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}
                onPress={() => handlePageChange(page + 1)}
                disabled={page >= totalPages || pageLoading}
              >
                <Text style={styles.pageBtnText}>Next</Text>
                <Ionicons name="chevron-forward" size={15} color="#fff" />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Payment Gateway Prompt Modal (strictly paid — NO free fee!) */}
      <Modal
        visible={showPaymentModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPaymentModal(false)}
      >
        <View style={styles.payBackdrop}>
          <ScrollView
            style={{ width: '100%' }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.payCard}>
              <Text style={styles.payTitle}>Complete Rukuniyat Payment</Text>

              <View
                style={[
                  styles.gatewayPill,
                  gatewayInfo.configured
                    ? { backgroundColor: '#dcfce7', borderColor: '#86efac' }
                    : { backgroundColor: '#fffbeb', borderColor: '#fcd34d' },
                ]}
              >
                <Ionicons
                  name={gatewayInfo.configured ? 'shield-checkmark' : 'card'}
                  size={13}
                  color={gatewayInfo.configured ? '#166534' : '#92400e'}
                />
                <Text
                  style={[
                    styles.gatewayPillText,
                    { color: gatewayInfo.configured ? '#166534' : '#92400e' },
                  ]}
                >
                  {gatewayInfo.configured
                    ? 'Razorpay Live Gateway Active'
                    : 'UPI / Bank Transfer Verification'}
                </Text>
              </View>

              <View style={styles.paySummaryBox}>
                <Text style={styles.paySummaryText}>Name: {name}</Text>
                <Text style={styles.paySummaryText}>Phone: {phone}</Text>
                <Text style={styles.paySummaryText}>
                  Address: D.No {doorNo}, {area}
                </Text>
                <View style={styles.payFeeRow}>
                  <Text style={styles.payFeeLabel}>Rukuniyat Fee</Text>
                  <Text style={styles.payFeeValue}>₹{activeFee}</Text>
                </View>
              </View>

              {activeUpiId ||
              donationDetails?.bank_name ||
              donationDetails?.account_no ||
              donationDetails?.ifsc ? (
                <View style={styles.payBankBox}>
                  {activeUpiId ? (
                    <Text style={styles.payBankText}>UPI ID: {activeUpiId}</Text>
                  ) : null}
                  {donationDetails?.bank_name ? (
                    <Text style={styles.payBankText}>Bank: {donationDetails.bank_name}</Text>
                  ) : null}
                  {donationDetails?.account_no ? (
                    <Text style={styles.payBankText}>A/C: {donationDetails.account_no}</Text>
                  ) : null}
                  {donationDetails?.ifsc ? (
                    <Text style={styles.payBankText}>IFSC: {donationDetails.ifsc}</Text>
                  ) : null}
                </View>
              ) : null}

              {activeUpiId ? (
                <TouchableOpacity style={styles.upiBtn} onPress={handleOpenUpiApp}>
                  <Ionicons name="card" size={16} color="#fff" />
                  <Text style={styles.upiBtnText}>Pay ₹{activeFee} via UPI App</Text>
                </TouchableOpacity>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Transaction / UTR Reference ID (min 6 chars) *</Text>
                <View style={[styles.inputWrap, { marginTop: 5 }]}>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter UPI / Bank Ref No. after paying"
                    placeholderTextColor="#8a9a90"
                    value={paymentRef}
                    onChangeText={setPaymentRef}
                    autoCapitalize="characters"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={styles.payPrimaryFullBtn}
                onPress={() => handleConfirmPaymentAndSubmit({ payLater: false })}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="checkmark-circle" size={17} color="#fff" />
                )}
                <Text style={styles.payConfirmText}>
                  {submitting ? 'Verifying & Approving...' : 'Payment Done • Approve Now'}
                </Text>
              </TouchableOpacity>

              <View style={styles.payBtnsRow}>
                <TouchableOpacity
                  style={styles.payBackBtn}
                  onPress={() => setShowPaymentModal(false)}
                  disabled={submitting}
                >
                  <Text style={styles.payCancelText}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.payLaterBtn}
                  onPress={() => handleConfirmPaymentAndSubmit({ payLater: true })}
                  disabled={submitting}
                >
                  <Ionicons name="time-outline" size={15} color="#92400e" />
                  <Text style={styles.payLaterText}>Pay Later (Keep Pending)</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Date/Time Picker for Master Admin Schedule Window */}
      {pickerState ? (
        <DateTimePicker
          value={pickerState.target === 'start' ? draftStartAt : draftEndAt}
          mode={pickerState.mode}
          is24Hour={false}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onDateTimePicked}
        />
      ) : null}

      {/* Compact Identity Card Modal (tap any row / after submit) */}
      <RukuniyatIdCardModal
        visible={Boolean(selectedCardRecord)}
        record={selectedCardRecord}
        onClose={() => setSelectedCardRecord(null)}
      />
    </ScrollView>
  );
}
