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
  Modal,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import styles from '../../styles/ChatScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  createAudioPlayer,
} from 'expo-audio';
import { encryptMessage, decryptMessage } from '../../config/encryption';
import { API_URL } from '../../config/apiConfig';
import { uploadChatAttachmentToSupabase } from '../../services/imageUploadService';
import { encodeChatPayload, decodeChatPayload } from '../../utils/chatMessageCodec';
import Toast from 'react-native-toast-message';

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB

function formatDuration(sec = 0) {
  const total = Math.max(0, Math.floor(sec));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatFileSize(bytes) {
  if (!bytes || typeof bytes !== 'number') return 'File';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ChatScreen({ route, navigation }) {
  const { user, role } = useAuth();
  const insets = useSafeAreaInsets();
  const isMasterAdmin = role === 'master_admin';

  const chatUserId = route?.params?.chatUserId;
  const chatUserName = route?.params?.chatUserName || (isMasterAdmin ? 'User' : 'Master Admin Support');
  const chatUserEmail = route?.params?.chatUserEmail || '';

  // Only Master Admin can inspect another user's thread; users & normal admins only see their own chat with Master Admin
  const activeUserId = isMasterAdmin ? chatUserId : user?.id;

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Unified pending attachment: { kind: 'image'|'audio'|'voice'|'file', uri, base64, name, mimeType, size, durationSec }
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);

  // Message Editing state
  const [editingMessage, setEditingMessage] = useState(null);

  // Voice recording state
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingTimerRef = useRef(null);

  // Audio playback state across chat bubbles
  const activePlayerRef = useRef(null);
  const activePlayerSubRef = useRef(null);
  const [playingMessageId, setPlayingMessageId] = useState(null);
  const [audioPlaybackState, setAudioPlaybackState] = useState({ currentTime: 0, duration: 0, playing: false });

  // File opening & Image fullscreen modal state
  const [openingFileId, setOpeningFileId] = useState(null);
  const [viewerImageUrl, setViewerImageUrl] = useState(null);

  const [androidKeyboardPadding, setAndroidKeyboardPadding] = useState(0);
  const flatListRef = useRef(null);
  const containerRef = useRef(null);
  const textInputRef = useRef(null);

  const stopBubbleAudio = () => {
    if (activePlayerSubRef.current) {
      try {
        activePlayerSubRef.current.remove();
      } catch (_) {}
      activePlayerSubRef.current = null;
    }
    if (activePlayerRef.current) {
      try {
        activePlayerRef.current.pause?.();
        activePlayerRef.current.remove?.();
      } catch (_) {}
      activePlayerRef.current = null;
    }
    setPlayingMessageId(null);
    setAudioPlaybackState({ currentTime: 0, duration: 0, playing: false });
  };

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
    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      stopBubbleAudio();
    };
  }, []);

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
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      // 1. Try Backend API first (Service Role Key bypasses RLS cleanly)
      let backendFetched = false;
      try {
        const response = await fetch(
          `${API_URL}/api/qa/messages?userId=${activeUserId}&isAdmin=${isMasterAdmin}&markRead=${isFocused}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        const data = await response.json();
        if (response.ok && data.success && Array.isArray(data.messages)) {
          setMessages(
            data.messages.map((m) => ({
              ...m,
              text: m.text ? decryptMessage(m.text) : '',
              pending: false,
            }))
          );
          backendFetched = true;
        }
      } catch (apiErr) {
        console.warn('Backend fetch QA messages fallback to Supabase:', apiErr.message);
      }

      // 2. Direct Supabase fallback
      if (!backendFetched && supabase) {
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
              isMasterAdmin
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
    setShowAttachMenu(false);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPendingAttachment({
          kind: 'image',
          uri: asset.uri,
          base64: asset.base64,
          name: asset.fileName || `photo-${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
          size: asset.fileSize || null,
        });
      }
    } catch (err) {
      console.warn('Image picker error:', err);
    }
  };

  const pickAudioOrDocument = async (kind) => {
    setShowAttachMenu(false);
    try {
      const { File: ModernFile } = require('expo-file-system');
      if (!ModernFile || typeof ModernFile.pickFileAsync !== 'function') {
        throw new Error('File picker is not available in this build.');
      }
      const mimeTypes = kind === 'audio' ? ['audio/*'] : ['*/*'];
      const picked = await ModernFile.pickFileAsync({ mimeTypes, multipleFiles: false });
      if (picked.canceled || !picked.result) return;

      const pickedFile = picked.result;
      const size = typeof pickedFile.size === 'number' ? pickedFile.size : null;
      if (size && size > MAX_ATTACHMENT_BYTES) {
        Toast.show({
          type: 'error',
          text1: 'File Too Large',
          text2: 'Please choose a file smaller than 20 MB.',
          position: 'top',
        });
        return;
      }

      const fileName = pickedFile.name || (kind === 'audio' ? 'audio.mp3' : 'document');
      const lowerName = fileName.toLowerCase();
      const isImageFile = (pickedFile.type || '').startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lowerName);
      const isAudioFile = kind === 'audio' || (pickedFile.type || '').startsWith('audio/') || /\.(mp3|m4a|wav|aac|ogg|opus)$/i.test(lowerName);

      setPendingAttachment({
        kind: isImageFile ? 'image' : isAudioFile ? 'audio' : 'file',
        uri: pickedFile.uri,
        name: fileName,
        mimeType: pickedFile.type || (isAudioFile ? 'audio/mpeg' : 'application/octet-stream'),
        size,
      });
    } catch (err) {
      console.warn('File picker error:', err);
      Toast.show({
        type: 'error',
        text1: 'Picker Failed',
        text2: 'Could not open file picker. Please try again.',
        position: 'top',
      });
    }
  };

  const startVoiceRecording = async () => {
    setShowAttachMenu(false);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm?.granted) {
        Toast.show({
          type: 'info',
          text1: 'Microphone Permission Needed',
          text2: 'Allow microphone access or attach an audio file via the clip icon.',
          position: 'top',
        });
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();

      setRecordingSeconds(0);
      setIsRecording(true);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.warn('Voice record start error:', err?.message || err);
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      Toast.show({
        type: 'info',
        text1: 'Voice Recording Unavailable',
        text2: 'Tap + > Audio to attach a recorded voice or audio file.',
        position: 'top',
      });
    }
  };

  const stopRecorderCleanup = async () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setIsRecording(false);
    try {
      await audioRecorder.stop();
    } catch (_) {}
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
    } catch (_) {}
  };

  const cancelVoiceRecording = async () => {
    await stopRecorderCleanup();
    setRecordingSeconds(0);
  };

  const finishVoiceRecording = async ({ sendImmediately = false } = {}) => {
    const durationSec = Math.max(1, recordingSeconds);
    await stopRecorderCleanup();
    const recordedUri = audioRecorder?.uri || audioRecorder?.getStatus?.()?.url;
    setRecordingSeconds(0);

    if (!recordedUri) {
      Toast.show({
        type: 'error',
        text1: 'Recording Empty',
        text2: 'Could not capture voice audio.',
        position: 'top',
      });
      return;
    }

    const voiceAttachment = {
      kind: 'voice',
      uri: recordedUri,
      name: `voice-note-${Date.now()}.m4a`,
      mimeType: 'audio/mp4',
      durationSec,
    };

    if (sendImmediately) {
      await sendMessage(voiceAttachment);
    } else {
      setPendingAttachment(voiceAttachment);
    }
  };

  const startEditMessage = (item) => {
    const decoded = decodeChatPayload(item.text, item.image_url);
    setShowAttachMenu(false);
    setPendingAttachment(null);
    setEditingMessage(item);
    setText(decoded.text || '');
    setTimeout(() => {
      textInputRef.current?.focus();
    }, 80);
  };

  const cancelEditing = () => {
    setEditingMessage(null);
    setText('');
  };

  const saveEditedMessage = async () => {
    const nextText = text.trim();
    if (!editingMessage || !nextText || !user?.id) return;

    const targetItem = editingMessage;
    const decodedExisting = decodeChatPayload(targetItem.text, targetItem.image_url);
    const updatedPlainPayload = encodeChatPayload({
      text: nextText,
      edited: true,
      editedAt: new Date().toISOString(),
      attachment: decodedExisting.attachment,
    });

    setUploading(true);
    setEditingMessage(null);
    setText('');

    // Optimistic update
    setMessages((prev) =>
      prev.map((m) => (m.id === targetItem.id ? { ...m, text: updatedPlainPayload } : m))
    );

    try {
      let updatedOnServer = false;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(`${API_URL}/api/qa/messages/${targetItem.id}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            sender_id: user.id,
            text: nextText,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.message) {
          setMessages((prev) =>
            prev.map((m) => (m.id === targetItem.id ? { ...data.message, pending: false } : m))
          );
          updatedOnServer = true;
        }
      } catch (apiErr) {
        console.warn('Backend edit message fallback to Supabase:', apiErr?.message);
      }

      if (!updatedOnServer && supabase) {
        const encryptedPayload = encryptMessage(updatedPlainPayload);
        const { error } = await supabase
          .from('support_messages')
          .update({ text: encryptedPayload })
          .eq('id', targetItem.id)
          .eq('sender_id', user.id);

        if (error) throw error;
      }

      fetchMessages();
    } catch (err) {
      console.error('Edit message failed:', err);
      Toast.show({
        type: 'error',
        text1: 'Edit Failed',
        text2: err.message || 'Could not update message.',
        position: 'top',
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === targetItem.id ? targetItem : m))
      );
      setEditingMessage(targetItem);
      setText(nextText);
    } finally {
      setUploading(false);
    }
  };

  const sendMessage = async (directAttachmentOverride = null) => {
    if (editingMessage && !directAttachmentOverride) {
      await saveEditedMessage();
      return;
    }

    const attachmentToSend = directAttachmentOverride || pendingAttachment;
    const trimmed = text.trim();
    if (!trimmed && !attachmentToSend) return;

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
    setShowAttachMenu(false);
    const messageContent = trimmed;
    setText('');
    if (!directAttachmentOverride) {
      setPendingAttachment(null);
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticPayload = encodeChatPayload({
      text: messageContent,
      attachment: attachmentToSend
        ? {
            kind: attachmentToSend.kind,
            url: attachmentToSend.uri,
            name: attachmentToSend.name,
            mimeType: attachmentToSend.mimeType,
            size: attachmentToSend.size || null,
            durationSec: attachmentToSend.durationSec || null,
          }
        : null,
    });

    const optimisticMessage = {
      id: tempId,
      sender_id: user.id,
      receiver_id: isMasterAdmin ? activeUserId : null,
      text: optimisticPayload,
      image_url: attachmentToSend?.uri || null,
      created_at: new Date().toISOString(),
      is_read: false,
      pending: true,
    };
    setMessages((prev) => [...prev, optimisticMessage]);

    try {
      let uploadedAttachment = null;
      if (attachmentToSend) {
        const label = attachmentToSend.kind === 'voice'
          ? 'Sending voice message...'
          : attachmentToSend.kind === 'audio'
            ? 'Uploading audio...'
            : attachmentToSend.kind === 'file'
              ? 'Uploading file...'
              : 'Uploading photo...';
        Toast.show({ type: 'info', text1: label, position: 'top', visibilityTime: 2000 });

        const uploaded = await uploadChatAttachmentToSupabase({
          uri: attachmentToSend.uri,
          base64: attachmentToSend.base64,
          fileName: attachmentToSend.name,
          mimeType: attachmentToSend.mimeType,
          folder: 'chat',
          bucket: attachmentToSend.kind === 'image' ? 'images' : 'chat-attachments',
          prefix: attachmentToSend.kind === 'image' ? 'img' : attachmentToSend.kind,
        });

        uploadedAttachment = {
          kind: attachmentToSend.kind,
          url: uploaded.url,
          name: attachmentToSend.name || uploaded.fileName,
          mimeType: attachmentToSend.mimeType || uploaded.contentType,
          size: attachmentToSend.size || null,
          durationSec: attachmentToSend.durationSec || null,
        };
      }

      const finalPayloadText = encodeChatPayload({
        text: messageContent,
        attachment: uploadedAttachment,
      });

      const receiverId = isMasterAdmin ? activeUserId : null;
      let deliveredMessage = null;

      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const response = await fetch(`${API_URL}/api/qa/send`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sender_id: user.id,
            receiver_id: receiverId,
            text: messageContent,
            image_url: uploadedAttachment?.url || null,
            attachment: uploadedAttachment,
          }),
        });

        const data = await response.json();
        if (response.ok && data.success) {
          deliveredMessage = data.message
            ? { ...data.message, pending: false }
            : { ...optimisticMessage, text: finalPayloadText, image_url: uploadedAttachment?.url || null, id: `sent-${Date.now()}`, pending: false };
        }
      } catch (backendErr) {
        console.warn('Backend send QA message warning:', backendErr.message);
      }

      if (!deliveredMessage && supabase) {
        const encryptedText = encryptMessage(finalPayloadText);
        const { data: insertedRow, error } = await supabase
          .from('support_messages')
          .insert({
            sender_id: user.id,
            receiver_id: receiverId,
            text: encryptedText,
            image_url: uploadedAttachment?.url || null,
            is_read: false,
          })
          .select()
          .single();

        if (error) throw error;
        deliveredMessage = {
          ...insertedRow,
          text: finalPayloadText,
          pending: false,
        };
      }

      if (!deliveredMessage) {
        throw new Error('Could not reach messaging server');
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? deliveredMessage : m))
      );

      fetchMessages();
    } catch (err) {
      console.error('Send message error:', err);
      Toast.show({
        type: 'error',
        text1: 'Message Failed',
        text2: err.message || 'Could not send message. Please try again.',
        position: 'top',
      });
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(messageContent);
      if (!directAttachmentOverride && attachmentToSend) {
        setPendingAttachment(attachmentToSend);
      }
    } finally {
      setUploading(false);
    }
  };

  const toggleAudioMessagePlayback = async (msgId, url, knownDurationSec = 0) => {
    if (!url) return;

    if (playingMessageId === msgId && activePlayerRef.current) {
      try {
        if (audioPlaybackState.playing) {
          activePlayerRef.current.pause();
          setAudioPlaybackState((prev) => ({ ...prev, playing: false }));
        } else {
          activePlayerRef.current.play();
          setAudioPlaybackState((prev) => ({ ...prev, playing: true }));
        }
      } catch (_) {}
      return;
    }

    stopBubbleAudio();

    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      const player = createAudioPlayer(url);
      activePlayerRef.current = player;
      setPlayingMessageId(msgId);
      setAudioPlaybackState({
        currentTime: 0,
        duration: knownDurationSec || 0,
        playing: true,
      });

      activePlayerSubRef.current = player.addListener('playbackStatusUpdate', (status) => {
        if (activePlayerRef.current !== player) return;
        setAudioPlaybackState({
          currentTime: status?.currentTime || 0,
          duration: status?.duration || knownDurationSec || 0,
          playing: Boolean(status?.playing),
        });
        if (status?.didJustFinish) {
          stopBubbleAudio();
        }
      });

      player.play();
    } catch (err) {
      console.warn('Audio bubble playback error:', err?.message);
      stopBubbleAudio();
      Toast.show({
        type: 'error',
        text1: 'Playback Error',
        text2: 'Unable to play this audio attachment.',
        position: 'top',
      });
    }
  };

  const openChatFile = async (msgId, attachment) => {
    if (!attachment?.url) return;
    setOpeningFileId(msgId);
    try {
      const safeName = (attachment.name || `document-${Date.now()}`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const localUri = `${FileSystemLegacy.cacheDirectory}${safeName}`;
      const downloadRes = await FileSystemLegacy.downloadAsync(attachment.url, localUri);

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(downloadRes.uri, {
          mimeType: attachment.mimeType || 'application/octet-stream',
          dialogTitle: attachment.name || 'Open Document',
        });
      } else {
        await Linking.openURL(attachment.url);
      }
    } catch (err) {
      console.warn('Open file error, trying URL fallback:', err?.message);
      Linking.openURL(attachment.url).catch(() => {
        Toast.show({
          type: 'error',
          text1: 'Cannot Open File',
          text2: 'Please check your internet connection and try again.',
          position: 'top',
        });
      });
    } finally {
      setOpeningFileId(null);
    }
  };

  const renderAttachmentContent = (item, attachment, isMe) => {
    if (!attachment?.url) return null;

    if (attachment.kind === 'voice' || attachment.kind === 'audio') {
      const isThisPlaying = playingMessageId === item.id;
      const isPlayingNow = isThisPlaying && audioPlaybackState.playing;
      const totalSec = isThisPlaying && audioPlaybackState.duration > 0
        ? audioPlaybackState.duration
        : (attachment.durationSec || 0);
      const currSec = isThisPlaying ? audioPlaybackState.currentTime : 0;
      const progressPct = totalSec > 0 ? Math.min(100, Math.round((currSec / totalSec) * 100)) : 0;

      return (
        <View style={[styles.audioCard, isMe && styles.audioCardRight]}>
          <TouchableOpacity
            style={styles.audioPlayBtn}
            onPress={() => toggleAudioMessagePlayback(item.id, attachment.url, attachment.durationSec || 0)}
            activeOpacity={0.8}
          >
            <Ionicons name={isPlayingNow ? 'pause' : 'play'} size={18} color="#fff" />
          </TouchableOpacity>
          <View style={styles.audioMetaCol}>
            <Text style={styles.audioTitle} numberOfLines={1}>
              {attachment.kind === 'voice' ? 'Voice Message' : (attachment.name || 'Audio Track')}
            </Text>
            <View style={styles.audioProgressTrack}>
              <View style={[styles.audioProgressFill, { width: `${Math.max(4, progressPct)}%` }]} />
            </View>
            <Text style={styles.audioDurationText}>
              {isThisPlaying
                ? `${formatDuration(currSec)} / ${formatDuration(totalSec)}`
                : (totalSec > 0 ? formatDuration(totalSec) : 'Tap to play')}
            </Text>
          </View>
        </View>
      );
    }

    if (attachment.kind === 'file') {
      const isOpening = openingFileId === item.id;
      return (
        <TouchableOpacity
          style={styles.fileCard}
          onPress={() => openChatFile(item.id, attachment)}
          activeOpacity={0.75}
          disabled={isOpening}
        >
          <View style={styles.fileIconWrap}>
            {isOpening ? (
              <ActivityIndicator size="small" color="#1b6b3c" />
            ) : (
              <Ionicons name="document-text" size={20} color="#1b6b3c" />
            )}
          </View>
          <View style={styles.fileMetaCol}>
            <Text style={styles.fileNameText} numberOfLines={2}>
              {attachment.name || 'Document'}
            </Text>
            <Text style={styles.fileSubText}>
              {formatFileSize(attachment.size)} • {isOpening ? 'Opening...' : 'Tap to open'}
            </Text>
          </View>
          <Ionicons name="download-outline" size={18} color="#1b6b3c" style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity activeOpacity={0.9} onPress={() => setViewerImageUrl(attachment.url)}>
        <Image source={{ uri: attachment.url }} style={styles.messageImage} />
      </TouchableOpacity>
    );
  };

  const renderMessage = ({ item }) => {
    const isMe = item.sender_id === user?.id;
    const isPending = Boolean(item.pending) || String(item.id || '').startsWith('temp-');
    const isSeen = !isPending && Boolean(item.is_read);
    const decoded = decodeChatPayload(item.text, item.image_url);

    return (
      <View style={[styles.messageWrapper, isMe ? styles.messageWrapperRight : styles.messageWrapperLeft]}>
        <TouchableOpacity
          activeOpacity={0.95}
          onLongPress={isMe && !isPending ? () => startEditMessage(item) : undefined}
          delayLongPress={350}
          style={[styles.messageBubble, isMe ? styles.messageBubbleRight : styles.messageBubbleLeft]}
        >
          <View style={styles.bubbleHeaderRow}>
            <Text style={[styles.senderLabel, isMe ? styles.senderLabelRight : styles.senderLabelLeft]}>
              {isMe ? 'You' : (isMasterAdmin ? (chatUserName || 'User') : 'Master Admin')}
            </Text>
            {isMe && !isPending && (
              <TouchableOpacity
                onPress={() => startEditMessage(item)}
                style={styles.editIconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="create-outline" size={14} color="#075e54" />
              </TouchableOpacity>
            )}
          </View>

          {renderAttachmentContent(item, decoded.attachment, isMe)}

          {decoded.text ? (
            <Text style={[styles.messageText, isMe ? styles.messageTextRight : styles.messageTextLeft]}>
              {decoded.text}
            </Text>
          ) : null}

          <View style={styles.timeRow}>
            {decoded.edited && <Text style={styles.editedTag}>Edited</Text>}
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
        </TouchableOpacity>
      </View>
    );
  };

  const bottomNavPadding = androidKeyboardPadding > 0
    ? 8
    : Platform.OS === 'ios'
      ? Math.max(18, insets.bottom)
      : Math.max(8, insets.bottom + 4);

  const canSend = editingMessage
    ? Boolean(text.trim())
    : Boolean(text.trim() || pendingAttachment);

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
        {/* Header Info Banner for Master Admin */}
        {isMasterAdmin && (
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
                    {isMasterAdmin ? 'No messages yet from this user' : 'Ask Master Admin'}
                  </Text>
                  <Text style={styles.emptySubtitle}>
                    {isMasterAdmin
                      ? 'Reply here with text, photos, documents, audio, or voice messages.'
                      : 'Send text, photos, files, audio, or voice messages directly and privately to Master Admin.'}
                  </Text>
                </View>
              }
            />
          )}
        </View>

        {/* Active Editing Banner */}
        {editingMessage && (
          <View style={styles.contextBanner}>
            <Ionicons name="create" size={18} color="#1b6b3c" />
            <View style={styles.contextBannerBody}>
              <Text style={styles.contextBannerTitle}>Editing message</Text>
              <Text style={styles.contextBannerSub} numberOfLines={1}>
                {decodeChatPayload(editingMessage.text, editingMessage.image_url).text || 'Caption'}
              </Text>
            </View>
            <TouchableOpacity onPress={cancelEditing} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={22} color="#6b7280" />
            </TouchableOpacity>
          </View>
        )}

        {/* Pending Attachment Preview */}
        {pendingAttachment && !editingMessage && (
          <View style={styles.previewContainer}>
            {pendingAttachment.kind === 'image' ? (
              <Image source={{ uri: pendingAttachment.uri }} style={styles.previewThumbnail} />
            ) : (
              <View style={[styles.fileIconWrap, { marginRight: 0 }]}>
                <Ionicons
                  name={
                    pendingAttachment.kind === 'voice'
                      ? 'mic'
                      : pendingAttachment.kind === 'audio'
                        ? 'musical-notes'
                        : 'document-text'
                  }
                  size={22}
                  color="#1b6b3c"
                />
              </View>
            )}
            <View style={styles.previewAttachmentMeta}>
              <Text style={styles.previewAttachmentTitle} numberOfLines={1}>
                {pendingAttachment.kind === 'voice'
                  ? `Voice Note (${formatDuration(pendingAttachment.durationSec)})`
                  : (pendingAttachment.name || 'Attachment')}
              </Text>
              <Text style={styles.previewAttachmentSub}>
                {pendingAttachment.size ? formatFileSize(pendingAttachment.size) : 'Ready to send'}
              </Text>
            </View>
            <TouchableOpacity style={styles.removeImageBtn} onPress={() => setPendingAttachment(null)}>
              <Ionicons name="close" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        )}

        {/* Attachment Menu (Photo / Audio / File) */}
        {showAttachMenu && !editingMessage && !isRecording && (
          <View style={styles.attachMenuRow}>
            <TouchableOpacity style={styles.attachOptionBtn} onPress={pickImage} activeOpacity={0.75}>
              <View style={[styles.attachOptionIcon, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="image-outline" size={22} color="#1b6b3c" />
              </View>
              <Text style={styles.attachOptionLabel}>Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.attachOptionBtn} onPress={() => pickAudioOrDocument('audio')} activeOpacity={0.75}>
              <View style={[styles.attachOptionIcon, { backgroundColor: '#e0f2fe' }]}>
                <Ionicons name="musical-notes-outline" size={22} color="#0284c7" />
              </View>
              <Text style={styles.attachOptionLabel}>Audio</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.attachOptionBtn} onPress={() => pickAudioOrDocument('file')} activeOpacity={0.75}>
              <View style={[styles.attachOptionIcon, { backgroundColor: '#fef3c7' }]}>
                <Ionicons name="document-text-outline" size={22} color="#d97706" />
              </View>
              <Text style={styles.attachOptionLabel}>File</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.attachOptionBtn} onPress={startVoiceRecording} activeOpacity={0.75}>
              <View style={[styles.attachOptionIcon, { backgroundColor: '#fee2e2' }]}>
                <Ionicons name="mic-outline" size={22} color="#dc2626" />
              </View>
              <Text style={styles.attachOptionLabel}>Voice</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Input Bar */}
        <View style={[styles.inputContainer, { paddingBottom: bottomNavPadding }]}>
          {isRecording ? (
            <>
              <View style={styles.recordingBar}>
                <View style={styles.recordingDot} />
                <Text style={styles.recordingText}>
                  Recording {formatDuration(recordingSeconds)}
                </Text>
                <TouchableOpacity style={styles.recActionBtn} onPress={cancelVoiceRecording}>
                  <Ionicons name="trash-outline" size={20} color="#dc2626" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.recActionBtn} onPress={() => finishVoiceRecording({ sendImmediately: false })}>
                  <Ionicons name="stop-circle-outline" size={22} color="#1b6b3c" />
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.sendButton}
                onPress={() => finishVoiceRecording({ sendImmediately: true })}
                activeOpacity={0.8}
              >
                <Ionicons name="send" size={18} color="#fff" />
              </TouchableOpacity>
            </>
          ) : (
            <>
              {!editingMessage && (
                <>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => setShowAttachMenu((prev) => !prev)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={showAttachMenu ? 'close-circle-outline' : 'attach'}
                      size={25}
                      color="#1b6b3c"
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={startVoiceRecording}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="mic-outline" size={23} color="#1b6b3c" />
                  </TouchableOpacity>
                </>
              )}

              <TextInput
                ref={textInputRef}
                style={styles.textInput}
                placeholder={
                  editingMessage
                    ? 'Edit your message...'
                    : (isMasterAdmin ? 'Write reply to user...' : 'Message Master Admin...')
                }
                placeholderTextColor="#999"
                value={text}
                onChangeText={setText}
                onFocus={() => {
                  setShowAttachMenu(false);
                  setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 120);
                }}
                multiline
              />

              <TouchableOpacity
                style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
                onPress={() => sendMessage()}
                disabled={uploading || !canSend}
                activeOpacity={0.8}
              >
                {uploading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Ionicons name={editingMessage ? 'checkmark' : 'send'} size={18} color="#fff" />
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Fullscreen Image Viewer Modal */}
      <Modal
        visible={!!viewerImageUrl}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerImageUrl(null)}
      >
        <View style={styles.imageModalOverlay}>
          <TouchableOpacity
            style={styles.imageModalCloseBtn}
            onPress={() => setViewerImageUrl(null)}
          >
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
          {viewerImageUrl ? (
            <Image source={{ uri: viewerImageUrl }} style={styles.fullImage} />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
