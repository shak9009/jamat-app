import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import styles from '../../styles/SubmitRequestScreen.styles';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { parseRequestDetails } from '../../utils/requestFormatters';

const MAX_USER_REQUESTS = 3;

function getRequestStatusMeta(rawStatus) {
  const s = String(rawStatus || 'pending').toLowerCase();
  if (s === 'rejected') {
    return {
      label: 'REJECTED',
      bg: '#fee2e2',
      border: '#fca5a5',
      text: '#991b1b',
    };
  }
  if (s === 'resolved' || s === 'approved') {
    return {
      label: s.toUpperCase(),
      bg: '#dcfce7',
      border: '#86efac',
      text: '#166534',
    };
  }
  return {
    label: 'PENDING',
    bg: '#fef3c7',
    border: '#fcd34d',
    text: '#92400e',
  };
}

export default function SubmitRequestScreen() {
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const [image, setImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [myRequests, setMyRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchMyRequests = useCallback(async () => {
    if (!user?.id) {
      setMyRequests([]);
      setLoadingRequests(false);
      setRefreshing(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('user_requests')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setMyRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn('Fetch my requests error:', err?.message);
    } finally {
      setLoadingRequests(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchMyRequests();
  }, [fetchMyRequests]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchMyRequests();
  };

  const usedCount = myRequests.length;
  const limitReached = usedCount >= MAX_USER_REQUESTS;
  const remaining = Math.max(0, MAX_USER_REQUESTS - usedCount);

  const uploadImage = async (base64String) => {
    try {
      const { uploadImageToSupabase } = await import('../../services/imageUploadService');
      const { url } = await uploadImageToSupabase({
        base64Image: base64String,
        bucket: 'images',
        folder: 'requests',
      });
      return url;
    } catch (e) {
      console.error('Image upload failed', e);
      throw new Error('Failed to upload image. Please try again.');
    }
  };

  const pickImage = async () => {
    if (limitReached) {
      Alert.alert(
        'Request Limit Reached',
        `You have already submitted ${MAX_USER_REQUESTS} requests. Maximum limit is ${MAX_USER_REQUESTS}.`
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]) {
      setImage(result.assets[0]);
    }
  };

  const handleSubmit = async () => {
    if (limitReached) {
      Alert.alert(
        'Maximum Limit Reached',
        `Each user can submit a maximum of ${MAX_USER_REQUESTS} requests only.`
      );
      return;
    }
    if (!message.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: 'Please enter a message for your request.',
      });
      return;
    }

    setSubmitting(true);
    try {
      // Server-side count check so user can NEVER exceed 3 total requests!
      if (user?.id) {
        const { count, error: countErr } = await supabase
          .from('user_requests')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id);
        if (!countErr && Number(count) >= MAX_USER_REQUESTS) {
          Alert.alert(
            'Maximum Limit Reached',
            `You have already submitted ${count} requests. Maximum allowed is ${MAX_USER_REQUESTS}.`
          );
          await fetchMyRequests();
          return;
        }
      }

      let imageUrl = null;
      if (image?.base64) {
        Toast.show({ type: 'info', text1: 'Uploading...', text2: 'Uploading attachment' });
        imageUrl = await uploadImage(image.base64);
      }

      const { error } = await supabase.from('user_requests').insert({
        user_id: user?.id || null,
        message: message.trim(),
        image_url: imageUrl,
        status: 'pending',
      });

      if (error) throw error;

      setMessage('');
      setImage(null);
      await fetchMyRequests();

      Toast.show({
        type: 'success',
        text1: 'Request Submitted',
        text2: `Submitted (${Math.min(MAX_USER_REQUESTS, usedCount + 1)} / ${MAX_USER_REQUESTS} used).`,
      });
    } catch (err) {
      console.error('Submit request error:', err);
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: err.message || 'Could not submit request',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1b6b3c']} />
      }
    >
      <Text style={styles.title}>Submit a Request</Text>

      <View
        style={[
          styles.quotaBanner,
          limitReached ? styles.quotaBannerFull : styles.quotaBannerOk,
        ]}
      >
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text
            style={[
              styles.quotaText,
              { color: limitReached ? '#991b1b' : '#065f46' },
            ]}
          >
            {limitReached
              ? 'Maximum Request Limit Reached'
              : `Requests Remaining: ${remaining} of ${MAX_USER_REQUESTS}`}
          </Text>
          <Text
            style={[
              styles.quotaSubText,
              { color: limitReached ? '#b91c1c' : '#047857' },
            ]}
          >
            {limitReached
              ? 'Each user can submit only 3 requests.'
              : 'You can submit up to 3 requests total.'}
          </Text>
        </View>
        <View
          style={[
            styles.quotaBadge,
            { backgroundColor: limitReached ? '#fee2e2' : '#d1fae5' },
          ]}
        >
          <Text
            style={[
              styles.quotaBadgeText,
              { color: limitReached ? '#991b1b' : '#065f46' },
            ]}
          >
            {Math.min(usedCount, MAX_USER_REQUESTS)} / {MAX_USER_REQUESTS}
          </Text>
        </View>
      </View>

      <View style={[styles.formContainer, limitReached && styles.formDisabled]}>
        <Text style={styles.label}>Message / Description</Text>
        <TextInput
          style={styles.textInput}
          placeholder={
            limitReached
              ? 'Limit reached (3/3 requests submitted)'
              : 'Describe your request...'
          }
          multiline
          numberOfLines={5}
          value={message}
          onChangeText={setMessage}
          editable={!limitReached && !submitting}
        />

        <Text style={styles.label}>Attachment (Optional)</Text>
        <TouchableOpacity
          style={styles.uploadButton}
          onPress={pickImage}
          disabled={limitReached || submitting}
        >
          <Text style={styles.uploadButtonText}>
            {image ? 'Image Selected (Tap to Change)' : '+ Upload Image'}
          </Text>
        </TouchableOpacity>

        {image ? <Image source={{ uri: image.uri }} style={styles.previewImage} /> : null}

        <TouchableOpacity
          style={[styles.submitButton, limitReached && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={limitReached || submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              {limitReached
                ? `Limit Reached (${MAX_USER_REQUESTS}/${MAX_USER_REQUESTS})`
                : 'Submit Request'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* My Submitted Requests — ALWAYS displays PENDING / RESOLVED / REJECTED status! */}
      <View style={styles.historySection}>
        <Text style={styles.historyTitle}>
          My Submitted Requests ({usedCount})
        </Text>

        {loadingRequests ? (
          <ActivityIndicator size="small" color="#1b6b3c" style={{ marginVertical: 14 }} />
        ) : myRequests.length === 0 ? (
          <Text style={styles.emptyText}>No requests submitted yet.</Text>
        ) : (
          myRequests.map((item) => {
            const meta = getRequestStatusMeta(item.status);
            const details = parseRequestDetails(item.message);
            const isRejected = meta.label === 'REJECTED';
            return (
              <View key={item.id} style={styles.historyCard}>
                <View style={styles.historyTopRow}>
                  <Text style={styles.historyDate}>
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Unknown Date'}
                  </Text>
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: meta.bg, borderColor: meta.border },
                    ]}
                  >
                    <Text style={[styles.statusPillText, { color: meta.text }]}>
                      {meta.label}
                    </Text>
                  </View>
                </View>

                {details.header ? (
                  <Text style={styles.historyHeader}>{details.header}</Text>
                ) : null}
                <Text style={styles.historyMessage}>
                  {details.fields.length > 0
                    ? details.fields.map((f) => `${f.label}: ${f.value}`).join('\n')
                    : details.plainText}
                </Text>

                {item.image_url ? (
                  <Image source={{ uri: item.image_url }} style={styles.historyThumb} />
                ) : null}

                {isRejected ? (
                  <View style={[styles.rejectedNote, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                    <Ionicons name="close-circle" size={14} color="#991b1b" />
                    <Text style={[styles.rejectedNoteText, { flex: 1 }]}>
                      Your request was REJECTED by Master Admin.
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}
