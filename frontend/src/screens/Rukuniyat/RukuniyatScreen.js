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
  prepareAndSendRukuniyatPdfOnWhatsApp,
  shareLocalPdfFile,
} from '../../services/rukuniyatExportService';
import RukuniyatIdCardModal, {
  RukuniyatIdCard,
} from '../../components/RukuniyatIdCardModal';
import styles from '../../styles/RukuniyatScreen.styles';

const PAGE_SIZE = 10; // Strict 10 rows per page (crash-proof at 1,00,000+ rows)
const MAX_EXCEL_EXPORT = 1200; // 20 exact printed pages x 60 members/page
const MAX_PDF_EXPORT = 1200; // 20 pages x EXACTLY 60 records/page
const LOCAL_EXTRAS_KEY = 'rukuniyat_local_extras_v2';
const LEGACY_EXTRAS_KEY = 'rukuniyat_local_extras_v1';
const CACHE_META_KEY = 'rukuniyat_screen_cache_v6';

const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
const AADHAAR_RE = /^\d{12}$/;

const DEFAULT_CONFIG = {
  enabled: false,
  schedule_enabled: false,
  start_at: null,
  end_at: null,
  fee: 100, // Strictly offline cash collected by Masjid Admin (min Rs.1)
  title: 'Buy Rukuniyat',
  note: 'Coming Soon',
};

const memoryCache = {
  byRoleKey: {},
};

function sanitizeIndianPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 10);
}

function sanitizeAadhaar(raw) {
  return String(raw || '').replace(/\D/g, '').slice(0, 12);
}

function maskAadhaar(raw) {
  const digits = sanitizeAadhaar(raw);
  if (digits.length >= 4) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }
  return 'XXXX XXXX XXXX';
}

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

function statusColors(isPaid, status) {
  if (isPaid) return { label: 'PAID', bg: '#dcfce7', text: '#166534' };
  const s = String(status || 'pending').toLowerCase();
  if (s === 'rejected') return { label: 'REJECTED', bg: '#fee2e2', text: '#991b1b' };
  return { label: 'PENDING', bg: '#fef3c7', text: '#92400e' };
}

function evaluateWindowState(cfg, nowDate = new Date()) {
  if (!cfg?.enabled) {
    return { isOpen: false, state: 'disabled', label: 'COMING SOON', detail: 'Currently disabled by Master Admin.' };
  }
  if (!cfg.schedule_enabled) {
    return { isOpen: true, state: 'open', label: 'OPEN', detail: 'Open for Masjid Musalli registrations (Offline Fee).' };
  }
  const nowMs = nowDate.getTime();
  const startMs = cfg.start_at ? new Date(cfg.start_at).getTime() : null;
  const endMs = cfg.end_at ? new Date(cfg.end_at).getTime() : null;
  if (startMs && nowMs < startMs) {
    return { isOpen: false, state: 'scheduled', label: 'SCHEDULED', detail: `Opens on ${formatDateTimeShort(cfg.start_at)}` };
  }
  if (endMs && nowMs > endMs) {
    return { isOpen: false, state: 'ended', label: 'CLOSED', detail: `Window closed on ${formatDateTimeShort(cfg.end_at)}` };
  }
  return {
    isOpen: true,
    state: 'open',
    label: 'OPEN',
    detail: endMs ? `Open until ${formatDateTimeShort(cfg.end_at)}` : 'Scheduled window is currently open.',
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

export default function RukuniyatScreen({ navigation }) {
  const { user, role } = useAuth();
  const isMasterAdmin = role === 'master_admin';
  const isMasjidAdmin = role === 'admin';
  const cacheKey = `${role || 'user'}:${user?.id || 'anon'}`;
  const cached = memoryCache.byRoleKey[cacheKey];

  const [config, setConfig] = useState(() => cached?.config || DEFAULT_CONFIG);
  const [loading, setLoading] = useState(() => !cached);
  const [pageLoading, setPageLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);

  // Masjids directory (for Musalli Masjid selector + Admin display)
  const [masjids, setMasjids] = useState(() => cached?.masjids || []);
  const [adminMasjidId, setAdminMasjidId] = useState(() => cached?.adminMasjidId || user?.assigned_masjid_id || null);
  const [showMasjidPicker, setShowMasjidPicker] = useState(false);
  const [masjidPickerTarget, setMasjidPickerTarget] = useState('new'); // 'new' | 'edit'
  const [masjidSearch, setMasjidSearch] = useState('');

  // Records: Master Admin paginated list OR User's own record
  const [records, setRecords] = useState(() => cached?.records || []);
  const [ownRecord, setOwnRecord] = useState(() => cached?.ownRecord || null);
  const [masjidRecords, setMasjidRecords] = useState(() => cached?.masjidRecords || []);
  const [page, setPage] = useState(() => cached?.page || 1);
  const [stats, setStats] = useState(
    () => cached?.stats || { total: 0, pending: 0, approved: 0, rejected: 0, matching: 0 }
  );
  const [searchQuery, setSearchQuery] = useState(() => cached?.searchQuery || '');
  const [debouncedQuery, setDebouncedQuery] = useState(() => cached?.searchQuery || '');

  // Local & Cross-device metadata fallback maps (for pre-v5 SQL compatibility)
  const [localExtrasMap, setLocalExtrasMap] = useState({});
  const [metaMap, setMetaMap] = useState(() => cached?.metaMap || {});
  const [editGrantsMap, setEditGrantsMap] = useState(() => cached?.editGrantsMap || {});

  // Selection & Busy state (Master Admin)
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyRecordId, setBusyRecordId] = useState(null);

  // Identity Card Modal
  const [selectedCardRecord, setSelectedCardRecord] = useState(null);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [sendingWaId, setSendingWaId] = useState(null);

  // Registration Form State (Users & Admins — 1 registration per account, own account only!)
  const lockedAccountName = !isMasterAdmin ? String(user?.name || '').trim() : '';
  const lockedAccountPhone = !isMasterAdmin ? sanitizeIndianPhone(user?.phone || '') : '';
  const [name, setName] = useState(lockedAccountName);
  const [phone, setPhone] = useState(lockedAccountPhone);
  const [aadhaar, setAadhaar] = useState('');
  const [hideAadhaar, setHideAadhaar] = useState(true);
  const [doorNo, setDoorNo] = useState('');
  const [area, setArea] = useState('');
  const [selectedMasjid, setSelectedMasjid] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Normal User Edit Modal (ONLY when Master Admin enables edit)
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTargetRecord, setEditTargetRecord] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAadhaar, setEditAadhaar] = useState('');
  const [editHideAadhaar, setEditHideAadhaar] = useState(true);
  const [editDoorNo, setEditDoorNo] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editMasjid, setEditMasjid] = useState(null);
  const [editPhoto, setEditPhoto] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Master Admin Config State (Offline Fee Only — NO UPI / Online Payment fields!)
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftScheduleEnabled, setDraftScheduleEnabled] = useState(false);
  const [draftStartAt, setDraftStartAt] = useState(() => new Date());
  const [draftEndAt, setDraftEndAt] = useState(() => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  const [draftFee, setDraftFee] = useState('100');
  const [savingConfig, setSavingConfig] = useState(false);
  const [pickerState, setPickerState] = useState(null);
  const [exportingType, setExportingType] = useState(null);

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

  const activeFee = Math.max(1, Number(config.fee) || 100);
  const windowState = useMemo(() => evaluateWindowState(config), [config]);
  const isFormDisabled = !windowState.isOpen;
  const alreadyRegistered = !isMasterAdmin && Boolean(ownRecord);

  const syncDraftFromConfig = useCallback((cfg) => {
    setDraftEnabled(Boolean(cfg?.enabled));
    setDraftScheduleEnabled(Boolean(cfg?.schedule_enabled));
    setDraftStartAt(cfg?.start_at ? new Date(cfg.start_at) : new Date());
    setDraftEndAt(
      cfg?.end_at ? new Date(cfg.end_at) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    );
    setDraftFee(String(Math.max(1, Number(cfg?.fee) || 100)));
  }, []);

  useEffect(() => {
    if (!isMasterAdmin) {
      if (lockedAccountName) setName(lockedAccountName);
      if (INDIAN_MOBILE_RE.test(lockedAccountPhone)) setPhone(lockedAccountPhone);
    }
  }, [isMasterAdmin, lockedAccountName, lockedAccountPhone]);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(LEGACY_EXTRAS_KEY).catch(() => null),
      AsyncStorage.getItem(LOCAL_EXTRAS_KEY).catch(() => null),
    ])
      .then(([v1Raw, v2Raw]) => {
        const v1 = v1Raw ? JSON.parse(v1Raw) || {} : {};
        const v2 = v2Raw ? JSON.parse(v2Raw) || {} : {};
        setLocalExtrasMap({ ...v1, ...v2 });
      })
      .catch(() => {});
  }, []);

  const persistMemory = useCallback(
    (patch) => {
      memoryCache.byRoleKey[cacheKey] = {
        ...(memoryCache.byRoleKey[cacheKey] || {}),
        ...patch,
        ts: Date.now(),
      };
    },
    [cacheKey]
  );

  const enrichRecord = useCallback(
    (rec, overrideMeta = null, overrideGrants = null) => {
      if (!rec) return rec;
      const extra = rec?.id ? localExtrasMap[rec.id] : null;
      const meta = rec?.id ? (overrideMeta || metaMap)[rec.id] : null;
      const grants = overrideGrants || editGrantsMap;

      const resolvedMasjidId = rec.masjid_id || meta?.masjid_id || extra?.masjid_id || null;
      let resolvedMasjidName = rec.masjid_name || meta?.masjid_name || extra?.masjid_name || '';
      if (!resolvedMasjidName && resolvedMasjidId && masjids.length > 0) {
        resolvedMasjidName = masjids.find((m) => m.id === resolvedMasjidId)?.name || '';
      }

      // STRICT offline payment truth: ONLY PAID once Masjid Admin / Master Admin marks it paid!
      const rawPay =
        meta?.payment_status ?? rec.payment_status ?? extra?.payment_status ?? null;
      const isRowPaid =
        String(rawPay || '').toLowerCase() === 'paid' ||
        String(rawPay || '').toLowerCase() === 'completed';

      return {
        ...rec,
        masjid_id: resolvedMasjidId,
        masjid_name: resolvedMasjidName || '-',
        photo_url: rec.photo_url || meta?.photo_url || extra?.photo_url || null,
        payment_status: isRowPaid ? 'paid' : 'pending',
        payment_amount: rec.payment_amount ?? meta?.payment_amount ?? extra?.payment_amount ?? activeFee,
        payment_ref: meta?.payment_ref || rec.payment_ref || extra?.payment_ref || 'OFFLINE_MASJID',
        status: isRowPaid ? 'approved' : String(rec.status || '').toLowerCase() === 'rejected' ? 'rejected' : 'pending',
        edit_enabled: Boolean(rec.edit_enabled) || Boolean(rec?.id && grants[rec.id]),
      };
    },
    [localExtrasMap, metaMap, editGrantsMap, masjids, activeFee]
  );

  const fetchStats = useCallback(async () => {
    if (!isMasterAdmin) return null;
    const [totalRes, pendingRes, approvedRes, rejectedRes] = await Promise.all([
      supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true }),
      supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true }).in('status', ['approved', 'verified']),
      supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true }).eq('status', 'rejected'),
    ]);
    return {
      total: totalRes.count || 0,
      pending: pendingRes.count || 0,
      approved: approvedRes.count || 0,
      rejected: rejectedRes.count || 0,
    };
  }, [isMasterAdmin]);

  const fetchMasterPage = useCallback(
    async ({ targetPage = 1, queryText = '', withExactCount = false } = {}) => {
      if (!isMasterAdmin) return { list: [], count: 0 };
      const from = (targetPage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const orFilter = buildSearchFilter(queryText);

      let q = supabase
        .from('rukuniyat_applications')
        .select('*', withExactCount ? { count: 'exact' } : undefined)
        .order('created_at', { ascending: false })
        .range(from, to);
      if (orFilter) q = q.or(orFilter);

      const { data, error, count } = await q;
      if (error) {
        if (isMissingTableError(error)) {
          setTableMissing(true);
          setRecords([]);
          return { list: [], count: 0 };
        }
        throw error;
      }
      setTableMissing(false);
      const list = Array.isArray(data) ? data : [];
      setRecords(list);
      setPage(targetPage);
      persistMemory({ records: list, page: targetPage, searchQuery: queryText });
      return { list, count };
    },
    [isMasterAdmin, persistMemory]
  );

  const fetchMasjidMusallis = useCallback(
    async (assignedId, freshMeta = null) => {
      if (!isMasjidAdmin) {
        setMasjidRecords([]);
        return [];
      }
      try {
        // 1. Primary: backend service-role endpoint strictly scoped to public.users.assigned_masjid_id
        //    (Guarantees Masjid Admin ALWAYS receives their Masjid's Musallis even if RLS differs!)
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token || null;
        if (token) {
          try {
            const res = await fetch(`${API_URL}/api/payments/rukuniyat/my-masjid`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            const json = await res.json().catch(() => ({}));
            if (res.ok && json?.success && Array.isArray(json.records)) {
              setMasjidRecords(json.records);
              if (json.masjidId) setAdminMasjidId(json.masjidId);
              persistMemory({
                masjidRecords: json.records,
                adminMasjidId: json.masjidId || assignedId,
              });
              return json.records;
            }
          } catch (_) {}
        }

        if (!assignedId) {
          setMasjidRecords([]);
          return [];
        }

        // 2. Direct Supabase query by masjid_id
        const { data, error } = await supabase
          .from('rukuniyat_applications')
          .select('*')
          .eq('masjid_id', assignedId)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!error && Array.isArray(data)) {
          setMasjidRecords(data);
          persistMemory({ masjidRecords: data, adminMasjidId: assignedId });
          return data;
        }

        // 3. Fallback before SQL migration columns: lookup via rukuniyat_meta_map
        if (error && isMissingColumnError(error)) {
          const mapToUse = freshMeta || metaMap;
          const matchingIds = Object.keys(mapToUse).filter(
            (id) => String(mapToUse[id]?.masjid_id || '') === String(assignedId)
          );
          if (matchingIds.length === 0) {
            setMasjidRecords([]);
            return [];
          }
          const { data: rows } = await supabase
            .from('rukuniyat_applications')
            .select('*')
            .in('id', matchingIds.slice(0, 200))
            .order('created_at', { ascending: false });
          const list = Array.isArray(rows) ? rows : [];
          setMasjidRecords(list);
          persistMemory({ masjidRecords: list, adminMasjidId: assignedId });
          return list;
        }

        if (error) {
          console.warn('Masjid Musallis fetch error:', error.message);
          Toast.show({
            type: 'error',
            text1: 'Could Not Load Musallis',
            text2: error.message || 'Pull down to retry.',
          });
        }
      } catch (err) {
        console.warn('Fetch masjid musallis warning:', err?.message);
      }
      return [];
    },
    [isMasjidAdmin, metaMap, persistMemory]
  );

  const loadAll = useCallback(
    async ({ force = false, silent = false } = {}) => {
      if (!force && memoryCache.byRoleKey[cacheKey]?.loadedOnce) {
        syncDraftFromConfig(memoryCache.byRoleKey[cacheKey].config);
        setLoading(false);
        if (!silent) {
          // Instant cached render with zero spinner, plus silent background refresh so
          // new Musalli registrations & PAID status updates ALWAYS show up live!
          loadAll({ force: true, silent: true });
        }
        return;
      }
      try {
        if (!force) {
          const snapRaw = await AsyncStorage.getItem(`${CACHE_META_KEY}_${cacheKey}`).catch(() => null);
          if (snapRaw) {
            try {
              const snap = JSON.parse(snapRaw);
              if (snap?.config) setConfig(snap.config);
              if (Array.isArray(snap?.masjids)) setMasjids(snap.masjids);
              if (snap?.stats) setStats(snap.stats);
              if (snap?.ownRecord) setOwnRecord(snap.ownRecord);
              if (Array.isArray(snap?.records)) setRecords(snap.records);
              if (Array.isArray(snap?.masjidRecords)) setMasjidRecords(snap.masjidRecords);
              setLoading(false);
            } catch (_) {}
          }
        }

        const [cfgRes, grantsRes, metaRes, masjidsRes] = await Promise.all([
          supabase.from('app_settings').select('value').eq('id', 'rukuniyat_config').maybeSingle(),
          supabase.from('app_settings').select('value').eq('id', 'rukuniyat_edit_grants').maybeSingle(),
          supabase.from('app_settings').select('value').eq('id', 'rukuniyat_meta_map').maybeSingle(),
          supabase.from('masjids').select('id, name, address').order('name', { ascending: true }),
        ]);

        const nextConfig =
          cfgRes?.data?.value && typeof cfgRes.data.value === 'object'
            ? {
                ...DEFAULT_CONFIG,
                ...cfgRes.data.value,
                enabled: Boolean(cfgRes.data.value.enabled),
                schedule_enabled: Boolean(cfgRes.data.value.schedule_enabled),
              }
            : DEFAULT_CONFIG;
        setConfig(nextConfig);
        syncDraftFromConfig(nextConfig);

        const nextGrants =
          grantsRes?.data?.value && typeof grantsRes.data.value === 'object'
            ? grantsRes.data.value
            : {};
        setEditGrantsMap(nextGrants);

        const nextMeta =
          metaRes?.data?.value && typeof metaRes.data.value === 'object'
            ? metaRes.data.value
            : {};
        setMetaMap(nextMeta);

        const nextMasjids = Array.isArray(masjidsRes?.data) ? masjidsRes.data : [];
        setMasjids(nextMasjids);

        let nextOwn = null;
        let nextRecords = [];
        let nextMasjidRecords = [];
        let resolvedAdminMasjidId = user?.assigned_masjid_id || null;
        let finalStats = { total: 0, pending: 0, approved: 0, rejected: 0, matching: 0 };

        if (isMasterAdmin) {
          const [sRes, pRes] = await Promise.all([
            fetchStats(),
            fetchMasterPage({
              targetPage: 1,
              queryText: debouncedQuery,
              withExactCount: Boolean(debouncedQuery.trim()),
            }),
          ]);
          nextRecords = pRes?.list || [];
          finalStats = sRes
            ? { ...sRes, matching: typeof pRes?.count === 'number' ? pRes.count : sRes.total }
            : finalStats;
          setStats(finalStats);
        } else {
          if (user?.id) {
            const { data: ownRows, error: ownErr } = await supabase
              .from('rukuniyat_applications')
              .select('*')
              .eq('user_id', user.id)
              .order('created_at', { ascending: false })
              .limit(1);
            if (ownErr && isMissingTableError(ownErr)) {
              setTableMissing(true);
            } else {
              setTableMissing(false);
              nextOwn = Array.isArray(ownRows) && ownRows.length > 0 ? ownRows[0] : null;
            }
          }
          setOwnRecord(nextOwn);

          if (isMasjidAdmin) {
            if (!resolvedAdminMasjidId && user?.id) {
              const { data: uRow } = await supabase
                .from('users')
                .select('assigned_masjid_id')
                .eq('id', user.id)
                .maybeSingle();
              if (uRow?.assigned_masjid_id) {
                resolvedAdminMasjidId = uRow.assigned_masjid_id;
              }
            }
            setAdminMasjidId(resolvedAdminMasjidId);
            if (resolvedAdminMasjidId) {
              nextMasjidRecords = await fetchMasjidMusallis(resolvedAdminMasjidId, nextMeta);
              // Pre-select admin's own assigned masjid for convenience
              const mObj = nextMasjids.find((m) => m.id === resolvedAdminMasjidId);
              if (mObj) setSelectedMasjid((prev) => prev || mObj);
            }
          }
        }

        persistMemory({
          loadedOnce: true,
          config: nextConfig,
          masjids: nextMasjids,
          editGrantsMap: nextGrants,
          metaMap: nextMeta,
          stats: finalStats,
          records: nextRecords,
          ownRecord: nextOwn,
          masjidRecords: nextMasjidRecords,
          adminMasjidId: resolvedAdminMasjidId,
          page: 1,
          searchQuery: debouncedQuery,
        });

        AsyncStorage.setItem(
          `${CACHE_META_KEY}_${cacheKey}`,
          JSON.stringify({
            config: nextConfig,
            masjids: nextMasjids,
            stats: finalStats,
            ownRecord: nextOwn,
            records: nextRecords,
            masjidRecords: nextMasjidRecords,
          })
        ).catch(() => {});
      } catch (err) {
        console.warn('Rukuniyat load warning:', err?.message || err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      cacheKey,
      debouncedQuery,
      fetchMasjidMusallis,
      fetchMasterPage,
      fetchStats,
      isMasjidAdmin,
      isMasterAdmin,
      persistMemory,
      syncDraftFromConfig,
      user?.assigned_masjid_id,
      user?.id,
    ]
  );

  // Initial load + focus refresh + LIVE Supabase Realtime sync!
  // Musalli submit -> Masjid Admin sees it instantly.
  // Masjid Admin clicks PAID -> User's Download PDF & WhatsApp unlock instantly.
  useEffect(() => {
    loadAll({ force: false });

    const focusUnsub = navigation?.addListener?.('focus', () => {
      loadAll({ force: true, silent: true });
    });

    const rtChannel = supabase
      .channel(`rukuniyat_live_${cacheKey}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rukuniyat_applications' },
        () => {
          loadAll({ force: true, silent: true });
        }
      )
      .subscribe();

    return () => {
      if (typeof focusUnsub === 'function') focusUnsub();
      supabase.removeChannel(rtChannel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced server-side search for Master Admin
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
        const res = await fetchMasterPage({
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
      await fetchMasterPage({ targetPage: nextPage, queryText: debouncedQuery, withExactCount: false });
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
      Alert.alert('Fee Required', 'Please set a Rukuniyat offline fee of at least ₹1.');
      return;
    }
    setSavingConfig(true);
    const nextConfig = {
      enabled: draftEnabled,
      schedule_enabled: draftScheduleEnabled,
      start_at: draftScheduleEnabled ? draftStartAt.toISOString() : null,
      end_at: draftScheduleEnabled ? draftEndAt.toISOString() : null,
      fee: numericFee,
      title: 'Buy Rukuniyat',
      note: draftEnabled ? 'Open for Masjid registrations (Offline Fee)' : 'Coming Soon',
    };
    try {
      const { error } = await supabase
        .from('app_settings')
        .upsert(
          { id: 'rukuniyat_config', value: nextConfig, updated_at: new Date().toISOString() },
          { onConflict: 'id' }
        );
      if (error) throw error;
      setConfig(nextConfig);
      persistMemory({ config: nextConfig });
      Toast.show({
        type: 'success',
        text1: 'Settings Saved',
        text2: nextConfig.enabled
          ? `Offline Rukuniyat fee set to ₹${numericFee}.`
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
      base.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
    } else {
      base.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    }
    if (current.target === 'start') setDraftStartAt(base);
    else setDraftEndAt(base);
  };

  const pickMemberPhoto = async (useCamera = false, target = 'new') => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow camera/gallery access to choose a member photo.');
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
        const picked = {
          uri: asset.uri,
          base64: asset.base64,
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName || `rukuniyat-${Date.now()}.jpg`,
        };
        if (target === 'edit') setEditPhoto(picked);
        else setPhoto(picked);
      }
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Photo Error', text2: err?.message });
    }
  };

  // Submit Rukuniyat (OFFLINE ONLY — starts strictly PENDING until Masjid Admin / Master Admin marks PAID!)
  const handleSubmitRukuniyat = async () => {
    if (alreadyRegistered) {
      Alert.alert('Already Registered', 'Each user account can register Rukuniyat only once.');
      return;
    }
    if (isFormDisabled) {
      Toast.show({ type: 'info', text1: windowState.label, text2: windowState.detail });
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = sanitizeIndianPhone(phone);
    const cleanAadhaar = sanitizeAadhaar(aadhaar);
    const cleanDoor = doorNo.trim();
    const cleanArea = area.trim();

    if (!selectedMasjid?.id) {
      Toast.show({ type: 'error', text1: 'Select Masjid', text2: 'Please choose your Masjid.' });
      return;
    }
    if (cleanName.length < 2) {
      Toast.show({ type: 'error', text1: 'Invalid Name', text2: 'Please enter full name.' });
      return;
    }
    if (!INDIAN_MOBILE_RE.test(cleanPhone)) {
      Alert.alert(
        'Invalid Indian Mobile Number',
        'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
      );
      return;
    }
    if (!AADHAAR_RE.test(cleanAadhaar)) {
      Alert.alert(
        'Invalid Aadhaar Number',
        'Aadhaar number must be exactly 12 digits (numbers only).'
      );
      return;
    }
    if (!cleanDoor || !cleanArea) {
      Toast.show({ type: 'error', text1: 'Address Required', text2: 'Enter both Door No. and Area.' });
      return;
    }
    if (!photo?.uri) {
      Toast.show({ type: 'error', text1: 'Photo Required', text2: 'Please upload a member photo.' });
      return;
    }

    setSubmitting(true);
    try {
      // Duplicate check on user_id
      if (user?.id) {
        const { data: existingRows } = await supabase
          .from('rukuniyat_applications')
          .select('id')
          .eq('user_id', user.id)
          .limit(1);
        if (Array.isArray(existingRows) && existingRows.length > 0) {
          Alert.alert('Already Registered', 'Your account has already registered Rukuniyat.');
          await loadAll({ force: true });
          return;
        }
      }

      // Upload member photo to Supabase Storage (NEVER silently save photo_url: null!)
      let uploadedPhotoUrl = null;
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
        console.warn('Photo upload failed:', upErr?.message);
        Alert.alert(
          'Photo Upload Failed',
          `Could not upload member photo (${upErr?.message || 'network error'}). Please try again.`
        );
        return;
      }
      if (!uploadedPhotoUrl) {
        Alert.alert(
          'Photo Upload Failed',
          'Could not get a public URL for your photo. Please check your internet and try again.'
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const basePayload = {
        user_id: user?.id || null,
        name: cleanName,
        phone: cleanPhone,
        aadhaar: cleanAadhaar,
        door_no: cleanDoor,
        area: cleanArea,
        status: 'pending',
      };
      const extendedPayload = {
        ...basePayload,
        photo_url: uploadedPhotoUrl,
        payment_status: 'pending',
        payment_amount: activeFee,
        payment_ref: 'OFFLINE_MASJID',
        masjid_id: selectedMasjid.id,
        masjid_name: selectedMasjid.name,
      };

      let { data, error } = await supabase
        .from('rukuniyat_applications')
        .insert([extendedPayload])
        .select()
        .single();

      let usedFallbackColumns = false;
      if (error && isMissingColumnError(error)) {
        usedFallbackColumns = true;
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
          Alert.alert('Already Registered', 'Each user account can register Rukuniyat only once.');
          await loadAll({ force: true });
          return;
        }
        if (isMissingTableError(error)) {
          Alert.alert('Setup Required', 'Rukuniyat database table is not created yet.');
          return;
        }
        throw error;
      }

      const insertedRow = {
        ...(data || extendedPayload),
        created_at: data?.created_at || nowIso,
        masjid_id: data?.masjid_id || selectedMasjid.id,
        masjid_name: data?.masjid_name || selectedMasjid.name,
        photo_url: data?.photo_url || uploadedPhotoUrl || photo.uri,
        payment_status: 'pending',
        payment_amount: activeFee,
        payment_ref: 'OFFLINE_MASJID',
        status: 'pending',
      };

      // Mirror real-record meta into app_settings so Masjid Admin sees it cross-device even before v5 SQL
      if (insertedRow?.id && (usedFallbackColumns || uploadedPhotoUrl)) {
        const nextMeta = {
          ...metaMap,
          [insertedRow.id]: {
            masjid_id: selectedMasjid.id,
            masjid_name: selectedMasjid.name,
            photo_url: uploadedPhotoUrl || null,
            payment_status: 'pending',
            payment_amount: activeFee,
            payment_ref: 'OFFLINE_MASJID',
          },
        };
        setMetaMap(nextMeta);
        (async () => {
          try {
            await supabase
              .from('app_settings')
              .upsert(
                { id: 'rukuniyat_meta_map', value: nextMeta, updated_at: nowIso },
                { onConflict: 'id' }
              );
          } catch (_) {}
        })();
      }

      if (insertedRow?.id) {
        const nextExtras = {
          ...localExtrasMap,
          [insertedRow.id]: {
            photo_url: insertedRow.photo_url,
            masjid_id: selectedMasjid.id,
            masjid_name: selectedMasjid.name,
            payment_status: 'pending',
            payment_amount: activeFee,
          },
        };
        setLocalExtrasMap(nextExtras);
        AsyncStorage.setItem(LOCAL_EXTRAS_KEY, JSON.stringify(nextExtras)).catch(() => {});
      }

      setAadhaar('');
      setDoorNo('');
      setArea('');
      setPhoto(null);
      setOwnRecord(insertedRow);
      persistMemory({ ownRecord: insertedRow });
      // Do NOT open Identity Card before payment is marked PAID!

      Toast.show({
        type: 'success',
        text1: 'Submitted (Payment Pending)',
        text2: `Pay ₹${activeFee} offline at ${selectedMasjid.name}. ID Card opens after PAID.`,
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

  // Masjid Admin (own masjid only) OR Master Admin marks offline cash payment PAID -> APPROVED!
  const handleMarkPaid = (rawRec) => {
    const rec = enrichRecord(rawRec);
    if (!rec?.id) return;
    Alert.alert(
      'Confirm Offline Cash Received',
      `Mark ₹${Number(rec.payment_amount) || activeFee} offline cash as PAID for "${rec.name}" (${rec.masjid_name})?\n\nTheir Identity Card will immediately update from PENDING to PAID.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark PAID',
          onPress: async () => {
            setBusyRecordId(rec.id);
            try {
              const { data: { session } } = await supabase.auth.getSession();
              const token = session?.access_token || null;
              let doneViaApi = false;

              if (token) {
                try {
                  const res = await fetch(`${API_URL}/api/payments/rukuniyat/mark-paid`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ application_id: rec.id }),
                  });
                  if (res.ok) doneViaApi = true;
                } catch (_) {}
              }

              const nowIso = new Date().toISOString();
              if (!doneViaApi) {
                let { data: updatedRow, error } = await supabase
                  .from('rukuniyat_applications')
                  .update({
                    payment_status: 'paid',
                    payment_amount: Number(rec.payment_amount) || activeFee,
                    payment_ref: 'OFFLINE_CASH_ADMIN',
                    status: 'approved',
                    paid_by: user?.id || null,
                    paid_at: nowIso,
                    updated_at: nowIso,
                  })
                  .eq('id', rec.id)
                  .select('id, payment_status, status')
                  .single();
                if (error && isMissingColumnError(error)) {
                  const retry = await supabase
                    .from('rukuniyat_applications')
                    .update({ status: 'approved', updated_at: nowIso })
                    .eq('id', rec.id)
                    .select('id, status')
                    .single();
                  updatedRow = retry.data;
                  error = retry.error;
                }
                if (error || !updatedRow) {
                  throw error || new Error('Permission denied — could not update record in database.');
                }
              }

              const nextMeta = {
                ...metaMap,
                [rec.id]: {
                  ...(metaMap[rec.id] || {}),
                  masjid_id: rec.masjid_id,
                  masjid_name: rec.masjid_name,
                  payment_status: 'paid',
                  payment_amount: Number(rec.payment_amount) || activeFee,
                  payment_ref: 'OFFLINE_CASH_ADMIN',
                },
              };
              setMetaMap(nextMeta);
              if (!doneViaApi) {
                (async () => {
                  try {
                    await supabase
                      .from('app_settings')
                      .upsert(
                        { id: 'rukuniyat_meta_map', value: nextMeta, updated_at: nowIso },
                        { onConflict: 'id' }
                      );
                  } catch (_) {}
                })();
              }

              const patchPaid = (r) =>
                r.id === rec.id
                  ? { ...r, payment_status: 'paid', payment_ref: 'OFFLINE_CASH_ADMIN', status: 'approved' }
                  : r;

              if (isMasterAdmin) {
                const nextList = records.map(patchPaid);
                setRecords(nextList);
                persistMemory({ records: nextList, metaMap: nextMeta });
                const freshStats = await fetchStats();
                if (freshStats) {
                  setStats((prev) => ({ ...prev, ...freshStats }));
                  persistMemory({ stats: { ...stats, ...freshStats } });
                }
              }
              if (isMasjidAdmin) {
                const nextM = masjidRecords.map(patchPaid);
                setMasjidRecords(nextM);
                persistMemory({ masjidRecords: nextM, metaMap: nextMeta });
              }
              if (ownRecord?.id === rec.id) {
                const updatedOwn = patchPaid(ownRecord);
                setOwnRecord(updatedOwn);
                persistMemory({ ownRecord: updatedOwn });
              }

              Toast.show({
                type: 'success',
                text1: 'Marked as PAID!',
                text2: `${rec.name}'s ID Card now shows PAID.`,
              });

              if (INDIAN_MOBILE_RE.test(sanitizeIndianPhone(rec.phone || ''))) {
                const paidRec = patchPaid(rec);
                Alert.alert(
                  'Send PAID ID Card on WhatsApp?',
                  `Send ${rec.name}'s PAID Identity Card PDF to +91 ${sanitizeIndianPhone(rec.phone)}?`,
                  [
                    { text: 'Not Now', style: 'cancel' },
                    { text: 'Send WhatsApp PDF', onPress: () => handleSendCardWhatsApp(paidRec) },
                  ]
                );
              }
            } catch (err) {
              Alert.alert('Update Failed', err?.message || 'Could not mark payment as PAID.');
            } finally {
              setBusyRecordId(null);
            }
          },
        },
      ]
    );
  };

  // Master Admin: Grant/Revoke Edit Permission
  const handleToggleEditGrant = async (rawRec) => {
    if (!isMasterAdmin || !rawRec?.id) return;
    const appId = rawRec.id;
    const nextAllowed = !(Boolean(rawRec.edit_enabled) || Boolean(editGrantsMap[appId]));
    setBusyRecordId(appId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || null;
      let doneViaApi = false;
      if (token) {
        try {
          const res = await fetch(`${API_URL}/api/admin/rukuniyat/${appId}/edit-grant`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
        const tmp = { ...editGrantsMap };
        if (nextAllowed) tmp[appId] = true;
        else delete tmp[appId];
        const { error: setErr } = await supabase
          .from('app_settings')
          .upsert(
            { id: 'rukuniyat_edit_grants', value: tmp, updated_at: new Date().toISOString() },
            { onConflict: 'id' }
          );
        if (setErr) throw setErr;
      }

      const nextMap = { ...editGrantsMap };
      if (nextAllowed) nextMap[appId] = true;
      else delete nextMap[appId];
      setEditGrantsMap(nextMap);

      const nextList = records.map((r) => (r.id === appId ? { ...r, edit_enabled: nextAllowed } : r));
      setRecords(nextList);
      persistMemory({ records: nextList, editGrantsMap: nextMap });

      Toast.show({
        type: 'success',
        text1: nextAllowed ? 'Edit Enabled' : 'Edit Locked',
        text2: nextAllowed
          ? 'User can edit details (payment locked).'
          : 'User editing disabled.',
      });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Failed', text2: err?.message });
    } finally {
      setBusyRecordId(null);
    }
  };

  // Master Admin: Delete single application
  const handleDeleteRecord = (rawRec) => {
    if (!isMasterAdmin || !rawRec?.id) return;
    Alert.alert(
      'Delete Application',
      `Delete "${rawRec.name || 'this member'}"'s Rukuniyat application permanently?`,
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
                const { error } = await supabase.from('rukuniyat_applications').delete().eq('id', appId);
                if (error) throw error;
              }
              setSelectedIds((prev) => prev.filter((id) => id !== appId));
              const remaining = records.filter((r) => r.id !== appId);
              setRecords(remaining);
              persistMemory({ records: remaining });
              const freshStats = await fetchStats();
              if (freshStats) {
                const nextStats = { ...freshStats, matching: Math.max(0, (stats.matching || freshStats.total) - 1) };
                setStats(nextStats);
                persistMemory({ stats: nextStats });
              }
              if (remaining.length === 0 && page > 1) {
                await fetchMasterPage({ targetPage: page - 1, queryText: debouncedQuery });
              }
              Toast.show({ type: 'success', text1: 'Deleted', text2: `${rawRec.name || 'Member'} removed.` });
            } catch (err) {
              Toast.show({ type: 'error', text1: 'Delete Failed', text2: err?.message });
            } finally {
              setBusyRecordId(null);
            }
          },
        },
      ]
    );
  };

  // Master Admin: Select All / Deselect All / Bulk Actions
  const toggleSelectRow = (id) => {
    if (!id) return;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSelectAllPage = () => {
    setSelectedIds(records.map((r) => r?.id).filter(Boolean));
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
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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
        const tmp = { ...editGrantsMap };
        targetIds.forEach((id) => {
          if (enabled) tmp[id] = true;
          else delete tmp[id];
        });
        const { error: setErr } = await supabase
          .from('app_settings')
          .upsert(
            { id: 'rukuniyat_edit_grants', value: tmp, updated_at: new Date().toISOString() },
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
      const nextList = records.map((r) => (idSet.has(r.id) ? { ...r, edit_enabled: enabled } : r));
      setRecords(nextList);
      persistMemory({ records: nextList, editGrantsMap: nextMap });
      setSelectedIds([]);
      Toast.show({ type: 'success', text1: enabled ? 'Edit Enabled (Bulk)' : 'Edit Locked (Bulk)', text2: `Updated ${targetIds.length} record(s).` });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Bulk Action Failed', text2: err?.message });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = () => {
    if (!isMasterAdmin || selectedIds.length === 0 || bulkBusy) return;
    const targetIds = [...selectedIds];
    Alert.alert(
      'Delete Selected Applications',
      `Permanently delete ${targetIds.length} selected Rukuniyat application(s)?`,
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
              let doneViaApi = false;
              if (token) {
                try {
                  const res = await fetch(`${API_URL}/api/admin/rukuniyat/bulk-delete`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ ids: targetIds }),
                  });
                  if (res.ok) doneViaApi = true;
                } catch (_) {}
              }
              if (!doneViaApi) {
                const { error } = await supabase.from('rukuniyat_applications').delete().in('id', targetIds);
                if (error) throw error;
              }
              const idSet = new Set(targetIds);
              const remaining = records.filter((r) => !idSet.has(r.id));
              setRecords(remaining);
              setSelectedIds([]);
              persistMemory({ records: remaining });
              const freshStats = await fetchStats();
              if (freshStats) {
                const nextStats = { ...freshStats, matching: Math.max(0, (stats.matching || freshStats.total) - targetIds.length) };
                setStats(nextStats);
                persistMemory({ stats: nextStats });
              }
              if (remaining.length === 0) {
                await fetchMasterPage({ targetPage: Math.max(1, page - 1), queryText: debouncedQuery });
              }
              Toast.show({ type: 'success', text1: 'Bulk Delete Done', text2: `${targetIds.length} deleted.` });
            } catch (err) {
              Toast.show({ type: 'error', text1: 'Bulk Delete Failed', text2: err?.message });
            } finally {
              setBulkBusy(false);
            }
          },
        },
      ]
    );
  };

  // Normal User Edit Modal (ONLY enabled when Master Admin granted edit_enabled)
  const handleOpenUserEdit = (rec) => {
    if (!rec?.edit_enabled) {
      Alert.alert('Editing Locked', 'Ask Master Admin to enable editing first.');
      return;
    }
    setEditTargetRecord(rec);
    setEditName(String(rec.name || ''));
    setEditPhone(sanitizeIndianPhone(rec.phone || ''));
    setEditAadhaar(sanitizeAadhaar(rec.aadhaar || ''));
    setEditHideAadhaar(true);
    setEditDoorNo(String(rec.door_no || ''));
    setEditArea(String(rec.area || ''));
    setEditMasjid(
      rec.masjid_id ? { id: rec.masjid_id, name: rec.masjid_name || 'Selected Masjid' } : null
    );
    setEditPhoto(rec.photo_url ? { uri: rec.photo_url, existing: true } : null);
    setShowEditModal(true);
  };

  const handleSaveUserEdit = async () => {
    if (!editTargetRecord?.id) return;
    const cleanName = editName.trim();
    const cleanPhone = sanitizeIndianPhone(editPhone);
    const cleanAadhaar = sanitizeAadhaar(editAadhaar);
    const cleanDoor = editDoorNo.trim();
    const cleanArea = editArea.trim();

    if (cleanName.length < 2) {
      Toast.show({ type: 'error', text1: 'Invalid Name', text2: 'Enter full name.' });
      return;
    }
    if (!INDIAN_MOBILE_RE.test(cleanPhone)) {
      Alert.alert('Invalid Indian Mobile Number', 'Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (!AADHAAR_RE.test(cleanAadhaar)) {
      Alert.alert('Invalid Aadhaar Number', 'Aadhaar number must be exactly 12 digits.');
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
        } catch (e) {
          console.warn('Edit photo upload warning:', e?.message);
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || null;
      let updatedRow = null;

      if (token) {
        try {
          const res = await fetch(`${API_URL}/api/payments/rukuniyat/edit-own`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              application_id: editTargetRecord.id,
              name: cleanName,
              phone: cleanPhone,
              aadhaar: cleanAadhaar,
              door_no: cleanDoor,
              area: cleanArea,
              photo_url: nextPhotoUrl,
              masjid_id: editMasjid?.id || editTargetRecord.masjid_id || null,
              masjid_name: editMasjid?.name || editTargetRecord.masjid_name || null,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json?.success && json?.record) {
            updatedRow = json.record;
          } else if (res.status === 403 || res.status === 400) {
            throw new Error(json?.error || 'Could not update application.');
          }
        } catch (apiErr) {
          if (String(apiErr?.message || '').toLowerCase().includes('locked') || String(apiErr?.message || '').toLowerCase().includes('indian')) {
            throw apiErr;
          }
        }
      }

      if (!updatedRow) {
        const nowIso = new Date().toISOString();
        const safePayload = {
          name: cleanName,
          phone: cleanPhone,
          aadhaar: cleanAadhaar,
          door_no: cleanDoor,
          area: cleanArea,
          photo_url: nextPhotoUrl,
          masjid_id: editMasjid?.id || editTargetRecord.masjid_id || null,
          masjid_name: editMasjid?.name || editTargetRecord.masjid_name || null,
          edit_enabled: false,
          updated_at: nowIso,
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
              updated_at: nowIso,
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

      const finalOwn = {
        ...editTargetRecord,
        ...(updatedRow || {}),
        name: cleanName,
        phone: cleanPhone,
        aadhaar: cleanAadhaar,
        door_no: cleanDoor,
        area: cleanArea,
        photo_url: nextPhotoUrl,
        masjid_id: editMasjid?.id || editTargetRecord.masjid_id,
        masjid_name: editMasjid?.name || editTargetRecord.masjid_name,
        edit_enabled: false,
      };
      setOwnRecord(finalOwn);
      const nextGrants = { ...editGrantsMap };
      delete nextGrants[editTargetRecord.id];
      setEditGrantsMap(nextGrants);
      persistMemory({ ownRecord: finalOwn, editGrantsMap: nextGrants });
      setShowEditModal(false);
      setEditTargetRecord(null);
      Toast.show({ type: 'success', text1: 'Details Updated!', text2: 'Your details are saved and locked again.' });
    } catch (err) {
      Alert.alert('Edit Failed', err?.message || 'Could not save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  // Master Admin Exports (Excel & PDF, 60 members per printed page)
  const handleExport = async (type) => {
    if (!isMasterAdmin) return;
    if (stats.matching === 0 && records.length === 0) {
      Toast.show({ type: 'info', text1: 'No Records', text2: 'Nothing to export yet.' });
      return;
    }
    setExportingType(type);
    try {
      const orFilter = buildSearchFilter(debouncedQuery);
      const cap = type === 'excel' ? MAX_EXCEL_EXPORT : MAX_PDF_EXPORT;
      const exportRows = [];
      const chunkSize = 600;
      for (let off = 0; off < cap; off += chunkSize) {
        let q = supabase
          .from('rukuniyat_applications')
          .select('*')
          .order('created_at', { ascending: false })
          .range(off, Math.min(cap, off + chunkSize) - 1);
        if (orFilter) q = q.or(orFilter);
        const { data, error } = await q;
        if (error) throw error;
        if (!Array.isArray(data) || data.length === 0) break;
        exportRows.push(...data);
        if (data.length < chunkSize) break;
      }

      if (type === 'excel') {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await exportRukuniyatExcel(exportRows, {
          token: session?.access_token || null,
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
        const res = await exportRukuniyatPdf(exportRows);
        Toast.show({
          type: 'success',
          text1: 'PDF Ready (60/page)!',
          text2: `${formatIndianNumber(res.count)} record(s) across ${res.pages} page(s).`,
        });
      }
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Export Failed', text2: err?.message });
    } finally {
      setExportingType(null);
    }
  };

  const handleSendCardWhatsApp = async (rawRec) => {
    const rec = enrichRecord(rawRec);
    if (!rec || sendingWaId) return;
    const payRaw = String(rec.payment_status || '').toLowerCase();
    if (payRaw !== 'paid' && payRaw !== 'completed') {
      Alert.alert(
        'WhatsApp Locked',
        'ID Card PDF can be sent on WhatsApp ONLY after Masjid Admin marks payment as PAID.'
      );
      return;
    }
    setSendingWaId(rec.id || 'own');
    try {
      const res = await prepareAndSendRukuniyatPdfOnWhatsApp(rec, rec.photo_url);
      if (res.autoSent) {
        Toast.show({
          type: 'success',
          text1: 'Sent on WhatsApp!',
          text2: `ID Card PDF sent to ${res.displayPhone}.`,
        });
        return;
      }
      const buttons = [
        { text: 'Cancel', style: 'cancel' },
        ...(res.fileUri
          ? [
              {
                text: 'Share PDF File',
                onPress: () => shareLocalPdfFile(res.fileUri).catch(() => {}),
              },
            ]
          : []),
        {
          text: `Open Chat (${res.displayPhone})`,
          onPress: () => {
            Linking.openURL(res.whatsappUrl).catch(() => {
              Alert.alert('WhatsApp Not Found', `Open manually for ${res.displayPhone}`);
            });
          },
        },
      ];
      Alert.alert(
        'Send ID Card on WhatsApp',
        `Ready for ${res.displayPhone}.\n\nTap "Open Chat" to send the direct PDF link to this exact WhatsApp number, or "Share PDF File" to attach the PDF directly.`,
        buttons
      );
    } catch (err) {
      Toast.show({ type: 'error', text1: 'WhatsApp Failed', text2: err?.message });
    } finally {
      setSendingWaId(null);
    }
  };

  const handleDownloadOwnCard = async () => {
    if (!ownRecord || downloadingCard) return;
    const rec = enrichRecord(ownRecord);
    const payRaw = String(rec?.payment_status || '').toLowerCase();
    if (payRaw !== 'paid' && payRaw !== 'completed') {
      Alert.alert(
        'Download Locked',
        'ID Card PDF Download is enabled ONLY after your Masjid Admin marks payment as PAID.'
      );
      return;
    }
    setDownloadingCard(true);
    try {
      const res = await exportRukuniyatIdCardPdf(rec, rec.photo_url);
      Toast.show({
        type: 'success',
        text1: 'ID Card Downloaded!',
        text2: res.hasPhoto
          ? `${res.fileName} (Logo, Photo & QR included).`
          : `${res.fileName} (Logo & QR included).`,
      });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Download Failed', text2: err?.message });
    } finally {
      setDownloadingCard(false);
    }
  };

  const filteredMasjids = useMemo(() => {
    const q = masjidSearch.trim().toLowerCase();
    if (!q) return masjids;
    return masjids.filter(
      (m) =>
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.address || '').toLowerCase().includes(q)
    );
  }, [masjids, masjidSearch]);

  const totalPages = Math.max(1, Math.ceil(stats.matching / PAGE_SIZE));
  const ownEnriched = ownRecord ? enrichRecord(ownRecord) : null;
  const ownIsPaid =
    ownEnriched &&
    (String(ownEnriched.payment_status).toLowerCase() === 'paid' ||
      String(ownEnriched.payment_status).toLowerCase() === 'completed');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#0c4324']} tintColor="#0c4324" />
      }
    >
      {/* Hero Banner with exact logo spelling */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Image source={require('../../../assets/JamatLogo.png')} style={styles.heroLogo} resizeMode="contain" />
          <View style={styles.heroTitleCol}>
            <Text style={styles.heroTitle}>Buy Rukuniyat</Text>
            <Text style={[styles.heroUrdu, urduStyle]} allowFontScaling={false}>
              شہری جمعیت اہلِ حدیث کرنول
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
            <Text style={[styles.statusBadgeText, { color: windowState.isOpen ? '#052e16' : '#451a03' }]}>
              {windowState.label}
            </Text>
          </View>
        </View>
        <Text style={styles.heroSubtitle}>
          Shahri Jamiyat Ahl E Hadees Kurnool — Offline Masjid Rukuniyat & Digital Identity Card.
        </Text>
        <View style={styles.windowBanner}>
          <Ionicons name="time-outline" size={14} color="#ffd76a" />
          <Text style={styles.windowBannerText}>{windowState.detail}</Text>
        </View>
      </View>

      {/* Closed Banner for Users & Admins */}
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

      {/* Master Admin Controls (Offline Fee Only — NO UPI/Online fields!) */}
      {isMasterAdmin ? (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Master Admin Controls</Text>
            <Ionicons name="shield-checkmark" size={20} color="#0c4324" />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Enable Buy Rukuniyat</Text>
              <Text style={styles.toggleDesc}>Allow Musallis to register under their Masjid.</Text>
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
              <Text style={styles.toggleDesc}>Auto-open from Start Time to End Time only.</Text>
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
                <TouchableOpacity style={styles.scheduleBtn} onPress={() => setPickerState({ target: 'start', mode: 'date' })}>
                  <Ionicons name="calendar" size={14} color="#0c4324" />
                  <Text style={styles.scheduleBtnText}>{formatShortDate(draftStartAt)}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.scheduleBtn} onPress={() => setPickerState({ target: 'start', mode: 'time' })}>
                  <Ionicons name="time-outline" size={14} color="#0c4324" />
                  <Text style={styles.scheduleBtnText}>
                    {draftStartAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.subLabel, { marginTop: 4 }]}>End Date & Time</Text>
              <View style={styles.scheduleRow}>
                <TouchableOpacity style={styles.scheduleBtn} onPress={() => setPickerState({ target: 'end', mode: 'date' })}>
                  <Ionicons name="calendar" size={14} color="#b91c1c" />
                  <Text style={styles.scheduleBtnText}>{formatShortDate(draftEndAt)}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.scheduleBtn} onPress={() => setPickerState({ target: 'end', mode: 'time' })}>
                  <Ionicons name="time-outline" size={14} color="#b91c1c" />
                  <Text style={styles.scheduleBtnText}>
                    {draftEndAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.subLabel}>Offline Rukuniyat Fee (₹, Min ₹1) — Paid at Masjid *</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="cash-outline" size={17} color="#0c4324" />
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={draftFee}
                onChangeText={(v) => setDraftFee(v.replace(/\D/g, ''))}
                placeholder="100"
              />
            </View>
          </View>

          <TouchableOpacity style={styles.saveConfigBtn} onPress={handleSaveMasterConfig} disabled={savingConfig}>
            {savingConfig ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark-circle" size={16} color="#fff" />}
            <Text style={styles.saveConfigBtnText}>{savingConfig ? 'Saving...' : 'Save Schedule & Fee Settings'}</Text>
          </TouchableOpacity>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{formatIndianNumber(stats.total)}</Text>
              <Text style={styles.statLbl}>Total</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#b45309' }]}>{formatIndianNumber(stats.pending)}</Text>
              <Text style={styles.statLbl}>Pending</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#16a34a' }]}>{formatIndianNumber(stats.approved)}</Text>
              <Text style={styles.statLbl}>Paid</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#b91c1c' }]}>{formatIndianNumber(stats.rejected)}</Text>
              <Text style={styles.statLbl}>Rejected</Text>
            </View>
          </View>

          <View style={styles.exportRow}>
            <TouchableOpacity style={styles.exportBtnExcel} onPress={() => handleExport('excel')} disabled={exportingType !== null}>
              {exportingType === 'excel' ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="download" size={16} color="#fff" />}
              <Text style={styles.exportBtnText}>Excel (60 / Page)</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.exportBtnPdf} onPress={() => handleExport('pdf')} disabled={exportingType !== null}>
              {exportingType === 'pdf' ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="document-text" size={16} color="#fff" />}
              <Text style={styles.exportBtnText}>PDF (60 / Page)</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Masjid Admin ONLY: Offline Cash Fee Collection for THEIR assigned Masjid (shown right at TOP!) */}
      {isMasjidAdmin ? (() => {
        const pendingMasjidCount = masjidRecords.filter((r) => {
          const ps = String(enrichRecord(r)?.payment_status || '').toLowerCase();
          return ps !== 'paid' && ps !== 'completed';
        }).length;
        return (
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { flex: 1 }]}>
                My Masjid Musallis (Offline Collection)
              </Text>
              {pendingMasjidCount > 0 ? (
                <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#f59e0b', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400e' }}>
                    {pendingMasjidCount} Pending
                  </Text>
                </View>
              ) : (
                <Ionicons name="cash-outline" size={20} color="#0c4324" />
              )}
            </View>
            {!adminMasjidId ? (
              <View style={styles.setupNotice}>
                <Ionicons name="alert-circle" size={18} color="#1d4ed8" />
                <Text style={styles.setupNoticeText}>
                  No Masjid is assigned to your admin account yet. Ask Master Admin to assign your Masjid.
                </Text>
              </View>
            ) : loading ? (
              <ActivityIndicator size="small" color="#0c4324" style={{ marginVertical: 16 }} />
            ) : masjidRecords.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="people-outline" size={28} color="#a4b8ac" />
                <Text style={styles.emptyText}>No Musallis registered under your Masjid yet.</Text>
              </View>
            ) : (
              masjidRecords.map((rawRec, idx) => {
                const rec = enrichRecord(rawRec);
                const isRowPaid = String(rec.payment_status).toLowerCase() === 'paid';
                const badge = statusColors(isRowPaid, rec.status);
                const combinedAddr = [rec.door_no ? `D.No ${rec.door_no}` : '', rec.area || ''].filter(Boolean).join(', ');
                return (
                  <TouchableOpacity
                    key={rec.id || `m-${idx}`}
                    style={styles.recordCard}
                    onPress={() => {
                      if (!isRowPaid) {
                        Alert.alert(
                          'Identity Card Locked',
                          'Pay & mark this application as PAID first to open the Identity Card.'
                        );
                        return;
                      }
                      setSelectedCardRecord(rec);
                    }}
                  >
                    <View style={styles.recordTopRow}>
                      <View style={styles.recordThumb}>
                        {rec.photo_url ? (
                          <Image source={{ uri: rec.photo_url }} style={styles.recordThumbImg} resizeMode="cover" />
                        ) : (
                          <Ionicons name="person" size={22} color="#7c9686" />
                        )}
                      </View>
                      <View style={styles.recordInfoCol}>
                        <View style={styles.recordNameRow}>
                          <Text style={styles.recordName} numberOfLines={1}>{rec.name}</Text>
                          <View style={[styles.recordStatusPill, { backgroundColor: badge.bg }]}>
                            <Text style={[styles.recordStatusText, { color: badge.text }]}>{badge.label}</Text>
                          </View>
                        </View>
                        <Text style={styles.recordLineText} numberOfLines={1}>{rec.phone || '-'} • {maskAadhaar(rec.aadhaar)}</Text>
                        <Text style={styles.recordLineText} numberOfLines={1}>{combinedAddr || '-'}</Text>
                      </View>
                    </View>
                    <View style={styles.recordActionsRow}>
                      <Text style={{ fontSize: 11, color: '#5c7265', fontWeight: '600' }}>
                        Fee: ₹{Number(rec.payment_amount) || activeFee} (Offline)
                      </Text>
                      <View style={styles.recordActionsWrap}>
                        {!isRowPaid ? (
                          <TouchableOpacity
                            style={styles.markPaidBtn}
                            onPress={() => handleMarkPaid(rec)}
                            disabled={busyRecordId === rec.id}
                          >
                            <Ionicons name="checkmark-circle" size={14} color="#ffffff" />
                            <Text style={styles.miniActionText}>Mark PAID & Approve</Text>
                          </TouchableOpacity>
                        ) : (
                          <>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803d' }}>PAID • Verified</Text>
                            <TouchableOpacity
                              style={styles.miniBtnWhatsapp}
                              onPress={() => handleSendCardWhatsApp(rec)}
                              disabled={sendingWaId === rec.id}
                            >
                              <Ionicons name="logo-whatsapp" size={12} color="#ffffff" />
                              <Text style={styles.miniActionText}>WhatsApp</Text>
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        );
      })() : null}

      {/* Registration Completed Banner OR Form (Users & Admins — 1 per account!) */}
      {!isMasterAdmin && alreadyRegistered ? (
        <View style={styles.completedBanner}>
          <Ionicons name="checkmark-circle" size={26} color="#059669" />
          <View style={{ flex: 1 }}>
            <Text style={styles.completedTitle}>Registration Completed</Text>
            <Text style={[styles.completedUrdu, urduStyle]} allowFontScaling={false}>
              رکنیت رجسٹریشن مکمل ہو چکی ہے
            </Text>
            <Text style={styles.completedText}>
              {ownIsPaid
                ? 'Your offline payment is verified as PAID. View or download your official Identity Card below.'
                : `Your Identity Card is generated as PENDING. Please pay ₹${activeFee} offline cash to your Masjid Admin so they mark it PAID.`}
            </Text>
          </View>
        </View>
      ) : null}

      {!isMasterAdmin && !alreadyRegistered ? (
        <View style={[styles.card, isFormDisabled && styles.cardDisabled]}>
          <Text style={styles.sectionTitle}>Rukuniyat Registration Form</Text>
          <Text style={[styles.sectionSubUrdu, urduStyle]} allowFontScaling={false}>
            مقامی مسجد میں رکنیت رجسٹریشن (آف لائن فیس)
          </Text>

          <View style={styles.ownAccountPill}>
            <Ionicons name="lock-closed" size={14} color="#0c4324" />
            <Text style={styles.ownAccountPillText} numberOfLines={1}>
              Own Account Only — {user?.name || user?.email || 'Your Account'}
            </Text>
          </View>

          <View style={styles.offlineInfoPill}>
            <Ionicons name="cash-outline" size={16} color="#92400e" />
            <Text style={styles.offlineInfoText}>
              Offline Payment Only (₹{activeFee}): Pay cash at your selected Masjid. Your ID Card shows PENDING until your Masjid Admin marks it PAID.
            </Text>
          </View>

          {/* Photo Picker */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Member Photo *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>رکن کی تصویر</Text>
            </View>
            <View style={styles.photoPickerRow}>
              <View style={styles.photoPreviewBox}>
                {photo?.uri ? (
                  <Image source={{ uri: photo.uri }} style={styles.photoPreviewImg} resizeMode="cover" />
                ) : (
                  <Ionicons name="person" size={32} color="#7c9686" />
                )}
              </View>
              <View style={styles.photoBtnsCol}>
                <TouchableOpacity style={styles.photoActionBtn} onPress={() => pickMemberPhoto(false, 'new')} disabled={isFormDisabled}>
                  <Ionicons name="image-outline" size={16} color="#0c4324" />
                  <Text style={styles.photoActionText}>Choose Gallery Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.photoActionBtn} onPress={() => pickMemberPhoto(true, 'new')} disabled={isFormDisabled}>
                  <Ionicons name="camera-outline" size={16} color="#0c4324" />
                  <Text style={styles.photoActionText}>Capture Camera Photo</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Select Your Masjid */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Select Your Masjid *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>اپنی مسجد منتخب کریں</Text>
            </View>
            <TouchableOpacity
              style={[styles.masjidSelectBtn, isFormDisabled && styles.inputWrapDisabled]}
              disabled={isFormDisabled}
              onPress={() => {
                setMasjidPickerTarget('new');
                setMasjidSearch('');
                setShowMasjidPicker(true);
              }}
            >
              <Ionicons name="business" size={17} color="#0c4324" />
              <Text style={selectedMasjid ? styles.masjidSelectText : styles.masjidPlaceholderText} numberOfLines={1}>
                {selectedMasjid ? selectedMasjid.name : 'Tap to choose your Masjid...'}
              </Text>
              <Ionicons name="chevron-down" size={17} color="#5c7265" />
            </TouchableOpacity>
          </View>

          {/* Full Name */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Full Name *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>پورا نام</Text>
            </View>
            <View style={[styles.inputWrap, (isFormDisabled || Boolean(lockedAccountName)) && styles.inputWrapDisabled]}>
              <Ionicons name={lockedAccountName ? 'lock-closed' : 'person'} size={17} color="#0c4324" />
              <TextInput
                style={[styles.input, (isFormDisabled || Boolean(lockedAccountName)) && styles.inputDisabledText]}
                placeholder="Enter your full name"
                placeholderTextColor="#8a9a90"
                value={name}
                onChangeText={setName}
                editable={!isFormDisabled && !lockedAccountName}
              />
            </View>
          </View>

          {/* Indian Mobile Number (strict 10 digits starting with 6-9) */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Indian Mobile Number (10 digits) *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>فون نمبر</Text>
            </View>
            <View style={[styles.inputWrap, (isFormDisabled || INDIAN_MOBILE_RE.test(lockedAccountPhone)) && styles.inputWrapDisabled]}>
              <Text style={{ fontWeight: '800', color: '#0c4324', fontSize: 13 }}>+91</Text>
              <TextInput
                style={[styles.input, (isFormDisabled || INDIAN_MOBILE_RE.test(lockedAccountPhone)) && styles.inputDisabledText]}
                placeholder="10-digit Indian number (6-9...)"
                placeholderTextColor="#8a9a90"
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={(v) => setPhone(sanitizeIndianPhone(v))}
                editable={!isFormDisabled && !INDIAN_MOBILE_RE.test(lockedAccountPhone)}
              />
            </View>
          </View>

          {/* Aadhaar Number (strict 12 digits + masked with eye toggle!) */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Aadhaar Number (12 digits, Masked) *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>آدھار نمبر</Text>
            </View>
            <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
              <Ionicons name="card" size={17} color="#0c4324" />
              <TextInput
                style={[styles.input, isFormDisabled && styles.inputDisabledText]}
                placeholder="12-digit Aadhaar number"
                placeholderTextColor="#8a9a90"
                keyboardType="number-pad"
                maxLength={12}
                secureTextEntry={hideAadhaar}
                value={aadhaar}
                onChangeText={(v) => setAadhaar(sanitizeAadhaar(v))}
                editable={!isFormDisabled}
              />
              <TouchableOpacity onPress={() => setHideAadhaar((prev) => !prev)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name={hideAadhaar ? 'eye-outline' : 'eye-off-outline'} size={18} color="#5c7265" />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 10.5, color: '#5c7265', marginTop: 3 }}>
              {aadhaar.length}/12 digits • Shown masked as {aadhaar.length >= 4 ? maskAadhaar(aadhaar) : 'XXXX XXXX 1234'} on ID Card.
            </Text>
          </View>

          {/* Door No & Area */}
          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Door No. & Area *</Text>
              <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>ڈور نمبر اور ایریا</Text>
            </View>
            <View style={styles.doorAreaRow}>
              <View style={styles.doorCol}>
                <Text style={styles.subLabel}>Door No.</Text>
                <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
                  <Ionicons name="home" size={15} color="#0c4324" />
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
                  <Ionicons name="location" size={15} color="#0c4324" />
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
            style={[styles.submitBtn, (isFormDisabled || submitting) && styles.submitBtnDisabled]}
            onPress={handleSubmitRukuniyat}
            disabled={isFormDisabled || submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Ionicons name={isFormDisabled ? 'lock-closed' : 'id-card'} size={18} color="#ffffff" />
            )}
            <Text style={styles.submitBtnText}>
              {isFormDisabled
                ? `${windowState.label} (Disabled)`
                : submitting
                  ? 'Submitting...'
                  : `Submit Rukuniyat (Pay ₹${activeFee} Offline)`}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Own Wide Landscape Identity Card Preview + Download PDF Button */}
      {!isMasterAdmin && ownEnriched ? (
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
            <Text style={[styles.cardStatusStripText, { color: ownIsPaid ? '#166534' : '#92400e' }]}>
              {ownIsPaid
                ? `PAID (₹${Number(ownEnriched.payment_amount) || activeFee}) • APPROVED`
                : `PENDING (₹${Number(ownEnriched.payment_amount) || activeFee}) • Pay offline at ${ownEnriched.masjid_name}`}
            </Text>
          </View>

          {ownEnriched.edit_enabled ? (
            <View style={styles.editGrantBanner}>
              <Ionicons name="create-outline" size={20} color="#1d4ed8" />
              <View style={{ flex: 1 }}>
                <Text style={styles.editGrantTitle}>Edit Enabled by Master Admin</Text>
                <Text style={styles.editGrantSub}>Update Name, Masjid, Address, Phone, Aadhaar or Photo.</Text>
              </View>
              <TouchableOpacity style={styles.editGrantBtn} onPress={() => handleOpenUserEdit(ownEnriched)}>
                <Ionicons name="pencil" size={13} color="#fff" />
                <Text style={styles.editGrantBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {ownIsPaid ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 2 }}>
                <TouchableOpacity activeOpacity={0.92} onPress={() => setSelectedCardRecord(ownEnriched)}>
                  <RukuniyatIdCard record={ownEnriched} cardWidth={440} />
                </TouchableOpacity>
              </ScrollView>

              <TouchableOpacity style={styles.downloadCardBtn} onPress={handleDownloadOwnCard} disabled={downloadingCard}>
                {downloadingCard ? <ActivityIndicator size="small" color="#0c4324" /> : <Ionicons name="download" size={17} color="#0c4324" />}
                <Text style={styles.downloadCardBtnText}>
                  {downloadingCard ? 'Generating PDF...' : 'Download ID Card (PDF)'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.whatsappCardBtn}
                onPress={() => handleSendCardWhatsApp(ownEnriched)}
                disabled={sendingWaId !== null}
              >
                {sendingWaId ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="logo-whatsapp" size={17} color="#ffffff" />
                )}
                <Text style={styles.whatsappCardBtnText}>
                  {sendingWaId ? 'Preparing WhatsApp PDF...' : 'Send ID Card PDF on WhatsApp'}
                </Text>
              </TouchableOpacity>

              <Text style={{ textAlign: 'center', fontSize: 11, color: '#5c7265', marginTop: 7, fontWeight: '600' }}>
                Tap card for fullscreen • Protected with live watermark
              </Text>
            </>
          ) : (
            <View style={[styles.lockedDownloadBox, { flexDirection: 'column', alignItems: 'center', paddingVertical: 22, gap: 8 }]}>
              <Ionicons name="lock-closed" size={32} color="#92400e" />
              <Text style={{ fontSize: 15, fontWeight: '900', color: '#92400e', textAlign: 'center' }}>
                Identity Card Locked (Payment Pending)
              </Text>
              <Text style={[styles.lockedDownloadBoxText, { textAlign: 'center', flex: 0 }]}>
                Pay ₹{Number(ownEnriched.payment_amount) || activeFee} offline cash at {ownEnriched.masjid_name}. Your Identity Card, PDF Download & WhatsApp will open automatically once your Masjid Admin marks PAID.
              </Text>
            </View>
          )}
          {!ownEnriched.edit_enabled ? (
            <Text style={styles.lockedNoteText}>
              Details are locked. Ask Master Admin to enable editing if corrections are needed.
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Master Admin Records List (Strict 10/page + Select All / Deselect All + Mark Paid / Edit Grant / Delete) */}
      {isMasterAdmin ? (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Rukuniyat Records ({formatIndianNumber(stats.matching)})</Text>
            <Ionicons name="people" size={18} color="#0c4324" />
          </View>

          {tableMissing ? (
            <View style={styles.setupNotice}>
              <Ionicons name="alert-circle" size={18} color="#1d4ed8" />
              <Text style={styles.setupNoticeText}>
                Run backend/supabase/rukuniyat_migration.sql once in Supabase SQL Editor.
              </Text>
            </View>
          ) : null}

          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color="#5c7265" />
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
              <TouchableOpacity onPress={() => { setSearchQuery(''); setSelectedIds([]); }}>
                <Ionicons name="close" size={16} color="#5c7265" />
              </TouchableOpacity>
            ) : null}
          </View>

          {!loading && !pageLoading && records.length > 0 ? (() => {
            const pageIds = records.map((r) => r?.id).filter(Boolean);
            const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
            return (
              <>
                <View style={styles.selectionBar}>
                  <View style={styles.selectionBtnsGroup}>
                    <TouchableOpacity
                      style={[styles.selectionBtn, allSelected && { backgroundColor: '#16a34a' }]}
                      onPress={handleSelectAllPage}
                    >
                      <Ionicons name="checkbox" size={14} color="#ffffff" />
                      <Text style={styles.selectionBtnText}>Select All ({pageIds.length})</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.selectionBtnClear, selectedIds.length === 0 && styles.selectionBtnClearDisabled]}
                      onPress={handleDeselectAll}
                      disabled={selectedIds.length === 0}
                    >
                      <Ionicons name="square-outline" size={14} color="#334155" />
                      <Text style={styles.selectionBtnClearText}>Deselect All</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.selectedCountPill}>
                    <Text style={styles.selectedCountText}>{selectedIds.length} Selected</Text>
                  </View>
                </View>

                {selectedIds.length > 0 ? (
                  <View style={styles.bulkActionsBar}>
                    <TouchableOpacity style={styles.miniBtnBlue} onPress={() => handleBulkEditGrant(true)} disabled={bulkBusy}>
                      <Ionicons name="create-outline" size={13} color="#ffffff" />
                      <Text style={styles.miniActionText}>Allow Edit ({selectedIds.length})</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.miniBtnSlate} onPress={() => handleBulkEditGrant(false)} disabled={bulkBusy}>
                      <Ionicons name="lock-closed" size={13} color="#ffffff" />
                      <Text style={styles.miniActionText}>Lock Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.miniBtnRed} onPress={handleBulkDelete} disabled={bulkBusy}>
                      {bulkBusy ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="trash-outline" size={13} color="#fff" />}
                      <Text style={styles.miniActionText}>Delete ({selectedIds.length})</Text>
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
              const isRowPaid = String(rec.payment_status).toLowerCase() === 'paid';
              const badge = statusColors(isRowPaid, rec.status);
              const globalSno = (page - 1) * PAGE_SIZE + idx + 1;
              const combinedAddr = [rec.door_no ? `D.No ${rec.door_no}` : '', rec.area || ''].filter(Boolean).join(', ');
              const isSelected = Boolean(rec.id && selectedIds.includes(rec.id));

              return (
                <TouchableOpacity
                  key={rec.id || `rk-${idx}`}
                  style={[styles.recordCard, isSelected && styles.recordCardSelected]}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (!isRowPaid) {
                      Alert.alert(
                        'Identity Card Locked',
                        'Mark this application as PAID first to open the Identity Card.'
                      );
                      return;
                    }
                    setSelectedCardRecord(rec);
                  }}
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
                        <Image source={{ uri: rec.photo_url }} style={styles.recordThumbImg} resizeMode="cover" />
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
                          <Text style={[styles.recordStatusText, { color: badge.text }]}>{badge.label}</Text>
                        </View>
                      </View>
                      {rec.masjid_name && rec.masjid_name !== '-' ? (
                        <Text style={styles.masjidBadgeLine} numberOfLines={1}>{rec.masjid_name}</Text>
                      ) : null}
                      <Text style={styles.recordLineText} numberOfLines={1}>
                        {rec.phone || '-'} • {maskAadhaar(rec.aadhaar)}
                      </Text>
                      <Text style={styles.recordLineText} numberOfLines={1}>
                        {combinedAddr || '-'} • {formatShortDate(rec.created_at)}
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
                          style={styles.markPaidBtn}
                          onPress={() => handleMarkPaid(rec)}
                          disabled={busyRecordId === rec.id}
                        >
                          <Ionicons name="checkmark-circle" size={12} color="#fff" />
                          <Text style={styles.miniActionText}>Mark PAID</Text>
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={rec.edit_enabled ? styles.miniBtnSlate : styles.miniBtnBlue}
                        onPress={() => handleToggleEditGrant(rec)}
                        disabled={busyRecordId === rec.id}
                      >
                        <Ionicons name={rec.edit_enabled ? 'lock-closed' : 'create-outline'} size={12} color="#fff" />
                        <Text style={styles.miniActionText}>{rec.edit_enabled ? 'Lock Edit' : 'Allow Edit'}</Text>
                      </TouchableOpacity>
                      {isRowPaid ? (
                        <TouchableOpacity
                          style={styles.miniBtnWhatsapp}
                          onPress={() => handleSendCardWhatsApp(rec)}
                          disabled={sendingWaId === rec.id}
                        >
                          <Ionicons name="logo-whatsapp" size={12} color="#fff" />
                          <Text style={styles.miniActionText}>WhatsApp</Text>
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.miniBtnRed}
                        onPress={() => handleDeleteRecord(rec)}
                        disabled={busyRecordId === rec.id}
                      >
                        <Ionicons name="trash-outline" size={12} color="#fff" />
                        <Text style={styles.miniActionText}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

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
                <Text style={styles.pageInfoMain}>Page {formatIndianNumber(page)} of {formatIndianNumber(totalPages)}</Text>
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

      {/* Masjid Picker Modal */}
      <Modal visible={showMasjidPicker} transparent animationType="fade" onRequestClose={() => setShowMasjidPicker(false)}>
        <View style={styles.payBackdrop}>
          <View style={[styles.payCard, { maxHeight: '78%' }]}>
            <Text style={styles.payTitle}>Select Your Masjid</Text>
            <View style={[styles.searchWrap, { marginTop: 10 }]}>
              <Ionicons name="search" size={15} color="#5c7265" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search Masjid name or area..."
                placeholderTextColor="#8a9a90"
                value={masjidSearch}
                onChangeText={setMasjidSearch}
              />
            </View>
            <ScrollView style={{ maxHeight: 310 }}>
              {filteredMasjids.length === 0 ? (
                <Text style={styles.emptyText}>No Masjids found.</Text>
              ) : (
                filteredMasjids.map((m) => {
                  const active =
                    masjidPickerTarget === 'edit'
                      ? editMasjid?.id === m.id
                      : selectedMasjid?.id === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.masjidModalItem, active && styles.masjidModalItemActive]}
                      onPress={() => {
                        if (masjidPickerTarget === 'edit') setEditMasjid(m);
                        else setSelectedMasjid(m);
                        setShowMasjidPicker(false);
                      }}
                    >
                      <Ionicons name="business" size={18} color="#0c4324" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.masjidModalName}>{m.name}</Text>
                        {m.address ? <Text style={styles.masjidModalAddr} numberOfLines={1}>{m.address}</Text> : null}
                      </View>
                      {active ? <Ionicons name="checkmark-circle" size={18} color="#16a34a" /> : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
            <TouchableOpacity style={[styles.payBackBtn, { flex: 0, marginTop: 12 }]} onPress={() => setShowMasjidPicker(false)}>
              <Text style={styles.payCancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Normal User Edit Details Modal (ONLY when Master Admin granted edit_enabled!) */}
      <Modal visible={showEditModal} transparent animationType="fade" onRequestClose={() => setShowEditModal(false)}>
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
                <Text style={styles.editLockedPaymentText}>Payment status is locked and cannot be edited.</Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Photo</Text>
                <View style={[styles.photoPickerRow, { marginTop: 4 }]}>
                  <View style={styles.photoPreviewBox}>
                    {editPhoto?.uri ? (
                      <Image source={{ uri: editPhoto.uri }} style={styles.photoPreviewImg} resizeMode="cover" />
                    ) : (
                      <Ionicons name="person" size={30} color="#7c9686" />
                    )}
                  </View>
                  <View style={styles.photoBtnsCol}>
                    <TouchableOpacity style={styles.photoActionBtn} onPress={() => pickMemberPhoto(false, 'edit')}>
                      <Ionicons name="image-outline" size={15} color="#0c4324" />
                      <Text style={styles.photoActionText}>Gallery</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.photoActionBtn} onPress={() => pickMemberPhoto(true, 'edit')}>
                      <Ionicons name="camera-outline" size={15} color="#0c4324" />
                      <Text style={styles.photoActionText}>Camera</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Masjid</Text>
                <TouchableOpacity
                  style={[styles.masjidSelectBtn, { marginTop: 4 }]}
                  onPress={() => {
                    setMasjidPickerTarget('edit');
                    setMasjidSearch('');
                    setShowMasjidPicker(true);
                  }}
                >
                  <Ionicons name="business" size={16} color="#0c4324" />
                  <Text style={styles.masjidSelectText} numberOfLines={1}>{editMasjid?.name || 'Select Masjid'}</Text>
                  <Ionicons name="chevron-down" size={16} color="#5c7265" />
                </TouchableOpacity>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full Name *</Text>
                <View style={[styles.inputWrap, { marginTop: 4 }]}>
                  <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Full Name" />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Indian Mobile Number (10 digits) *</Text>
                <View style={[styles.inputWrap, { marginTop: 4 }]}>
                  <Text style={{ fontWeight: '800', color: '#0c4324', fontSize: 13 }}>+91</Text>
                  <TextInput
                    style={styles.input}
                    value={editPhone}
                    onChangeText={(v) => setEditPhone(sanitizeIndianPhone(v))}
                    keyboardType="phone-pad"
                    maxLength={10}
                    placeholder="6-9XXXXXXXXX"
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Aadhaar Number (12 digits, Masked) *</Text>
                <View style={[styles.inputWrap, { marginTop: 4 }]}>
                  <TextInput
                    style={styles.input}
                    value={editAadhaar}
                    onChangeText={(v) => setEditAadhaar(sanitizeAadhaar(v))}
                    keyboardType="number-pad"
                    maxLength={12}
                    secureTextEntry={editHideAadhaar}
                    placeholder="12-digit Aadhaar"
                  />
                  <TouchableOpacity onPress={() => setEditHideAadhaar((p) => !p)}>
                    <Ionicons name={editHideAadhaar ? 'eye-outline' : 'eye-off-outline'} size={18} color="#5c7265" />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.doorAreaRow}>
                <View style={[styles.fieldGroup, { flex: 0.38 }]}>
                  <Text style={styles.label}>Door No. *</Text>
                  <View style={[styles.inputWrap, { marginTop: 4 }]}>
                    <TextInput style={styles.input} value={editDoorNo} onChangeText={setEditDoorNo} placeholder="D.No" />
                  </View>
                </View>
                <View style={[styles.fieldGroup, { flex: 0.62 }]}>
                  <Text style={styles.label}>Area *</Text>
                  <View style={[styles.inputWrap, { marginTop: 4 }]}>
                    <TextInput style={styles.input} value={editArea} onChangeText={setEditArea} placeholder="Area / Street" />
                  </View>
                </View>
              </View>

              <View style={styles.payBtnsRow}>
                <TouchableOpacity style={styles.payBackBtn} onPress={() => setShowEditModal(false)} disabled={savingEdit}>
                  <Text style={styles.payCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.payConfirmBtn, { flex: 0.65 }]} onPress={handleSaveUserEdit} disabled={savingEdit}>
                  {savingEdit ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="checkmark-circle" size={16} color="#fff" />}
                  <Text style={styles.payConfirmText}>{savingEdit ? 'Saving...' : 'Save Changes'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Date/Time Picker for Master Admin Schedule */}
      {pickerState ? (
        <DateTimePicker
          value={pickerState.target === 'start' ? draftStartAt : draftEndAt}
          mode={pickerState.mode}
          is24Hour={false}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onDateTimePicked}
        />
      ) : null}

      {/* Fullscreen Wide Landscape Identity Card Modal */}
      <RukuniyatIdCardModal
        visible={Boolean(selectedCardRecord)}
        record={selectedCardRecord}
        localPhotoUri={selectedCardRecord?.photo_url || null}
        onClose={() => setSelectedCardRecord(null)}
      />
    </ScrollView>
  );
}
