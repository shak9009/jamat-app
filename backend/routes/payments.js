const express = require('express');
const { supabase } = require('../config/supabaseClient');
const { verifyToken, requireAuth } = require('../middleware/authMiddleware');

const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
const AADHAAR_RE = /^\d{12}$/;

/**
 * Rukuniyat offline fee collection & edit routes.
 * Online payment gateways are disabled per Jamat workflow:
 *   1. Musalli registers under their Masjid (starts PENDING).
 *   2. Masjid Admin (for their own assigned masjid) or Master Admin collects
 *      offline cash and calls POST /api/payments/rukuniyat/mark-paid.
 *   3. Only then does the member's Identity Card flip from PENDING to PAID.
 */
module.exports = function () {
  const router = express.Router();

  // Offline-only config response (kept for backward compatibility with older app bundles)
  router.get('/config', async (_req, res) => {
    return res.json({
      success: true,
      gateway: 'offline_masjid',
      offlineOnly: true,
      configured: false,
      keyId: null,
    });
  });

  // Masjid Admin: reliably fetch ALL Rukuniyat Musallis for their own assigned Masjid
  // (Uses service-role after strictly checking public.users.assigned_masjid_id so RLS never hides rows!)
  router.get('/rukuniyat/my-masjid', verifyToken, requireAuth, async (req, res) => {
    try {
      const { data: actor, error: actorErr } = await supabase
        .from('users')
        .select('id, role, assigned_masjid_id')
        .eq('id', req.user.id)
        .maybeSingle();
      if (actorErr || !actor) {
        return res.status(403).json({ success: false, error: 'User profile not found.' });
      }
      if (String(actor.role || '').toLowerCase() !== 'admin') {
        return res.status(403).json({ success: false, error: 'Masjid Admin access required.' });
      }
      if (!actor.assigned_masjid_id) {
        return res.json({ success: true, masjidId: null, records: [], pendingCount: 0 });
      }

      const { data, error } = await supabase
        .from('rukuniyat_applications')
        .select('*')
        .eq('masjid_id', actor.assigned_masjid_id)
        .order('created_at', { ascending: false })
        .limit(250);
      if (error) throw error;

      const list = Array.isArray(data) ? data : [];
      const pendingCount = list.filter((r) => {
        const ps = String(r?.payment_status || '').toLowerCase();
        return ps !== 'paid' && ps !== 'completed';
      }).length;

      return res.json({
        success: true,
        masjidId: actor.assigned_masjid_id,
        records: list,
        pendingCount,
      });
    } catch (err) {
      console.error('Fetch my-masjid Rukuniyat error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Masjid Admin (own assigned masjid only) or Master Admin marks offline cash payment PAID
  router.post('/rukuniyat/mark-paid', verifyToken, requireAuth, async (req, res) => {
    try {
      const { application_id } = req.body || {};
      if (!application_id) {
        return res.status(400).json({ success: false, error: 'application_id is required.' });
      }

      const { data: actor, error: actorErr } = await supabase
        .from('users')
        .select('id, role, assigned_masjid_id')
        .eq('id', req.user.id)
        .maybeSingle();
      if (actorErr || !actor) {
        return res.status(403).json({ success: false, error: 'User profile not found.' });
      }

      const actorRole = String(actor.role || '').toLowerCase();
      if (actorRole !== 'master_admin' && actorRole !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Only Masjid Admin or Master Admin can mark offline payment as PAID.',
        });
      }

      const { data: existing, error: fetchErr } = await supabase
        .from('rukuniyat_applications')
        .select('*')
        .eq('id', application_id)
        .maybeSingle();
      if (fetchErr || !existing) {
        return res.status(404).json({ success: false, error: 'Application not found.' });
      }

      // Check masjid ownership for regular Masjid Admin (also check fallback meta map!)
      let rowMasjidId = existing.masjid_id || null;
      if (!rowMasjidId) {
        const { data: metaRow } = await supabase
          .from('app_settings')
          .select('value')
          .eq('id', 'rukuniyat_meta_map')
          .maybeSingle();
        rowMasjidId = metaRow?.value?.[application_id]?.masjid_id || null;
      }

      if (actorRole === 'admin') {
        if (!actor.assigned_masjid_id || String(actor.assigned_masjid_id) !== String(rowMasjidId || '')) {
          return res.status(403).json({
            success: false,
            error: 'You can mark PAID only for Musallis of your own assigned Masjid.',
          });
        }
      }

      const { data: cfgRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_config')
        .maybeSingle();
      const feeInr = Math.max(1, Number(cfgRow?.value?.fee) || 100);
      const nowIso = new Date().toISOString();

      let { data: updated, error: updErr } = await supabase
        .from('rukuniyat_applications')
        .update({
          payment_status: 'paid',
          payment_amount: existing.payment_amount || feeInr,
          payment_ref: 'OFFLINE_CASH_ADMIN',
          status: 'approved',
          paid_by: actor.id,
          paid_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', application_id)
        .select()
        .single();

      if (updErr) {
        const msg = String(updErr.message || '').toLowerCase();
        if (updErr.code === 'PGRST204' || updErr.code === '42703' || msg.includes('column')) {
          const retry = await supabase
            .from('rukuniyat_applications')
            .update({ status: 'approved', updated_at: nowIso })
            .eq('id', application_id)
            .select()
            .single();
          if (retry.error) throw retry.error;
          updated = retry.data;
        } else {
          throw updErr;
        }
      }

      // Mirror paid status in rukuniyat_meta_map for fallback compatibility before v5 SQL
      try {
        const { data: metaRow } = await supabase
          .from('app_settings')
          .select('value')
          .eq('id', 'rukuniyat_meta_map')
          .maybeSingle();
        const metaMap =
          metaRow?.value && typeof metaRow.value === 'object' ? { ...metaRow.value } : {};
        metaMap[application_id] = {
          ...(metaMap[application_id] || {}),
          payment_status: 'paid',
          payment_amount: existing.payment_amount || feeInr,
          payment_ref: 'OFFLINE_CASH_ADMIN',
          paid_by: actor.id,
          paid_at: nowIso,
        };
        await supabase.from('app_settings').upsert(
          { id: 'rukuniyat_meta_map', value: metaMap, updated_at: nowIso },
          { onConflict: 'id' }
        );
      } catch (_) {}

      return res.json({
        success: true,
        record: {
          ...existing,
          ...(updated || {}),
          payment_status: 'paid',
          payment_amount: existing.payment_amount || feeInr,
          payment_ref: 'OFFLINE_CASH_ADMIN',
          status: 'approved',
          paid_by: actor.id,
          paid_at: nowIso,
        },
      });
    } catch (err) {
      console.error('Mark paid error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Allow user to edit ONLY Name, Indian Phone, 12-digit Aadhaar, Door No., Area, Masjid, Photo when Master Admin enabled edit
  router.put('/rukuniyat/edit-own', verifyToken, requireAuth, async (req, res) => {
    try {
      const {
        application_id,
        name,
        phone,
        aadhaar,
        door_no,
        area,
        photo_url,
        masjid_id,
        masjid_name,
      } = req.body || {};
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
      let cleanPhone = String(phone || '').replace(/\D/g, '');
      if (cleanPhone.length > 10 && cleanPhone.startsWith('91')) {
        cleanPhone = cleanPhone.slice(2);
      }
      const cleanAadhaar = String(aadhaar || '').replace(/\D/g, '');
      const cleanDoor = String(door_no || '').trim();
      const cleanArea = String(area || '').trim();

      if (cleanName.length < 2) {
        return res.status(400).json({ success: false, error: 'Valid full name is required.' });
      }
      if (!INDIAN_MOBILE_RE.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          error: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
        });
      }
      if (!AADHAAR_RE.test(cleanAadhaar)) {
        return res.status(400).json({
          success: false,
          error: 'Aadhaar number must be exactly 12 digits.',
        });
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
      if (masjid_id) updatePayload.masjid_id = masjid_id;
      if (masjid_name) updatePayload.masjid_name = masjid_name;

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

  // Send Rukuniyat ID Card PDF to the user's registered Indian WhatsApp number (+91XXXXXXXXXX).
  // Uses Meta WhatsApp Business Cloud API when WHATSAPP_TOKEN & WHATSAPP_PHONE_NUMBER_ID
  // are configured in backend/.env / Render env vars. Otherwise returns a direct wa.me link.
  router.post('/rukuniyat/send-whatsapp', verifyToken, requireAuth, async (req, res) => {
    try {
      const { application_id, phone, pdf_url, file_name, name, masjid_name, is_paid } = req.body || {};
      if (!is_paid) {
        return res.status(400).json({
          success: false,
          error: 'WhatsApp ID Card PDF is unlocked only after Masjid Admin marks payment as PAID.',
        });
      }
      let cleanPhone = String(phone || '').replace(/\D/g, '');
      if (cleanPhone.length > 10 && cleanPhone.startsWith('91')) cleanPhone = cleanPhone.slice(2);
      if (!INDIAN_MOBILE_RE.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          error: 'Valid 10-digit Indian mobile number is required for WhatsApp.',
        });
      }

      const fullNumber = `91${cleanPhone}`;
      const memberName = String(name || 'Member').trim();
      const statusLabel = is_paid ? 'PAID (Approved)' : 'PENDING (Pay Offline at Masjid)';
      const masjidText = masjid_name && masjid_name !== '-' ? `\nMasjid: ${masjid_name}` : '';
      const idText = application_id ? `\nID: RKN-${String(application_id).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8)}` : '';
      const linkText = pdf_url ? `\n\nDownload ID Card PDF:\n${pdf_url}` : '';
      const caption =
        `Assalamu Alaikum ${memberName},\n` +
        `Shahri Jamiyat Ahl E Hadees Kurnool — Rukuniyat Identity Card${idText}${masjidText}\n` +
        `Payment Status: ${statusLabel}${linkText}`;
      const whatsappUrl = `https://wa.me/${fullNumber}?text=${encodeURIComponent(caption)}`;

      const waToken = String(process.env.WHATSAPP_TOKEN || '').trim();
      const waPhoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      if (!waToken || !waPhoneId || !pdf_url) {
        return res.json({
          success: true,
          autoSent: false,
          configured: Boolean(waToken && waPhoneId),
          phone: fullNumber,
          whatsappUrl,
        });
      }

      const waRes = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: fullNumber,
          type: 'document',
          document: {
            link: pdf_url,
            filename: file_name || 'Rukuniyat_ID_Card.pdf',
            caption: `Shahri Jamiyat Ahl E Hadees Kurnool — ${memberName} (${statusLabel})`,
          },
        }),
      });
      const waJson = await waRes.json().catch(() => ({}));
      if (!waRes.ok) {
        return res.status(502).json({
          success: false,
          autoSent: false,
          error: waJson?.error?.message || 'WhatsApp Cloud API failed.',
          whatsappUrl,
        });
      }

      return res.json({
        success: true,
        autoSent: true,
        configured: true,
        phone: fullNumber,
        messageId: waJson?.messages?.[0]?.id || null,
        whatsappUrl,
      });
    } catch (err) {
      console.error('Send WhatsApp PDF error:', err);
      return res.status(500).json({ success: false, autoSent: false, error: err.message });
    }
  });

  return router;
};
