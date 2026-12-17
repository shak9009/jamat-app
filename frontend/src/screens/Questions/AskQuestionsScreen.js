import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  FlatList,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import styles from '../../styles/AskQuestionsScreen.styles';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { decryptMessage } from '../../config/encryption';
import { getChatPreviewText } from '../../utils/chatMessageCodec';
import { API_URL } from '../../config/apiConfig';
import ChatScreen from './ChatScreen';

const QA_CHATS_CACHE_KEY = 'cache_qa_chats_master_v1';

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default function AskQuestionsScreen({ navigation, route }) {
  const { user, role } = useAuth();
  const isMasterAdmin = role === 'master_admin';
  const [chatList, setChatList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    navigation.setOptions({
      title: isMasterAdmin
        ? 'Manage Q&A Chats'
        : role === 'admin'
          ? 'Contact Master Admin'
          : 'Jamait Q&A Support',
      headerStyle: { backgroundColor: '#1b6b3c' },
      headerTintColor: '#fff',
    });

    if (!isMasterAdmin) return undefined;

    // 1. Hydrate cached chat list immediately for instant open
    AsyncStorage.getItem(QA_CHATS_CACHE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setChatList(parsed);
          setLoading(false);
        }
      })
      .catch(() => {});

    fetchChatList();

    // 2. Real-time updates for instant incoming messages / read state changes
    const channel = supabase
      .channel('master_qa_inbox_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'support_messages' },
        () => {
          fetchChatList();
        }
      )
      .subscribe();

    const interval = setInterval(fetchChatList, 12000);
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [isMasterAdmin, role]);

  const fetchChatList = async () => {
    if (!isMasterAdmin) {
      setChatList([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      // 1. Direct Supabase query FIRST (fast <200ms, avoids Render cold start!)
      let loaded = false;
      try {
        const { data, error } = await supabase
          .from('support_messages')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const targetUserIds = Array.from(
            new Set(
              data
                .map((m) => (m.receiver_id ? m.receiver_id : m.sender_id))
                .filter(Boolean)
            )
          );

          // Single batched profile fetch (eliminates N+1 slowdown)
          const userCache = {};
          if (targetUserIds.length > 0) {
            const { data: uRows } = await supabase
              .from('users')
              .select('id, name, email, phone, role, image_url')
              .in('id', targetUserIds);
            (uRows || []).forEach((u) => {
              userCache[u.id] = u;
            });
          }

          const chatsMap = new Map();
          for (const msg of data) {
            const targetUserId = msg.receiver_id ? msg.receiver_id : msg.sender_id;
            if (!targetUserId) continue;

            const targetUser = userCache[targetUserId] || { id: targetUserId, name: 'User' };
            if (targetUser.role === 'master_admin') continue;

            if (!chatsMap.has(targetUserId)) {
              chatsMap.set(targetUserId, {
                userId: targetUserId,
                userName: targetUser.name || 'User',
                userEmail: targetUser.email || '',
                userPhone: targetUser.phone || '',
                userRole: targetUser.role || 'user',
                userImage: targetUser.image_url || null,
                lastMessage: getChatPreviewText(
                  msg.text ? decryptMessage(msg.text) : '',
                  msg.image_url
                ),
                lastMessageTime: msg.created_at,
                unreadCount: !msg.receiver_id && !msg.is_read ? 1 : 0,
              });
            } else if (!msg.receiver_id && !msg.is_read) {
              chatsMap.get(targetUserId).unreadCount += 1;
            }
          }

          const resultList = Array.from(chatsMap.values());
          setChatList(resultList);
          AsyncStorage.setItem(QA_CHATS_CACHE_KEY, JSON.stringify(resultList)).catch(() => {});
          loaded = true;
        }
      } catch (directErr) {
        console.warn('Direct Supabase QA chats warning:', directErr?.message);
      }

      // 2. Backend API fallback with fast 3.5s timeout (only if direct Supabase failed)
      if (!loaded) {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const res = await fetchWithTimeout(
          `${API_URL}/api/qa/chats`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
          3500
        );
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.chats)) {
          const normalizedChats = json.chats.map((c) => ({
            ...c,
            lastMessage: getChatPreviewText(
              c.lastMessage ? decryptMessage(c.lastMessage) : '',
              null
            ),
          }));
          setChatList(normalizedChats);
          AsyncStorage.setItem(QA_CHATS_CACHE_KEY, JSON.stringify(normalizedChats)).catch(() => {});
        }
      }
    } catch (err) {
      console.error('Error fetching chat list:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchChatList();
  }, [isMasterAdmin]);

  // Users AND regular admins chat directly with Master Admin only (cannot see other users' messages)
  if (!isMasterAdmin) {
    return <ChatScreen route={route} navigation={navigation} />;
  }

  const renderChatItem = ({ item }) => {
    const messageDate = item.lastMessageTime ? new Date(item.lastMessageTime) : null;
    const timeDisplay = messageDate
      ? new Date().toDateString() === messageDate.toDateString()
        ? messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : messageDate.toLocaleDateString([], { month: 'short', day: 'numeric' })
      : '';

    return (
      <TouchableOpacity
        style={styles.chatCard}
        activeOpacity={0.7}
        onPress={() =>
          navigation.navigate('ChatScreen', {
            chatUserId: item.userId,
            chatUserName: item.userName,
            chatUserEmail: item.userEmail,
            chatUserPhone: item.userPhone,
          })
        }
      >
        <View style={styles.avatar}>
          {item.userImage ? (
            <Image source={{ uri: item.userImage }} style={styles.avatarImage} />
          ) : (
            <Ionicons name="person" size={24} color="#1b6b3c" />
          )}
        </View>

        <View style={styles.chatInfo}>
          <View style={styles.chatHeader}>
            <Text style={styles.chatName} numberOfLines={1}>
              {item.userName}
            </Text>
            <Text style={styles.chatTime}>{timeDisplay}</Text>
          </View>

          {item.userEmail ? (
            <Text style={styles.userEmailText} numberOfLines={1}>
              ✉️ {item.userEmail}
            </Text>
          ) : null}

          <View style={styles.chatFooter}>
            <Text
              style={[
                styles.chatLastMessage,
                item.unreadCount > 0 && styles.chatLastMessageUnread,
              ]}
              numberOfLines={1}
            >
              {item.lastMessage || 'No message text'}
            </Text>
            {item.unreadCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.unreadCount}</Text>
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={16} color="#bbb" />
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.adminBanner}>
        <Ionicons name="chatbubbles" size={20} color="#1b6b3c" />
        <Text style={styles.adminBannerText}>Master Admin Q&A Inbox</Text>
      </View>

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1b6b3c" />
          <Text style={{ marginTop: 12, color: '#666' }}>Loading user questions...</Text>
        </View>
      ) : (
        <FlatList
          data={chatList}
          keyExtractor={(item) => item.userId}
          renderItem={renderChatItem}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1b6b3c']} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="chatbubble-ellipses-outline" size={56} color="#ccc" />
              <Text style={styles.emptyTitle}>No Questions Yet</Text>
              <Text style={styles.emptySubtitle}>
                When users ask questions, they will appear here for you to reply.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
