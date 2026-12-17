import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { decryptMessage } from '../config/encryption';
import { getChatPreviewText } from '../utils/chatMessageCodec';
import { getActiveChatThreadId } from '../utils/activeChatTracker';
import { showChatMessageNotification } from '../services/NotificationService';
import { navigationRef } from '../navigation/RootNavigator';

function storageKeyForUser(userId) {
  return `chat_last_notified_ts_${userId}`;
}

export default function ChatNotificationWatcher() {
  const { user, role } = useAuth();
  const notifiedIdsRef = useRef(new Set());
  const lastSeenTsRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!user?.id || !supabase) return undefined;
    let active = true;
    const isMasterAdmin = role === 'master_admin';
    const key = storageKeyForUser(user.id);
    let notifRespSub = null;

    const handleIncomingMessage = async (msg, { allowSilentSeed = false } = {}) => {
      if (!active || !msg?.id) return;
      if (String(msg.sender_id) === String(user.id)) return;

      const isForMe = isMasterAdmin
        ? !msg.receiver_id
        : String(msg.receiver_id) === String(user.id);
      if (!isForMe) return;

      const createdMs = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
      if (allowSilentSeed) {
        if (createdMs > lastSeenTsRef.current) lastSeenTsRef.current = createdMs;
        notifiedIdsRef.current.add(String(msg.id));
        return;
      }

      if (notifiedIdsRef.current.has(String(msg.id))) return;
      if (createdMs <= lastSeenTsRef.current && lastSeenTsRef.current > 0) return;

      notifiedIdsRef.current.add(String(msg.id));
      if (createdMs > lastSeenTsRef.current) {
        lastSeenTsRef.current = createdMs;
        AsyncStorage.setItem(key, String(createdMs)).catch(() => {});
      }

      const targetThreadId = isMasterAdmin ? String(msg.sender_id) : String(user.id);
      const isViewingThisThread = getActiveChatThreadId() === targetThreadId;
      if (isViewingThisThread) return;

      const preview =
        getChatPreviewText(msg.text ? decryptMessage(msg.text) : '', msg.image_url) ||
        'Sent you a new message';
      const title = isMasterAdmin ? 'New Q&A Message' : 'Master Admin Reply';

      // Trigger OS local notification banner + sound (works on Android & iOS)
      showChatMessageNotification({
        title,
        body: preview,
        data: {
          messageId: String(msg.id),
          threadUserId: targetThreadId,
          senderId: String(msg.sender_id),
        },
      }).catch(() => {});

      // Also show crisp in-app top toast so user notices immediately while browsing app
      Toast.show({
        type: 'info',
        text1: title,
        text2: preview,
        position: 'top',
        visibilityTime: 4500,
        onPress: () => {
          Toast.hide();
          if (navigationRef.isReady()) {
            if (isMasterAdmin) {
              navigationRef.navigate('ChatScreen', {
                chatUserId: String(msg.sender_id),
                chatUserName: 'User',
              });
            } else {
              navigationRef.navigate('AskQuestions');
            }
          }
        },
      });
    };

    const seedAndCheckLatest = async (isInitialSeed = false) => {
      try {
        if (isInitialSeed && !initializedRef.current) {
          const savedRaw = await AsyncStorage.getItem(key).catch(() => null);
          if (savedRaw) {
            const parsed = Number(savedRaw);
            if (Number.isFinite(parsed) && parsed > 0) {
              lastSeenTsRef.current = parsed;
            }
          }
        }

        let query = supabase
          .from('support_messages')
          .select('id, sender_id, receiver_id, text, image_url, is_read, created_at')
          .order('created_at', { ascending: false })
          .limit(10);

        if (isMasterAdmin) {
          query = query.is('receiver_id', null).eq('is_read', false);
        } else {
          query = query.eq('receiver_id', user.id).neq('sender_id', user.id).eq('is_read', false);
        }

        const { data } = await query;
        if (!active || !Array.isArray(data)) return;

        if (isInitialSeed && !initializedRef.current) {
          initializedRef.current = true;
          const hadSavedTs = lastSeenTsRef.current > 0;
          if (!hadSavedTs) {
            // Seed existing history silently on first run so user is not flooded with old messages
            for (const row of data) {
              await handleIncomingMessage(row, { allowSilentSeed: true });
            }
            if (lastSeenTsRef.current === 0) lastSeenTsRef.current = Date.now();
            AsyncStorage.setItem(key, String(lastSeenTsRef.current)).catch(() => {});
            return;
          }
        }

        // Process oldest -> newest so notifications arrive in chronological order
        const ordered = [...data].reverse();
        for (const row of ordered) {
          await handleIncomingMessage(row);
        }
      } catch (_) {}
    };

    seedAndCheckLatest(true);

    // Real-time subscription for instant Master Admin / User message alerts
    const channelName = `support_notifs_${user.id}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'support_messages' },
        (payload) => {
          if (payload?.new) {
            handleIncomingMessage(payload.new);
          }
        }
      )
      .subscribe();

    // Lightweight fallback check every 15s + on foreground return
    const pollTimer = setInterval(() => {
      seedAndCheckLatest(false);
    }, 15000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        seedAndCheckLatest(false);
      }
    });

    // Navigate to chat when user taps the OS chat notification banner
    (async () => {
      try {
        const Notifications = await import('expo-notifications');
        if (!active || !Notifications?.addNotificationResponseReceivedListener) return;
        notifRespSub = Notifications.addNotificationResponseReceivedListener((response) => {
          const data = response?.notification?.request?.content?.data;
          if (data?.type !== 'chat_message') return;
          if (!navigationRef.isReady()) return;
          if (isMasterAdmin && data?.threadUserId) {
            navigationRef.navigate('ChatScreen', {
              chatUserId: String(data.threadUserId),
              chatUserName: 'User',
            });
          } else {
            navigationRef.navigate('AskQuestions');
          }
        });
      } catch (_) {}
    })();

    return () => {
      active = false;
      clearInterval(pollTimer);
      appStateSub?.remove?.();
      notifRespSub?.remove?.();
      supabase.removeChannel(channel);
    };
  }, [user?.id, role]);

  return null;
}
