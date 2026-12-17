import React, { createContext, useContext, useEffect, useState, useRef, useMemo } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabaseClient';
import { API_URL } from '../config/apiConfig';
import { purgeHeavyAsyncStorageCaches } from '../services/fileCacheService';
import Toast from 'react-native-toast-message';

const AuthContext = createContext(null);

function extractOAuthPayloadFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const hashPart = url.includes('#') ? url.split('#')[1] : '';
    const queryPart = url.includes('?') ? url.split('?')[1].split('#')[0] : '';
    const parseParams = (str) => {
      const map = {};
      if (!str) return map;
      str.split('&').forEach((pair) => {
        const [k, v] = pair.split('=');
        if (k) map[decodeURIComponent(k)] = decodeURIComponent(v || '');
      });
      return map;
    };
    const hp = parseParams(hashPart);
    const qp = parseParams(queryPart);
    const error = hp.error_description || qp.error_description || hp.error || qp.error;
    if (error) {
      return { error };
    }
    const access_token = hp.access_token || qp.access_token;
    const refresh_token = hp.refresh_token || qp.refresh_token;
    const code = qp.code || hp.code;
    if (access_token && refresh_token) {
      return { access_token, refresh_token };
    }
    if (code) {
      return { code };
    }
  } catch (_) {}
  return null;
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [oauthLoading, setOauthLoading] = useState(false);
  const isAuthenticatingRef = useRef(false);
  const initialBootstrapDoneRef = useRef(false);
  const pendingOAuthStateRef = useRef(null);
  const lastHandledOAuthUrlRef = useRef(null);
  const oauthGraceTimerRef = useRef(null);
  const oauthHideTimerRef = useRef(null);

  const clearOauthTimers = () => {
    if (oauthGraceTimerRef.current) {
      clearTimeout(oauthGraceTimerRef.current);
      oauthGraceTimerRef.current = null;
    }
    if (oauthHideTimerRef.current) {
      clearTimeout(oauthHideTimerRef.current);
      oauthHideTimerRef.current = null;
    }
  };

  const finishOauthLoadingSoon = (delayMs = 200) => {
    clearOauthTimers();
    if (delayMs <= 0) {
      setOauthLoading(false);
      return;
    }
    oauthHideTimerRef.current = setTimeout(() => {
      oauthHideTimerRef.current = null;
      setOauthLoading(false);
    }, delayMs);
  };

  const applyProfileFromSession = async (session) => {
    if (!session?.user) {
      setUser(null);
      setRole(null);
      await AsyncStorage.removeItem('user_info');
      return null;
    }

    const meta = session.user.user_metadata || {};
    try {
      const { data: userDoc, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      const profile =
        !error && userDoc
          ? {
              id: session.user.id,
              email: session.user.email,
              ...userDoc,
              phone: userDoc.phone || meta.phone || '',
              occupation: userDoc.occupation || meta.occupation || '',
            }
          : {
              id: session.user.id,
              email: session.user.email,
              name: meta.name || meta.full_name || '',
              phone: meta.phone || '',
              occupation: meta.occupation || '',
              role: meta.role || 'user',
            };

      setUser(profile);
      setRole(profile.role || 'user');
      AsyncStorage.setItem('user_info', JSON.stringify(profile)).catch(() => {});
      return profile;
    } catch (e) {
      console.error('Error fetching user data', e);
      return null;
    }
  };

  useEffect(() => {
    let subscription = null;
    let urlSubscription = null;

    const handleDeepLinkUrl = async (incomingUrl) => {
      if (pendingOAuthStateRef.current) return;
      if (!incomingUrl || lastHandledOAuthUrlRef.current === incomingUrl) return;
      const payload = extractOAuthPayloadFromUrl(incomingUrl);
      if (!payload) return;
      lastHandledOAuthUrlRef.current = incomingUrl;
      if (payload.error) {
        clearOauthTimers();
        setOauthLoading(false);
        return;
      }
      clearOauthTimers();
      setOauthLoading(true);
      try {
        if (payload.access_token && payload.refresh_token) {
          await supabase.auth.setSession({
            access_token: payload.access_token,
            refresh_token: payload.refresh_token,
          });
          await refreshUserProfile();
        } else if (payload.code) {
          await supabase.auth.exchangeCodeForSession(payload.code);
          await refreshUserProfile();
        }
      } catch (err) {
        console.warn('OAuth deep-link error:', err?.message);
      } finally {
        finishOauthLoadingSoon(200);
      }
    };

    const bootstrap = async () => {
      if (!supabase) {
        initialBootstrapDoneRef.current = true;
        setInitializing(false);
        return;
      }
      try {
        await purgeHeavyAsyncStorageCaches().catch(() => {});
        const initialUrl = await Linking.getInitialURL().catch(() => null);
        if (initialUrl) {
          await handleDeepLinkUrl(initialUrl);
        }

        // Hydrate cached user immediately so navigation does not stall on boot
        const [cachedRaw, { data: { session } }] = await Promise.all([
          AsyncStorage.getItem('user_info').catch(() => null),
          supabase.auth.getSession(),
        ]);

        if (session?.user && cachedRaw) {
          try {
            const cachedUser = JSON.parse(cachedRaw);
            if (cachedUser?.id === session.user.id) {
              setUser(cachedUser);
              setRole(cachedUser.role || 'user');
              setInitializing(false);
            }
          } catch (_) {}
        }

        await applyProfileFromSession(session);
      } catch (e) {
        console.warn('Auth bootstrap warning:', e?.message);
      } finally {
        initialBootstrapDoneRef.current = true;
        setInitializing(false);
      }

      urlSubscription = Linking.addEventListener('url', (evt) => {
        handleDeepLinkUrl(evt?.url);
      });

      try {
        const authListener = supabase.auth.onAuthStateChange(async (event, newSession) => {
          // Skip redundant INITIAL_SESSION fired immediately after getSession()
          if (event === 'INITIAL_SESSION' && initialBootstrapDoneRef.current) {
            return;
          }
          await applyProfileFromSession(newSession);
        });
        subscription = authListener?.data?.subscription || null;
      } catch (listenErr) {
        console.warn('Auth listener warning:', listenErr?.message);
      }
    };

    bootstrap();

    return () => {
      clearOauthTimers();
      if (subscription && typeof subscription.unsubscribe === 'function') {
        subscription.unsubscribe();
      }
      if (urlSubscription && typeof urlSubscription.remove === 'function') {
        urlSubscription.remove();
      }
    };
  }, []);

  const refreshUserProfile = async () => {
    const [{ data: { session } }, userRes] = await Promise.all([
      supabase.auth.getSession(),
      supabase.auth.getUser().catch(() => ({ data: null })),
    ]);
    const latestUser = userRes?.data?.user || session?.user;
    if (!latestUser) return applyProfileFromSession(null);
    return applyProfileFromSession({ ...(session || {}), user: latestUser });
  };

  const startGoogleSignIn = async () => {
    const oauthState = `g_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    pendingOAuthStateRef.current = oauthState;

    // Redirect directly to jamaitapp://auth/callback on mobile so Google Sign-In
    // jumps straight back into the app without landing on Render in the browser.
    const redirectTo =
      Platform.OS === 'web'
        ? (typeof window !== 'undefined' && window.location?.origin
            ? window.location.origin
            : API_URL)
        : 'jamaitapp://auth/callback';

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      pendingOAuthStateRef.current = null;
      throw error;
    }
    if (!data?.url) {
      pendingOAuthStateRef.current = null;
      throw new Error('Could not start Google Sign-In URL.');
    }

    // Show opaque full-screen loader immediately BEFORE launching Chrome so returning
    // from Google OAuth never flashes the Login screen underneath.
    clearOauthTimers();
    setOauthLoading(true);

    try {
      await Linking.openURL(data.url);
    } catch (openErr) {
      pendingOAuthStateRef.current = null;
      clearOauthTimers();
      setOauthLoading(false);
      throw openErr;
    }

    // Wait for Android Intent / deep-link redirect OR backend HTTPS relay status OR active session
    return new Promise((resolve) => {
      let settled = false;
      let timeoutTimer = null;
      let appSub = null;
      let linkSub = null;
      let authSub = null;

      const cleanup = () => {
        if (timeoutTimer) clearTimeout(timeoutTimer);
        if (appSub && typeof appSub.remove === 'function') appSub.remove();
        if (linkSub && typeof linkSub.remove === 'function') linkSub.remove();
        if (authSub && typeof authSub.unsubscribe === 'function') authSub.unsubscribe();
        pendingOAuthStateRef.current = null;
      };

      const completeWithPayload = async (payload, rawUrl = null) => {
        if (settled || !payload) return;
        if (rawUrl && lastHandledOAuthUrlRef.current === rawUrl) return;
        if (rawUrl) lastHandledOAuthUrlRef.current = rawUrl;
        settled = true;
        cleanup();
        if (payload.error) {
          clearOauthTimers();
          setOauthLoading(false);
          resolve({ success: false, error: payload.error });
          return;
        }
        clearOauthTimers();
        setOauthLoading(true);
        try {
          if (payload.access_token && payload.refresh_token) {
            const { error: setErr } = await supabase.auth.setSession({
              access_token: payload.access_token,
              refresh_token: payload.refresh_token,
            });
            if (setErr) {
              finishOauthLoadingSoon(0);
              resolve({ success: false, error: setErr.message });
              return;
            }
          } else if (payload.code) {
            const { error: exErr } = await supabase.auth.exchangeCodeForSession(payload.code);
            if (exErr) {
              finishOauthLoadingSoon(0);
              resolve({ success: false, error: exErr.message });
              return;
            }
          }
          await refreshUserProfile();
          finishOauthLoadingSoon(380);
          resolve({ success: true });
        } catch (err) {
          finishOauthLoadingSoon(0);
          resolve({ success: false, error: err?.message || 'Session error' });
        }
      };

      linkSub = Linking.addEventListener('url', (event) => {
        const rawUrl = event?.url;
        const payload = extractOAuthPayloadFromUrl(rawUrl);
        if (payload) {
          completeWithPayload(payload, rawUrl);
        }
      });

      const listenerRes = supabase.auth.onAuthStateChange(async (_evt, sess) => {
        if (sess?.user && !settled) {
          settled = true;
          cleanup();
          clearOauthTimers();
          setOauthLoading(true);
          try {
            await applyProfileFromSession(sess);
          } finally {
            finishOauthLoadingSoon(380);
          }
          resolve({ success: true });
        }
      });
      authSub = listenerRes?.data?.subscription || null;

      appSub = AppState.addEventListener('change', async (nextState) => {
        if (nextState === 'active' && !settled) {
          // Immediately show loader when returning from Google browser before redirect finishes
          clearOauthTimers();
          setOauthLoading(true);

          const initial = await Linking.getInitialURL().catch(() => null);
          const urlPayload =
            initial && initial !== lastHandledOAuthUrlRef.current
              ? extractOAuthPayloadFromUrl(initial)
              : null;
          if (urlPayload) {
            await completeWithPayload(urlPayload, initial);
            return;
          }
          const { data: sessData } = await supabase.auth.getSession().catch(() => ({ data: null }));
          if (sessData?.session?.user && !settled) {
            settled = true;
            cleanup();
            try {
              await applyProfileFromSession(sessData.session);
            } finally {
              finishOauthLoadingSoon(380);
            }
            resolve({ success: true });
            return;
          }
          // Keep loader briefly in case intent URL arrives right after resume;
          // hide automatically if user backed out/cancelled Google Sign-In.
          oauthGraceTimerRef.current = setTimeout(() => {
            oauthGraceTimerRef.current = null;
            if (!settled) {
              setOauthLoading(false);
            }
          }, 2200);
        }
      });

      timeoutTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          clearOauthTimers();
          setOauthLoading(false);
          resolve({ success: false, cancelled: true });
        }
      }, 120000);
    });
  };

  const silentLogin = async (email, password) => {
    try {
      isAuthenticatingRef.current = true;
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;
      return { uid: data.user.id, user: data.user };
    } catch (error) {
      isAuthenticatingRef.current = false;
      throw error;
    }
  };

  const finalizeLogin = async (loginData) => {
    try {
      const supabaseUser = loginData.user;
      await applyProfileFromSession({ user: supabaseUser });
      isAuthenticatingRef.current = false;
    } catch (e) {
      isAuthenticatingRef.current = false;
      throw new Error('Failed to finalize login: ' + e.message);
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
      setUser(null);
      setRole(null);
      await AsyncStorage.removeItem('user_info');
      setTimeout(() => {
        Toast.show({
          type: 'success',
          text1: 'Logged Out',
          text2: 'You have been logged out securely.',
          position: 'top',
          visibilityTime: 3000,
        });
      }, 150);
    } catch (e) {
      console.error('Logout error:', e);
      Toast.show({
        type: 'error',
        text1: 'Logout Error',
        text2: e.message || 'Failed to logout',
      });
    }
  };

  const resetPassword = async () => {
    throw new Error('Password reset flow is handled by backend API');
  };

  const verifyRecoveryOtpAndUpdatePassword = async () => {
    throw new Error('Password reset flow is handled by backend API');
  };

  // Post-login gate for normal users missing mandatory 10-digit phone or occupation
  const needsProfileCompletion = useMemo(() => {
    if (!user || role !== 'user') return false;
    const validPhone = /^\d{10}$/.test(String(user.phone || '').trim());
    const validOccupation = Boolean(user.occupation && String(user.occupation).trim());
    return !validPhone || !validOccupation;
  }, [user, role]);

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        initializing,
        oauthLoading,
        needsProfileCompletion,
        silentLogin,
        finalizeLogin,
        startGoogleSignIn,
        refreshUserProfile,
        logout,
        resetPassword,
        verifyRecoveryOtpAndUpdatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
