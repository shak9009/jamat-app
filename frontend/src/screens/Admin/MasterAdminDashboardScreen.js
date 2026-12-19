import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Modal, Alert, TextInput, Image, Linking, Platform } from 'react-native';
import styles from '../../styles/MasterAdminDashboardScreen.styles';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabaseClient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../../config/apiConfig';
import Toast from 'react-native-toast-message';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import AdminAnalyticsChart from '../../components/AdminAnalyticsChart';
import { downloadUsersExcelFile } from '../../services/excelExportService';
import { scheduleAzanNotifications } from '../../services/NotificationService';
import { parseRequestDetails } from '../../utils/requestFormatters';
import { AzanSettingsModal } from '../../components/AzanAlertModal';
import RamadanTimingsBanner from '../../components/RamadanTimingsBanner';
import { pickAndUpdateProfileAvatar } from '../../utils/profileImageHelper';
import { DONATE_COMING_SOON } from '../Donation/DonationScreen';

function isRukuniyatWindowOpen(cfg) {
  if (!cfg?.enabled) return false;
  if (!cfg.schedule_enabled) return true;
  const nowMs = Date.now();
  const startMs = cfg.start_at ? new Date(cfg.start_at).getTime() : null;
  const endMs = cfg.end_at ? new Date(cfg.end_at).getTime() : null;
  if (startMs && nowMs < startMs) return false;
  if (endMs && nowMs > endMs) return false;
  return true;
}

export default function MasterAdminDashboardScreen({ navigation }) {
  const { logout, user, refreshUserProfile } = useAuth();
  const [stats, setStats] = useState({ users: 0, admins: 0, masterAdmins: 0, unansweredQuestions: 0, loading: true });
  const [showAzanSettings, setShowAzanSettings] = useState(false);
  const [updatingAvatar, setUpdatingAvatar] = useState(false);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [pendingQuestions, setPendingQuestions] = useState([]);
  const [showMailbox, setShowMailbox] = useState(false);
  const [replyModalData, setReplyModalData] = useState(null); // Holds the request object to reply to
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  
  const [showBoardModal, setShowBoardModal] = useState(false);
  const [boardMembers, setBoardMembers] = useState([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [rukuniyatStats, setRukuniyatStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    monthly: [],
    loading: true,
  });
  const [rukuniyatLive, setRukuniyatLive] = useState(false);

  const fetchRukuniyatLiveFlag = async () => {
    try {
      const { data } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_config')
        .maybeSingle();
      if (data?.value && typeof data.value === 'object') {
        setRukuniyatLive(isRukuniyatWindowOpen(data.value));
        AsyncStorage.setItem('cache_rk_config_badge_v1', JSON.stringify(data.value)).catch(() => {});
      }
    } catch (_) {}
  };

  useEffect(() => {
    AsyncStorage.getItem('cache_rk_config_badge_v1')
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setRukuniyatLive(isRukuniyatWindowOpen(parsed));
        }
      })
      .catch(() => {});
    AsyncStorage.getItem('cache_master_rk_overview_v1')
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.total === 'number') {
          setRukuniyatStats({ ...parsed, loading: false });
        }
      })
      .catch(() => {});
    fetchDashboardData();
    fetchRukuniyatLiveFlag();

    const focusUnsub = navigation?.addListener?.('focus', () => {
      fetchRukuniyatLiveFlag();
    });
    const cfgChannel = supabase
      .channel('master_rk_config_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings', filter: 'id=eq.rukuniyat_config' },
        () => fetchRukuniyatLiveFlag()
      )
      .subscribe();

    return () => {
      if (typeof focusUnsub === 'function') focusUnsub();
      supabase.removeChannel(cfgChannel);
    };
  }, [navigation]);

  const fetchDashboardData = async () => {
    try {
      const qaFetchPromise = (async () => {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          const qaRes = await fetch(`${API_URL}/api/qa/chats`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          const qaJson = await qaRes.json();
          if (qaRes.ok && qaJson.success && Array.isArray(qaJson.chats)) {
            return qaJson.chats.filter(c => c.unreadCount > 0);
          }
        } catch (qaErr) {
          console.warn('QA chats fetch warning:', qaErr?.message);
        }
        return [];
      })();

      const [
        { count: usersCount },
        { count: adminsCount },
        { count: masterAdminsCount },
        pendingQA,
        { data: requestsData },
        { data: usersData },
        { data: masjidsData },
      ] = await Promise.all([
        supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'user'),
        supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'admin'),
        supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'master_admin'),
        qaFetchPromise,
        supabase
          .from('admin_password_requests')
          .select('*')
          .eq('status', 'pending')
          .order('created_at', { ascending: false }),
        supabase.from('users').select('created_at, role'),
        supabase.from('masjids').select('*'),
      ]);

      setStats({
        users: usersCount || 0,
        admins: adminsCount || 0,
        masterAdmins: masterAdminsCount || 0,
        unansweredQuestions: pendingQA.length,
        loading: false,
      });
      setPendingRequests(requestsData || []);
      setPendingQuestions(pendingQA);
      if (usersData) setUsersList(usersData);
      if (masjidsData && masjidsData.length > 0) {
        scheduleAzanNotifications(masjidsData).catch(() => {});
      }

      // Fast HEAD-only exact counts for Rukuniyat Overview & Monthly Chart (zero 100k row download!)
      (async () => {
        try {
          const now = new Date();
          const monthSlots = [];
          for (let offset = 5; offset >= 0; offset -= 1) {
            const start = new Date(now.getFullYear(), now.getMonth() - offset, 1);
            const end = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1);
            monthSlots.push({
              month: start.toLocaleString('en-US', { month: 'short' }),
              year: start.getFullYear(),
              startIso: start.toISOString(),
              endIso: end.toISOString(),
            });
          }

          const [rkTotal, rkPending, rkApproved, rkRejected, ...rkMonthRes] = await Promise.all([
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
            ...monthSlots.map((slot) =>
              supabase
                .from('rukuniyat_applications')
                .select('id', { count: 'exact', head: true })
                .gte('created_at', slot.startIso)
                .lt('created_at', slot.endIso)
            ),
          ]);

          const nextRk = {
            total: rkTotal.count || 0,
            pending: rkPending.count || 0,
            approved: rkApproved.count || 0,
            rejected: rkRejected.count || 0,
            monthly: monthSlots.map((slot, idx) => ({
              month: slot.month,
              year: slot.year,
              count: rkMonthRes[idx]?.count || 0,
            })),
            loading: false,
          };
          setRukuniyatStats(nextRk);
          AsyncStorage.setItem('cache_master_rk_overview_v1', JSON.stringify(nextRk)).catch(
            () => {}
          );
        } catch (_) {
          setRukuniyatStats((prev) => ({ ...prev, loading: false }));
        }
      })();
    } catch (err) {
      console.error(err);
      setStats(prev => ({ ...prev, loading: false }));
    }
  };

  const handleResolveRequest = async (id) => {
    try {
      await supabase.from('admin_password_requests').update({ status: 'resolved' }).eq('id', id);
      Toast.show({ type: 'success', text1: 'Success', text2: 'Request marked as resolved.' });
      fetchDashboardData();
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Error', text2: error.message });
    }
  };

  const handleRejectRequest = async (id) => {
    try {
      await supabase.from('admin_password_requests').update({ status: 'rejected' }).eq('id', id);
      Toast.show({ type: 'success', text1: 'Success', text2: 'Request rejected.' });
      fetchDashboardData();
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Error', text2: error.message });
    }
  };

  const handleApprove = async () => {
    setIsSendingReply(true);
    try {
      await supabase.from('admin_password_requests').update({ status: 'approved', admin_reply: replyText.trim() }).eq('id', replyModalData.id);
      Toast.show({ type: 'success', text1: 'Success', text2: 'Request approved.' });
      setReplyModalData(null);
      setReplyText('');
      fetchDashboardData();
      setShowMailbox(true);
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message });
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleReject = async () => {
    if (!replyText.trim()) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Please enter a reason for rejection.' });
      return;
    }
    setIsSendingReply(true);
    try {
      await supabase.from('admin_password_requests').update({ status: 'rejected', reject_reason: replyText.trim() }).eq('id', replyModalData.id);
      Toast.show({ type: 'success', text1: 'Success', text2: 'Request rejected.' });
      setReplyModalData(null);
      setReplyText('');
      fetchDashboardData();
      setShowMailbox(true);
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message });
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleChangeAdminPassword = async () => {
    if (!replyText || replyText.length < 6) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Password must be at least 6 characters long.' });
      return;
    }
    setIsSendingReply(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const response = await fetch(`${API_URL}/api/admin/force-reset-password`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ email: replyModalData.email, newPassword: replyText, requestId: replyModalData.id })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to change password');
      
      Toast.show({ type: 'success', text1: 'Success', text2: 'Admin password changed successfully.' });
      setReplyModalData(null);
      setReplyText('');
      fetchDashboardData();
      setShowMailbox(true);
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message });
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleOpenMailbox = async () => {
    setShowMailbox(true);
    try {
      const unreadReqs = pendingRequests.filter(r => !r.is_read).map(r => r.id);
      const unreadQs = pendingQuestions.filter(q => !q.is_read).map(q => q.id);
      
      if (unreadReqs.length > 0) {
        await supabase.from('admin_password_requests').update({ is_read: true }).in('id', unreadReqs);
      }
      if (unreadQs.length > 0) {
        await supabase.from('questions').update({ is_read: true }).in('id', unreadQs);
      }

      setPendingRequests(pendingRequests.map(r => ({...r, is_read: true})));
      setPendingQuestions(pendingQuestions.map(q => ({...q, is_read: true})));
    } catch(err) { console.error(err); }
  };

  const handleApproveAdmin = async (reqId, payloadString) => {
    try {
      const payload = parseRequestDetails(payloadString).payload;
      if (!payload) throw new Error("Request details could not be parsed");
      if (!payload.user_id) throw new Error("User ID not found in request payload");
      if (!payload.masjidId) throw new Error("Masjid ID not found in request payload");

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      
      const response = await fetch(`${API_URL}/api/admin/users/${payload.user_id}/make-admin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ assignedMasjidId: payload.masjidId })
      });
      
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to make user admin');
      }
      
      Toast.show({ type: 'success', text1: 'Success', text2: 'User approved and assigned to the selected Masjid!' });
      
      await supabase.from('admin_password_requests').update({ status: 'approved' }).eq('id', reqId);
      fetchDashboardData();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message });
    }
  };

  const downloadUsersExcel = async () => {
    setIsDownloading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Not authenticated. Please login again.');

      await downloadUsersExcelFile({ token });
    } catch (err) {
      console.error('[Excel Download Error]', err);
      Toast.show({ type: 'error', text1: 'Download Failed', text2: err.message });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout securely?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: () => logout() }
      ]
    );
  };

  const handleOpenBoardWhatsApp = async () => {
    setShowBoardModal(true);
    setLoadingBoard(true);
    try {
      const { data, error } = await supabase.from('board_members').select('*').order('created_at', { ascending: true });
      if (error) throw error;
      setBoardMembers(data || []);
    } catch (err) {
      console.error(err);
      Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to fetch board members' });
    } finally {
      setLoadingBoard(false);
    }
  };

  const menuItems = [
    { label: 'Holy Quran', screen: 'Quran', icon: 'book', color: '#0a3d1f', description: 'Read & Listen Surahs' },
    { label: 'Qibla Direction', screen: 'Qibla', icon: 'compass', color: '#0e4d29', description: 'Compass & Bearing to Kaaba' },
    { label: 'Islamic Calendar', screen: 'IslamicCalendar', icon: 'calendar', color: '#145c33', description: 'Ahle Hadees Hijri, Ramadan & Eid' },
    {
      label: 'Rukuniyat (Exports)',
      screen: 'Rukuniyat',
      icon: 'card',
      color: rukuniyatLive ? '#0e4d29' : '#b45309',
      description: rukuniyatLive
        ? 'OPEN • Excel & PDF Download'
        : 'Coming Soon • Excel & PDF Download',
      badgeText: rukuniyatLive ? 'LIVE' : 'SOON',
      badgeBg: rukuniyatLive ? '#dcfce7' : '#fef3c7',
      badgeColor: rukuniyatLive ? '#166534' : '#92400e',
    },
    { label: 'Hadees Books', screen: 'HadithBooks', icon: 'library', color: '#1b6b3c', description: 'Sahih & Zaeef Separated' },
    { label: 'Daily Duas', screen: 'Dua', icon: 'heart', color: '#d97706', description: 'Duas with Voice & Tasbih' },
    { label: 'Azaan Alert', screen: 'AZAN_SETTINGS', icon: 'volume-medium', color: '#16a34a', description: 'Azan voice & timing alerts' },
    { label: 'Create Admin', screen: 'CreateAdmin', icon: 'person-add', color: '#8e44ad', description: 'Give email & password' },
    { label: 'Manage Events', screen: 'Events', icon: 'calendar', color: '#e67e22', description: 'Add or edit events' },
    { label: 'Manage Ulamas', screen: 'ManageUlamas', icon: 'people', color: '#27ae60', description: 'Add Ulamas & Bayans' },
    { label: 'Manage Q&A', screen: 'AskQuestions', icon: 'chatbubbles', color: '#3498db', description: 'Answer user queries' },
    {
      label: 'Manage Donations',
      screen: 'Donation',
      icon: 'wallet',
      color: DONATE_COMING_SOON ? '#b45309' : '#27ae60',
      description: DONATE_COMING_SOON ? 'Coming Soon (In Future)' : 'Track & add donations',
      badgeText: DONATE_COMING_SOON ? 'SOON' : null,
      badgeBg: '#fef3c7',
      badgeColor: '#92400e',
    },
    { label: 'Manage Masjids', screen: 'ManageMasjid', icon: 'moon', color: '#1b6b3c', description: 'Add/Edit Masjids' },
    { label: 'Manage Users', screen: 'ManageUsers', icon: 'people-circle', color: '#3498db', description: 'View registered users' },
    { label: 'App Settings', screen: 'Settings', icon: 'settings', color: '#7f8c8d', description: 'Change Logo & Name' },
    { label: 'User Requests', screen: 'ManageRequests', icon: 'archive', color: '#e74c3c', description: 'View user requests' },
    { label: 'Board WhatsApp', screen: 'BOARD_WHATSAPP', icon: 'logo-whatsapp', color: '#25D366', description: 'Message Board Members' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      
      <View style={[styles.headerSection, { flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
        <TouchableOpacity
          onPress={() =>
            pickAndUpdateProfileAvatar({
              user,
              refreshUserProfile,
              onBusyChange: setUpdatingAvatar,
            })
          }
          disabled={updatingAvatar}
          activeOpacity={0.8}
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: '#1b6b3c',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            borderWidth: 2,
            borderColor: '#cce2d4',
          }}
        >
          {updatingAvatar ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (user?.image_url || user?.user_metadata?.image_url || user?.user_metadata?.avatar_url) ? (
            <Image
              source={{ uri: user?.image_url || user?.user_metadata?.image_url || user?.user_metadata?.avatar_url }}
              style={{ width: 56, height: 56, borderRadius: 28 }}
              resizeMode="cover"
            />
          ) : (
            <Text style={{ fontSize: 22, fontWeight: '800', color: '#fff' }}>
              {(user?.name || user?.email || 'M').charAt(0).toUpperCase()}
            </Text>
          )}
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Dashboard Overview</Text>
          <Text style={styles.headerSubtitle}>Welcome back, {user?.name || user?.email?.split('@')[0] || 'Master Admin'}!</Text>
        </View>
      </View>

      <RamadanTimingsBanner navigation={navigation} />

      {/* Unified Stats Grid */}
      <View style={styles.statsContainer}>
        <View style={[styles.statCard, { borderTopColor: '#1b6b3c', borderTopWidth: 4 }]}>
          <View style={[styles.statIconWrap, { backgroundColor: '#eef6f0' }]}>
            <Ionicons name="star" size={24} color="#1b6b3c" />
          </View>
          <Text style={styles.statLabel}>Master Admins</Text>
          {stats.loading ? <ActivityIndicator color="#1b6b3c" /> : <Text style={styles.statValue}>{stats.masterAdmins}</Text>}
        </View>

        <View style={[styles.statCard, { borderTopColor: '#f39c12', borderTopWidth: 4 }]}>
          <View style={[styles.statIconWrap, { backgroundColor: '#fdf3e5' }]}>
            <Ionicons name="shield-checkmark" size={24} color="#f39c12" />
          </View>
          <Text style={styles.statLabel}>Local Admins</Text>
          {stats.loading ? <ActivityIndicator color="#f39c12" /> : <Text style={styles.statValue}>{stats.admins}</Text>}
        </View>

        <View style={[styles.statCard, { borderTopColor: '#3498db', borderTopWidth: 4 }]}>
          <View style={[styles.statIconWrap, { backgroundColor: '#eef6f9' }]}>
            <Ionicons name="people" size={24} color="#3498db" />
          </View>
          <Text style={styles.statLabel}>Total Users</Text>
          {stats.loading ? <ActivityIndicator color="#3498db" /> : <Text style={styles.statValue}>{stats.users}</Text>}
        </View>
      </View>

      {/* Permanent Rukuniyat Overview Card (Exact DB Counts — Zero Crash at 1,00,000+) */}
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => navigation.navigate('Rukuniyat')}
        style={{
          backgroundColor: '#0c4324',
          borderRadius: 18,
          padding: 14,
          marginBottom: 15,
          borderWidth: 1.5,
          borderColor: '#d4af37',
          shadowColor: '#072a16',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.16,
          shadowRadius: 8,
          elevation: 4,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="id-card" size={18} color="#ffd76a" />
            <Text style={{ fontSize: 15, fontWeight: '800', color: '#ffffff' }}>
              Rukuniyat Overview
            </Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#ffd76a' }}>
            Open Details →
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          {[
            { label: 'Total', value: rukuniyatStats.total, color: '#ffd76a' },
            { label: 'Pending', value: rukuniyatStats.pending, color: '#fbbf24' },
            { label: 'Approved', value: rukuniyatStats.approved, color: '#4ade80' },
            { label: 'Rejected', value: rukuniyatStats.rejected, color: '#f87171' },
          ].map((tile) => (
            <View
              key={tile.label}
              style={{
                flex: 1,
                backgroundColor: 'rgba(255,255,255,0.1)',
                borderRadius: 11,
                paddingVertical: 8,
                paddingHorizontal: 4,
                alignItems: 'center',
              }}
            >
              {rukuniyatStats.loading ? (
                <ActivityIndicator size="small" color={tile.color} />
              ) : (
                <Text style={{ fontSize: 13.5, fontWeight: '900', color: tile.color }} numberOfLines={1}>
                  {(Number(tile.value) || 0).toLocaleString('en-IN')}
                </Text>
              )}
              <Text style={{ fontSize: 9.5, fontWeight: '700', color: '#d9f2e1', marginTop: 2 }}>
                {tile.label}
              </Text>
            </View>
          ))}
        </View>
      </TouchableOpacity>

      {/* Download Users Excel Button */}
      <TouchableOpacity
        style={styles.downloadBtn}
        onPress={downloadUsersExcel}
        activeOpacity={0.8}
        disabled={isDownloading}
      >
        {isDownloading ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Ionicons name="download-outline" size={20} color="#fff" />
        )}
        <Text style={styles.downloadBtnText}>
          {isDownloading ? 'Preparing Excel...' : 'Download All Users (Excel)'}
        </Text>
      </TouchableOpacity>

      {/* Interactive Platform Analytics & Graphs */}
      <AdminAnalyticsChart
        stats={stats}
        usersList={usersList}
        rukuniyatStats={rukuniyatStats}
      />

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Admin Controls</Text>
      </View>

      {/* Premium Actions Grid */}
      <View style={styles.gridContainer}>
        {menuItems.map(item => (
          <TouchableOpacity 
            key={item.label} 
            style={styles.actionCard} 
            onPress={() =>
              item.screen === 'BOARD_WHATSAPP'
                ? handleOpenBoardWhatsApp()
                : item.screen === 'AZAN_SETTINGS'
                  ? setShowAzanSettings(true)
                  : navigation.navigate(item.screen)
            } 
            activeOpacity={0.8}
          >
            {item.screen === 'AskQuestions' && stats.unansweredQuestions > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{stats.unansweredQuestions}</Text>
              </View>
            )}
            {item.badgeText ? (
              <View
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  backgroundColor: item.badgeBg || '#fef3c7',
                  borderColor: item.badgeColor || '#92400e',
                  borderWidth: 1,
                  borderRadius: 6,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                  zIndex: 2,
                }}
              >
                <Text style={{ fontSize: 8.5, fontWeight: '800', color: item.badgeColor || '#92400e' }}>
                  {item.badgeText}
                </Text>
              </View>
            ) : null}
            <View style={[styles.actionIconWrap, { backgroundColor: item.color + '20' }]}>
              <Ionicons name={item.icon} size={24} color={item.color} />
            </View>
            <View style={styles.actionTextWrap}>
               <Text style={styles.actionTitle}>{item.label}</Text>
               <Text style={styles.actionDesc}>{item.description}</Text>
            </View>
          </TouchableOpacity>
        ))}
        
        {/* Mailbox Button */}
        <TouchableOpacity style={[styles.actionCard, { backgroundColor: '#fff9f0', borderColor: '#fde9c8', borderWidth: 1 }]} onPress={handleOpenMailbox} activeOpacity={0.8}>
          {(pendingRequests.filter(r => !r.is_read).length + pendingQuestions.filter(q => !q.is_read).length) > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pendingRequests.filter(r => !r.is_read).length + pendingQuestions.filter(q => !q.is_read).length}</Text>
            </View>
          )}
          <View style={[styles.actionIconWrap, { backgroundColor: '#fde9c8' }]}>
            <Ionicons name="mail-unread" size={24} color="#e67e22" />
          </View>
          <View style={styles.actionTextWrap}>
             <Text style={styles.actionTitle}>Requests Inbox</Text>
             <Text style={styles.actionDesc}>View admin requests</Text>
          </View>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={handleLogout} style={styles.logoutButton} activeOpacity={0.8}>
        <Text style={styles.logoutText}>Logout securely</Text>
      </TouchableOpacity>

      {/* Mailbox Modal */}
      <Modal visible={showMailbox} animationType="slide" transparent={true} onRequestClose={() => setShowMailbox(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="mail-unread" size={24} color="#1b6b3c" style={{ marginRight: 10 }} />
                <Text style={styles.modalTitle}>Admin Inbox</Text>
              </View>
              <TouchableOpacity onPress={() => setShowMailbox(false)} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>Close</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {(pendingRequests.length === 0 && pendingQuestions.length === 0) ? (
                <View style={{ alignItems: 'center', marginTop: 60 }}>
                  <Ionicons name="checkmark-circle-outline" size={60} color="#ccc" style={{ marginBottom: 15 }} />
                  <Text style={styles.emptyInbox}>No pending requests in your inbox.</Text>
                </View>
              ) : (
                <>
                  {/* Admin/User Generic Requests */}
                  {pendingRequests.map(req => (
                    <TouchableOpacity 
                      key={`req-${req.id}`} 
                      style={styles.requestCard} 
                      onPress={() => {
                        if (req.request_type !== 'become_admin') {
                          setReplyModalData(req);
                          setReplyText('');
                        }
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={styles.requestInfo}>
                        <View style={styles.reqTypeBadge}>
                           <Ionicons name={req.request_type === 'become_admin' ? 'person-add' : 'mail'} size={14} color="#e67e22" style={{marginRight: 4}} />
                           <Text style={styles.requestType}>
                             {req.request_type === 'password_reset' ? 'Admin: Forgot Password' : 
                              req.request_type === 'admin_event_upload' ? 'Admin: New Program Uploaded' : 
                              req.request_type === 'become_admin' ? 'Join Request: Admin' :
                              (req.request_type === 'user_request' ? 'User Support Request' : 'Admin Support Request')}
                           </Text>
                        </View>
                        
                        {req.request_type === 'become_admin' ? (
                          <>
                            {(() => {
                              const parsed = parseRequestDetails(req.message);
                              const p = parsed.payload;
                              if (p) {
                                return (
                                  <View style={styles.reqDataGrid}>
                                    <View style={styles.reqRow}>
                                      <Ionicons name="person" size={16} color="#7f8c8d" />
                                      <Text style={styles.reqLabel}>Name:</Text>
                                      <Text style={styles.reqValue}>{p.name || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.reqRow}>
                                      <Ionicons name="call" size={16} color="#7f8c8d" />
                                      <Text style={styles.reqLabel}>Phone:</Text>
                                      <Text style={styles.reqValue}>{p.phone || req.phone || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.reqRow}>
                                      <Ionicons name="card" size={16} color="#7f8c8d" />
                                      <Text style={styles.reqLabel}>Aadhar:</Text>
                                      <Text style={styles.reqValue}>{p.aadhar || p.aadhaar || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.reqRow}>
                                      <Ionicons name="moon" size={16} color="#7f8c8d" />
                                      <Text style={styles.reqLabel}>Masjid:</Text>
                                      <Text style={styles.reqValue}>{p.masjidName || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.reqRow}>
                                      <Ionicons name="location" size={16} color="#7f8c8d" />
                                      <Text style={styles.reqLabel}>Area:</Text>
                                      <Text style={styles.reqValue}>{p.area || p.address || 'N/A'}</Text>
                                    </View>
                                  </View>
                                );
                              }
                              return <Text style={styles.requestMessage}>{parsed.plainText}</Text>;
                            })()}
                            {req.photo_url && (
                               <View style={styles.imageContainer}>
                                 <Image source={{ uri: req.photo_url }} style={styles.verificationImage} />
                               </View>
                            )}
                          </>
                        ) : (
                          <View style={styles.reqDataGrid}>
                            <View style={styles.reqRow}>
                              <Ionicons name="mail" size={16} color="#7f8c8d" />
                              <Text style={styles.reqValue}>{req.email}</Text>
                            </View>
                            <View style={styles.reqRow}>
                              <Ionicons name="call" size={16} color="#7f8c8d" />
                              <Text style={styles.reqValue}>{req.phone}</Text>
                            </View>
                            {req.message && (
                              <View style={styles.messageBox}>
                                <Text style={styles.requestMessage} numberOfLines={4}>{parseRequestDetails(req.message).plainText}</Text>
                              </View>
                            )}
                          </View>
                        )}
                        <Text style={styles.requestDate}>{req.created_at || req.createdAt ? new Date(req.created_at || req.createdAt).toLocaleDateString() : 'Unknown Date'}</Text>
                      </View>
                      
                      <View style={styles.requestActionRow}>
                        {req.request_type === 'become_admin' ? (
                          <TouchableOpacity style={[styles.resolveButton, { backgroundColor: '#2ecc71', marginRight: 10 }]} onPress={() => handleApproveAdmin(req.id, req.message)} activeOpacity={0.8}>
                            <Text style={[styles.resolveButtonText, { color: '#fff' }]}>Approve as Admin</Text>
                          </TouchableOpacity>
                        ) : req.request_type === 'password_reset' ? (
                          <TouchableOpacity style={[styles.resolveButton, { backgroundColor: '#e67e22', marginRight: 10 }]} onPress={() => { setReplyModalData(req); setReplyText(''); }} activeOpacity={0.8}>
                            <Text style={[styles.resolveButtonText, { color: '#fff' }]}>Change Password</Text>
                          </TouchableOpacity>
                        ) : null}
                        
                        {req.request_type === 'become_admin' ? (
                          <TouchableOpacity style={[styles.resolveButton, { backgroundColor: '#e74c3c' }]} onPress={() => handleRejectRequest(req.id)} activeOpacity={0.8}>
                            <Text style={[styles.resolveButtonText, { color: '#fff' }]}>Reject</Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity style={styles.resolveButton} onPress={() => handleResolveRequest(req.id)} activeOpacity={0.8}>
                            <Text style={styles.resolveButtonText}>Mark Resolved</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}

                  {/* User Q&A Requests */}
                  {pendingQuestions.map(q => (
                    <View key={`qa-${q.userId || q.id}`} style={[styles.requestCard, { borderLeftColor: '#3498db' }]}>
                      <View style={styles.requestInfo}>
                        <View style={[styles.reqTypeBadge, { backgroundColor: '#eaf4fc' }]}>
                           <Ionicons name="chatbubbles" size={14} color="#3498db" style={{marginRight: 4}} />
                           <Text style={[styles.requestType, { color: '#3498db' }]}>User Question: Q&A</Text>
                        </View>
                        <View style={styles.reqDataGrid}>
                          <View style={styles.reqRow}>
                            <Ionicons name="person" size={16} color="#7f8c8d" />
                            <Text style={styles.reqValue}>{q.userName || q.users?.name || 'User'}</Text>
                          </View>
                          {q.userPhone || q.users?.phone ? (
                            <View style={styles.reqRow}>
                              <Ionicons name="call" size={16} color="#7f8c8d" />
                              <Text style={styles.reqValue}>{q.userPhone || q.users?.phone}</Text>
                            </View>
                          ) : null}
                          {q.userEmail ? (
                            <View style={styles.reqRow}>
                              <Ionicons name="mail" size={16} color="#7f8c8d" />
                              <Text style={styles.reqValue}>{q.userEmail}</Text>
                            </View>
                          ) : null}
                          <View style={styles.messageBox}>
                            <Text style={styles.requestMessage} numberOfLines={2}>
                              Question: {q.lastMessage || (q.text ? 'Encrypted Message' : '(Image Attachment)')}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.requestDate}>
                          {q.lastMessageTime ? new Date(q.lastMessageTime).toLocaleDateString() : (q.created_at ? new Date(q.created_at).toLocaleDateString() : 'Recent')}
                        </Text>
                      </View>
                      <View style={[styles.requestActionRow, { borderTopColor: '#eaf4fc' }]}>
                        <TouchableOpacity style={[styles.resolveButton, { backgroundColor: '#3498db' }]} onPress={() => {
                          setShowMailbox(false);
                          if (q.userId) {
                            navigation.navigate('ChatScreen', {
                              chatUserId: q.userId,
                              chatUserName: q.userName,
                              chatUserEmail: q.userEmail,
                            });
                          } else {
                            navigation.navigate('AskQuestions');
                          }
                        }} activeOpacity={0.8}>
                          <Text style={styles.resolveButtonText}>Reply to User</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </>
              )}
              <AzanSettingsModal
        visible={showAzanSettings}
        onClose={() => setShowAzanSettings(false)}
      />

    </ScrollView>
          </View>

          {/* Reply Box (Slide-up Overlay inside the Mailbox Modal) */}
          {!!replyModalData && (
            <View style={styles.replyModalContent}>
              <Text style={styles.modalTitle}>
                {replyModalData?.request_type === 'password_reset' ? `Reset Password for ${replyModalData?.email}` : `Reply to ${replyModalData?.email}`}
              </Text>
              
              <View style={styles.originalMessageWrapper}>
                <Text style={styles.originalMessageLabel}>Message:</Text>
                <Text style={styles.originalMessageText}>
                  {replyModalData?.message ? parseRequestDetails(replyModalData.message).plainText : 'No message provided.'}
                </Text>
              </View>

              <TextInput
                style={styles.replyInput}
                placeholder={replyModalData?.request_type === 'password_reset' ? "Enter new password (min 6 chars)..." : "Type reply or rejection reason..."}
                multiline={replyModalData?.request_type !== 'password_reset'}
                numberOfLines={replyModalData?.request_type === 'password_reset' ? 1 : 4}
                value={replyText}
                onChangeText={setReplyText}
                textAlignVertical={replyModalData?.request_type === 'password_reset' ? "center" : "top"}
              />
              
              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => { setReplyModalData(null); setShowMailbox(true); }}>
                  <Text style={[styles.btnText, {color: '#555'}]}>Cancel</Text>
                </TouchableOpacity>
                {replyModalData?.request_type === 'password_reset' ? (
                  <TouchableOpacity style={[styles.saveBtn, {backgroundColor: '#e67e22', flex: 1}]} onPress={handleChangeAdminPassword} disabled={isSendingReply}>
                    {isSendingReply ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Change Password</Text>}
                  </TouchableOpacity>
                ) : (
                  <>
                    <TouchableOpacity style={[styles.saveBtn, {backgroundColor: '#d9534f'}]} onPress={handleReject} disabled={isSendingReply}>
                      {isSendingReply ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Reject</Text>}
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.saveBtn} onPress={handleApprove} disabled={isSendingReply}>
                      {isSendingReply ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Approve</Text>}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          )}

        </View>
      </Modal>

      {/* Board WhatsApp Modal */}
      <Modal visible={showBoardModal} animationType="slide" transparent={true} onRequestClose={() => setShowBoardModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="logo-whatsapp" size={24} color="#25D366" style={{ marginRight: 10 }} />
                <Text style={styles.modalTitle}>Contact Board</Text>
              </View>
              <TouchableOpacity onPress={() => setShowBoardModal(false)} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              {loadingBoard ? (
                <ActivityIndicator size="large" color="#25D366" style={{ marginTop: 40 }} />
              ) : boardMembers.length === 0 ? (
                <Text style={styles.emptyInbox}>No board members found.</Text>
              ) : (
                boardMembers.map(member => (
                  <View key={member.id} style={styles.boardMemberCard}>
                    {member.image_url ? (
                      <Image source={{ uri: member.image_url }} style={styles.boardMemberAvatar} />
                    ) : (
                      <View style={[styles.boardMemberAvatar, { backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center' }]}>
                        <Ionicons name="person" size={24} color="#1b6b3c" />
                      </View>
                    )}
                    <View style={{ flex: 1, marginLeft: 15 }}>
                      <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#222' }}>{member.name}</Text>
                      <Text style={{ fontSize: 13, color: '#555' }}>{member.designation}</Text>
                      {member.phone ? <Text style={{ fontSize: 12, color: '#27ae60', marginTop: 2 }}>{member.phone}</Text> : <Text style={{ fontSize: 12, color: '#e74c3c', marginTop: 2 }}>No phone added</Text>}
                    </View>
                    <TouchableOpacity 
                      style={[styles.whatsappBtn, !member.phone && { backgroundColor: '#ccc' }]} 
                      disabled={!member.phone}
                      onPress={() => {
                        let phone = member.phone.replace(/[^0-9]/g, '');
                        Linking.openURL(`whatsapp://send?phone=${phone}`);
                      }}
                    >
                      <Ionicons name="logo-whatsapp" size={18} color="#fff" style={{marginRight: 6}} />
                      <Text style={{color: '#fff', fontWeight: 'bold', fontSize: 13}}>Chat</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
              <AzanSettingsModal
        visible={showAzanSettings}
        onClose={() => setShowAzanSettings(false)}
      />

    </ScrollView>
          </View>
        </View>
      </Modal>

      <AzanSettingsModal
        visible={showAzanSettings}
        onClose={() => setShowAzanSettings(false)}
      />

    </ScrollView>
  );
}
