import React, { useState, useRef, useEffect } from 'react';
import {
  ActivityIndicator,
  View,
  TextInput,
  Text,
  TouchableOpacity,
  Alert,
  Image,
  Animated,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ScrollView,
  Dimensions,
  Modal,
} from 'react-native';
import styles from '../../styles/RegisterScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../config/apiConfig';
import { supabase, upsertUserProfileRow } from '../../config/supabaseClient';
import Toast from 'react-native-toast-message';

const { height } = Dimensions.get('window');

export default function RegisterScreen({ navigation }) {
  const { silentLogin, finalizeLogin, startGoogleSignIn } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [aadhaar, setAadhaar] = useState('');
  const [occupation, setOccupation] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [showOtpScreen, setShowOtpScreen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [focusedInput, setFocusedInput] = useState(null);
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  const handleGoogleRegister = async () => {
    setGoogleLoading(true);
    try {
      const result = await startGoogleSignIn();
      if (result?.success) {
        Toast.show({
          type: 'success',
          text1: 'Google Account Connected',
          text2: 'Complete your mobile number and occupation next.',
          position: 'top',
        });
      } else if (result?.error) {
        Toast.show({
          type: 'error',
          text1: 'Google Sign-In Failed',
          text2: result.error,
          position: 'top',
        });
      }
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: 'Google Sign-In Error',
        text2: e?.message || 'Could not start Google registration. Ensure Google OAuth is enabled in Supabase.',
        position: 'top',
        visibilityTime: 4000,
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const logoAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(60)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logoAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(formAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
        Animated.timing(formOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  useEffect(() => {
    let interval;
    if (showOtpScreen && timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else if (timer === 0) {
      setCanResend(true);
    }
    return () => clearInterval(interval);
  }, [showOtpScreen, timer]);

  const handleRegister = async () => {
    if (!name || !phone || !aadhaar || !password || !occupation || !occupation.trim()) {
      Toast.show({ 
        type: 'error', 
        text1: 'Missing info', 
        text2: 'Name, Mobile Number, Aadhaar, Occupation, and Password are mandatory.',
        position: 'top',
      });
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail && !emailRegex.test(trimmedEmail)) {
      Toast.show({ 
        type: 'error', 
        text1: 'Invalid Email', 
        text2: 'Please enter a valid email address or leave it blank.',
        position: 'top',
      });
      return;
    }
    const resolvedAuthEmail = trimmedEmail || `${phone.trim()}@phone.jamaitapp.local`;
    if (phone.length !== 10 || !/^\d{10}$/.test(phone)) {
      Toast.show({ 
        type: 'error', 
        text1: 'Invalid Phone', 
        text2: 'Phone number must be exactly 10 digits.',
        position: 'top',
      });
      return;
    }
    if (aadhaar.length !== 12 || !/^\d{12}$/.test(aadhaar)) {
      Toast.show({ 
        type: 'error', 
        text1: 'Invalid Aadhaar', 
        text2: 'Aadhaar number must be exactly 12 digits.',
        position: 'top',
      });
      return;
    }
    if (password.length < 6) {
      Toast.show({ 
        type: 'error', 
        text1: 'Weak Password', 
        text2: 'Password must be at least 6 characters long.',
        position: 'top',
      });
      return;
    }
    
    setLoading(true);
    try {
      let registered = false;

      // 1. Try direct Backend /api/register
      try {
        const response = await fetch(`${API_URL}/api/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            phone: phone.trim(),
            name: name.trim(),
            email: resolvedAuthEmail,
            aadhaar: aadhaar.trim(),
            occupation: occupation.trim(),
            password
          })
        });
        const data = await response.json();
        if (response.ok && data.success) {
          registered = true;
        } else if (!response.ok && response.status !== 404) {
          throw new Error(data.error || 'Registration failed');
        }
      } catch (apiErr) {
        if (!apiErr.message.includes('404') && !apiErr.message.includes('Network request failed') && !apiErr.message.includes('Failed to fetch')) {
          throw apiErr;
        }
      }

      // 2. Direct Supabase Fallback if backend endpoint is unavailable
      if (!registered) {
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: resolvedAuthEmail,
          password,
          options: {
            data: {
              name: name.trim(),
              phone: phone.trim(),
              aadhaar: aadhaar.trim(),
              occupation: occupation.trim(),
              role: 'user',
            }
          }
        });

        if (authError) {
          if (authError.message.includes('already registered')) {
            throw new Error('This email or phone is already registered. Please login.');
          }
          throw authError;
        }

        if (authData?.user) {
          try {
            const dbErr = await upsertUserProfileRow({
              id: authData.user.id,
              name: name.trim(),
              email: resolvedAuthEmail,
              phone: phone.trim(),
              aadhaar: aadhaar.trim(),
              occupation: occupation.trim(),
              role: 'user',
            });
            if (dbErr) console.warn('DB upsert warning:', dbErr);
          } catch (dbErr) {
            console.warn('DB upsert warning:', dbErr);
          }
        }
      }

      // Biometric Link check
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (hasHardware && isEnrolled) {
        try {
          await LocalAuthentication.authenticateAsync({
            promptMessage: 'Authenticate to complete registration',
            fallbackLabel: 'Use Passcode',
          });
        } catch (bioErr) {
          console.log('Biometric registration optional error:', bioErr);
        }
      }

      Toast.show({
        type: 'success',
        text1: 'Registration Successful 🎉',
        text2: 'Welcome to Jamaat E Ahle Hadees!',
        position: 'top',
        visibilityTime: 3000,
      });

      // Auto-login user
      try {
        await silentLogin(resolvedAuthEmail, password);
      } catch (loginErr) {
        navigation.navigate('Login');
      }

    } catch (e) {
      console.error("Registration Error Details:", e);
      Toast.show({
        type: 'error',
        text1: 'Registration Failed',
        text2: e?.message || 'Failed to complete registration',
        position: 'top',
        visibilityTime: 4000,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <StatusBar barStyle="light-content" backgroundColor="#0a3d1f" />

        {/* Top half – Logo section */}
        <View style={styles.topHalf}>
          <View style={styles.circle1} />
          <View style={styles.circle2} />

          <Animated.View style={[styles.logoWrapper, { opacity: logoAnim, transform: [{ scale: logoAnim }] }]}>
            <View style={styles.logoCard}>
              <Image
                source={require('../../../assets/JamatLogo.png')}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.orgName}>Jamaat E Ahle Hadees Kurnool A.P</Text>
            <Text style={styles.orgTagline}>Join our community today</Text>
          </Animated.View>
        </View>

        <ScrollView
          style={styles.bottomHalf}
          contentContainerStyle={styles.bottomHalfContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Fill in your details to get started</Text>

          <View style={[styles.inputWrapper, focusedInput === 'name' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>👤</Text>
            <TextInput
              style={styles.input}
              placeholder="Full name"
              placeholderTextColor="#aaa"
              value={name}
              onChangeText={setName}
              onFocus={() => setFocusedInput('name')}
              onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'email' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>📧</Text>
            <TextInput
              style={styles.input}
              placeholder="Email Address (Optional)"
              placeholderTextColor="#aaa"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              onFocus={() => setFocusedInput('email')}
              onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'aadhaar' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>🪪</Text>
            <TextInput
              style={styles.input}
              placeholder="Aadhaar Number (12 digits)"
              placeholderTextColor="#aaa"
              keyboardType="numeric"
              maxLength={12}
              value={aadhaar}
              onChangeText={setAadhaar}
              onFocus={() => setFocusedInput('aadhaar')}
              onBlur={() => setFocusedInput(null)}
            />
            {aadhaar.length === 12 && (
              <Text style={{ color: '#1b6b3c', fontSize: 16 }}>✓</Text>
            )}
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'occupation' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>💼</Text>
            <TextInput
              style={styles.input}
              placeholder="Occupation / Profession *"
              placeholderTextColor="#aaa"
              value={occupation}
              onChangeText={setOccupation}
              onFocus={() => setFocusedInput('occupation')}
              onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'phone' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>📱</Text>
            <TextInput
              style={styles.input}
              placeholder="Mobile Number (10 digits)"
              placeholderTextColor="#aaa"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={setPhone}
              onFocus={() => setFocusedInput('phone')}
              onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'password' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>🔒</Text>
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#aaa"
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
              onFocus={() => setFocusedInput('password')}
              onBlur={() => setFocusedInput(null)}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ paddingHorizontal: 4 }}>
              <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={styles.buttonText}>{loading ? 'Registering...' : 'Register'}</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={[styles.googleButton, (loading || googleLoading) && styles.buttonDisabled]}
            onPress={handleGoogleRegister}
            disabled={loading || googleLoading}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator size="small" color="#0a3d1f" />
            ) : (
              <>
                <Ionicons name="logo-google" size={18} color="#DB4437" />
                <Text style={styles.googleButtonText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate('Login')}
            activeOpacity={0.75}
          >
            <Text style={styles.secondaryButtonText}>Already have an account? Login →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

    </>
  );
}
