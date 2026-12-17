import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';
import { URDU_FONT_FAMILY } from '../../constants/fonts';
import {
  exportRukuniyatExcel,
  exportRukuniyatPdf,
} from '../../services/rukuniyatExportService';
import styles from '../../styles/RukuniyatScreen.styles';

const DEFAULT_CONFIG = {
  enabled: false,
  title: 'Buy Rukuniyat',
  fee: 0,
  note: 'Coming Soon',
};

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

const PAGE_SIZE = 50;
const MAX_EXCEL_EXPORT = 5000;
const MAX_PDF_EXPORT = 1000;

function formatIndianNumber(n) {
  const num = Number(n) || 0;
  return num.toLocaleString('en-IN');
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
  // ONLY Master Admin can view all Rukuniyat records, counts, pending/approved stats & exports.
  const canViewAll = isMasterAdmin;

  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [records, setRecords] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [stats, setStats] = useState({ total: 0, pending: 0, approved: 0, matching: 0 });
  const [hasMore, setHasMore] = useState(false);

  // Form state (always disabled while config.enabled === false)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [aadhaar, setAadhaar] = useState('');
  const [doorNo, setDoorNo] = useState('');
  const [area, setArea] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Master Admin state
  const [togglingConfig, setTogglingConfig] = useState(false);
  const [exportingType, setExportingType] = useState(null); // 'excel' | 'pdf' | null

  const urduStyle = useMemo(
    () => ({
      fontFamily: URDU_FONT_FAMILY,
      fontWeight: 'normal',
      writingDirection: 'rtl',
      includeFontPadding: true,
    }),
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchStats = useCallback(async () => {
    if (!canViewAll) return;
    try {
      const [totalRes, pendingRes, approvedRes] = await Promise.all([
        supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true }),
        supabase
          .from('rukuniyat_applications')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending'),
        supabase
          .from('rukuniyat_applications')
          .select('id', { count: 'exact', head: true })
          .in('status', ['approved', 'verified']),
      ]);
      setStats((prev) => ({
        ...prev,
        total: totalRes.count ?? prev.total,
        pending: pendingRes.count ?? prev.pending,
        approved: approvedRes.count ?? prev.approved,
      }));
    } catch (_) {}
  }, [canViewAll]);

  const fetchRecordsPage = useCallback(
    async ({ offset = 0, append = false, queryText = debouncedQuery } = {}) => {
      const orFilter = canViewAll ? buildSearchFilter(queryText) : null;

      let query = supabase
        .from('rukuniyat_applications')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (!canViewAll && user?.id) {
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
          setHasMore(false);
        } else {
          setTableMissing(false);
          console.warn('Rukuniyat load warning:', error.message);
        }
        return;
      }

      setTableMissing(false);
      const list = Array.isArray(rows) ? rows : [];
      setRecords((prev) => (append ? [...prev, ...list] : list));
      const totalMatching = typeof count === 'number' ? count : offset + list.length;
      setStats((prev) => ({ ...prev, matching: totalMatching }));
      setHasMore(offset + list.length < totalMatching);
    },
    [canViewAll, user?.id, debouncedQuery]
  );

  const loadData = useCallback(async () => {
    try {
      // 1. Load Rukuniyat enabled/disabled config (defaults to Coming Soon / disabled)
      const { data: settingsRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_config')
        .maybeSingle();

      if (settingsRow && settingsRow.value && typeof settingsRow.value === 'object') {
        setConfig({
          ...DEFAULT_CONFIG,
          ...settingsRow.value,
          enabled: Boolean(settingsRow.value.enabled),
        });
      } else {
        setConfig(DEFAULT_CONFIG);
      }

      // 2. Load exact stats + first page (50 rows) so 1,00,000+ records stay instant on mobile
      await Promise.all([
        fetchStats(),
        fetchRecordsPage({ offset: 0, append: false, queryText: debouncedQuery }),
      ]);
    } catch (err) {
      console.warn('Rukuniyat fetch error:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchStats, fetchRecordsPage, debouncedQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      await fetchRecordsPage({ offset: records.length, append: true, queryText: debouncedQuery });
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleToggleEnabled = async (nextEnabled) => {
    if (!isMasterAdmin) return;
    setTogglingConfig(true);
    const nextConfig = {
      ...config,
      enabled: nextEnabled,
      note: nextEnabled ? 'Open for applications' : 'Coming Soon',
    };
    try {
      const { error } = await supabase
        .from('app_settings')
        .upsert(
          {
            id: 'rukuniyat_config',
            value: nextConfig,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );

      if (error) throw error;

      setConfig(nextConfig);
      Toast.show({
        type: 'success',
        text1: nextEnabled ? 'Buy Rukuniyat Enabled' : 'Set to Coming Soon',
        text2: nextEnabled
          ? 'Users can now submit Rukuniyat details.'
          : 'Form is now disabled as Coming Soon.',
      });
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err?.message ||
          'Please ensure backend/supabase/rukuniyat_migration.sql has been executed in Supabase.'
      );
    } finally {
      setTogglingConfig(false);
    }
  };

  const handleSubmit = async () => {
    if (!config.enabled) {
      Toast.show({
        type: 'info',
        text1: 'Coming Soon',
        text2: 'Buy Rukuniyat is currently disabled.',
      });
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
      Toast.show({
        type: 'error',
        text1: 'Invalid Phone',
        text2: 'Please enter a 10-digit phone number.',
      });
      return;
    }
    if (cleanAadhaar.length !== 12) {
      Toast.show({
        type: 'error',
        text1: 'Invalid Aadhaar',
        text2: 'Please enter a 12-digit Aadhaar number.',
      });
      return;
    }
    if (!cleanDoor || !cleanArea) {
      Toast.show({
        type: 'error',
        text1: 'Address Required',
        text2: 'Please enter both Door No. and Area.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.from('rukuniyat_applications').insert([
        {
          user_id: user?.id || null,
          name: cleanName,
          phone: cleanPhone,
          aadhaar: cleanAadhaar,
          door_no: cleanDoor,
          area: cleanArea,
          status: 'pending',
        },
      ]);

      if (error) {
        if (isMissingTableError(error)) {
          Alert.alert(
            'Setup Required',
            isMasterAdmin
              ? 'Run backend/supabase/rukuniyat_migration.sql in your Supabase SQL Editor once to save Rukuniyat applications.'
              : 'Buy Rukuniyat is not open yet. Please check back soon.'
          );
          return;
        }
        throw error;
      }

      setName('');
      setPhone('');
      setAadhaar('');
      setDoorNo('');
      setArea('');
      Toast.show({
        type: 'success',
        text1: 'Submitted Successfully',
        text2: 'Your Rukuniyat application has been recorded.',
      });
      loadData();
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Submission Failed',
        text2: err?.message || 'Could not submit Rukuniyat form.',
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
      setRecords((prev) =>
        prev.map((r) => (r.id === recordId ? { ...r, status: nextStatus } : r))
      );
      fetchStats();
      Toast.show({
        type: 'success',
        text1: 'Status Updated',
        text2: `Marked as ${nextStatus.toUpperCase()}.`,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Update Failed',
        text2: err?.message || 'Could not update record status.',
      });
    }
  };

  const handleExport = async (type) => {
    if (!isMasterAdmin) return;
    if (stats.matching === 0 && records.length === 0) {
      Toast.show({
        type: 'info',
        text1: 'No Records',
        text2: 'There are no Rukuniyat records to export yet.',
      });
      return;
    }

    const cap = type === 'excel' ? MAX_EXCEL_EXPORT : MAX_PDF_EXPORT;
    setExportingType(type);
    try {
      const orFilter = buildSearchFilter(debouncedQuery);
      const exportRows = [];
      const chunkSize = 1000;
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

      if (exportRows.length === 0) {
        Toast.show({ type: 'info', text1: 'No Records', text2: 'Nothing matched your filter.' });
        return;
      }

      const cappedNote =
        stats.matching > cap
          ? ` (latest ${formatIndianNumber(exportRows.length)} of ${formatIndianNumber(stats.matching)})`
          : '';

      if (type === 'excel') {
        await exportRukuniyatExcel(exportRows);
        Toast.show({
          type: 'success',
          text1: 'Excel Ready',
          text2: `${formatIndianNumber(exportRows.length)} record(s) exported${cappedNote}.`,
        });
      } else {
        await exportRukuniyatPdf(exportRows);
        Toast.show({
          type: 'success',
          text1: 'PDF Ready',
          text2: `${formatIndianNumber(exportRows.length)} record(s) exported${cappedNote}.`,
        });
      }
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Export Failed',
        text2: err?.message || `Could not export ${type.toUpperCase()} file.`,
      });
    } finally {
      setExportingType(null);
    }
  };

  const pendingCount = stats.pending;
  const approvedCount = stats.approved;

  const isFormDisabled = !config.enabled;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={['#0e4d29']}
          tintColor="#0e4d29"
        />
      }
    >
      {/* Hero Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTitleCol}>
            <Text style={styles.heroTitle}>Buy Rukuniyat</Text>
            <Text style={[styles.heroUrdu, urduStyle]} allowFontScaling={false}>
              رکنیت خریدنا
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              config.enabled ? styles.statusBadgeLive : styles.statusBadgeSoon,
            ]}
          >
            <Ionicons
              name={config.enabled ? 'checkmark-circle' : 'lock-closed'}
              size={13}
              color={config.enabled ? '#052e16' : '#451a03'}
            />
            <Text
              style={[
                styles.statusBadgeText,
                { color: config.enabled ? '#052e16' : '#451a03' },
              ]}
            >
              {config.enabled ? 'OPEN' : 'COMING SOON'}
            </Text>
          </View>
        </View>
        <Text style={styles.heroSubtitle}>
          {config.enabled
            ? 'Fill in your Aadhaar, Name, Phone Number, Door No. & Area to apply for Rukuniyat.'
            : 'Buy Rukuniyat registration is currently disabled and will open soon, In Sha Allah.'}
        </Text>
      </View>

      {/* Coming Soon Notice */}
      {isFormDisabled ? (
        <View style={styles.comingSoonBanner}>
          <Ionicons name="time-outline" size={22} color="#b45309" />
          <View style={{ flex: 1 }}>
            <Text style={styles.comingSoonTitle}>Coming Soon — Temporarily Disabled</Text>
            <Text style={styles.comingSoonText}>
              You can preview the required fields below. Master Admin can enable registrations when
              ready.
            </Text>
            <Text style={[styles.comingSoonUrdu, urduStyle]} allowFontScaling={false}>
              یہ سہولت فی الحال بند ہے اور جلد شروع کی جائے گی۔
            </Text>
          </View>
        </View>
      ) : null}

      {/* Master Admin Controls & Excel / PDF Export */}
      {isMasterAdmin ? (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Master Admin Controls</Text>
            <Ionicons name="shield-checkmark" size={20} color="#0e4d29" />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Enable Buy Rukuniyat</Text>
              <Text style={styles.toggleDesc}>
                {config.enabled
                  ? 'Currently ON — users can fill & submit.'
                  : 'Currently OFF — shown as Coming Soon.'}
              </Text>
            </View>
            {togglingConfig ? (
              <ActivityIndicator size="small" color="#0e4d29" />
            ) : (
              <Switch
                value={config.enabled}
                onValueChange={handleToggleEnabled}
                trackColor={{ false: '#cbd5e1', true: '#86c99d' }}
                thumbColor={config.enabled ? '#0e4d29' : '#f8fafc'}
              />
            )}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{formatIndianNumber(stats.total)}</Text>
              <Text style={styles.statLbl}>Total Filled</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#b45309' }]}>
                {formatIndianNumber(pendingCount)}
              </Text>
              <Text style={styles.statLbl}>Pending</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statVal, { color: '#16a34a' }]}>
                {formatIndianNumber(approvedCount)}
              </Text>
              <Text style={styles.statLbl}>Approved</Text>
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
              <Text style={styles.exportBtnText}>Download Excel</Text>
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
              <Text style={styles.exportBtnText}>Download PDF</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Buy Rukuniyat Form (Preview when Coming Soon, active when Enabled) */}
      <View style={[styles.card, isFormDisabled && styles.cardDisabled]}>
        <Text style={styles.sectionTitle}>Rukuniyat Form</Text>
        <Text style={[styles.sectionSubUrdu, urduStyle]} allowFontScaling={false}>
          رکنیت فارم کی تفصیلات
        </Text>

        {/* Full Name */}
        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Full Name *</Text>
            <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
              پورا نام
            </Text>
          </View>
          <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
            <Ionicons name="person" size={18} color={isFormDisabled ? '#8a9a90' : '#0e4d29'} />
            <TextInput
              style={[styles.input, isFormDisabled && styles.inputDisabledText]}
              placeholder="Enter full name"
              placeholderTextColor="#8a9a90"
              value={name}
              onChangeText={setName}
              editable={!isFormDisabled}
            />
          </View>
        </View>

        {/* Phone Number */}
        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Phone Number *</Text>
            <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
              فون نمبر
            </Text>
          </View>
          <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
            <Ionicons name="call" size={18} color={isFormDisabled ? '#8a9a90' : '#0e4d29'} />
            <TextInput
              style={[styles.input, isFormDisabled && styles.inputDisabledText]}
              placeholder="10-digit mobile number"
              placeholderTextColor="#8a9a90"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
              editable={!isFormDisabled}
            />
          </View>
        </View>

        {/* Aadhaar Number */}
        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Aadhaar Number *</Text>
            <Text style={[styles.labelUrdu, urduStyle]} allowFontScaling={false}>
              آدھار نمبر
            </Text>
          </View>
          <View style={[styles.inputWrap, isFormDisabled && styles.inputWrapDisabled]}>
            <Ionicons name="card" size={18} color={isFormDisabled ? '#8a9a90' : '#0e4d29'} />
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

        {/* Door Number & Area Together */}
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
                <Ionicons
                  name="home"
                  size={16}
                  color={isFormDisabled ? '#8a9a90' : '#0e4d29'}
                />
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
                  size={16}
                  color={isFormDisabled ? '#8a9a90' : '#0e4d29'}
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
          onPress={handleSubmit}
          disabled={isFormDisabled || submitting}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Ionicons
              name={isFormDisabled ? 'lock-closed' : 'checkmark-circle'}
              size={18}
              color="#ffffff"
            />
          )}
          <Text style={styles.submitBtnText}>
            {isFormDisabled ? 'Coming Soon (Disabled)' : 'Submit Rukuniyat'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Records List (All for Master Admin ONLY; Own for User/Admin if submitted) */}
      {(canViewAll || records.length > 0) ? (
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              {canViewAll
                ? `Rukuniyat Records (${formatIndianNumber(stats.matching)})`
                : `My Rukuniyat Submissions (${formatIndianNumber(records.length)})`}
            </Text>
            <Ionicons name="people" size={18} color="#0e4d29" />
          </View>

          {tableMissing && isMasterAdmin ? (
            <View style={styles.setupNotice}>
              <Ionicons name="alert-circle" size={18} color="#1d4ed8" />
              <Text style={styles.setupNoticeText}>
                One-time step: Run backend/supabase/rukuniyat_migration.sql in Supabase SQL Editor
                to create the Rukuniyat table and enable saving, viewing, Excel and PDF exports.
              </Text>
            </View>
          ) : null}

          {canViewAll && (stats.total > 0 || searchQuery.length > 0) ? (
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
          ) : null}

          {loading ? (
            <ActivityIndicator size="small" color="#0e4d29" style={{ marginVertical: 18 }} />
          ) : records.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="file-tray-full" size={30} color="#a4b8ac" />
              <Text style={styles.emptyText}>
                {stats.total === 0
                  ? 'No Rukuniyat applications filled yet.'
                  : 'No matching records found.'}
              </Text>
            </View>
          ) : (
            <>
              <Text
                style={{
                  fontSize: 11.5,
                  color: '#5c7265',
                  fontWeight: '600',
                  marginBottom: 8,
                }}
              >
                Showing {formatIndianNumber(records.length)} of{' '}
                {formatIndianNumber(canViewAll ? stats.matching : records.length)} record(s)
              </Text>
              {records.map((rec, idx) => {
              const badge = statusColors(rec.status);
              const combinedAddr = [rec.door_no ? `D.No ${rec.door_no}` : '', rec.area || '']
                .filter(Boolean)
                .join(', ');
              return (
                <View key={rec.id || `rk-${idx}`} style={styles.recordCard}>
                  <View style={styles.recordTopRow}>
                    <Text style={styles.recordName} numberOfLines={1}>
                      {idx + 1}. {rec.name}
                    </Text>
                    <View style={[styles.recordStatusPill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.recordStatusText, { color: badge.text }]}>
                        {String(rec.status || 'pending').toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.recordLine}>
                    <Ionicons name="call" size={14} color="#5c7265" />
                    <Text style={styles.recordLineText}>{rec.phone || '-'}</Text>
                  </View>

                  <View style={styles.recordLine}>
                    <Ionicons name="card" size={14} color="#5c7265" />
                    <Text style={styles.recordLineText}>
                      Aadhaar: {formatAadhaarGrouped(rec.aadhaar)}
                    </Text>
                  </View>

                  <View style={styles.recordLine}>
                    <Ionicons name="home" size={14} color="#5c7265" />
                    <Text style={styles.recordLineText}>{combinedAddr || '-'}</Text>
                  </View>

                  <View style={styles.recordLine}>
                    <Ionicons name="calendar" size={14} color="#5c7265" />
                    <Text style={styles.recordLineText}>{formatShortDate(rec.created_at)}</Text>
                  </View>

                  {isMasterAdmin ? (
                    <View style={styles.recordActionsRow}>
                      {String(rec.status).toLowerCase() !== 'approved' ? (
                        <TouchableOpacity
                          style={[styles.miniActionBtn, { backgroundColor: '#16a34a' }]}
                          onPress={() => handleUpdateStatus(rec.id, 'approved')}
                        >
                          <Text style={styles.miniActionText}>Approve</Text>
                        </TouchableOpacity>
                      ) : null}
                      {String(rec.status).toLowerCase() !== 'pending' ? (
                        <TouchableOpacity
                          style={[styles.miniActionBtn, { backgroundColor: '#d97706' }]}
                          onPress={() => handleUpdateStatus(rec.id, 'pending')}
                        >
                          <Text style={styles.miniActionText}>Set Pending</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
              {hasMore ? (
                <TouchableOpacity
                  style={{
                    backgroundColor: '#eaf5ee',
                    borderWidth: 1,
                    borderColor: '#86c99d',
                    borderRadius: 12,
                    paddingVertical: 12,
                    alignItems: 'center',
                    marginTop: 4,
                    flexDirection: 'row',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                  onPress={handleLoadMore}
                  disabled={loadingMore}
                  activeOpacity={0.8}
                >
                  {loadingMore ? (
                    <ActivityIndicator size="small" color="#0e4d29" />
                  ) : (
                    <Ionicons name="chevron-down-circle" size={18} color="#0e4d29" />
                  )}
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0e4d29' }}>
                    {loadingMore
                      ? 'Loading more...'
                      : `Load More (${formatIndianNumber(
                          Math.min(PAGE_SIZE, stats.matching - records.length)
                        )})`}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}
