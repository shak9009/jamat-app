import React, { useState, useRef, useEffect } from 'react';
import {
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
  ToastAndroid,
} from 'react-native';
import styles from '../../styles/LoginScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { Image as ExpoImage } from 'expo-image';
import { API_URL } from '../../config/apiConfig';
import { supabase } from '../../config/supabaseClient';
import Toast from 'react-native-toast-message';

const { height } = Dimensions.get('window');

export default function LoginScreen({ navigation, route }) {
  const { silentLogin, finalizeLogin, startGoogleSignIn } = useAuth();
  const { globalSettings } = useSettings();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [focusedInput, setFocusedInput] = useState(null);

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const result = await startGoogleSignIn();
      if (result?.success) {
        Toast.show({
          type: 'success',
          text1: 'Google Sign-In Successful',
          text2: 'Welcome to Jamaat E Ahle Hadees!',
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
        text2: e?.message || 'Could not start Google login. Ensure Google OAuth is enabled in Supabase.',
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

  const handleLogin = async () => {
    if (!phone || !password) {
      Toast.show({ 
        type: 'error', 
        text1: 'Missing Information', 
        text2: 'Please enter your mobile number or email, and password.',
        position: 'top',
      });
      return;
    }

    const rawInput = phone.trim();
    const isEmail = rawInput.includes('@');
    const cleanPhone = rawInput.replace(/\D/g, '').slice(-10);

    if (!isEmail) {
      if (!/^\d{10}$/.test(cleanPhone) || rawInput.replace(/\s+/g, '').replace(/^\+?91/, '').length !== 10) {
        Toast.show({ 
          type: 'error', 
          text1: 'Invalid Phone Number', 
          text2: 'Phone number must be exactly 10 digits.',
          position: 'top',
        });
        return;
      }
    }

    if (!supabase) {
      Toast.show({
        type: 'error',
        text1: 'Configuration Error',
        text2: 'App backend configuration is unavailable. Please restart or update the app.',
        position: 'top',
      });
      return;
    }

    setLoading(true);
    try {
      let loginEmail = isEmail ? rawInput.toLowerCase() : cleanPhone;

      if (!isEmail) {
        // First check via Supabase users table directly
        let foundEmail = null;
        try {
          const { data: userRecord, error: userErr } = await supabase
            .from('users')
            .select('email')
            .eq('phone', cleanPhone)
            .limit(1);

          if (!userErr && userRecord && userRecord.length > 0) {
            foundEmail = userRecord[0].email;
          } else if (!userErr && userRecord && userRecord.length === 0) {
            // Explicitly not found in users table -> User is NOT registered
            Toast.show({
              type: 'error',
              text1: 'Please Register First',
              text2: 'This mobile number is not registered. Please register your account first.',
              position: 'top',
              visibilityTime: 4000,
            });
            setLoading(false);
            return;
          }
        } catch (dbErr) {
          console.warn("Direct DB check error:", dbErr);
        }

        // If direct check didn't resolve, fallback to backend API
        if (!foundEmail) {
          const fetchUrl = `${API_URL}/api/get-email-by-phone`;
          const emailRes = await fetch(fetchUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: cleanPhone })
          }).catch(err => {
            console.error("Fetch Connection Error:", err);
            throw new Error('Unable to connect to server. Please check your internet connection.');
          });

          const emailData = await emailRes.json().catch(() => ({}));
          if (!emailRes.ok) {
            if (emailRes.status === 404 || (emailData.error && emailData.error.toLowerCase().includes('no user found'))) {
              Toast.show({
                type: 'error',
                text1: 'Please Register First',
                text2: 'This mobile number is not registered. Please register your account first.',
                position: 'top',
                visibilityTime: 4000,
              });
              setLoading(false);
              return;
            }
            if (emailRes.status === 429) {
              throw new Error('Server is temporarily busy. Please try again in a few seconds.');
            }
            throw new Error(emailData.error || 'Failed to find account');
          }
          foundEmail = emailData.email;
        }

        loginEmail = foundEmail;
      } else {
        // User entered an email address: verify if email exists
        try {
          const { data: emailRecord, error: emailErr } = await supabase
            .from('users')
            .select('id')
            .eq('email', loginEmail)
            .limit(1);

          if (!emailErr && emailRecord && emailRecord.length === 0) {
            Toast.show({
              type: 'error',
              text1: 'Please Register First',
              text2: 'This email is not registered. Please register your account first.',
              position: 'top',
              visibilityTime: 4000,
            });
            setLoading(false);
            return;
          }
        } catch (dbErr) {
          console.warn("Direct email check error:", dbErr);
        }
      }

      const loginData = await silentLogin(loginEmail, password);

      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (hasHardware && isEnrolled) {
        const authResult = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Authenticate to login',
          fallbackLabel: 'Use Passcode',
        });

        if (!authResult.success) {
          await supabase.auth.signOut();
          throw new Error('Biometric authentication failed or cancelled.');
        }
      }
      
      await finalizeLogin(loginData);
      
    } catch (e) {
      console.error("Login Error Details:", e);
      const errMsg = e?.message || 'Invalid Credentials';
      if (errMsg.toLowerCase().includes('invalid login credentials') || errMsg.toLowerCase().includes('invalid credentials')) {
        Toast.show({
          type: 'error',
          text1: 'Login Failed',
          text2: 'Incorrect password. If you are a new user, please register first.',
          position: 'top',
          visibilityTime: 4000,
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Login Failed',
          text2: errMsg,
          position: 'top',
          visibilityTime: 3500,
        });
      }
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
          {/* Decorative circles */}
          <View style={styles.circle1} />
          <View style={styles.circle2} />

          <Animated.View style={[styles.logoWrapper, { opacity: logoAnim, transform: [{ scale: logoAnim }] }]}>
            <View style={styles.logoCard}>
              <ExpoImage
                source={globalSettings?.logo_url ? { uri: globalSettings.logo_url } : require('../../../assets/JamatLogo.png')}
                style={styles.logo}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            </View>
            <Text style={styles.orgName}>{globalSettings?.app_name || 'Jamaat E Ahle Hadees'}</Text>
            <Text style={styles.orgSubtitle}>Kurnool, Andhra Pradesh</Text>
            <Text style={styles.orgTagline}>Your trusted community platform</Text>
          </Animated.View>
        </View>

        <ScrollView
          style={styles.bottomHalf}
          contentContainerStyle={styles.bottomHalfContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to your account with Mobile Number or Email</Text>

          <View style={[styles.inputWrapper, focusedInput === 'phone' && styles.inputFocused]}>
            <Text style={styles.inputIcon}>👤</Text>
            <TextInput
              style={styles.input}
              placeholder="Mobile Number or Email"
              placeholderTextColor="#aaa"
              keyboardType="default"
              autoCapitalize="none"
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
            style={styles.forgotPasswordContainer}
            onPress={() => navigation.navigate('ForgotPassword')}
          >
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={styles.buttonText}>{loading ? 'Signing in...' : 'Login'}</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
            onPress={handleGoogleLogin}
            disabled={loading || googleLoading}
            activeOpacity={0.8}
          >
            <Ionicons name="logo-google" size={20} color="#db4437" />
            <Text style={styles.googleButtonText}>
              {googleLoading ? 'Waiting for Google...' : 'Continue with Google'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate('Register')}
            activeOpacity={0.75}
          >
            <Text style={styles.secondaryButtonText}>New here? Create an account →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

    </>
  );
}
