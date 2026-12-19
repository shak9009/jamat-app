import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, Alert, Dimensions, Modal, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import styles from '../../styles/HomeScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useRefresh } from '../../context/RefreshContext';
import { supabase } from '../../config/supabaseClient';
import { API_URL } from '../../config/apiConfig';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AzanSettingsModal } from '../../components/AzanAlertModal';
import RamadanTimingsBanner from '../../components/RamadanTimingsBanner';
import { getAzanAlertEnabled, getAzanAlertOffset } from '../../services/AzanAlertService';
import { scheduleAzanNotifications } from '../../services/NotificationService';
import { openMasjidLocation } from '../../utils/mapLinking';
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

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function HomeScreen({ navigation }) {
  const { logout, role, user } = useAuth();
  const { refreshApp, isRefreshing } = useRefresh();
  const [masjidsList, setMasjidsList] = useState([]);
  const [upcomingGroup, setUpcomingGroup] = useState([]);
  const [boardMembers, setBoardMembers] = useState([]);
  const [showJoinAdmin, setShowJoinAdmin] = useState(true);

  // Azan Alert state
  const [showAzanSettings, setShowAzanSettings] = useState(false);
  const [azanAlertEnabled, setAzanAlertEnabledState] = useState(true);
  const [azanAlertOffset, setAzanAlertOffsetState] = useState(2);

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  const [showMyRequestsModal, setShowMyRequestsModal] = useState(false);
  const [myRequests, setMyRequests] = useState([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [unreadReplies, setUnreadReplies] = useState(0);
  const [rukuniyatLive, setRukuniyatLive] = useState(false);

  const scrollViewRef = React.useRef(null);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  const upcomingScrollViewRef = React.useRef(null);
  const [currentUpcomingIndex, setCurrentUpcomingIndex] = useState(0);

  const handleOpenMap = (address, masjidName) => {
    openMasjidLocation({ address, masjidName });
  };

  useEffect(() => {
    const slideCount = boardMembers.length + 1; // +1 for the Stay Updated slide
    const interval = setInterval(() => {
      if (navigation?.isFocused && !navigation.isFocused()) return;
      setCurrentSlideIndex(prevIndex => {
        const nextIndex = (prevIndex + 1) % slideCount;
        if (scrollViewRef.current) {
          scrollViewRef.current.scrollTo({
            x: nextIndex * (SCREEN_WIDTH - 32),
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
    const loadAzanConfig = async () => {
      const en = await getAzanAlertEnabled();
      const off = await getAzanAlertOffset();
      setAzanAlertEnabledState(en);
      setAzanAlertOffsetState(off);
    };
    loadAzanConfig();
  }, [showAzanSettings]);

  useEffect(() => {
    const fetchMasjids = async () => {
      try {
        const { data, error } = await supabase.from('masjids').select('*');
        if (!error && data && data.length > 0) {
          setMasjidsList(data);
          calculateEarliestPrayers(data);
          AsyncStorage.setItem('cache_masjids_v1', JSON.stringify(data)).catch(() => {});
          scheduleAzanNotifications(data);
        }
      } catch (supaErr) {
        console.warn('Error fetching masjids:', supaErr?.message || supaErr);
      }
    };

    const fetchBoardMembers = async () => {
      try {
        const { data, error } = await supabase
          .from('board_members')
          .select('*')
          .order('created_at', { ascending: true });
        if (!error && data && data.length > 0) {
          setBoardMembers(data);
          AsyncStorage.setItem('cache_board_members_v1', JSON.stringify(data)).catch(() => {});
        }
      } catch (supaErr) {
        console.warn('Error fetching board members:', supaErr?.message || supaErr);
      }
    };

    const checkAdminAvailability = async () => {
      if (role !== 'user') return;
      try {
        // Step 1: Check if user has already submitted 3+ admin requests.
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          if (token) {
            const response = await fetch(`${API_URL}/api/my-requests`, {
              headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
              const data = await response.json();
              const adminReqCount = (data || []).filter(r => r.request_type === 'become_admin').length;
              if (adminReqCount >= 3) {
                setShowJoinAdmin(false);
                return;
              }
            }
          }
        } catch (_) {
          // Backend unreachable — keep button visible
        }

        // Step 2: Check if at least one masjid has room for more admins (via Supabase)
        let adminCounts = {};
        let masjidsListIds = [];

        try {
          const { data: supaAdmins } = await supabase
            .from('users')
            .select('id, assigned_masjid_id')
            .eq('role', 'admin');

          (supaAdmins || []).forEach(a => {
            if (a.assigned_masjid_id) {
              adminCounts[a.assigned_masjid_id] = (adminCounts[a.assigned_masjid_id] || 0) + 1;
            }
          });

          const { data: supaMasjids } = await supabase.from('masjids').select('id');
          masjidsListIds = supaMasjids || [];
        } catch (supaErr) {
          // Supabase check fallback
        }

        if (masjidsListIds.length === 0) {
          setShowJoinAdmin(true);
          return;
        }

        const hasAvailable = masjidsListIds.some(m => (adminCounts[m.id] || 0) < 2);
        setShowJoinAdmin(hasAvailable);
      } catch (err) {
        // On any unexpected error, show the button (safe default).
        setShowJoinAdmin(true);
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
      } catch (_) {}

      if (hasCachedData) {
        setIsLoadingData(false);
        Promise.all([fetchMasjids(), fetchBoardMembers()]).catch(() => {});
      } else {
        setIsLoadingData(true);
        await Promise.all([fetchMasjids(), fetchBoardMembers()]);
        setIsLoadingData(false);
      }
      checkAdminAvailability(); // Non-blocking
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

    AsyncStorage.getItem('cache_rk_config_badge_v1')
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setRukuniyatLive(isRukuniyatWindowOpen(parsed));
        }
      })
      .catch(() => {});

    fetchUnreadReplies();
    fetchRukuniyatLiveFlag();
    const focusUnsub = navigation?.addListener?.('focus', () => {
      fetchUnreadReplies();
      fetchRukuniyatLiveFlag();
    });
    const cfgChannel = supabase
      .channel('home_rk_config_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings', filter: 'id=eq.rukuniyat_config' },
        () => fetchRukuniyatLiveFlag()
      )
      .subscribe();
    const chatChannel = user?.id
      ? supabase
          .channel(`home_unread_${user.id}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'support_messages' },
            () => fetchUnreadReplies()
          )
          .subscribe()
      : null;

    const interval = setInterval(() => {
      setMasjidsList(prev => {
        if (prev && prev.length > 0) {
          calculateEarliestPrayers(prev);
        }
        return prev;
      });
    }, 60000);
    return () => {
      clearInterval(interval);
      if (typeof focusUnsub === 'function') focusUnsub();
      if (chatChannel) supabase.removeChannel(chatChannel);
      supabase.removeChannel(cfgChannel);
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

            if (lowerTime.includes('pm') && hours !== 12) {
              hours += 12;
            } else if (lowerTime.includes('am') && hours === 12) {
              hours = 0;
            }

            const prayerMins = hours * 60 + mins;
            if (prayerMins > currentMinutes) {
              next = { ...p, timeStr: timeObj.jamat, azaanTimeStr: timeObj.azaan, tomorrow: false, masjidName: masjid.name, masjidId: masjid.id, address: masjid.address, minutes: prayerMins };
              break;
            }
          }
        }
      }

      // Removed the tomorrow fallback block completely
      if (next) allUpcoming.push(next);
    });

    if (allUpcoming.length === 0) {
      setUpcomingGroup([]);
      return;
    }

    // Sort by time
    allUpcoming.sort((a, b) => a.minutes - b.minutes);

    // Show all upcoming masjids in the slider directly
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

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() }
    ]);
  };

  const handleSendRequest = async () => {
    if (!requestMessage.trim()) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Please enter a message.' });
      return;
    }

    setIsSubmittingRequest(true);
    try {
      const { error } = await supabase.from('admin_password_requests').insert([{
        email: user?.email || 'user-request',
        phone: user?.phone || 'user-request',
        photo_url: 'none',
        message: requestMessage.trim(),
        request_type: 'user_request',
        user_id: user?.id || null,
        status: 'pending',
        created_at: new Date().toISOString()
      }]);

      if (error) throw error;

      Toast.show({ type: 'success', text1: 'Success', text2: 'Your request has been sent to the Master Admin.' });
      setRequestMessage('');
      setShowRequestModal(false);
    } catch (err) {
      console.error(err);
      Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to send request.' });
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handleOpenMyRequests = async () => {
    setShowMyRequestsModal(true);
    setIsLoadingRequests(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const response = await fetch(`${API_URL}/api/my-requests`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (!response.ok) throw new Error('Failed to fetch requests');
      
      const data = await response.json();
      setMyRequests(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingRequests(false);
    }
  };

  const getDisplayMessage = (req) => {
    if (req.request_type === 'become_admin') {
      try {
        const p = JSON.parse(req.message);
        return `Requested to become Admin for ${p.masjidName} (${p.area})`;
      } catch (e) {
        return 'Admin Request';
      }
    }
    return req.message;
  };

  if (isLoadingData) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: '#f4f9f5' }]}>
        <View style={{ flex: 1, padding: 20, paddingTop: 40 }}>
          <View style={{ height: 120, backgroundColor: '#e0e0e0', borderRadius: 24, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ height: 160, backgroundColor: '#e0e0e0', borderRadius: 24, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ height: 30, width: 150, backgroundColor: '#e0e0e0', borderRadius: 10, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
             {Array.from({length: 6}).map((_, i) => (
                <View key={i} style={{ width: (SCREEN_WIDTH - 60) / 3, height: 100, backgroundColor: '#e0e0e0', borderRadius: 20, marginBottom: 15, opacity: 0.5 }} />
             ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refreshApp} colors={['#1b6b3c']} tintColor="#1b6b3c" />}>
        {/* Top Slider Card */}
        <View style={styles.sliderWrapper}>
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              // Update index if user manually swipes
              const contentOffsetX = e.nativeEvent.contentOffset.x;
              const currentIndex = Math.round(contentOffsetX / (SCREEN_WIDTH - 40));
              if (currentIndex !== currentSlideIndex) {
                setCurrentSlideIndex(currentIndex);
              }
            }}
            style={{ width: SCREEN_WIDTH - 40 }}
          >
            {/* Board Members Slides */}
            {boardMembers.length > 0 ? boardMembers.map((member, index) => (
              <View key={member.id || index} style={styles.slide}>
                <View style={styles.slideImageWrapper}>
                  {member.image_url ? (
                    <Image source={{ uri: member.image_url }} style={styles.slideImage} resizeMode="cover" />
                  ) : (
                    <Image source={require('../../../assets/JamatLogo.png')} style={[styles.slideImage, { borderRadius: 0 }]} resizeMode="contain" />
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
                <Image source={require('../../../assets/JamatLogo.png')} style={[styles.slideImage, { borderRadius: 0 }]} resizeMode="contain" />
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

        {upcomingGroup.length > 0 && (
          <View style={styles.upcomingCard}>
            <View style={styles.upcomingHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={styles.iconCircle}>
                  <Ionicons name="time" size={22} color="#1b6b3c" />
                </View>
                <Text style={styles.upcomingTitle}>Upcoming Namaz</Text>
              </View>
              <TouchableOpacity
                style={styles.azanAlertBadgeBtn}
                onPress={() => setShowAzanSettings(true)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={azanAlertEnabled ? "notifications" : "notifications-off-outline"}
                  size={15}
                  color={azanAlertEnabled ? "#1b6b3c" : "#888"}
                />
                <Text style={[styles.azanAlertBadgeText, { color: azanAlertEnabled ? "#1b6b3c" : "#888" }]}>
                  {azanAlertEnabled ? `${azanAlertOffset}m Alert` : 'Alert Off'}
                </Text>
              </TouchableOpacity>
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

        <RamadanTimingsBanner
          navigation={navigation}
          style={{ width: SCREEN_WIDTH - 40 }}
        />

        <View style={styles.gridSectionHeader}>
          <Text style={styles.gridSectionTitle}>Quick Services</Text>
        </View>

        {/* Action Grid */}
        <View style={styles.grid}>
          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Quran')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#eaf5ee' }]}>
              <Ionicons name="book" size={32} color="#0a3d1f" />
            </View>
            <Text style={styles.cardText}>Quran</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('NooraniQaida')} activeOpacity={0.8}>
            <View
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                backgroundColor: '#fef3c7',
                borderColor: '#f59e0b',
                borderWidth: 1,
                borderRadius: 6,
                paddingHorizontal: 5,
                paddingVertical: 1,
                zIndex: 2,
              }}
            >
              <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#92400e' }}>SOON</Text>
            </View>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#fef9ec' }]}>
              <Ionicons name="school" size={32} color="#8f680d" />
            </View>
            <Text style={styles.cardText}>Qaida</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Qibla')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#e6f4ec' }]}>
              <Ionicons name="compass" size={32} color="#0e4d29" />
            </View>
            <Text style={styles.cardText}>Qibla</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('IslamicCalendar')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#eef7f1' }]}>
              <Ionicons name="calendar" size={32} color="#0e4d29" />
            </View>
            <Text style={styles.cardText}>Calendar</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Rukuniyat')} activeOpacity={0.8}>
            <View
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                backgroundColor: rukuniyatLive ? '#dcfce7' : '#fef3c7',
                borderColor: rukuniyatLive ? '#16a34a' : '#f59e0b',
                borderWidth: 1,
                borderRadius: 6,
                paddingHorizontal: 5,
                paddingVertical: 1,
                zIndex: 2,
              }}
            >
              <Text style={{ fontSize: 8.5, fontWeight: '800', color: rukuniyatLive ? '#166534' : '#92400e' }}>
                {rukuniyatLive ? 'OPEN' : 'SOON'}
              </Text>
            </View>
            <View style={[styles.cardIconWrapper, { backgroundColor: rukuniyatLive ? '#eef6f0' : '#fffbeb' }]}>
              <Ionicons name="card" size={32} color={rukuniyatLive ? '#0c4324' : '#b45309'} />
            </View>
            <Text style={styles.cardText}>Rukuniyat</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('HadithBooks')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#eef6f0' }]}>
              <Ionicons name="library" size={32} color="#1b6b3c" />
            </View>
            <Text style={styles.cardText}>Hadees</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Dua')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#fef7ed' }]}>
              <Ionicons name="heart" size={32} color="#d97706" />
            </View>
            <Text style={styles.cardText}>Duas</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Events')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#fdf3e5' }]}>
              <Ionicons name="calendar" size={32} color="#f39c12" />
            </View>
            <Text style={styles.cardText}>Events</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('AskQuestions')} activeOpacity={0.8}>
            {unreadReplies > 0 ? (
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  backgroundColor: '#dc2626',
                  minWidth: 20,
                  height: 20,
                  borderRadius: 10,
                  paddingHorizontal: 5,
                  justifyContent: 'center',
                  alignItems: 'center',
                  zIndex: 2,
                }}
              >
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>
                  {unreadReplies > 9 ? '9+' : unreadReplies}
                </Text>
              </View>
            ) : null}
            <View style={[styles.cardIconWrapper, { backgroundColor: '#eef6f9' }]}>
              <Ionicons name="chatbubbles" size={32} color="#3498db" />
            </View>
            <Text style={styles.cardText}>Q & A</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Donation')} activeOpacity={0.8}>
            {DONATE_COMING_SOON ? (
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  backgroundColor: '#fef3c7',
                  borderColor: '#f59e0b',
                  borderWidth: 1,
                  borderRadius: 6,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                  zIndex: 2,
                }}
              >
                <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#92400e' }}>SOON</Text>
              </View>
            ) : null}
            <View style={[styles.cardIconWrapper, { backgroundColor: DONATE_COMING_SOON ? '#fffbeb' : '#fbeef2' }]}>
              <Ionicons name="wallet" size={32} color={DONATE_COMING_SOON ? '#b45309' : '#e74c3c'} />
            </View>
            <Text style={styles.cardText}>Donate</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Masjid')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#f4f9f5' }]}>
              <Ionicons name="moon" size={32} color="#1b6b3c" />
            </View>
            <Text style={styles.cardText}>Masjids</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('SubmitRequest')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#f3e5f5' }]}>
              <Ionicons name="mail" size={32} color="#9b59b6" />
            </View>
            <Text style={styles.cardText}>Contact</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('UlamasAndBayans')} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#e8f5e9' }]}>
              <Ionicons name="people" size={32} color="#27ae60" />
            </View>
            <Text style={styles.cardText}>Ulamas</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.card} onPress={handleOpenMyRequests} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#eef2f5' }]}>
              <Ionicons name="archive" size={32} color="#7f8c8d" />
            </View>
            <Text style={styles.cardText}>Requests</Text>
          </TouchableOpacity>

          {role === 'user' ? (
            showJoinAdmin ? (
              <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('BecomeAdmin')} activeOpacity={0.8}>
                <View style={[styles.cardIconWrapper, { backgroundColor: '#f0f5ff' }]}>
                  <Ionicons name="shield-checkmark" size={32} color="#3498db" />
                </View>
                <Text style={styles.cardText}>Join Admin</Text>
              </TouchableOpacity>
            ) : null
          ) : (
            <TouchableOpacity style={styles.card} onPress={() => navigation.navigate(role === 'master_admin' ? 'MasterAdminDashboard' : 'AdminDashboard')} activeOpacity={0.8}>
              <View style={[styles.cardIconWrapper, { backgroundColor: '#eef6f0' }]}>
                <Ionicons name="settings" size={32} color="#1b6b3c" />
              </View>
              <Text style={styles.cardText}>Admin Panel</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.card} onPress={() => setShowAzanSettings(true)} activeOpacity={0.8}>
            <View style={[styles.cardIconWrapper, { backgroundColor: '#eafaf1' }]}>
              <Ionicons name="volume-medium" size={32} color="#1b6b3c" />
            </View>
            <Text style={styles.cardText}>Azaan Alert</Text>
          </TouchableOpacity>
        </View>

        {/* User Request Modal */}
        <Modal visible={showRequestModal} animationType="fade" transparent={true}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Send Request</Text>
              </View>
              <Text style={styles.modalDesc}>Send a private message or request to the Master Admin.</Text>

              <TextInput
                style={styles.textInput}
                placeholder="Type your request here..."
                placeholderTextColor="#999"
                multiline
                numberOfLines={5}
                value={requestMessage}
                onChangeText={setRequestMessage}
                textAlignVertical="top"
              />

              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowRequestModal(false)}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleSendRequest} disabled={isSubmittingRequest}>
                  {isSubmittingRequest ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Send</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* My Requests Modal */}
        <Modal visible={showMyRequestsModal} animationType="slide" transparent={true}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { maxHeight: '85%', padding: 0 }]}>
              <View style={[styles.modalHeader, { padding: 20, borderBottomWidth: 1, borderBottomColor: '#eee' }]}>
                <Text style={styles.modalTitle}>My Requests</Text>
                <TouchableOpacity onPress={() => setShowMyRequestsModal(false)} style={styles.closeBtn}>
                  <Ionicons name="close" size={24} color="#1b6b3c" />
                </TouchableOpacity>
              </View>

              {isLoadingRequests ? (
                <View style={{ padding: 40 }}><ActivityIndicator size="large" color="#1b6b3c" /></View>
              ) : myRequests.length === 0 ? (
                <View style={{ padding: 40, alignItems: 'center' }}>
                  <Ionicons name="folder-open-outline" size={60} color="#e0e0e0" />
                  <Text style={styles.emptyInbox}>No requests found.</Text>
                </View>
              ) : (
                <ScrollView contentContainerStyle={styles.myRequestsList}>
                  {myRequests.map(req => (
                    <View key={req.id} style={styles.reqItemCard}>
                      <View style={styles.reqItemHeader}>
                        <View style={[styles.statusDot, req.status === 'resolved' || req.status === 'approved' ? { backgroundColor: '#2ecc71' } : req.status === 'rejected' ? { backgroundColor: '#e74c3c' } : { backgroundColor: '#f1c40f' }]} />
                        <Text style={styles.reqItemDate}>{req.created_at || req.createdAt ? new Date(req.created_at || req.createdAt).toLocaleDateString() : 'Unknown Date'}</Text>
                      </View>
                      <Text style={styles.reqItemMsg}>{getDisplayMessage(req)}</Text>
                      {req.image_url && (
                        <Image source={{ uri: req.image_url }} style={styles.reqImage} />
                      )}
                      <View style={styles.replyBox}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                          <Text style={styles.replyBoxLabel}>Status: </Text>
                          <Text style={[styles.replyBoxText, { fontWeight: '700', color: req.status === 'resolved' || req.status === 'approved' ? '#2ecc71' : req.status === 'rejected' ? '#e74c3c' : '#f1c40f' }]}>{req.status.toUpperCase()}</Text>
                        </View>
                        {req.status === 'rejected' && req.reject_reason && (
                          <View style={{ marginTop: 4 }}>
                            <Text style={styles.replyBoxLabel}>Reason:</Text>
                            <Text style={[styles.replyBoxText, { color: '#444', fontStyle: 'italic', marginTop: 2 }]}>{req.reject_reason}</Text>
                          </View>
                        )}
                        {(req.status === 'approved' || req.status === 'resolved') && req.admin_reply && (
                          <View style={{ marginTop: 4 }}>
                            <Text style={styles.replyBoxLabel}>Admin Reply:</Text>
                            <Text style={[styles.replyBoxText, { color: '#444', fontStyle: 'italic', marginTop: 2 }]}>{req.admin_reply}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

      </ScrollView>

      {/* Azan Alert Settings Modal (toggle ON/OFF, timing, test voice) */}
      <AzanSettingsModal
        visible={showAzanSettings}
        onClose={() => setShowAzanSettings(false)}
      />
    </SafeAreaView>
  );
}
