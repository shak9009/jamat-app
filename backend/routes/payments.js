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

  // Complete payment on an existing PENDING Rukuniyat application -> unlocks APPROVED
  router.post('/rukuniyat/complete-pending', verifyToken, requireAuth, async (req, res) => {
    try {
      const { application_id, payment_ref } = req.body || {};
      const cleanRef = String(payment_ref || '').trim();
      if (!application_id) {
        return res.status(400).json({ success: false, error: 'application_id is required.' });
      }
      if (cleanRef.length < 6) {
        return res.status(400).json({
          success: false,
          error: 'Valid Transaction / UTR Reference ID (min 6 chars) is required before approval.',
        });
      }

      // Verify ownership
      const { data: existing, error: fetchErr } = await supabase
        .from('rukuniyat_applications')
        .select('*')
        .eq('id', application_id)
        .eq('user_id', req.user.id)
        .maybeSingle();

      if (fetchErr || !existing) {
        return res.status(404).json({ success: false, error: 'Application not found.' });
      }

      // Read authoritative fee set by Master Admin
      const { data: cfgRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_config')
        .maybeSingle();
      const feeInr = Math.max(1, Number(cfgRow?.value?.fee) || 100);

      const { data: updated, error: updErr } = await supabase
        .from('rukuniyat_applications')
        .update({
          payment_status: 'paid',
          payment_amount: feeInr,
          payment_ref: cleanRef,
          status: 'approved',
          updated_at: new Date().toISOString(),
        })
        .eq('id', application_id)
        .eq('user_id', req.user.id)
        .select()
        .single();

      if (updErr) {
        const msg = String(updErr.message || '').toLowerCase();
        if (updErr.code === 'PGRST204' || updErr.code === '42703' || msg.includes('column')) {
          const { data: fallbackUpdated, error: fbErr } = await supabase
            .from('rukuniyat_applications')
            .update({ status: 'approved', updated_at: new Date().toISOString() })
            .eq('id', application_id)
            .eq('user_id', req.user.id)
            .select()
            .single();
          if (fbErr) throw fbErr;
          return res.json({
            success: true,
            record: {
              ...fallbackUpdated,
              payment_status: 'paid',
              payment_amount: feeInr,
              payment_ref: cleanRef,
            },
          });
        }
        throw updErr;
      }

      return res.json({ success: true, record: updated });
    } catch (err) {
      console.error('Complete pending payment error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Allow user to edit ONLY Name, Phone, Aadhaar, Door No., Area, Photo when Master Admin enabled edit
  router.put('/rukuniyat/edit-own', verifyToken, requireAuth, async (req, res) => {
    try {
      const { application_id, name, phone, aadhaar, door_no, area, photo_url } = req.body || {};
      if (!application_id) {
        return res.status(400).json({ success: false, error: 'application_id is required.' });
      }

      const { data: existing, error: fetchErr } = await supabase
        .from('rukuniyat_applications')
        .select('*')
        .eq('id', application_id)
        .eq('user_id', req.user.id)
        .maybeSingle();

      if (fetchErr || !existing) {
        return res.status(404).json({ success: false, error: 'Application not found.' });
      }

      // Check edit permission from DB column OR cross-device app_settings map
      const { data: grantRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_edit_grants')
        .maybeSingle();
      const grantsMap =
        grantRow?.value && typeof grantRow.value === 'object' ? { ...grantRow.value } : {};
      const allowed = Boolean(existing.edit_enabled) || Boolean(grantsMap[application_id]);

      if (!allowed) {
        return res.status(403).json({
          success: false,
          error: 'Editing is locked. Please ask Master Admin to enable editing for your application.',
        });
      }

      const cleanName = String(name || '').trim();
      const cleanPhone = String(phone || '').replace(/\D/g, '');
      const cleanAadhaar = String(aadhaar || '').replace(/\D/g, '');
      const cleanDoor = String(door_no || '').trim();
      const cleanArea = String(area || '').trim();

      if (cleanName.length < 2) {
        return res.status(400).json({ success: false, error: 'Valid full name is required.' });
      }
      if (cleanPhone.length !== 10) {
        return res.status(400).json({ success: false, error: 'Enter a 10-digit mobile number.' });
      }
      if (cleanAadhaar.length !== 12) {
        return res.status(400).json({ success: false, error: 'Enter a 12-digit Aadhaar number.' });
      }
      if (!cleanDoor || !cleanArea) {
        return res.status(400).json({ success: false, error: 'Door No. and Area are required.' });
      }

      // STRICTLY do NOT modify payment_status, payment_amount, payment_ref, status, or user_id!
      const updatePayload = {
        name: cleanName,
        phone: cleanPhone,
        aadhaar: cleanAadhaar,
        door_no: cleanDoor,
        area: cleanArea,
        edit_enabled: false,
        updated_at: new Date().toISOString(),
      };
      if (photo_url !== undefined && photo_url !== null) {
        updatePayload.photo_url = photo_url;
      }

      let { data: updated, error: updErr } = await supabase
        .from('rukuniyat_applications')
        .update(updatePayload)
        .eq('id', application_id)
        .eq('user_id', req.user.id)
        .select()
        .single();

      if (updErr) {
        const msg = String(updErr.message || '').toLowerCase();
        if (updErr.code === 'PGRST204' || updErr.code === '42703' || msg.includes('column')) {
          const safeBase = {
            name: cleanName,
            phone: cleanPhone,
            aadhaar: cleanAadhaar,
            door_no: cleanDoor,
            area: cleanArea,
            updated_at: updatePayload.updated_at,
          };
          const retry = await supabase
            .from('rukuniyat_applications')
            .update(safeBase)
            .eq('id', application_id)
            .eq('user_id', req.user.id)
            .select()
            .single();
          updated = retry.data;
          updErr = retry.error;
        }
      }
      if (updErr) throw updErr;

      // Consume the one-time edit grant in app_settings too
      if (grantsMap[application_id]) {
        delete grantsMap[application_id];
        await supabase.from('app_settings').upsert(
          {
            id: 'rukuniyat_edit_grants',
            value: grantsMap,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      }

      return res.json({
        success: true,
        record: { ...updated, edit_enabled: false },
      });
    } catch (err) {
      console.error('Edit own Rukuniyat error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
};
