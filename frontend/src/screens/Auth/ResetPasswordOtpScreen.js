import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ScrollView,
} from 'react-native';
import styles from '../../styles/ResetPasswordOtpScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/apiConfig';
import { supabase } from '../../config/supabaseClient';
import Toast from 'react-native-toast-message';

export default function ResetPasswordOtpScreen({ navigation, route }) {
  const email = (route.params?.email || '').toLowerCase().trim();
  const phone = (route.params?.phone || '').trim();
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resending, setResending] = useState(false);

  const handleVerifyOtp = async () => {
    if (!otp || !newPassword) {
      Toast.show({
        type: 'error',
        text1: 'Missing info',
        text2: 'Please enter both the 6-digit code and your new password.',
        position: 'top',
      });
      return;
    }

    if (newPassword.length < 6) {
      Toast.show({
        type: 'error',
        text1: 'Weak Password',
        text2: 'Password should be at least 6 characters long.',
        position: 'top',
      });
      return;
    }

    setLoading(true);
    try {
      let resetSuccessful = false;
      let backendErrorMsg = null;

      try {
        const response = await fetch(`${API_URL}/api/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            phone: phone || email,
            otp: otp.trim(),
            newPassword
          })
        });

        const data = await response.json();
        if (response.ok && data.success) {
          resetSuccessful = true;
        } else {
          backendErrorMsg = data?.error || 'Verification failed';
        }
      } catch (backendErr) {
        backendErrorMsg = backendErr?.message || 'Network error';
      }

      if (!resetSuccessful) {
        throw new Error(backendErrorMsg || 'Invalid or expired verification code. Please check your email and try again.');
      }

      Toast.show({
        type: 'success',
        text1: 'Password Updated 🎉',
        text2: 'Your password has been reset successfully. Please log in.',
        position: 'top',
        visibilityTime: 4000,
      });
      navigation.navigate('Login');
    } catch (error) {
      console.error('OTP Verification Error:', error);
      Toast.show({
        type: 'error',
        text1: 'Verification Failed',
        text2: error.message || 'Please check the code and try again.',
        position: 'top',
        visibilityTime: 4000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!email) return;
    setResending(true);
    try {
      const response = await fetch(`${API_URL}/api/send-reset-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to resend code');

      Toast.show({
        type: 'success',
        text1: 'Code Resent ✉️',
        text2: 'A new 6-digit code has been sent to your email inbox.',
        position: 'top',
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: err.message || 'Could not resend code. Please try again.',
        position: 'top',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#0a3d1f" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Verify Code</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Enter Email Code</Text>
        <Text style={styles.subtitle}>
          We sent a 6-digit verification code to <Text style={{ fontWeight: '700', color: '#0a3d1f' }}>{email}</Text>. Please enter it below with your new password.
        </Text>

        <View style={styles.inputWrapper}>
          <Text style={styles.inputIcon}>🔢</Text>
          <TextInput
            style={styles.input}
            placeholder="6-digit reset code"
            placeholderTextColor="#aaa"
            keyboardType="numeric"
            maxLength={6}
            value={otp}
            onChangeText={setOtp}
          />
        </View>

        <View style={styles.inputWrapper}>
          <Text style={styles.inputIcon}>🔒</Text>
          <TextInput
            style={styles.input}
            placeholder="New Password (min 6 characters)"
            placeholderTextColor="#aaa"
            secureTextEntry={!showPassword}
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 4 }}>
            <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color="#666" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleVerifyOtp}
          disabled={loading}
          activeOpacity={0.85}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Verifying...' : 'Reset Password'}
          </Text>
        </TouchableOpacity>

        <View style={{ marginTop: 24, alignItems: 'center' }}>
          <TouchableOpacity onPress={handleResendOtp} disabled={resending} activeOpacity={0.7}>
            <Text style={{ color: '#1b6b3c', fontWeight: 'bold', fontSize: 14 }}>
              {resending ? 'Sending new code...' : 'Didn\'t get the code? Resend to Email'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
