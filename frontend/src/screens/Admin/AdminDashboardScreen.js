import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, Dimensions, Alert, RefreshControl, ActivityIndicator } from 'react-native';
import styles from '../../styles/AdminDashboardScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useRefresh } from '../../context/RefreshContext';
import { supabase } from '../../config/supabaseClient';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleAzanNotifications } from '../../services/NotificationService';
import { openMasjidLocation } from '../../utils/mapLinking';
import { AzanSettingsModal } from '../../components/AzanAlertModal';
import RamadanTimingsBanner from '../../components/RamadanTimingsBanner';
import { pickAndUpdateProfileAvatar } from '../../utils/profileImageHelper';
import { API_URL } from '../../config/apiConfig';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function AdminDashboardScreen({ navigation }) {
  const { logout, user, refreshUserProfile } = useAuth();
  const { refreshApp, isRefreshing } = useRefresh();

  const [masjidsList, setMasjidsList] = useState([]);
  const [upcomingGroup, setUpcomingGroup] = useState([]);
  const [boardMembers, setBoardMembers] = useState([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [showAzanSettings, setShowAzanSettings] = useState(false);
  const [updatingAvatar, setUpdatingAvatar] = useState(false);
  const [unreadReplies, setUnreadReplies] = useState(0);
  const [pendingRukuniyatCount, setPendingRukuniyatCount] = useState(0);

  const scrollViewRef = React.useRef(null);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  const upcomingScrollViewRef = React.useRef(null);
  const [currentUpcomingIndex, setCurrentUpcomingIndex] = useState(0);

  const menuItems = [
    { label: 'Holy Quran', screen: 'Quran', icon: 'book', color: '#0a3d1f', description: 'Read & Listen Surahs with Voice' },
    { label: 'Qibla Direction', screen: 'Qibla', icon: 'compass', color: '#0e4d29', description: 'Compass, Bearing & Distance to Kaaba' },
    { label: 'Islamic Calendar', screen: 'IslamicCalendar', icon: 'calendar', color: '#145c33', description: 'Ahle Hadees Hijri, Ramadan & Eid' },
    { label: 'Rukuniyat & Collection', screen: 'Rukuniyat', icon: 'card', color: '#0c4324', description: 'Offline Fee • Mark PAID' },
    { label: 'Hadees Books', screen: 'HadithBooks', icon: 'library', color: '#1b6b3c', description: 'Sahih & Zaeef Separated • Offline' },
    { label: 'Daily Duas', screen: 'Dua', icon: 'heart', color: '#d97706', description: 'Authentic Duas with Audio & Counter' },
    { label: 'Azaan Alert', screen: 'AZAN_SETTINGS', icon: 'volume-medium', color: '#16a34a', description: 'Configure Azan voice & timing' },
    { label: 'My Masjid', screen: 'ManageMasjid', icon: 'moon', color: '#1b6b3c', description: 'Update Timings & Committee' },
    { label: 'Manage Events', screen: 'Events', icon: 'calendar', color: '#e67e22', description: 'Upload Bayaan & Programs' },
    { label: 'Manage Ulamas', screen: 'ManageUlamas', icon: 'people', color: '#27ae60', description: 'Add Ulamas & Bayans' },
    { label: 'Contact Master Admin', screen: 'AskQuestions', icon: 'chatbubbles', color: '#3498db', description: 'Ask questions or get support' },
    { label: 'Submit Request', screen: 'SubmitRequest', icon: 'paper-plane', color: '#9b59b6', description: 'Send request with image' },
  ];

  const handleOpenMap = (address, masjidName) => {
    openMasjidLocation({
      address,
      masjidName,
      onError: (title, msg) => Alert.alert(title, msg),
    });
  };

  useEffect(() => {
    const slideCount = boardMembers.length + 1; // +1 for the Stay Updated slide
    const interval = setInterval(() => {
      if (navigation?.isFocused && !navigation.isFocused()) return;
      setCurrentSlideIndex(prevIndex => {
        const nextIndex = (prevIndex + 1) % slideCount;
        if (scrollViewRef.current) {
          scrollViewRef.current.scrollTo({
            x: nextIndex * (SCREEN_WIDTH - 40),
            animated: true,
          });
        }
        return nextIndex;
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [boardMembers.length, navigation]);

  useEffect(() => {
    if (upcomingGroup.length <= 1) return;
    const interval = setInterval(() => {
      if (navigation?.isFocused && !navigation.isFocused()) return;
      setCurrentUpcomingIndex(prevIndex => {
        const nextIndex = (prevIndex + 1) % upcomingGroup.length;
        if (upcomingScrollViewRef.current) {
          upcomingScrollViewRef.current.scrollTo({
            x: nextIndex * (SCREEN_WIDTH - 72),
            animated: true,
          });
        }
        return nextIndex;
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [upcomingGroup.length, navigation]);

  useEffect(() => {
    const fetchMasjids = async () => {
      try {
        const { data, error } = await supabase.from('masjids').select('*');
        if (!error && data && data.length > 0) {
          setMasjidsList(data);
          calculateEarliestPrayers(data);
          AsyncStorage.setItem('cache_masjids_v1', JSON.stringify(data)).catch(() => { });
          scheduleAzanNotifications(data);
        }
      } catch (e) {
        console.warn('Error fetching masjids from Supabase:', e);
      }
    };

    const fetchBoardMembers = async () => {
      try {
        const { data, error } = await supabase.from('board_members').select('*').order('created_at', { ascending: true });
        if (!error && data && data.length > 0) {
          setBoardMembers(data);
          AsyncStorage.setItem('cache_board_members_v1', JSON.stringify(data)).catch(() => { });
        }
      } catch (e) {
        console.warn('Error fetching board members from Supabase:', e);
      }
    };

    const loadAll = async () => {
      let hasCachedData = false;
      try {
        const [cachedMasjidsRaw, cachedBoardRaw] = await Promise.all([
          AsyncStorage.getItem('cache_masjids_v1'),
          AsyncStorage.getItem('cache_board_members_v1'),
        ]);
        if (cachedMasjidsRaw) {
          const cachedMasjids = JSON.parse(cachedMasjidsRaw);
          if (Array.isArray(cachedMasjids) && cachedMasjids.length > 0) {
            setMasjidsList(cachedMasjids);
            calculateEarliestPrayers(cachedMasjids);
            hasCachedData = true;
          }
        }
        if (cachedBoardRaw) {
          const cachedBoard = JSON.parse(cachedBoardRaw);
          if (Array.isArray(cachedBoard) && cachedBoard.length > 0) {
            setBoardMembers(cachedBoard);
          }
        }
      } catch (_) { }

      if (hasCachedData) {
        setIsLoadingData(false);
        Promise.all([fetchMasjids(), fetchBoardMembers()]).catch(() => { });
      } else {
        setIsLoadingData(true);
        await Promise.all([fetchMasjids(), fetchBoardMembers()]);
        setIsLoadingData(false);
      }
    };

    loadAll();

    const fetchUnreadReplies = async () => {
      if (!user?.id) return;
      try {
        const { count } = await supabase
          .from('support_messages')
          .select('id', { count: 'exact', head: true })
          .eq('receiver_id', user.id)
          .neq('sender_id', user.id)
          .eq('is_read', false);
        setUnreadReplies(count || 0);
      } catch (_) {}
    };

    const fetchPendingRukuniyat = async () => {
      if (!user?.id) return;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token || null;
        if (token) {
          try {
            const res = await fetch(`${API_URL}/api/payments/rukuniyat/my-masjid`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            const json = await res.json().catch(() => ({}));
            if (res.ok && json?.success) {
              setPendingRukuniyatCount(Number(json.pendingCount) || 0);
              return;
            }
          } catch (_) {}
        }
        let myMasjidId = user?.assigned_masjid_id || null;
        if (!myMasjidId) {
          const { data: uRow } = await supabase
            .from('users')
            .select('assigned_masjid_id')
            .eq('id', user.id)
            .maybeSingle();
          myMasjidId = uRow?.assigned_masjid_id || null;
        }
        if (!myMasjidId) {
          setPendingRukuniyatCount(0);
          return;
        }
        const { count } = await supabase
          .from('rukuniyat_applications')
          .select('id', { count: 'exact', head: true })
          .eq('masjid_id', myMasjidId)
          .neq('payment_status', 'paid');
        setPendingRukuniyatCount(count || 0);
      } catch (_) {}
    };

    const refreshBadges = () => {
      fetchUnreadReplies();
      fetchPendingRukuniyat();
    };

    refreshBadges();
    const focusUnsub = navigation?.addListener?.('focus', refreshBadges);
    const chatChannel = user?.id
      ? supabase
          .channel(`admin_unread_${user.id}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'support_messages' },
            () => fetchUnreadReplies()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'rukuniyat_applications' },
            () => fetchPendingRukuniyat()
          )
          .subscribe()
      : null;

    const interval = setInterval(() => {
      setMasjidsList(prev => {
        if (prev && prev.length > 0) calculateEarliestPrayers(prev);
        return prev;
      });
    }, 60000);
    return () => {
      clearInterval(interval);
      if (typeof focusUnsub === 'function') focusUnsub();
      if (chatChannel) supabase.removeChannel(chatChannel);
    };
  }, [user?.id, navigation]);

  const calculateEarliestPrayers = (allMasjids) => {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const currentDay = now.getDay();

    let allUpcoming = [];

    allMasjids.forEach(masjid => {
      const timings = masjid.timings_json;
      if (!timings) return;

      const prayers = [
        { name: 'Fajr', key: 'fajr' },
        { name: currentDay === 5 && timings.jumuah ? 'Jumu\'ah' : 'Dhuhr', key: currentDay === 5 && timings.jumuah ? 'jumuah' : 'dhuhr' },
        { name: 'Asr', key: 'asr' },
        { name: 'Maghrib', key: 'maghrib' },
        { name: 'Isha', key: 'isha' }
      ];

      let next = null;
      for (let p of prayers) {
        let timeObj = timings[p.key];
        if (typeof timeObj === 'string') {
          timeObj = { jamat: timeObj, azaan: '' };
        }

        if (timeObj && timeObj.jamat) {
          const [h, m] = timeObj.jamat.split(':');
          if (h && m) {
            let hours = parseInt(h, 10);
            const mins = parseInt(m, 10);
            const lowerTime = timeObj.jamat.toLowerCase();

            if (lowerTime.includes('pm') && hours !== 12) hours += 12;
            else if (lowerTime.includes('am') && hours === 12) hours = 0;

            const prayerMins = hours * 60 + mins;
            if (prayerMins > currentMinutes) {
              next = { ...p, timeStr: timeObj.jamat, azaanTimeStr: timeObj.azaan, tomorrow: false, masjidName: masjid.name, masjidId: masjid.id, address: masjid.address, minutes: prayerMins };
              break;
            }
          }
        }
      }

      if (next) allUpcoming.push(next);
    });

    if (allUpcoming.length === 0) {
      setUpcomingGroup([]);
      return;
    }

    allUpcoming.sort((a, b) => a.minutes - b.minutes);
    setUpcomingGroup(allUpcoming);
  };

  const formatTime = (timeString) => {
    if (!timeString) return '';
    if (timeString.toLowerCase().includes('am') || timeString.toLowerCase().includes('pm')) {
      return timeString;
    }
    const [h, m] = timeString.split(':');
    if (!h || !m) return timeString;
    let hours = parseInt(h, 10);
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    return `${hours}:${m} ${ampm}`;
  };

  if (isLoadingData) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: '#f4f9f5' }]}>
        <View style={{ flex: 1, padding: 20, paddingTop: 40 }}>
          <View style={{ height: 120, backgroundColor: '#e0e0e0', borderRadius: 24, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ height: 160, backgroundColor: '#e0e0e0', borderRadius: 24, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ height: 30, width: 150, backgroundColor: '#e0e0e0', borderRadius: 10, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <View key={i} style={{ width: '48%', height: 100, backgroundColor: '#e0e0e0', borderRadius: 20, marginBottom: 15, opacity: 0.5 }} />
            ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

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

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[0]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refreshApp} colors={['#1b6b3c']} tintColor="#1b6b3c" />}
      >

        <View style={styles.stickyHeaderWrapper}>
          <View style={styles.stickyHeader}>
            <View style={styles.headerContent}>
              <TouchableOpacity
                style={[styles.greetingAvatar, { overflow: 'hidden', position: 'relative' }]}
                onPress={() =>
                  pickAndUpdateProfileAvatar({
                    user,
                    refreshUserProfile,
                    onBusyChange: setUpdatingAvatar,
                  })
                }
                disabled={updatingAvatar}
                activeOpacity={0.8}
              >
                {updatingAvatar ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (user?.image_url || user?.user_metadata?.image_url || user?.user_metadata?.avatar_url) ? (
                  <Image
                    source={{ uri: user?.image_url || user?.user_metadata?.image_url || user?.user_metadata?.avatar_url }}
                    style={{ width: 50, height: 50, borderRadius: 25 }}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={styles.greetingAvatarText}>
                    {(user?.name || user?.displayName || user?.full_name || user?.email || 'A').charAt(0).toUpperCase()}
                  </Text>
                )}
              </TouchableOpacity>
              <View style={styles.greetingText}>
                <Text style={styles.headerSubtitle}>asalamu alaikum warahamatullahi wabarakatuhu 👋</Text>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {user?.name || user?.displayName || user?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'Admin'}
                </Text>
              </View>
              <View style={styles.adminBadgeContainer}>
                <Text style={styles.adminBadge}>Admin</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Top Slider Card */}
        <View style={styles.sliderWrapper}>
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const contentOffsetX = e.nativeEvent.contentOffset.x;
              const currentIndex = Math.round(contentOffsetX / (SCREEN_WIDTH - 40));
              if (currentIndex !== currentSlideIndex) setCurrentSlideIndex(currentIndex);
            }}
            style={{ width: SCREEN_WIDTH - 40 }}
          >
            {boardMembers.length > 0 ? boardMembers.map((member, index) => (
              <View key={member.id || index} style={styles.slide}>
                <View style={styles.slideImageWrapper}>
                  {member.image_url ? (
                    <Image source={{ uri: member.image_url }} style={styles.slideImage} resizeMode="cover" />
                  ) : (
                    <Image source={require('../../../assets/JamatLogo.png')} style={styles.slideImage} resizeMode="contain" />
                  )}
                </View>
                <View style={styles.slideTextWrapper}>
                  <Text style={styles.slideTitle} numberOfLines={1}>{member.name}</Text>
                  <Text style={styles.slideSubtitle} numberOfLines={2}>{member.designation}</Text>
                </View>
              </View>
            )) : null}

            {/* Stay Updated Slide (Always at the end) */}
            <View style={styles.slide}>
              <View style={styles.slideImageWrapper}>
                <Image source={require('../../../assets/JamatLogo.png')} style={styles.slideImage} resizeMode="contain" />
              </View>
              <View style={styles.slideTextWrapper}>
                <Text style={styles.slideTitle}>Stay Updated</Text>
                <Text style={styles.slideSubtitle}>Check out the latest Jamat events & news</Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.pagination}>
            {Array.from({ length: boardMembers.length + 1 }).map((_, i) => (
              <View key={i} style={[styles.dot, i === currentSlideIndex && styles.activeDot]} />
            ))}
          </View>
        </View>

        {/* Upcoming Namaz Timing Widget */}
        {upcomingGroup.length > 0 && (
          <View style={styles.upcomingCard}>
            <View style={styles.upcomingHeader}>
              <View style={styles.iconCircle}>
                <Ionicons name="time" size={22} color="#1b6b3c" />
              </View>
              <Text style={styles.upcomingTitle}>Upcoming Namaz</Text>
            </View>

            <ScrollView
              ref={upcomingScrollViewRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              style={{ width: SCREEN_WIDTH - 72 }}
              scrollEventThrottle={16}
              onScroll={(e) => {
                const contentOffsetX = e.nativeEvent.contentOffset.x;
                const currentIndex = Math.round(contentOffsetX / (SCREEN_WIDTH - 72));
                if (currentIndex !== currentUpcomingIndex) {
                  setCurrentUpcomingIndex(currentIndex);
                }
              }}
            >
              {upcomingGroup.map((upcoming, idx) => (
                <View key={idx} style={{ width: SCREEN_WIDTH - 72 }}>
                  <View style={styles.upcomingDetails}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.upcomingPrayer}>{upcoming.name}</Text>
                      <Text style={styles.upcomingMasjidProminent} numberOfLines={2}>
                        {upcoming.masjidName}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {!!upcoming.azaanTimeStr && (
                        <Text style={styles.azaanTimeText}>
                          Azaan: {formatTime(upcoming.azaanTimeStr)}
                        </Text>
                      )}
                      <Text style={styles.upcomingTime}>
                        {formatTime(upcoming.timeStr)} {upcoming.tomorrow ? '(Tmrw)' : ''}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.upcomingFooter}>
                    <TouchableOpacity
                      onPress={() => handleOpenMap(upcoming.address, upcoming.masjidName)}
                      style={styles.masjidInfoRow}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="location" size={16} color="#1b6b3c" />
                      <Text style={styles.upcomingMasjid} numberOfLines={1}>
                        {upcoming.address?.trim() || upcoming.masjidName || 'Tap Route for map'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleOpenMap(upcoming.address, upcoming.masjidName)}
                      style={styles.routeBtn}
                    >
                      <Ionicons name="navigate" size={14} color="#fff" />
                      <Text style={styles.routeBtnText}>Route</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>

            {upcomingGroup.length > 1 && (
              <View style={styles.pagination}>
                {upcomingGroup.map((_, i) => (
                  <View key={i} style={[styles.dot, { backgroundColor: '#c5e3d0' }, i === currentUpcomingIndex && { backgroundColor: '#1b6b3c', width: 14 }]} />
                ))}
              </View>
            )}
          </View>
        )}

        <RamadanTimingsBanner navigation={navigation} />

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
        </View>

        <View style={styles.gridContainer}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={styles.actionCard}
              onPress={() =>
                item.screen === 'AZAN_SETTINGS'
                  ? setShowAzanSettings(true)
                  : navigation.navigate(item.screen)
              }
              activeOpacity={0.8}
            >
              <View style={[styles.actionIconWrap, { backgroundColor: `${item.color}15` }]}>
                <Ionicons name={item.icon} size={28} color={item.color} />
              </View>
              {item.screen === 'AskQuestions' && unreadReplies > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    backgroundColor: '#dc2626',
                    minWidth: 22,
                    height: 22,
                    borderRadius: 11,
                    paddingHorizontal: 6,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>
                    {unreadReplies > 9 ? '9+' : unreadReplies}
                  </Text>
                </View>
              ) : null}
              {item.screen === 'Rukuniyat' && pendingRukuniyatCount > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    backgroundColor: '#d97706',
                    minWidth: 22,
                    height: 22,
                    borderRadius: 11,
                    paddingHorizontal: 6,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>
                    {pendingRukuniyatCount > 99 ? '99+' : pendingRukuniyatCount}
                  </Text>
                </View>
              ) : null}
              <Text style={styles.actionTitle}>{item.label}</Text>
              <Text style={styles.actionDesc}>{item.description}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton} activeOpacity={0.8}>
          <Text style={styles.logoutText}>Logout securely</Text>
        </TouchableOpacity>

      </ScrollView>

      <AzanSettingsModal
        visible={showAzanSettings}
        onClose={() => setShowAzanSettings(false)}
      />
    </SafeAreaView>
  );
}
