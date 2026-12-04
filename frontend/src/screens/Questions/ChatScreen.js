import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import styles from '../../styles/ChatScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import * as ImagePicker from 'expo-image-picker';
import { encryptMessage, decryptMessage } from '../../config/encryption';
import { API_URL } from '../../config/apiConfig';
import { uploadImageToSupabase } from '../../services/imageUploadService';
import Toast from 'react-native-toast-message';

export default function ChatScreen({ route, navigation }) {
  const { user, role } = useAuth();
  const insets = useSafeAreaInsets();
  const isAdmin = role === 'admin' || role === 'master_admin';

  const chatUserId = route?.params?.chatUserId;
  const chatUserName = route?.params?.chatUserName || (isAdmin ? 'User' : 'Jamait Support');
  const chatUserEmail = route?.params?.chatUserEmail || '';

  // The conversation is anchored around the user's ID
  const activeUserId = isAdmin ? chatUserId : user?.id;

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [androidKeyboardPadding, setAndroidKeyboardPadding] = useState(0);
  const flatListRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    navigation.setOptions({
      title: chatUserName,
      headerStyle: { backgroundColor: '#1b6b3c' },
      headerTintColor: '#fff',
    });

    if (activeUserId) {
      fetchMessages();
      const interval = setInterval(fetchMessages, 4000); // Polling every 4s for live replies & seen ticks
      return () => clearInterval(interval);
    } else {
      setLoading(false);
    }
  }, [activeUserId]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      if (Platform.OS === 'android') {
        const kbScreenY = e?.endCoordinates?.screenY;
        const kbHeight = e?.endCoordinates?.height || 0;
        if (containerRef.current && typeof containerRef.current.measureInWindow === 'function' && kbScreenY) {
          containerRef.current.measureInWindow((_x, y, _w, h) => {
            // Only add padding for pixels actually covered by the keyboard (avoids double-padding under adjustResize)
            const covered = Math.max(0, Math.round(y + h - kbScreenY));
            setAndroidKeyboardPadding(covered > 0 ? covered : 0);
          });
        } else if (kbHeight > 0) {
          setAndroidKeyboardPadding(kbHeight);
        }
      }
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 80);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      if (Platform.OS === 'android') {
        setAndroidKeyboardPadding(0);
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const fetchMessages = async () => {
    if (!activeUserId) return;
    const isFocused = navigation?.isFocused ? navigation.isFocused() : true;

    try {
      // 1. Try Backend API first (Service Role Key bypasses RLS cleanly)
      let backendFetched = false;
      try {
        const response = await fetch(
          `${API_URL}/api/qa/messages?userId=${activeUserId}&isAdmin=${isAdmin}&markRead=${isFocused}`
        );
        const data = await response.json();
        if (response.ok && data.success && Array.isArray(data.messages)) {
          setMessages(data.messages.map((m) => ({ ...m, pending: false })));
          backendFetched = true;
        }
      } catch (apiErr) {
        console.warn('Backend fetch QA messages fallback to Supabase:', apiErr.message);
      }

      // 2. Direct Supabase fallback
      if (!backendFetched) {
        const { data, error } = await supabase
          .from('support_messages')
          .select('*')
          .or(`sender_id.eq.${activeUserId},receiver_id.eq.${activeUserId}`)
          .order('created_at', { ascending: true });

        if (error) throw error;

        const decrypted = (data || []).map((m) => ({
          ...m,
          pending: false,
          text: m.text ? decryptMessage(m.text) : '',
        }));

        setMessages(decrypted);

        // Mark incoming unread messages as read when recipient is actively viewing chat
        if (isFocused && data && data.length > 0) {
          const unread = data
            .filter((m) =>
              isAdmin
                ? m.sender_id === activeUserId && !m.is_read
                : m.receiver_id === activeUserId && m.sender_id !== activeUserId && !m.is_read
            )
            .map((m) => m.id);

          if (unread.length > 0) {
            await supabase
              .from('support_messages')
              .update({ is_read: true })
              .in('id', unread);
          }
        }
      }
    } catch (err) {
      console.error('Fetch messages error:', err);
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedImage(result.assets[0]);
      }
    } catch (err) {
      console.warn('Image picker error:', err);
    }
  };

  const sendMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed && !selectedImage) return;

    if (!user?.id) {
      Toast.show({
        type: 'error',
        text1: 'Sign In Required',
        text2: 'Please sign in to send questions or messages.',
        position: 'top',
      });
      return;
    }

    setUploading(true);
    const messageContent = trimmed;
    const currentSelectedImage = selectedImage;
    setText('');
    setSelectedImage(null);

    // Optimistic UI preview (shows single tick while sending)
    const tempId = `temp-${Date.now()}`;
    const optimisticMessage = {
      id: tempId,
      sender_id: user.id,
      receiver_id: isAdmin ? activeUserId : null,
      text: messageContent,
      image_url: currentSelectedImage?.uri || null,
      created_at: new Date().toISOString(),
      is_read: false,
      pending: true,
    };
    setMessages((prev) => [...prev, optimisticMessage]);

    try {
      let uploadedUrl = null;
      if (currentSelectedImage) {
        Toast.show({ type: 'info', text1: 'Uploading attachment...', position: 'top', visibilityTime: 2000 });
        const uploadResult = await uploadImageToSupabase(
          currentSelectedImage.base64 || currentSelectedImage.uri,
          'chat'
        );
        uploadedUrl = uploadResult?.url || uploadResult;
      }

      const receiverId = isAdmin ? activeUserId : null;

      // 1. Try Backend API first (Service Role Key bypasses RLS)
      let deliveredMessage = null;
      try {
        const response = await fetch(`${API_URL}/api/qa/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender_id: user.id,
            receiver_id: receiverId,
            text: messageContent,
            image_url: uploadedUrl,
          }),
        });

        const data = await response.json();
        if (response.ok && data.success) {
          deliveredMessage = data.message
            ? { ...data.message, pending: false }
            : { ...optimisticMessage, id: `sent-${Date.now()}`, pending: false };
        }
      } catch (backendErr) {
        console.warn('Backend send QA message warning:', backendErr.message);
      }

      // 2. Direct Supabase fallback
      if (!deliveredMessage) {
        const encryptedText = messageContent ? encryptMessage(messageContent) : encryptMessage('(Image Only)');
        const { data: insertedRow, error } = await supabase
          .from('support_messages')
          .insert({
            sender_id: user.id,
            receiver_id: receiverId,
            text: encryptedText,
            image_url: uploadedUrl,
            is_read: false,
          })
          .select()
          .single();

        if (error) throw error;
        deliveredMessage = {
          ...insertedRow,
          text: messageContent || '(Image Only)',
          pending: false,
        };
      }

      // Immediately show double-tick "Delivered" before next background poll
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? deliveredMessage : m))
      );

      // Refresh chat list to sync any incoming replies or read receipts
      fetchMessages();
    } catch (err) {
      console.error('Send message error:', err);
      Toast.show({
        type: 'error',
        text1: 'Message Failed',
        text2: err.message || 'Could not send message. Please try again.',
        position: 'top',
      });
      // Revert optimistic message on failure
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(messageContent);
      setSelectedImage(currentSelectedImage);
    } finally {
      setUploading(false);
    }
  };

  const renderMessage = ({ item }) => {
    const isMe = item.sender_id === user?.id;
    const isPending = Boolean(item.pending) || String(item.id || '').startsWith('temp-');
    const isSeen = !isPending && Boolean(item.is_read);

    return (
      <View style={[styles.messageWrapper, isMe ? styles.messageWrapperRight : styles.messageWrapperLeft]}>
        <View style={[styles.messageBubble, isMe ? styles.messageBubbleRight : styles.messageBubbleLeft]}>
          <Text style={[styles.senderLabel, isMe ? styles.senderLabelRight : styles.senderLabelLeft]}>
            {isMe ? 'You' : (isAdmin ? (chatUserName || 'User') : 'Jamait Support')}
          </Text>

          {item.image_url ? (
            <Image source={{ uri: item.image_url }} style={styles.messageImage} />
          ) : null}

          {item.text && item.text !== '(Image Only)' ? (
            <Text style={[styles.messageText, isMe ? styles.messageTextRight : styles.messageTextLeft]}>
              {item.text}
            </Text>
          ) : null}

          <View style={styles.timeRow}>
            <Text style={[styles.timeText, isMe ? styles.timeTextRight : styles.timeTextLeft]}>
              {item.created_at
                ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : ''}
            </Text>
            {isMe && (
              <View style={styles.receiptWrap}>
                <Ionicons
                  name={isPending ? 'checkmark' : 'checkmark-done'}
                  size={15}
                  color={isSeen ? '#0284c7' : '#667781'}
                  style={{ marginLeft: 4 }}
                />
                {isSeen && <Text style={styles.seenLabel}>Seen</Text>}
              </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  const bottomNavPadding = androidKeyboardPadding > 0
    ? 8
    : Platform.OS === 'ios'
      ? Math.max(18, insets.bottom)
      : Math.max(8, insets.bottom + 4);

  return (
    <View
      ref={containerRef}
      style={[
        styles.container,
        Platform.OS === 'android' && androidKeyboardPadding > 0
          ? { paddingBottom: androidKeyboardPadding }
          : null,
      ]}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {/* Header Info Banner for Admins */}
        {isAdmin && (
          <View style={styles.adminHeaderBanner}>
            <Ionicons name="person-circle" size={24} color="#1b6b3c" />
            <View style={{ flex: 1 }}>
              <Text style={styles.adminHeaderText} numberOfLines={1}>{chatUserName}</Text>
              {chatUserEmail ? <Text style={styles.adminSubText} numberOfLines={1}>{chatUserEmail}</Text> : null}
            </View>
          </View>
        )}

        {/* Messages List */}
        <View style={styles.chatBackground}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#1b6b3c" />
              <Text style={{ marginTop: 10, color: '#666' }}>Loading conversation...</Text>
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderMessage}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
              onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="chatbubbles-outline" size={54} color="#b2d8c0" />
                  <Text style={styles.emptyTitle}>
                    {isAdmin ? 'No messages yet from this user' : 'Ask Your Question'}
                  </Text>
                  <Text style={styles.emptySubtitle}>
                    {isAdmin
                      ? 'Reply here to send advice, guidance, or answers directly to this user.'
                      : 'Type your Islamic question or inquiry below. Jamait committee & Ulamas will reply to you directly.'}
                  </Text>
                </View>
              }
            />
          )}
        </View>

        {/* Selected Image Preview */}
        {selectedImage && (
          <View style={styles.previewContainer}>
            <Image source={{ uri: selectedImage.uri }} style={styles.previewThumbnail} />
            <TouchableOpacity style={styles.removeImageBtn} onPress={() => setSelectedImage(null)}>
              <Ionicons name="close" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        )}

        {/* Input Bar */}
        <View style={[styles.inputContainer, { paddingBottom: bottomNavPadding }]}>
          <TouchableOpacity style={styles.iconButton} onPress={pickImage} activeOpacity={0.7}>
            <Ionicons name="camera-outline" size={26} color="#1b6b3c" />
          </TouchableOpacity>

          <TextInput
            style={styles.textInput}
            placeholder={isAdmin ? 'Write reply to user...' : 'Ask your question here...'}
            placeholderTextColor="#999"
            value={text}
            onChangeText={setText}
            onFocus={() => setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 120)}
            multiline
          />

          <TouchableOpacity
            style={[styles.sendButton, (!text.trim() && !selectedImage) && styles.sendButtonDisabled]}
            onPress={sendMessage}
            disabled={uploading || (!text.trim() && !selectedImage)}
            activeOpacity={0.8}
          >
            {uploading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="send" size={18} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
