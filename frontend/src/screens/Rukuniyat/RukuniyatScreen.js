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
  const [paymentModalMode, setPaymentModalMode] = useState('new'); // 'new' | 'complete_pending'
  const [pendingPayRecord, setPendingPayRecord] = useState(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [gatewayInfo, setGatewayInfo] = useState({ configured: false, gateway: 'upi_manual' });

  // Master Admin Edit Grants (cross-device via app_settings + DB edit_enabled column)
  const [editGrantsMap, setEditGrantsMap] = useState(() => cached?.editGrantsMap || {});
  const [busyRecordId, setBusyRecordId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Normal User Edit Modal (enabled ONLY when Master Admin grants edit permission)
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTargetRecord, setEditTargetRecord] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAadhaar, setEditAadhaar] = useState('');
  const [editDoorNo, setEditDoorNo] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editPhoto, setEditPhoto] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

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

        const [settingsRes, donationRes, grantsRes] = await Promise.all([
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
          supabase
            .from('app_settings')
            .select('value')
            .eq('id', 'rukuniyat_edit_grants')
            .maybeSingle(),
        ]);

        const nextGrants =
          grantsRes?.data?.value && typeof grantsRes.data.value === 'object'
            ? grantsRes.data.value
            : {};
        setEditGrantsMap(nextGrants);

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
          editGrantsMap: nextGrants,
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
    setSelectedIds([]);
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

    setPaymentModalMode('new');
    setPendingPayRecord(null);
    setPaymentRef('');
    setShowPaymentModal(true);
  };

  const handleOpenCompletePendingPayment = (rec) => {
    if (!rec) return;
    setPaymentModalMode('complete_pending');
    setPendingPayRecord(rec);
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

  const handleCompletePendingPayment = async () => {
    const target = pendingPayRecord;
    if (!target?.id) return;
    const cleanRef = paymentRef.trim();
    if (cleanRef.length < 6) {
      Toast.show({
        type: 'error',
        text1: 'Payment Required Before Approval',
        text2: `Enter your UPI / UTR Transaction ID (min 6 chars) after paying ₹${activeFee}.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || null;
      let updatedRow = null;

      // 1. Try backend service-role endpoint first (works even before v4 RLS SQL)
      if (token) {
        try {
          const res = await fetch(`${API_URL}/api/payments/rukuniyat/complete-pending`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              application_id: target.id,
              payment_ref: cleanRef,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success && json?.record) {
            updatedRow = json.record;
          }
        } catch (_) {}
      }

      // 2. Fallback direct Supabase update if backend unavailable
      if (!updatedRow) {
        let { data, error } = await supabase
          .from('rukuniyat_applications')
          .update({
            payment_status: 'paid',
            payment_amount: activeFee,
            payment_ref: cleanRef,
            status: 'approved',
            updated_at: new Date().toISOString(),
          })
          .eq('id', target.id)
          .select()
          .single();

        if (error && isMissingColumnError(error)) {
          const retry = await supabase
            .from('rukuniyat_applications')
            .update({ status: 'approved', updated_at: new Date().toISOString() })
            .eq('id', target.id)
            .select()
            .single();
          data = retry.data;
          error = retry.error;
        }
        if (error) throw error;
        updatedRow = data;
      }

      const finalRow = {
        ...target,
        ...(updatedRow || {}),
        payment_status: 'paid',
        payment_amount: activeFee,
        payment_ref: cleanRef,
        status: 'approved',
      };

      const nextExtras = {
        ...localExtrasMap,
        [target.id]: {
          ...(localExtrasMap[target.id] || {}),
          photo_url: finalRow.photo_url || localExtrasMap[target.id]?.photo_url || null,
          payment_status: 'paid',
          payment_amount: activeFee,
          payment_ref: cleanRef,
        },
      };
      setLocalExtrasMap(nextExtras);
      AsyncStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(nextExtras)).catch(() => {});

      const nextList = records.map((r) => (r.id === target.id ? finalRow : r));
      setRecords(nextList);
      persistMemory({ records: nextList });
      setShowPaymentModal(false);
      setPendingPayRecord(null);
      setPaymentRef('');
      setSelectedCardRecord(finalRow);

      Toast.show({
        type: 'success',
        text1: 'Payment Complete • Approved!',
        text2: 'Your Rukuniyat Identity Card is now APPROVED.',
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Payment Update Failed',
        text2: err?.message || 'Could not verify payment. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (rawRec, nextStatus) => {
    if (!isMasterAdmin) return;
    const rec = typeof rawRec === 'object' ? enrichRecord(rawRec) : enrichRecord(records.find((r) => r.id === rawRec));
    const recordId = rec?.id || rawRec;
    if (!recordId) return;

    // STRICT PAYMENT-GATED APPROVAL: Never allow approving an unpaid application!
    if (nextStatus === 'approved') {
      const payRaw = String(rec?.payment_status || '').toLowerCase();
      if (payRaw !== 'paid' && payRaw !== 'completed') {
        Alert.alert(
          'Payment Pending',
          'Approval is allowed ONLY after the user completes payment.'
        );
        return;
      }
    }

    setBusyRecordId(recordId);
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
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleToggleEditGrant = async (rawRec) => {
    if (!isMasterAdmin || !rawRec?.id) return;
    const appId = rawRec.id;
    const currentAllowed = Boolean(rawRec.edit_enabled) || Boolean(editGrantsMap[appId]);
    const nextAllowed = !currentAllowed;
    setBusyRecordId(appId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || null;
      let doneViaApi = false;

      if (token) {
        try {
          const res = await fetch(`${API_URL}/api/admin/rukuniyat/${appId}/edit-grant`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ enabled: nextAllowed }),
          });
          if (res.ok) doneViaApi = true;
        } catch (_) {}
      }

      if (!doneViaApi) {
        const { error: colErr } = await supabase
          .from('rukuniyat_applications')
          .update({ edit_enabled: nextAllowed, updated_at: new Date().toISOString() })
          .eq('id', appId);
        if (colErr && !isMissingColumnError(colErr)) throw colErr;

        const nextMap = { ...editGrantsMap };
        if (nextAllowed) nextMap[appId] = true;
        else delete nextMap[appId];

        const { error: setErr } = await supabase.from('app_settings').upsert(
          { id: 'rukuniyat_edit_grants', value: nextMap, updated_at: new Date().toISOString() },
          { onConflict: 'id' }
        );
        if (setErr) throw setErr;
      }

      const nextMap = { ...editGrantsMap };
      if (nextAllowed) nextMap[appId] = true;
      else delete nextMap[appId];
      setEditGrantsMap(nextMap);

      const nextList = records.map((r) =>
        r.id === appId ? { ...r, edit_enabled: nextAllowed } : r
      );
      setRecords(nextList);
      persistMemory({ records: nextList });

      Toast.show({
        type: 'success',
        text1: nextAllowed ? 'Edit Enabled for User' : 'Edit Locked',
        text2: nextAllowed
          ? 'User can now edit Name, Phone, Aadhaar, Address & Photo (payment locked).'
          : 'User can no longer edit this application.',
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Action Failed',
        text2: err?.message || 'Could not update edit permission.',
      });
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleDeleteRecord = (rawRec) => {
    if (!isMasterAdmin || !rawRec?.id) return;
    Alert.alert(
      'Delete Application',
      `Are you sure you want to permanently delete "${rawRec.name || 'this member'}"'s Rukuniyat application?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const appId = rawRec.id;
            setBusyRecordId(appId);
            try {
              const { data: { session } } = await supabase.auth.getSession();
              const token = session?.access_token || null;
              let deleted = false;

              if (token) {
                try {
                  const res = await fetch(`${API_URL}/api/admin/rukuniyat/${appId}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (res.ok) deleted = true;
                } catch (_) {}
              }

              if (!deleted) {
                const { error } = await supabase
                  .from('rukuniyat_applications')
                  .delete()
                  .eq('id', appId);
                if (error) throw error;
              }

              const nextMap = { ...editGrantsMap };
              if (nextMap[appId]) {
                delete nextMap[appId];
                setEditGrantsMap(nextMap);
              }
              setSelectedIds((prev) => prev.filter((id) => id !== appId));

              const nextExtras = { ...localExtrasMap };
              if (nextExtras[appId]) {
                delete nextExtras[appId];
                setLocalExtrasMap(nextExtras);
                AsyncStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(nextExtras)).catch(() => {});
              }

              const remaining = records.filter((r) => r.id !== appId);
              setRecords(remaining);
              persistMemory({ records: remaining });

              const freshStats = await fetchStats();
              if (freshStats) {
                const nextStats = {
                  ...freshStats,
                  matching: Math.max(0, (stats.matching || freshStats.total) - 1),
                };
                setStats(nextStats);
                persistMemory({ stats: nextStats });
              }

              if (remaining.length === 0 && page > 1) {
                await fetchPage({ targetPage: page - 1, queryText: debouncedQuery });
              }

              Toast.show({
                type: 'success',
                text1: 'Application Deleted',
                text2: `${rawRec.name || 'Member'} removed.`,
              });
            } catch (err) {
              Toast.show({
                type: 'error',
                text1: 'Delete Failed',
                text2: err?.message || 'Could not delete record.',
              });
            } finally {
              setBusyRecordId(null);
            }
          },
        },
      ]
    );
  };

  const toggleSelectRow = (id) => {
    if (!id) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllPage = () => {
    const pageIds = records.map((r) => r?.id).filter(Boolean);
    setSelectedIds(pageIds);
  };

  const handleDeselectAll = () => {
    setSelectedIds([]);
  };

  const handleBulkEditGrant = async (enabled) => {
    if (!isMasterAdmin || selectedIds.length === 0 || bulkBusy) return;
    const targetIds = [...selectedIds];
    setBulkBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || null;
      let doneViaApi = false;

      if (token) {
        try {
          const res = await fetch(`${API_URL}/api/admin/rukuniyat/bulk-edit-grant`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ ids: targetIds, enabled }),
          });
          if (res.ok) doneViaApi = true;
        } catch (_) {}
      }

      if (!doneViaApi) {
        const { error: colErr } = await supabase
          .from('rukuniyat_applications')
          .update({ edit_enabled: enabled, updated_at: new Date().toISOString() })
          .in('id', targetIds);
        if (colErr && !isMissingColumnError(colErr)) throw colErr;

        const nextMap = { ...editGrantsMap };
        targetIds.forEach((id) => {
          if (enabled) nextMap[id] = true;
          else delete nextMap[id];
        });
        const { error: setErr } = await supabase.from('app_settings').upsert(
          { id: 'rukuniyat_edit_grants', value: nextMap, updated_at: new Date().toISOString() },
          { onConflict: 'id' }
        );
        if (setErr) throw setErr;
      }

      const nextMap = { ...editGrantsMap };
      targetIds.forEach((id) => {
        if (enabled) nextMap[id] = true;
        else delete nextMap[id];
      });
      setEditGrantsMap(nextMap);

      const idSet = new Set(targetIds);
      const nextList = records.map((r) =>
        idSet.has(r.id) ? { ...r, edit_enabled: enabled } : r
      );
      setRecords(nextList);
      persistMemory({ records: nextList, editGrantsMap: nextMap });
      setSelectedIds([]);

      Toast.show({
        type: 'success',
        text1: enabled ? 'Edit Enabled (Selected)' : 'Edit Locked (Selected)',
        text2: `Updated ${targetIds.length} application(s).`,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Bulk Action Failed',
        text2: err?.message || 'Could not update selected applications.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (!isMasterAdmin || selectedIds.length === 0 || bulkBusy) return;
    const targetIds = [...selectedIds];
    Alert.alert(
      'Delete Selected Applications',
      `Are you sure you want to permanently delete ${targetIds.length} selected Rukuniyat application(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Delete (${targetIds.length})`,
          style: 'destructive',
          onPress: async () => {
            setBulkBusy(true);
            try {
              const { data: { session } } = await supabase.auth.getSession();
              const token = session?.access_token || null;
              let deletedViaApi = false;

              if (token) {
                try {
                  const res = await fetch(`${API_URL}/api/admin/rukuniyat/bulk-delete`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ ids: targetIds }),
                  });
                  if (res.ok) deletedViaApi = true;
                } catch (_) {}
              }

              if (!deletedViaApi) {
                const { error } = await supabase
                  .from('rukuniyat_applications')
                  .delete()
                  .in('id', targetIds);
                if (error) throw error;
              }

              const idSet = new Set(targetIds);
              const nextMap = { ...editGrantsMap };
              targetIds.forEach((id) => delete nextMap[id]);
              setEditGrantsMap(nextMap);

              const nextExtras = { ...localExtrasMap };
              let extrasChanged = false;
              targetIds.forEach((id) => {
                if (nextExtras[id]) {
                  delete nextExtras[id];
                  extrasChanged = true;
                }
              });
              if (extrasChanged) {
                setLocalExtrasMap(nextExtras);
                AsyncStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(nextExtras)).catch(() => {});
              }

              const remaining = records.filter((r) => !idSet.has(r.id));
              setRecords(remaining);
              setSelectedIds([]);
              persistMemory({ records: remaining, editGrantsMap: nextMap });

              const freshStats = await fetchStats();
              if (freshStats) {
                const nextStats = {
                  ...freshStats,
                  matching: Math.max(0, (stats.matching || freshStats.total) - targetIds.length),
                };
                setStats(nextStats);
                persistMemory({ stats: nextStats });
              }

              if (remaining.length === 0 && page > 1) {
                await fetchPage({ targetPage: page - 1, queryText: debouncedQuery });
              } else if (remaining.length === 0) {
                await fetchPage({ targetPage: 1, queryText: debouncedQuery });
              }

              Toast.show({
                type: 'success',
                text1: 'Bulk Delete Complete',
                text2: `${targetIds.length} application(s) deleted.`,
              });
            } catch (err) {
              Toast.show({
                type: 'error',
                text1: 'Bulk Delete Failed',
                text2: err?.message || 'Could not delete selected records.',
              });
            } finally {
              setBulkBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleOpenUserEdit = (rec) => {
    if (!rec?.edit_enabled) {
      Alert.alert(
        'Editing Locked',
        'Ask Master Admin to enable the Edit option for your application first.'
      );
      return;
    }
    setEditTargetRecord(rec);
    setEditName(String(rec.name || ''));
    setEditPhone(String(rec.phone || '').replace(/\D/g, '').slice(0, 10));
    setEditAadhaar(String(rec.aadhaar || '').replace(/\D/g, '').slice(0, 12));
    setEditDoorNo(String(rec.door_no || ''));
    setEditArea(String(rec.area || ''));
    setEditPhoto(rec.photo_url ? { uri: rec.photo_url, existing: true } : null);
    setShowEditModal(true);
  };

  const pickEditPhoto = async (useCamera = false) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow camera/gallery access to update your photo.');
        return;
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
        setEditPhoto({
          uri: asset.uri,
          base64: asset.base64,
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName || `rukuniyat-edit-${Date.now()}.jpg`,
        });
      }
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Photo Error', text2: err?.message });
    }
  };

  const handleSaveUserEdit = async () => {
    if (!editTargetRecord?.id) return;
    const cleanName = editName.trim();
    const cleanPhone = editPhone.replace(/\D/g, '');
    const cleanAadhaar = editAadhaar.replace(/\D/g, '');
    const cleanDoor = editDoorNo.trim();
    const cleanArea = editArea.trim();

    if (cleanName.length < 2) {
      Toast.show({ type: 'error', text1: 'Invalid Name', text2: 'Enter full name.' });
      return;
    }
    if (cleanPhone.length !== 10) {
      Toast.show({ type: 'error', text1: 'Invalid Phone', text2: 'Enter 10-digit mobile number.' });
      return;
    }
    if (cleanAadhaar.length !== 12) {
      Toast.show({ type: 'error', text1: 'Invalid Aadhaar', text2: 'Enter 12-digit Aadhaar number.' });
      return;
    }
    if (!cleanDoor || !cleanArea) {
      Toast.show({ type: 'error', text1: 'Address Required', text2: 'Enter both Door No. and Area.' });
      return;
    }

    setSavingEdit(true);
    try {
      let nextPhotoUrl = editTargetRecord.photo_url || null;
      if (editPhoto && !editPhoto.existing && (editPhoto.base64 || editPhoto.uri)) {
        try {
          const uploaded = await uploadImageToSupabase({
            uri: editPhoto.uri,
            base64Image: editPhoto.base64,
            fileName: editPhoto.fileName,
            mimeType: editPhoto.mimeType,
            folder: 'rukuniyat',
            bucket: 'images',
          });
          if (uploaded?.url) nextPhotoUrl = uploaded.url;
        } catch (upErr) {
          console.warn('Edit photo upload warning:', upErr?.message);
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || null;
      let updatedRow = null;

      // 1. Secure server-side edit (verifies edit_enabled & strictly forbids touching payment fields)
      if (token) {
        try {
          const res = await fetch(`${API_URL}/api/payments/rukuniyat/edit-own`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              application_id: editTargetRecord.id,
              name: cleanName,
              phone: cleanPhone,
              aadhaar: cleanAadhaar,
              door_no: cleanDoor,
              area: cleanArea,
              photo_url: nextPhotoUrl,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success && json?.record) {
            updatedRow = json.record;
          } else if (res.status === 403) {
            throw new Error(json?.error || 'Editing is locked by Master Admin.');
          }
        } catch (apiErr) {
          if (String(apiErr?.message || '').toLowerCase().includes('locked')) throw apiErr;
        }
      }

      // 2. Direct Supabase fallback (requires v4 RLS policy; NEVER touches payment fields!)
      if (!updatedRow) {
        const safePayload = {
          name: cleanName,
          phone: cleanPhone,
          aadhaar: cleanAadhaar,
          door_no: cleanDoor,
          area: cleanArea,
          photo_url: nextPhotoUrl,
          edit_enabled: false,
          updated_at: new Date().toISOString(),
        };
        let { data, error } = await supabase
          .from('rukuniyat_applications')
          .update(safePayload)
          .eq('id', editTargetRecord.id)
          .select()
          .single();
        if (error && isMissingColumnError(error)) {
          const retry = await supabase
            .from('rukuniyat_applications')
            .update({
              name: cleanName,
              phone: cleanPhone,
              aadhaar: cleanAadhaar,
              door_no: cleanDoor,
              area: cleanArea,
              updated_at: safePayload.updated_at,
            })
            .eq('id', editTargetRecord.id)
            .select()
            .single();
          data = retry.data;
          error = retry.error;
        }
        if (error) throw error;
        updatedRow = data;
      }

      const finalRow = {
        ...editTargetRecord,
        ...(updatedRow || {}),
        name: cleanName,
        phone: cleanPhone,
        aadhaar: cleanAadhaar,
        door_no: cleanDoor,
        area: cleanArea,
        photo_url: nextPhotoUrl,
        edit_enabled: false,
      };

      const nextExtras = {
        ...localExtrasMap,
        [editTargetRecord.id]: {
          ...(localExtrasMap[editTargetRecord.id] || {}),
          photo_url: nextPhotoUrl,
        },
      };
      setLocalExtrasMap(nextExtras);
      AsyncStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(nextExtras)).catch(() => {});

      const nextMap = { ...editGrantsMap };
      delete nextMap[editTargetRecord.id];
      setEditGrantsMap(nextMap);

      const nextList = records.map((r) => (r.id === editTargetRecord.id ? finalRow : r));
      setRecords(nextList);
      persistMemory({ records: nextList });
      setShowEditModal(false);
      setEditTargetRecord(null);

      Toast.show({
        type: 'success',
        text1: 'Details Updated!',
        text2: 'Your details are saved and locked again.',
      });
    } catch (err) {
      Alert.alert('Edit Failed', err?.message || 'Could not save changes.');
    } finally {
      setSavingEdit(false);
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
      const explicitPayStatus = rec.payment_status ?? extra?.payment_status ?? null;
      const mergedPayStatusRaw =
        explicitPayStatus !== null
          ? explicitPayStatus
          : String(rec.status || '').toLowerCase() === 'approved' ||
              String(rec.status || '').toLowerCase() === 'verified'
            ? 'paid'
            : 'pending';
      const isRowPaid =
        String(mergedPayStatusRaw).toLowerCase() === 'paid' ||
        String(mergedPayStatusRaw).toLowerCase() === 'completed';
      const isEditAllowed =
        Boolean(rec.edit_enabled) || Boolean(rec?.id && editGrantsMap[rec.id]);
      return {
        ...rec,
        photo_url: rec.photo_url || extra?.photo_url || null,
        payment_status: isRowPaid ? 'paid' : 'pending',
        payment_amount: rec.payment_amount ?? extra?.payment_amount ?? activeFee,
        payment_ref: rec.payment_ref || extra?.payment_ref || null,
        // STRICT payment-gated approval: unpaid record NEVER shows as approved!
        status: isRowPaid ? 'approved' : String(rec.status || '').toLowerCase() === 'rejected' ? 'rejected' : 'pending',
        edit_enabled: isEditAllowed,
      };
    },
    [localExtrasMap, activeFee, editGrantsMap]
  );

  const handleDownloadOwnCard = async () => {
    if (!records.length || downloadingCard) return;
    setDownloadingCard(true);
    try {
      const ownRec = enrichRecord(records[0]);
      const res = await exportRukuniyatIdCardPdf(ownRec, ownRec.photo_url);
      Toast.show({
        type: 'success',
        text1: 'ID Card Downloaded!',
        text2: res.hasPhoto
          ? `${res.fileName} (with Photo & QR Code).`
          : `${res.fileName} (with QR Code).`,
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
                      : `PAYMENT PENDING (₹${Number(ownRec.payment_amount) || activeFee}) • Pay to Approve`}
                  </Text>
                </View>

                {!ownIsPaid ? (
                  <TouchableOpacity
                    style={styles.payNowPendingBtn}
                    onPress={() => handleOpenCompletePendingPayment(ownRec)}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="card" size={17} color="#ffffff" />
                    <Text style={styles.payNowPendingBtnText}>
                      Pay ₹{activeFee} Now to Approve
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {ownRec.edit_enabled ? (
                  <View style={styles.editGrantBanner}>
                    <Ionicons name="create-outline" size={20} color="#1d4ed8" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.editGrantTitle}>Edit Enabled by Master Admin</Text>
                      <Text style={styles.editGrantSub}>
                        You can update Name, Address, Phone, Aadhaar & Photo (payment locked).
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.editGrantBtn}
                      onPress={() => handleOpenUserEdit(ownRec)}
                    >
                      <Ionicons name="pencil" size={13} color="#fff" />
                      <Text style={styles.editGrantBtnText}>Edit</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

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
                {!ownRec.edit_enabled ? (
                  <Text style={styles.lockedNoteText}>
                    Details are locked. Ask Master Admin to enable editing if corrections are needed.
                  </Text>
                ) : null}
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
              onChangeText={(txt) => {
                setSearchQuery(txt);
                setSelectedIds([]);
              }}
            />
            {searchQuery ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setSelectedIds([]);
                }}
              >
                <Ionicons name="close" size={16} color="#5c7265" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Select All / Deselect All Toolbar (scoped safely to current page!) */}
          {!loading && !pageLoading && records.length > 0 ? (() => {
            const pageIds = records.map((r) => r?.id).filter(Boolean);
            const allSelected =
              pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
            return (
              <>
                <View style={styles.selectionBar}>
                  <View style={styles.selectionBtnsGroup}>
                    <TouchableOpacity
                      style={[
                        styles.selectionBtn,
                        allSelected && { backgroundColor: '#16a34a' },
                      ]}
                      onPress={handleSelectAllPage}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="checkbox" size={14} color="#ffffff" />
                      <Text style={styles.selectionBtnText}>
                        Select All ({pageIds.length})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.selectionBtnClear,
                        selectedIds.length === 0 && styles.selectionBtnClearDisabled,
                      ]}
                      onPress={handleDeselectAll}
                      disabled={selectedIds.length === 0}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="square-outline" size={14} color="#334155" />
                      <Text style={styles.selectionBtnClearText}>Deselect All</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.selectedCountPill}>
                    <Text style={styles.selectedCountText}>
                      {selectedIds.length} Selected
                    </Text>
                  </View>
                </View>

                {selectedIds.length > 0 ? (
                  <View style={styles.bulkActionsBar}>
                    <TouchableOpacity
                      style={styles.miniBtnBlue}
                      onPress={() => handleBulkEditGrant(true)}
                      disabled={bulkBusy}
                    >
                      <Ionicons name="create-outline" size={13} color="#ffffff" />
                      <Text style={styles.miniActionText}>
                        Allow Edit ({selectedIds.length})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.miniBtnSlate}
                      onPress={() => handleBulkEditGrant(false)}
                      disabled={bulkBusy}
                    >
                      <Ionicons name="lock-closed" size={13} color="#ffffff" />
                      <Text style={styles.miniActionText}>Lock Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.miniBtnRed}
                      onPress={handleBulkDelete}
                      disabled={bulkBusy}
                    >
                      {bulkBusy ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Ionicons name="trash-outline" size={13} color="#ffffff" />
                      )}
                      <Text style={styles.miniActionText}>
                        Delete ({selectedIds.length})
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </>
            );
          })() : null}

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
              const isSelected = Boolean(rec.id && selectedIds.includes(rec.id));

              return (
                <TouchableOpacity
                  key={rec.id || `rk-${idx}`}
                  style={[styles.recordCard, isSelected && styles.recordCardSelected]}
                  activeOpacity={0.85}
                  onPress={() => setSelectedCardRecord(rec)}
                >
                  <View style={styles.recordTopRow}>
                    <TouchableOpacity
                      style={styles.recordCheckbox}
                      onPress={() => toggleSelectRow(rec.id)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons
                        name={isSelected ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={isSelected ? '#059669' : '#64748b'}
                      />
                    </TouchableOpacity>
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
                      <Text style={styles.tapCardHintText}>ID Card</Text>
                    </View>
                    <View style={styles.recordActionsWrap}>
                      {!isRowPaid ? (
                        <TouchableOpacity
                          style={styles.miniBtnLocked}
                          onPress={() =>
                            Alert.alert(
                              'Payment Required',
                              'Approval unlocks only after payment is completed.'
                            )
                          }
                        >
                          <Ionicons name="lock-closed" size={11} color="#92400e" />
                          <Text style={styles.miniBtnLockedText}>Unpaid</Text>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        style={rec.edit_enabled ? styles.miniBtnSlate : styles.miniBtnBlue}
                        onPress={() => handleToggleEditGrant(rec)}
                        disabled={busyRecordId === rec.id}
                      >
                        <Ionicons
                          name={rec.edit_enabled ? 'lock-closed' : 'create-outline'}
                          size={12}
                          color="#ffffff"
                        />
                        <Text style={styles.miniActionText}>
                          {rec.edit_enabled ? 'Lock Edit' : 'Allow Edit'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.miniBtnRed}
                        onPress={() => handleDeleteRecord(rec)}
                        disabled={busyRecordId === rec.id}
                      >
                        <Ionicons name="trash-outline" size={12} color="#ffffff" />
                        <Text style={styles.miniActionText}>Delete</Text>
                      </TouchableOpacity>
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
                <Text style={styles.paySummaryText}>
                  Name: {paymentModalMode === 'complete_pending' ? pendingPayRecord?.name : name}
                </Text>
                <Text style={styles.paySummaryText}>
                  Phone: {paymentModalMode === 'complete_pending' ? pendingPayRecord?.phone : phone}
                </Text>
                <Text style={styles.paySummaryText}>
                  Address: D.No{' '}
                  {paymentModalMode === 'complete_pending' ? pendingPayRecord?.door_no : doorNo},{' '}
                  {paymentModalMode === 'complete_pending' ? pendingPayRecord?.area : area}
                </Text>
                <View style={styles.payFeeRow}>
                  <Text style={styles.payFeeLabel}>Rukuniyat Fee</Text>
                  <Text style={styles.payFeeValue}>₹{activeFee}</Text>
                </View>
              </View>

              <Text style={{ fontSize: 11, color: '#475569', marginBottom: 8, fontWeight: '600' }}>
                Approval is granted ONLY after payment is completed.
              </Text>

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
                onPress={() =>
                  paymentModalMode === 'complete_pending'
                    ? handleCompletePendingPayment()
                    : handleConfirmPaymentAndSubmit({ payLater: false })
                }
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="checkmark-circle" size={17} color="#fff" />
                )}
                <Text style={styles.payConfirmText}>
                  {submitting
                    ? 'Verifying & Approving...'
                    : paymentModalMode === 'complete_pending'
                      ? 'Complete Payment & Approve'
                      : 'Payment Done • Approve Now'}
                </Text>
              </TouchableOpacity>

              <View style={styles.payBtnsRow}>
                <TouchableOpacity
                  style={
                    paymentModalMode === 'complete_pending'
                      ? [styles.payBackBtn, { flex: 1 }]
                      : styles.payBackBtn
                  }
                  onPress={() => {
                    setShowPaymentModal(false);
                    setPendingPayRecord(null);
                  }}
                  disabled={submitting}
                >
                  <Text style={styles.payCancelText}>Back</Text>
                </TouchableOpacity>
                {paymentModalMode !== 'complete_pending' ? (
                  <TouchableOpacity
                    style={styles.payLaterBtn}
                    onPress={() => handleConfirmPaymentAndSubmit({ payLater: true })}
                    disabled={submitting}
                  >
                    <Ionicons name="time-outline" size={15} color="#92400e" />
                    <Text style={styles.payLaterText}>Pay Later (Keep Pending)</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Normal User Edit Details Modal (ONLY when Master Admin granted edit_enabled!) */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.payBackdrop}>
          <ScrollView
            style={{ width: '100%' }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.payCard}>
              <Text style={styles.payTitle}>Edit Rukuniyat Details</Text>
              <View style={[styles.editLockedPaymentNote, { marginTop: 8 }]}>
                <Ionicons name="lock-closed" size={14} color="#334155" />
                <Text style={styles.editLockedPaymentText}>
                  Payment details are locked and cannot be edited.
                </Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Photo</Text>
                <View style={[styles.photoPickerRow, { marginTop: 4 }]}>
                  <View style={styles.photoPreviewBox}>
                    {editPhoto?.uri ? (
                      <Image
                        source={{ uri: editPhoto.uri }}
                        style={styles.photoPreviewImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons name="person" size={30} color="#7c9686" />
                    )}
                  </View>
                  <View style={styles.photoBtnsCol}>
                    <TouchableOpacity
                      style={styles.photoActionBtn}
                      onPress={() => pickEditPhoto(false)}
                    >
                      <Ionicons name="image-outline" size={15} color="#0c4324" />
                      <Text style={styles.photoActionText}>Gallery</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.photoActionBtn}
                      onPress={() => pickEditPhoto(true)}
                    >
                      <Ionicons name="camera-outline" size={15} color="#0c4324" />
                      <Text style={styles.photoActionText}>Camera</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full Name *</Text>
                <View style={[styles.inputWrap, { marginTop: 4 }]}>
                  <TextInput
                    style={styles.input}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Full Name"
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Phone Number *</Text>
                <View style={[styles.inputWrap, { marginTop: 4 }]}>
                  <TextInput
                    style={styles.input}
                    value={editPhone}
                    onChangeText={(v) => setEditPhone(v.replace(/\D/g, '').slice(0, 10))}
                    keyboardType="phone-pad"
                    maxLength={10}
                    placeholder="10-digit mobile"
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Aadhaar Number *</Text>
                <View style={[styles.inputWrap, { marginTop: 4 }]}>
                  <TextInput
                    style={styles.input}
                    value={editAadhaar}
                    onChangeText={(v) => setEditAadhaar(v.replace(/\D/g, '').slice(0, 12))}
                    keyboardType="number-pad"
                    maxLength={12}
                    placeholder="12-digit Aadhaar"
                  />
                </View>
              </View>

              <View style={styles.doorAreaRow}>
                <View style={[styles.fieldGroup, { flex: 0.38 }]}>
                  <Text style={styles.label}>Door No. *</Text>
                  <View style={[styles.inputWrap, { marginTop: 4 }]}>
                    <TextInput
                      style={styles.input}
                      value={editDoorNo}
                      onChangeText={setEditDoorNo}
                      placeholder="D.No"
                    />
                  </View>
                </View>
                <View style={[styles.fieldGroup, { flex: 0.62 }]}>
                  <Text style={styles.label}>Area *</Text>
                  <View style={[styles.inputWrap, { marginTop: 4 }]}>
                    <TextInput
                      style={styles.input}
                      value={editArea}
                      onChangeText={setEditArea}
                      placeholder="Area / Street"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.payBtnsRow}>
                <TouchableOpacity
                  style={styles.payBackBtn}
                  onPress={() => setShowEditModal(false)}
                  disabled={savingEdit}
                >
                  <Text style={styles.payCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.payConfirmBtn, { flex: 0.65 }]}
                  onPress={handleSaveUserEdit}
                  disabled={savingEdit}
                >
                  {savingEdit ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  )}
                  <Text style={styles.payConfirmText}>
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </Text>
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
