require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

// Supabase Client is used in routes directly, no need for global auth/db here
const { supabase } = require('./config/supabaseClient');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// OTPs are now handled via Supabase DB
// Route Imports
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const donationRoutes = require('./routes/donation');
const settingsRoutes = require('./routes/settings');
const qaRoutes = require('./routes/qa');
const paymentRoutes = require('./routes/payments');

// Rate Limiting (Egress) — keep high floor and never lock out Auth/OAuth or live Q&A polling
let cachedLimit = 5000;
let lastFetchTime = 0;

const refreshDailyLimit = async () => {
  const now = Date.now();
  if (now - lastFetchTime > 60000) { // Refresh every 1 minute
    try {
      if (supabase) {
        const { data, error } = await supabase.from('app_settings').select('value').eq('id', '1').single();
        if (!error && data && data.value && data.value.daily_api_limit) {
          const parsed = parseInt(data.value.daily_api_limit, 10);
          if (!Number.isNaN(parsed)) {
            cachedLimit = Math.max(parsed, 5000);
          }
        }
      }
      lastFetchTime = now;
    } catch (err) {
      console.error('Error fetching rate limit:', err?.message);
    }
  }
};

// Sync getter for express-rate-limit (expects number, not Promise)
const getDailyLimit = () => cachedLimit;

// Periodic refresh (fire-and-forget)
setInterval(refreshDailyLimit, 60000);
// Initial fetch
refreshDailyLimit();

const RATE_LIMIT_BYPASS_PATHS = new Set([
  '/login',
  '/register',
  '/verify-otp-register',
  '/send-otp',
  '/send-reset-otp',
  '/verify-otp',
  '/get-email-by-phone',
  '/google-callback',
  '/google-complete',
  '/google-status',
  '/complete-profile',
  '/qa/messages',
  '/qa/chats',
  '/qa/send',
  '/qa/mark-read',
]);

const apiLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 hours window
  max: getDailyLimit,
  skip: (req) => RATE_LIMIT_BYPASS_PATHS.has(req.path) || req.path.startsWith('/qa/messages/'),
  message: { error: 'Too many requests from this network. Please wait a moment and try again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiter to all API routes
app.use('/api', apiLimiter);

// Health Check route
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: '🚀 Jamait Backend is running cleanly' });
});

// Use Routes
app.use('/api', authRoutes());
app.use('/api/admin', adminRoutes());
app.use('/api/donation', donationRoutes());
app.use('/api/settings', settingsRoutes());
app.use('/api', settingsRoutes()); // Allows /api/upload-image directly as well
app.use('/api/qa', qaRoutes());
app.use('/api/payments', paymentRoutes());

// ------------------------------------------------------------------
// Server Initialization
// ------------------------------------------------------------------
const PORT = process.env.PORT || 4000;
app.listen(PORT, async () => {
  console.log(`🚀 Jamait backend running cleanly on port ${PORT}`);
});
