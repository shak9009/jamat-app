const express = require('express');
const crypto = require('crypto');
const { supabase } = require('../config/supabaseClient');
const { verifyToken, requireAuth } = require('../middleware/authMiddleware');

/**
 * Payment Gateway routes (Razorpay-compatible) for Rukuniyat Membership.
 * Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env / Render env vars
 * to activate automated live bank-verified checkout.
 */
module.exports = function () {
  const router = express.Router();

  const getKeys = () => ({
    keyId: String(process.env.RAZORPAY_KEY_ID || '').trim(),
    keySecret: String(process.env.RAZORPAY_KEY_SECRET || '').trim(),
  });

  // Public status check so the app knows whether live Razorpay Gateway is active
  router.get('/config', async (_req, res) => {
    const { keyId, keySecret } = getKeys();
    return res.json({
      success: true,
      gateway: keyId && keySecret ? 'razorpay' : 'upi_manual',
      configured: Boolean(keyId && keySecret),
      keyId: keyId || null,
    });
  });

  // Create Razorpay order for Rukuniyat fee
  router.post('/rukuniyat/create-order', verifyToken, requireAuth, async (req, res) => {
    try {
      const { keyId, keySecret } = getKeys();
      if (!keyId || !keySecret) {
        return res.status(503).json({
          success: false,
          error: 'Live payment gateway keys are not configured yet on the server.',
          gateway: 'upi_manual',
        });
      }

      // Check duplicate registration for this user first
      const { data: existing } = await supabase
        .from('rukuniyat_applications')
        .select('id')
        .eq('user_id', req.user.id)
        .limit(1);
      if (existing && existing.length > 0) {
        return res.status(409).json({
          success: false,
          error: 'You have already completed your Rukuniyat registration.',
        });
      }

      // Read authoritative fee set by Master Admin (strictly paid, minimum Rs.1)
      const { data: cfgRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_config')
        .maybeSingle();
      const feeInr = Math.max(1, Number(cfgRow?.value?.fee) || 100);
      const amountPaise = Math.round(feeInr * 100);

      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: `rkn_${String(req.user.id).slice(0, 8)}_${Date.now()}`,
          notes: {
            purpose: 'Rukuniyat Membership',
            user_id: String(req.user.id),
          },
        }),
      });
      const order = await rzpRes.json();
      if (!rzpRes.ok || !order?.id) {
        return res.status(502).json({
          success: false,
          error: order?.error?.description || 'Failed to create payment order.',
        });
      }

      return res.json({
        success: true,
        keyId,
        orderId: order.id,
        amount: order.amount,
        amountInr: feeInr,
        currency: order.currency || 'INR',
      });
    } catch (err) {
      console.error('Create payment order error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Verify Razorpay signature and mark Rukuniyat record PAID & APPROVED
  router.post('/rukuniyat/verify', verifyToken, requireAuth, async (req, res) => {
    try {
      const { keySecret } = getKeys();
      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        application_id,
      } = req.body || {};

      if (!keySecret) {
        return res.status(503).json({
          success: false,
          error: 'Payment gateway secret is not configured on the server.',
        });
      }
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({
          success: false,
          error: 'Missing payment verification fields.',
        });
      }

      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      if (expected !== razorpay_signature) {
        return res.status(400).json({
          success: false,
          error: 'Invalid payment signature.',
        });
      }

      if (application_id) {
        await supabase
          .from('rukuniyat_applications')
          .update({
            payment_status: 'paid',
            payment_ref: razorpay_payment_id,
            status: 'approved',
            updated_at: new Date().toISOString(),
          })
          .eq('id', application_id)
          .eq('user_id', req.user.id);
      }

      return res.json({
        success: true,
        verified: true,
        paymentId: razorpay_payment_id,
        paymentStatus: 'paid',
        status: 'approved',
      });
    } catch (err) {
      console.error('Verify payment error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
};
