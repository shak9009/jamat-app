const express = require('express');
const crypto = require('crypto');
const { supabase } = require('../config/supabaseClient');
const { sendResetOtpEmail } = require('../services/emailService');

const GOOGLE_OAUTH_STATES = new Map();

function pruneOAuthStates() {
  const cutoff = Date.now() - 5 * 60 * 1000;
  for (const [k, v] of GOOGLE_OAUTH_STATES.entries()) {
    if (!v || v.createdAt < cutoff) {
      GOOGLE_OAUTH_STATES.delete(k);
    }
  }
}

module.exports = function() {
  const router = express.Router();

  // Retry users upsert without `occupation` if live schema hasn't added that column yet
  async function upsertUserWithFallback(row) {
    const { error } = await supabase.from('users').upsert(row);
    if (!error) return null;
    const isMissingOccupation =
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      /occupation/i.test(error.message || '');
    if (isMissingOccupation && Object.prototype.hasOwnProperty.call(row, 'occupation')) {
      const { occupation: _omitted, ...fallbackRow } = row;
      const { error: retryErr } = await supabase.from('users').upsert(fallbackRow);
      return retryErr || null;
    }
    return error;
  }

  // ------------------------------------------------------------------
  // API: Google OAuth Callback Relay (supports implicit tokens + PKCE code + Android Intent bounce)
  // ------------------------------------------------------------------
  router.get('/google-callback', (req, res) => {
    const state = String(req.query.state || '').replace(/[^a-zA-Z0-9_-]/g, '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Returning to Jamait App...</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f4f9f5; color: #0a3d1f; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; text-align: center; }
    .card { background: #fff; border-radius: 18px; padding: 28px 22px; max-width: 360px; width: 100%; box-shadow: 0 6px 24px rgba(0,0,0,0.08); border: 1px solid #d7e7dc; }
    h2 { margin: 0 0 10px; font-size: 20px; }
    p { margin: 0 0 18px; color: #555; font-size: 14px; line-height: 1.5; }
    .btn { display: none; background: #1b6b3c; color: #fff; text-decoration: none; font-weight: 700; padding: 13px 20px; border-radius: 12px; font-size: 15px; }
  </style>
</head>
<body>
  <div class="card">
    <h2 id="title">Returning to Jamait App...</h2>
    <p id="desc">Completing Google Sign-In automatically.</p>
    <a id="openBtn" class="btn" href="jamaitapp://auth/callback">Open Jamait App</a>
  </div>
  <script>
    (function () {
      var hash = window.location.hash ? window.location.hash.substring(1) : '';
      var query = window.location.search ? window.location.search.substring(1) : '';
      var hashParams = new URLSearchParams(hash);
      var queryParams = new URLSearchParams(query);
      var accessToken = hashParams.get('access_token') || queryParams.get('access_token');
      var refreshToken = hashParams.get('refresh_token') || queryParams.get('refresh_token');
      var code = queryParams.get('code') || hashParams.get('code');
      var err = hashParams.get('error_description') || queryParams.get('error_description') || hashParams.get('error') || queryParams.get('error');
      var state = ${JSON.stringify(state)};

      function buildQuerySuffix() {
        if (accessToken && refreshToken) {
          return '?access_token=' + encodeURIComponent(accessToken) + '&refresh_token=' + encodeURIComponent(refreshToken);
        }
        if (code) {
          return '?code=' + encodeURIComponent(code);
        }
        if (err) {
          return '?error=' + encodeURIComponent(err);
        }
        return '';
      }

      function buildDeepLink(useIntent) {
        var suffix = buildQuerySuffix();
        if (useIntent) {
          return 'intent://auth/callback' + suffix + '#Intent;scheme=jamaitapp;package=com.jamaitapp.app;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end';
        }
        return 'jamaitapp://auth/callback' + suffix;
      }

      function redirectToApp() {
        var isAndroid = /Android/i.test(navigator.userAgent || '');
        var primaryUrl = buildDeepLink(false);
        var intentUrl = buildDeepLink(true);
        var openBtn = document.getElementById('openBtn');
        openBtn.href = isAndroid ? intentUrl : primaryUrl;
        openBtn.onclick = function (e) {
          if (isAndroid) {
            e.preventDefault();
            try {
              window.location.href = primaryUrl;
            } catch (_) {}
            setTimeout(function () {
              try {
                window.location.href = intentUrl;
              } catch (_) {}
            }, 200);
          }
        };
        openBtn.style.display = 'inline-block';

        try {
          window.location.replace(primaryUrl);
        } catch (_) {}
        if (isAndroid) {
          setTimeout(function () {
            try { window.location.replace(intentUrl); } catch (_) {}
          }, 250);
        }
        setTimeout(function () {
          try { window.close(); } catch (_) {}
        }, 700);
      }

      if (err) {
        document.getElementById('title').textContent = 'Google Sign-In Issue';
        document.getElementById('desc').textContent = err;
        if (state) {
          fetch('/api/google-complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: state, error: err }),
            keepalive: true
          }).catch(function () {});
        }
        redirectToApp();
        return;
      }

      if ((accessToken && refreshToken) || code) {
        if (state) {
          var bodyStr = JSON.stringify({
            state: state,
            access_token: accessToken || null,
            refresh_token: refreshToken || null,
            code: code || null
          });
          try {
            if (navigator.sendBeacon) {
              var blob = new Blob([bodyStr], { type: 'application/json' });
              navigator.sendBeacon('/api/google-complete', blob);
            }
          } catch (_) {}
          fetch('/api/google-complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyStr,
            keepalive: true
          }).catch(function () {});
        }
        document.getElementById('title').textContent = 'Google Sign-In Successful!';
        document.getElementById('desc').textContent = 'Opening Jamait App automatically... If it does not open, tap Open Jamait App or switch back to the app.';
        redirectToApp();
      } else {
        document.getElementById('title').textContent = 'No Login Session Found';
        document.getElementById('desc').textContent = 'Tap below to return to Jamait App and retry.';
        document.getElementById('openBtn').style.display = 'inline-block';
      }
    })();
  </script>
</body>
</html>`);
  });

  router.post('/google-complete', (req, res) => {
    const { state, access_token, refresh_token, code, error } = req.body || {};
    if (!state || (!error && !code && (!access_token || !refresh_token))) {
      return res.status(400).json({ error: 'Invalid OAuth payload' });
    }
    pruneOAuthStates();
    GOOGLE_OAUTH_STATES.set(String(state), {
      access_token: access_token || null,
      refresh_token: refresh_token || null,
      code: code || null,
      error: error || null,
      createdAt: Date.now(),
    });
    res.json({ success: true });
  });

  router.get('/google-status', (req, res) => {
    const state = String(req.query.state || '');
    pruneOAuthStates();
    const hit = GOOGLE_OAUTH_STATES.get(state);
    if (!hit) {
      return res.json({ ready: false });
    }
    GOOGLE_OAUTH_STATES.delete(state);
    res.json({
      ready: true,
      access_token: hit.access_token,
      refresh_token: hit.refresh_token,
      code: hit.code,
      error: hit.error,
    });
  });

  // ------------------------------------------------------------------
  // API: Complete Profile After Login (Phone & Occupation mandatory, Email optional)
  // ------------------------------------------------------------------
  router.post('/complete-profile', async (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.split(' ')[1] : null;
    if (!token) return res.status(401).json({ error: 'Missing authorization token' });

    const { name, phone, occupation, email } = req.body || {};
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    const cleanOccupation = String(occupation || '').trim();
    const cleanName = String(name || '').trim();
    const cleanEmail = email && String(email).trim() ? String(email).trim().toLowerCase() : null;

    if (!cleanName) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number is mandatory.' });
    }
    if (!cleanOccupation) {
      return res.status(400).json({ error: 'Occupation is mandatory.' });
    }

    try {
      const { data: userData, error: userErr } = await supabase.auth.getUser(token);
      if (userErr || !userData?.user) {
        return res.status(401).json({ error: 'Invalid or expired session' });
      }
      const uid = userData.user.id;

      // Check phone uniqueness excluding current user
      const { data: existingPhone } = await supabase
        .from('users')
        .select('id')
        .eq('phone', cleanPhone)
        .neq('id', uid)
        .limit(1);

      if (existingPhone && existingPhone.length > 0) {
        return res.status(400).json({ error: 'This mobile number is already linked to another account.' });
      }

      const { data: existingRow } = await supabase
        .from('users')
        .select('role, email')
        .eq('id', uid)
        .maybeSingle();

      const resolvedEmail =
        cleanEmail ||
        existingRow?.email ||
        userData.user.email ||
        `${cleanPhone}@phone.jamaitapp.local`;

      const upsertErr = await upsertUserWithFallback({
        id: uid,
        name: cleanName,
        phone: cleanPhone,
        occupation: cleanOccupation,
        email: resolvedEmail,
        role: existingRow?.role || userData.user.user_metadata?.role || 'user',
      });

      if (upsertErr) throw upsertErr;

      try {
        await supabase.auth.admin.updateUserById(uid, {
          user_metadata: {
            ...(userData.user.user_metadata || {}),
            name: cleanName,
            phone: cleanPhone,
            occupation: cleanOccupation,
          },
        });
      } catch (_) {}

      res.json({ success: true });
    } catch (err) {
      console.error('Complete profile error:', err);
      res.status(500).json({ error: err.message || 'Failed to save profile details.' });
    }
  });

  // ------------------------------------------------------------------
  // API: Send OTP
  // ------------------------------------------------------------------
  router.post('/send-otp', async (req, res) => {
    const { phone, email } = req.body;
    if (!phone || phone.length < 10) {
      return res.status(400).json({ error: 'Valid phone number is required' });
    }

    try {
      const { data: phoneQuery } = await supabase.from('users').select('id').eq('phone', phone).limit(1);
      if (phoneQuery && phoneQuery.length > 0) {
        return res.status(400).json({ error: 'This phone number is already registered. Please login.' });
      }

      if (email) {
        const { data: emailQuery } = await supabase.from('users').select('id').eq('email', email.toLowerCase().trim()).limit(1);
        if (emailQuery && emailQuery.length > 0) {
          return res.status(400).json({ error: 'This email address is already registered.' });
        }
      }

      if (req.body.aadhaar) {
        const { data: aadhaarQuery } = await supabase.from('users').select('id').eq('aadhaar', req.body.aadhaar.trim()).limit(1);
        if (aadhaarQuery && aadhaarQuery.length > 0) {
          return res.status(400).json({ error: 'This Aadhaar number is already registered.' });
        }
      }
    } catch (err) {
      console.error('Error checking existing user:', err);
    }

    // Cryptographically secure 6-digit OTP
    const otp = (crypto.randomInt(0, 1000000)).toString().padStart(6, '0');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    
    // Save OTP to DB
    await supabase.from('otps').delete().eq('phone', phone); // Clear old OTPs
    await supabase.from('otps').insert([{ phone, otp, expires_at: expiresAt }]);

    console.log('\n=============================================');
    console.log(`📱 DUMMY OTP FOR ${phone} IS: ${otp}`);
    console.log('=============================================\n');

    res.json({ success: true, message: 'OTP sent successfully' });
  });

  // ------------------------------------------------------------------
  // API: Send OTP for Password Reset (Email or Phone)
  // ------------------------------------------------------------------
  router.post('/send-reset-otp', async (req, res) => {
    const { email, phone } = req.body;
    const target = (email || phone || '').toLowerCase().trim();

    if (!target) {
      return res.status(400).json({ error: 'Valid registered email address is required' });
    }

    try {
      let query = supabase.from('users').select('*');
      if (email) {
        query = query.eq('email', email.toLowerCase().trim());
      } else {
        query = query.eq('phone', phone.trim());
      }
      const { data: users, error } = await query.limit(1);

      if (error || !users || users.length === 0) {
        return res.status(400).json({ error: 'This email address is not registered. Please check and try again.' });
      }

      const existingUser = users[0];

      if (existingUser.role === 'master_admin') {
        return res.status(403).json({ error: 'Master Admin password cannot be reset via the app.' });
      }

      // Cryptographically secure 6-digit OTP
      const otp = (crypto.randomInt(0, 1000000)).toString().padStart(6, '0');
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      
      // Save OTP to DB (keyed on target email or phone)
      await supabase.from('otps').delete().eq('phone', target);
      if (existingUser.email && existingUser.email !== target) {
        await supabase.from('otps').delete().eq('phone', existingUser.email);
      }
      if (existingUser.phone && existingUser.phone !== target) {
        await supabase.from('otps').delete().eq('phone', existingUser.phone);
      }

      await supabase.from('otps').insert([{ phone: target, otp, expires_at: expiresAt }]);

      // 1. Deliver 6-digit OTP directly to user's inbox via Email Service (Nodemailer / Resend)
      const emailResult = await sendResetOtpEmail({
        toEmail: existingUser.email || target,
        otp,
        userName: existingUser.name,
      });

      res.json({
        success: true,
        message: 'Password reset code has been sent to your email.',
        role: existingUser.role,
        email: existingUser.email,
        emailSent: emailResult.success,
        smtpConfigured: !emailResult.notConfigured,
      });
    } catch (err) {
      console.error('Send reset OTP error:', err);
      return res.status(500).json({ error: 'Failed to send password reset code' });
    }
  });

  // ------------------------------------------------------------------
  // API: Admin Request Password Reset (Uploads image)
  // ------------------------------------------------------------------
  router.post('/admin-request-password-reset', async (req, res) => {
    const { phone, email, base64Image, message } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: 'Email address is required.' });
    }

    try {
      let finalPhone = phone;
      if (!finalPhone) {
        try {
          const { data: u } = await supabase.from('users').select('phone').eq('email', email.toLowerCase().trim()).maybeSingle();
          finalPhone = u?.phone || '';
        } catch (_) {}
      }

      let publicUrl = null;
      if (base64Image) {
        try {
          const buffer = Buffer.from(base64Image, 'base64');
          const fileExt = 'jpeg';
          const fileName = `adminpwdreq-${Date.now()}.${fileExt}`;
          const filePath = `requests/${fileName}`;

          const { error: uploadError } = await supabase.storage
            .from('images')
            .upload(filePath, buffer, {
              contentType: 'image/jpeg',
              upsert: true
            });

          if (!uploadError) {
            const { data: publicUrlData } = supabase.storage.from('images').getPublicUrl(filePath);
            publicUrl = publicUrlData?.publicUrl || null;
          }
        } catch (uploadErr) {
          console.warn('Image upload error:', uploadErr?.message);
        }
      }

      const { error: insertError } = await supabase.from('admin_password_requests').insert([{
        email: email.toLowerCase().trim(),
        phone: finalPhone || 'N/A',
        photo_url: publicUrl,
        message: message || 'Admin password reset request',
        request_type: 'password_reset',
        status: 'pending'
      }]);

      if (insertError) throw insertError;

      res.json({ success: true, message: 'Password reset request submitted successfully.' });
    } catch (err) {
      console.error('Admin Password Request Error:', err);
      res.status(500).json({ error: 'Failed to submit password reset request.' });
    }
  });

  // ------------------------------------------------------------------
  // API: Direct Register (No OTP Required; Email is optional)
  // ------------------------------------------------------------------
  router.post('/register', async (req, res) => {
    const { phone, name, email, aadhaar, password, occupation } = req.body;

    if (!phone || !name || !aadhaar || !password || !occupation || !occupation.trim()) {
      return res.status(400).json({ error: 'Name, Mobile Number, Aadhaar, Occupation, and Password are required' });
    }

    const cleanEmail = email && String(email).trim()
      ? String(email).trim().toLowerCase()
      : `${phone.trim()}@phone.jamaitapp.local`;

    try {
      // Check phone existence
      const { data: phoneQuery } = await supabase.from('users').select('id').eq('phone', phone.trim()).limit(1);
      if (phoneQuery && phoneQuery.length > 0) {
        return res.status(400).json({ error: 'This phone number is already registered. Please login.' });
      }

      // Check real email existence if provided
      if (email && String(email).trim()) {
        const { data: emailQuery } = await supabase.from('users').select('id').eq('email', cleanEmail).limit(1);
        if (emailQuery && emailQuery.length > 0) {
          return res.status(400).json({ error: 'This email address is already registered. Please login.' });
        }
      }

      // Check aadhaar existence
      if (aadhaar) {
        const { data: aadhaarQuery } = await supabase.from('users').select('id').eq('aadhaar', aadhaar.trim()).limit(1);
        if (aadhaarQuery && aadhaarQuery.length > 0) {
          return res.status(400).json({ error: 'This Aadhaar number is already registered.' });
        }
      }

      // Create Supabase Auth user
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: cleanEmail,
        password: password,
        email_confirm: true,
        user_metadata: {
          name: name.trim(),
          phone: phone.trim(),
          aadhaar: aadhaar.trim(),
          occupation: occupation.trim(),
          role: 'user'
        }
      });

      if (authError) {
        if (authError.message.includes('already registered') || authError.status === 422) {
          return res.status(400).json({ error: 'This account is already registered. Please login.' });
        }
        throw authError;
      }

      // Sync into public.users table
      try {
        const syncErr = await upsertUserWithFallback({
          id: authData.user.id,
          name: name.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          aadhaar: aadhaar.trim(),
          occupation: occupation.trim(),
          role: 'user'
        });
        if (syncErr) console.warn('public.users sync error:', syncErr.message);
      } catch (upsertErr) {
        console.warn('public.users upsert error:', upsertErr.message);
      }

      res.json({ success: true, message: 'Registration successful' });

    } catch (err) {
      console.error('Direct Registration Error:', err);
      res.status(500).json({ error: err.message || 'Internal server error during registration' });
    }
  });

  // ------------------------------------------------------------------
  // API: Verify OTP & Register
  // ------------------------------------------------------------------
  router.post('/verify-otp-register', async (req, res) => {
    const { phone, otp, name, email, aadhaar, password, occupation } = req.body;
    
    if (!phone || !otp || !name || !email || !aadhaar || !password || !occupation || !occupation.trim()) {
      return res.status(400).json({ error: 'All fields including Occupation are required' });
    }

    const { data: record, error: otpError } = await supabase.from('otps').select('*').eq('phone', phone).single();
    
    if (otpError || !record || new Date() > new Date(record.expires_at) || String(record.otp).trim() !== String(otp).trim()) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: email.toLowerCase().trim(),
        password: password,
        email_confirm: true,
        user_metadata: {
          name: name.trim(),
          phone: phone.trim(),
          aadhaar: aadhaar.trim(),
          occupation: occupation.trim(),
          role: 'user'
        }
      });

      if (authError) {
        if (authError.message.includes('already registered') || authError.status === 422) {
          return res.status(400).json({ error: 'This email address is already registered. Please login or use a different email.' });
        }
        throw authError;
      }

      // Sync into public.users table (try with occupation first, fallback if schema cache hasn't refreshed)
      try {
        const syncErr = await upsertUserWithFallback({
          id: authData.user.id,
          name: name.trim(),
          email: email.toLowerCase().trim(),
          phone: phone.trim(),
          aadhaar: aadhaar.trim(),
          occupation: occupation.trim(),
          role: 'user'
        });
        if (syncErr) console.warn('public.users sync error:', syncErr.message);
      } catch (upsertErr) {
        console.warn('public.users upsert error:', upsertErr.message);
      }

      // Clear OTP from DB
      await supabase.from('otps').delete().eq('phone', phone);
      res.json({ success: true, message: 'Registration successful' });

    } catch (err) {
      console.error('Registration Error:', err);
      res.status(500).json({ error: 'Internal server error during registration' });
    }
  });

  // ------------------------------------------------------------------
  // API: Get Email By Phone (For Login Flow)
  // ------------------------------------------------------------------
  router.post('/get-email-by-phone', async (req, res) => {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'Phone number is required' });

    try {
      const { data: users, error } = await supabase.from('users').select('email').eq('phone', phone).limit(1);

      if (error || !users || users.length === 0) {
        return res.status(404).json({ error: 'No user found with this phone number' });
      }

      res.json({ email: users[0].email });
    } catch (err) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ------------------------------------------------------------------
  // API: Forgot Password Verify OTP & Reset (Email or Phone)
  // ------------------------------------------------------------------
  router.post('/verify-otp', async (req, res) => {
    const { email, phone, otp, newPassword } = req.body;
    const target = (email || phone || '').toLowerCase().trim();

    if (!target || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, OTP code, and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    // Check OTP record in DB
    const { data: record, error: otpError } = await supabase.from('otps').select('*').eq('phone', target).single();

    if (otpError || !record || new Date() > new Date(record.expires_at) || String(record.otp).trim() !== String(otp).trim()) {
      return res.status(400).json({ error: 'Invalid or expired OTP code. Please check your email and try again.' });
    }

    try {
      let query = supabase.from('users').select('id');
      if (email) {
        query = query.eq('email', email.toLowerCase().trim());
      } else {
        query = query.eq('phone', phone.trim());
      }
      const { data: users, error } = await query.limit(1);

      if (error || !users || users.length === 0) {
        return res.status(404).json({ error: 'No user found with this account' });
      }

      const uid = users[0].id;

      const { error: updateError } = await supabase.auth.admin.updateUserById(uid, { password: newPassword });

      if (updateError) throw updateError;

      await supabase.from('otps').delete().eq('phone', target);
      res.json({ success: true, message: 'Password reset successfully' });
    } catch (err) {
      console.error('Password Reset Error:', err);
      res.status(500).json({ error: 'Internal server error while resetting password' });
    }
  });

  // ------------------------------------------------------------------
  // API: Get User Requests
  // ------------------------------------------------------------------
  router.get('/my-requests', async (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.split(' ')[1] : null;
    if (!token) return res.status(401).json({ error: 'Missing token' });
    
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser(token);
      if (userError) throw userError;
      
      const uid = userData.user.id;
      
      const { data, error } = await supabase.from('admin_password_requests')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      
      res.json(data);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // ------------------------------------------------------------------
  // API: Login (For Web/App passing email/password instead of direct Supabase login)
  // Note: Direct Supabase login is preferred in the frontend, but we keep this for compatibility.
  // ------------------------------------------------------------------
  router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      
      if (error) throw error;

      let userProfile = { role: 'user' }; 
      const { data: userDoc } = await supabase.from('users').select('*').eq('id', data.user.id).single();
      
      if (userDoc) {
        userProfile = userDoc;
      }

      res.json({ success: true, token: data.session.access_token, uid: data.user.id, user: userProfile });
    } catch (err) {
      console.error('Login error:', err);
      res.status(401).json({ error: 'Invalid credentials' });
    }
  });

  return router;
};
