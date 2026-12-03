import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../context/AuthContext';
import { supabase, upsertUserProfileRow } from '../../config/supabaseClient';
import { API_URL } from '../../config/apiConfig';
import styles from '../../styles/CompleteProfileScreen.styles';

function sanitizeInitialEmail(email) {
  if (!email) return '';
  if (email.endsWith('@phone.jamaitapp.local')) return '';
  return email;
}

export default function CompleteProfileScreen() {
  const { user, refreshUserProfile, logout } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(
    /^\d{10}$/.test(String(user?.phone || '')) ? String(user.phone) : ''
  );
  const [occupation, setOccupation] = useState(user?.occupation || '');
  const [email, setEmail] = useState(sanitizeInitialEmail(user?.email || ''));
  const [focused, setFocused] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async () => {
    const cleanName = name.trim();
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanOccupation = occupation.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      Toast.show({ type: 'error', text1: 'Name Required', text2: 'Please enter your full name.', position: 'top' });
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      Toast.show({
        type: 'error',
        text1: 'Phone Number Mandatory',
        text2: 'Please enter a valid 10-digit mobile number.',
        position: 'top',
      });
      return;
    }
    if (!cleanOccupation) {
      Toast.show({
        type: 'error',
        text1: 'Occupation Mandatory',
        text2: 'Please enter your occupation or profession.',
        position: 'top',
      });
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Toast.show({
        type: 'error',
        text1: 'Invalid Email',
        text2: 'Enter a valid email address or leave it blank.',
        position: 'top',
      });
      return;
    }

    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      let savedViaApi = false;

      if (token) {
        try {
          const resp = await fetch(`${API_URL}/api/complete-profile`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              name: cleanName,
              phone: cleanPhone,
              occupation: cleanOccupation,
              email: cleanEmail || null,
            }),
          });
          const result = await resp.json();
          if (resp.ok && result.success) {
            savedViaApi = true;
          } else if (!resp.ok && resp.status !== 404) {
            throw new Error(result.error || 'Could not save profile');
          }
        } catch (apiErr) {
          if (
            !apiErr.message?.includes('404') &&
            !apiErr.message?.includes('Network request failed') &&
            !apiErr.message?.includes('Failed to fetch')
          ) {
            throw apiErr;
          }
        }
      }

      if (!savedViaApi && user?.id) {
        const finalEmail =
          cleanEmail || user?.email || `${cleanPhone}@phone.jamaitapp.local`;
        const upsertErr = await upsertUserProfileRow({
          id: user.id,
          name: cleanName,
          phone: cleanPhone,
          occupation: cleanOccupation,
          email: finalEmail,
          role: user.role || 'user',
        });
        if (upsertErr) throw upsertErr;
      }

      // Keep auth user_metadata synced so profile loads even before schema migration
      await supabase.auth.updateUser({
        data: {
          name: cleanName,
          phone: cleanPhone,
          occupation: cleanOccupation,
        },
      }).catch(() => {});

      await refreshUserProfile();
      Toast.show({
        type: 'success',
        text1: 'Profile Saved',
        text2: 'Welcome to Jamaat E Ahle Hadees!',
        position: 'top',
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Could Not Save',
        text2: err?.message || 'Please check your details and try again.',
        position: 'top',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0a3d1f" />

      <View style={styles.topBanner}>
        <View style={styles.iconBadge}>
          <Ionicons name="person-add-outline" size={30} color="#ffffff" />
        </View>
        <Text style={styles.bannerTitle}>Complete Your Profile</Text>
        <Text style={styles.bannerSub}>
          Please provide your mobile number and occupation to continue
        </Text>
      </View>

      <ScrollView
        style={styles.cardSheet}
        contentContainerStyle={styles.cardContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.fieldLabel}>
          Full Name <Text style={styles.requiredStar}>*</Text>
        </Text>
        <View style={[styles.inputWrapper, focused === 'name' && styles.inputFocused]}>
          <Ionicons name="person-outline" size={18} color="#1b6b3c" />
          <TextInput
            style={styles.input}
            placeholder="Enter your full name"
            placeholderTextColor="#aaa"
            value={name}
            onChangeText={setName}
            onFocus={() => setFocused('name')}
            onBlur={() => setFocused(null)}
          />
        </View>

        <Text style={styles.fieldLabel}>
          Mobile Number (10 digits) <Text style={styles.requiredStar}>*</Text>
        </Text>
        <View style={[styles.inputWrapper, focused === 'phone' && styles.inputFocused]}>
          <Ionicons name="call-outline" size={18} color="#1b6b3c" />
          <TextInput
            style={styles.input}
            placeholder="10-digit mobile number"
            placeholderTextColor="#aaa"
            keyboardType="phone-pad"
            maxLength={10}
            value={phone}
            onChangeText={setPhone}
            onFocus={() => setFocused('phone')}
            onBlur={() => setFocused(null)}
          />
        </View>

        <Text style={styles.fieldLabel}>
          Occupation / Profession <Text style={styles.requiredStar}>*</Text>
        </Text>
        <View style={[styles.inputWrapper, focused === 'occupation' && styles.inputFocused]}>
          <Ionicons name="briefcase-outline" size={18} color="#1b6b3c" />
          <TextInput
            style={styles.input}
            placeholder="e.g. Business, Engineer, Student, Teacher"
            placeholderTextColor="#aaa"
            value={occupation}
            onChangeText={setOccupation}
            onFocus={() => setFocused('occupation')}
            onBlur={() => setFocused(null)}
          />
        </View>

        <Text style={styles.fieldLabel}>
          Email Address <Text style={styles.optionalTag}>(Optional)</Text>
        </Text>
        <View style={[styles.inputWrapper, focused === 'email' && styles.inputFocused]}>
          <Ionicons name="mail-outline" size={18} color="#1b6b3c" />
          <TextInput
            style={styles.input}
            placeholder="Email address (optional)"
            placeholderTextColor="#aaa"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            onFocus={() => setFocused('email')}
            onBlur={() => setFocused(null)}
          />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
          onPress={handleSaveProfile}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.saveBtnText}>Save & Continue</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={logout} style={styles.logoutLink} activeOpacity={0.7}>
          <Text style={styles.logoutLinkText}>Switch Account / Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
