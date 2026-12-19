const express = require('express');
const { supabase } = require('../config/supabaseClient');
const { verifyToken, requireAdmin, requireMasterAdmin } = require('../middleware/authMiddleware');
const { generateUsersExcel, generateRukuniyatExcel } = require('../services/excelService');

module.exports = function () {
  const router = express.Router();

  // Apply verifyToken middleware to all admin routes
  router.use(verifyToken);

  // ------------------------------------------------------------------
  // API: Admin Operations
  // ------------------------------------------------------------------
  router.post('/force-reset-password', requireMasterAdmin, async (req, res) => {
    const { email, newPassword, requestId } = req.body;
    if (!email || !newPassword) {
      return res.status(400).json({ error: 'Email and new password are required' });
    }
    try {
      const { data: users, error: dbError } = await supabase.from('users').select('id').eq('email', email).limit(1);
      if (dbError || !users || users.length === 0) {
        return res.status(404).json({ error: 'No user found with this email' });
      }
      const uid = users[0].id;

      const { error: updateError } = await supabase.auth.admin.updateUserById(uid, { password: newPassword });
      if (updateError) throw updateError;

      if (requestId) {
        await supabase.from('admin_password_requests').update({ status: 'resolved' }).eq('id', requestId);
      }
      res.json({ success: true, message: 'Password updated successfully' });
    } catch (err) {
      console.error('Force Reset Password Error:', err);
      res.status(500).json({ error: 'Failed to reset password' });
    }
  });

  router.post('/voters/bulk-import', requireAdmin, async (req, res) => {
    const { voters } = req.body;
    if (!Array.isArray(voters)) return res.status(400).json({ error: 'voters must be an array' });

    try {
      const { error } = await supabase.from('voters').insert(voters);
      if (error) throw error;
      res.json({ imported: voters.length });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/users/:uid/make-admin', requireMasterAdmin, async (req, res) => {
    const { assignedMasjidId } = req.body || {};

    if (assignedMasjidId) {
      const { data: users, error } = await supabase.from('users').select('id').eq('assigned_masjid_id', assignedMasjidId);

      if (!error && users) {
        const adminCount = users.filter(doc => doc.id !== req.params.uid).length;
        if (adminCount >= 2) {
          return res.status(400).json({ error: 'A masjid can have a maximum of 2 admins.' });
        }
      }
    }

    try {
      // In Supabase, role is managed in the public.users table or raw_user_meta_data
      const { error: authError } = await supabase.auth.admin.updateUserById(req.params.uid, {
        user_metadata: { role: 'admin' }
      });
      if (authError) throw authError;

      const updatePayload = { role: 'admin' };
      if (assignedMasjidId) {
        updatePayload.assigned_masjid_id = assignedMasjidId;
      }

      const { error: dbError } = await supabase.from('users').update(updatePayload).eq('id', req.params.uid);
      if (dbError) throw dbError;

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/create-admin', requireMasterAdmin, async (req, res) => {
    const { email, password, name, mobile, imageUrl, assignedMasjidId } = req.body;
    if (!email || !password || !name) return res.status(400).json({ error: 'Missing fields' });

    if (assignedMasjidId) {
      const { data: users, error } = await supabase.from('users').select('id').eq('assigned_masjid_id', assignedMasjidId);
      if (!error && users && users.length >= 2) {
        return res.status(400).json({ error: 'A masjid can have a maximum of 2 admins.' });
      }
    }

    if (mobile) {
      const { data: existingUser } = await supabase.from('users').select('id').eq('phone', mobile.trim()).limit(1);
      if (existingUser && existingUser.length > 0) {
        return res.status(400).json({ error: 'This mobile number is already registered to another account.' });
      }
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: email.toLowerCase().trim(),
        password: password,
        email_confirm: true,
        user_metadata: {
          name: name.trim(),
          phone: mobile ? mobile.trim() : null,
          role: 'admin'
        }
      });

      if (authError) throw authError;

      const dbInsert = {
        email: email.toLowerCase().trim(),
        name: name.trim(),
        phone: mobile ? mobile.trim() : null,
        role: 'admin',
        image_url: imageUrl || null
      };
      if (assignedMasjidId) {
        dbInsert.assigned_masjid_id = assignedMasjidId;
      }

      // Update the user record created by the trigger
      const { error: updateError } = await supabase.from('users').update(dbInsert).eq('id', authData.user.id);
      if (updateError) throw updateError;

      res.json({ success: true, user: authData.user });
    } catch (error) {
      console.error("Backend Error (Create Admin):", error);
      res.status(500).json({ error: error.message });
    }
  });

  router.post('/reset-admin-password', requireMasterAdmin, async (req, res) => {
    const { uid, newPassword } = req.body;
    if (!uid || !newPassword) return res.status(400).json({ error: 'Missing fields' });

    try {
      const { error } = await supabase.auth.admin.updateUserById(uid, { password: newPassword });
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  router.delete('/delete-admin/:uid', requireMasterAdmin, async (req, res) => {
    const uid = req.params.uid;

    try {
      await supabase.from('masjids').update({ created_by: null }).eq('created_by', uid);
      await supabase.from('events').update({ created_by: null }).eq('created_by', uid);
      await supabase.from('system_logs').update({ admin_id: null }).eq('admin_id', uid);

      const { error: authError } = await supabase.auth.admin.deleteUser(uid);
      if (authError) throw authError;

      // The users table should cascade delete, but we can do it explicitly just in case
      await supabase.from('users').delete().eq('id', uid);

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.put('/update-admin/:uid', requireMasterAdmin, async (req, res) => {
    const { name, mobile, email, password, imageUrl, assignedMasjidId } = req.body;

    if (assignedMasjidId) {
      const { data: users, error } = await supabase.from('users').select('id').eq('assigned_masjid_id', assignedMasjidId);
      if (!error && users) {
        const count = users.filter(doc => doc.id !== req.params.uid).length;
        if (count >= 2) {
          return res.status(400).json({ error: 'A masjid can have a maximum of 2 admins.' });
        }
      }
    }

    try {
      let authUpdates = {};
      if (email) authUpdates.email = email;
      if (password) authUpdates.password = password;

      let userMetadata = {};
      if (name) userMetadata.name = name;
      if (mobile) userMetadata.phone = mobile;

      if (Object.keys(userMetadata).length > 0) {
        authUpdates.user_metadata = userMetadata;
      }

      if (Object.keys(authUpdates).length > 0) {
        const { error: authError } = await supabase.auth.admin.updateUserById(req.params.uid, authUpdates);
        if (authError) throw authError;
      }

      const dbUpdates = {};
      if (name) dbUpdates.name = name;
      if (mobile !== undefined) dbUpdates.phone = mobile ? mobile.trim() : null;
      if (imageUrl !== undefined) dbUpdates.image_url = imageUrl;
      if (assignedMasjidId !== undefined) {
        dbUpdates.assigned_masjid_id = assignedMasjidId || null;
      }

      if (Object.keys(dbUpdates).length > 0) {
        const { error: dbError } = await supabase.from('users').update(dbUpdates).eq('id', req.params.uid);
        if (dbError) throw dbError;
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // ------------------------------------------------------------------
  // API: Ulamas & Bayans
  // ------------------------------------------------------------------

  router.post('/ulamas', requireAdmin, async (req, res) => {
    const { name, imageUrl } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    try {
      const { data, error } = await supabase.from('ulamas').insert([{
        name,
        image_url: imageUrl
      }]).select().single();

      if (error) throw error;
      res.json({ success: true, ulama: data });
    } catch (err) {
      console.error('Error creating ulama:', err);
      res.status(500).json({ error: 'Failed to create Ulama' });
    }
  });

  router.delete('/ulamas/:id', requireAdmin, async (req, res) => {
    try {
      const { error } = await supabase.from('ulamas').delete().eq('id', req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete Ulama' });
    }
  });

  router.post('/bayans', requireAdmin, async (req, res) => {
    const { ulamaId, title, youtubeLink } = req.body;
    if (!ulamaId || !youtubeLink) return res.status(400).json({ error: 'Ulama ID and YouTube Link are required' });

    try {
      const { data, error } = await supabase.from('bayans').insert([{
        ulama_id: ulamaId,
        title: title || 'Bayan',
        youtube_link: youtubeLink
      }]).select().single();

      if (error) throw error;
      res.json({ success: true, bayan: data });
    } catch (err) {
      console.error('Error creating bayan:', err);
      res.status(500).json({ error: 'Failed to create Bayan' });
    }
  });

  router.delete('/bayans/:id', requireAdmin, async (req, res) => {
    try {
      const { error } = await supabase.from('bayans').delete().eq('id', req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete Bayan' });
    }
  });

  // Helper to enrich users with metadata like occupation
  const enrichUsersWithMetadata = async (userList = []) => {
    try {
      let authMap = {};
      const { data: authData } = await supabase.auth.admin.listUsers({ perPage: 1000 });
      if (authData && authData.users) {
        authData.users.forEach(u => {
          if (u.user_metadata) authMap[u.id] = u.user_metadata;
        });
      }

      return userList.map(u => ({
        ...u,
        occupation: u.occupation || authMap[u.id]?.occupation || 'N/A'
      }));
    } catch (e) {
      return userList.map(u => ({
        ...u,
        occupation: u.occupation || 'N/A'
      }));
    }
  };

  // ------------------------------------------------------------------
  // API: Get ALL users (bypasses RLS via service role key) - Only Master Admin
  // ------------------------------------------------------------------
  router.get('/all-users', requireMasterAdmin, async (req, res) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'user')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const enriched = await enrichUsersWithMetadata(data || []);
      res.json({ users: enriched });
    } catch (err) {
      console.error('Error fetching all users:', err);
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  });

  // ------------------------------------------------------------------
  // API: Export Users to Styled A4 Excel (Master Admin Only)
  // ------------------------------------------------------------------
  const handleExportExcel = async (req, res) => {
    try {
      const { userIds, returnBase64 } = (req.method === 'POST' ? req.body : req.query) || {};
      let userList = [];

      // Security: Limit userIds array size to prevent DoS via massive arrays
      // Maximum 500 IDs per export request to prevent memory exhaustion
      const MAX_USER_IDS = 500;
      if (Array.isArray(userIds) && userIds.length > MAX_USER_IDS) {
        return res.status(400).json({ error: `Maximum ${MAX_USER_IDS} user IDs allowed per export request` });
      }

      if (Array.isArray(userIds) && userIds.length > 0) {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .in('id', userIds)
          .order('created_at', { ascending: false });
        if (error) throw error;
        userList = data || [];
      } else {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'user')
          .order('created_at', { ascending: false });
        if (error) throw error;
        userList = data || [];
      }

      const enriched = await enrichUsersWithMetadata(userList);
      const buffer = await generateUsersExcel(enriched);
      const fileName = `Shari_Jamate_Ahle_Hadith_Users_${new Date().toISOString().slice(0, 10)}.xlsx`;

      const shouldReturnBase64 = returnBase64 === true || returnBase64 === 'true' || req.query.format === 'base64';
      if (shouldReturnBase64) {
        return res.json({
          success: true,
          fileName,
          count: userList.length,
          base64: Buffer.from(buffer).toString('base64'),
        });
      }

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(Buffer.from(buffer));
    } catch (err) {
      console.error('Error exporting users Excel:', err);
      res.status(500).json({ error: 'Failed to generate Excel file: ' + err.message });
    }
  };

  router.post('/users/export-excel', requireMasterAdmin, handleExportExcel);
  router.get('/users/export-excel', requireMasterAdmin, handleExportExcel);

  // ------------------------------------------------------------------
  // POST /api/admin/rukuniyat/export-excel
  // Branded A4 Landscape ExcelJS export WITH BOTH LOGOS (Master Admin ONLY)
  // ------------------------------------------------------------------
  const handleExportRukuniyatExcel = async (req, res) => {
    try {
      const searchQuery = String(req.body?.searchQuery || req.query?.searchQuery || '')
        .trim()
        .replace(/[,()%*\\]/g, '');
      const cap = Math.min(Math.max(parseInt(req.body?.limit || req.query?.limit || '5000', 10) || 5000, 1), 10000);
      const orFilter = searchQuery
        ? `name.ilike.%${searchQuery}%,phone.ilike.%${searchQuery}%,aadhaar.ilike.%${searchQuery}%,door_no.ilike.%${searchQuery}%,area.ilike.%${searchQuery}%,status.ilike.%${searchQuery}%`
        : null;

      let countQuery = supabase.from('rukuniyat_applications').select('id', { count: 'exact', head: true });
      if (orFilter) countQuery = countQuery.or(orFilter);
      const { count: totalCount } = await countQuery;

      const records = [];
      const chunkSize = 1000;
      for (let off = 0; off < cap; off += chunkSize) {
        let q = supabase
          .from('rukuniyat_applications')
          .select('*')
          .order('created_at', { ascending: false })
          .range(off, Math.min(cap, off + chunkSize) - 1);
        if (orFilter) q = q.or(orFilter);
        const { data, error } = await q;
        if (error) throw error;
        if (!Array.isArray(data) || data.length === 0) break;
        records.push(...data);
        if (data.length < chunkSize) break;
      }

      const buffer = await generateRukuniyatExcel(records, { totalCount, searchQuery });
      const fileName = `Shahar_Jamat_Rukuniyat_${new Date().toISOString().slice(0, 10)}.xlsx`;

      const shouldReturnBase64 = req.body?.returnBase64 === true || req.body?.returnBase64 === 'true' || req.query?.format === 'base64';
      if (shouldReturnBase64) {
        return res.json({
          success: true,
          fileName,
          count: records.length,
          totalCount: totalCount || records.length,
          base64: Buffer.from(buffer).toString('base64'),
        });
      }

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(Buffer.from(buffer));
    } catch (err) {
      console.error('Error exporting Rukuniyat Excel:', err);
      return res.status(500).json({ error: 'Failed to generate Rukuniyat Excel: ' + err.message });
    }
  };

  router.post('/rukuniyat/export-excel', requireMasterAdmin, handleExportRukuniyatExcel);
  router.get('/rukuniyat/export-excel', requireMasterAdmin, handleExportRukuniyatExcel);

  // Master Admin: Bulk grant/revoke edit permission for selected Rukuniyat applications
  router.post('/rukuniyat/bulk-edit-grant', requireMasterAdmin, async (req, res) => {
    const ids = Array.isArray(req.body?.ids)
      ? [...new Set(req.body.ids.map((v) => String(v || '').trim()).filter(Boolean))].slice(0, 100)
      : [];
    const enabled = Boolean(req.body?.enabled);
    if (ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required.' });
    }
    try {
      const { error: colErr } = await supabase
        .from('rukuniyat_applications')
        .update({ edit_enabled: enabled, updated_at: new Date().toISOString() })
        .in('id', ids);
      if (colErr) {
        const msg = String(colErr.message || '').toLowerCase();
        if (!(colErr.code === 'PGRST204' || colErr.code === '42703' || msg.includes('column'))) {
          throw colErr;
        }
      }

      const { data: grantRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_edit_grants')
        .maybeSingle();
      const map = grantRow?.value && typeof grantRow.value === 'object' ? { ...grantRow.value } : {};
      ids.forEach((id) => {
        if (enabled) map[id] = true;
        else delete map[id];
      });
      const { error: setErr } = await supabase.from('app_settings').upsert(
        { id: 'rukuniyat_edit_grants', value: map, updated_at: new Date().toISOString() },
        { onConflict: 'id' }
      );
      if (setErr) throw setErr;

      return res.json({ success: true, count: ids.length, edit_enabled: enabled });
    } catch (err) {
      console.error('Bulk edit grant error:', err);
      return res.status(500).json({ error: err.message });
    }
  });

  // Master Admin: Bulk delete selected Rukuniyat applications
  router.post('/rukuniyat/bulk-delete', requireMasterAdmin, async (req, res) => {
    const ids = Array.isArray(req.body?.ids)
      ? [...new Set(req.body.ids.map((v) => String(v || '').trim()).filter(Boolean))].slice(0, 100)
      : [];
    if (ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required.' });
    }
    try {
      const { error } = await supabase
        .from('rukuniyat_applications')
        .delete()
        .in('id', ids);
      if (error) throw error;

      const { data: grantRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_edit_grants')
        .maybeSingle();
      if (grantRow?.value && typeof grantRow.value === 'object') {
        const map = { ...grantRow.value };
        let changed = false;
        ids.forEach((id) => {
          if (map[id]) {
            delete map[id];
            changed = true;
          }
        });
        if (changed) {
          await supabase.from('app_settings').upsert(
            { id: 'rukuniyat_edit_grants', value: map, updated_at: new Date().toISOString() },
            { onConflict: 'id' }
          );
        }
      }

      return res.json({ success: true, deletedCount: ids.length });
    } catch (err) {
      console.error('Bulk delete Rukuniyat error:', err);
      return res.status(500).json({ error: err.message });
    }
  });

  // Master Admin: Grant or revoke edit permission for a Rukuniyat application
  router.post('/rukuniyat/:id/edit-grant', requireMasterAdmin, async (req, res) => {
    const appId = req.params.id;
    const enabled = Boolean(req.body?.enabled);
    try {
      // Update DB column if present (ignore if v4 SQL migration not yet run)
      const { error: colErr } = await supabase
        .from('rukuniyat_applications')
        .update({ edit_enabled: enabled, updated_at: new Date().toISOString() })
        .eq('id', appId);
      if (colErr) {
        const msg = String(colErr.message || '').toLowerCase();
        if (!(colErr.code === 'PGRST204' || colErr.code === '42703' || msg.includes('column'))) {
          throw colErr;
        }
      }

      // Mirror in app_settings so edit grant works cross-device immediately
      const { data: grantRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_edit_grants')
        .maybeSingle();
      const map = grantRow?.value && typeof grantRow.value === 'object' ? { ...grantRow.value } : {};
      if (enabled) map[appId] = true;
      else delete map[appId];

      const { error: setErr } = await supabase.from('app_settings').upsert(
        { id: 'rukuniyat_edit_grants', value: map, updated_at: new Date().toISOString() },
        { onConflict: 'id' }
      );
      if (setErr) throw setErr;

      return res.json({ success: true, id: appId, edit_enabled: enabled });
    } catch (err) {
      console.error('Toggle edit grant error:', err);
      return res.status(500).json({ error: err.message });
    }
  });

  // Master Admin: Payment-gated approval endpoint
  router.post('/rukuniyat/:id/approve', requireMasterAdmin, async (req, res) => {
    const appId = req.params.id;
    try {
      const { data: row, error: fetchErr } = await supabase
        .from('rukuniyat_applications')
        .select('id, status, payment_status')
        .eq('id', appId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!row) return res.status(404).json({ error: 'Application not found.' });

      const payRaw = String(row.payment_status || '').toLowerCase();
      if (payRaw !== 'paid' && payRaw !== 'completed') {
        return res.status(400).json({
          error: 'Cannot approve before payment is completed.',
        });
      }

      const { error: updErr } = await supabase
        .from('rukuniyat_applications')
        .update({ status: 'approved', updated_at: new Date().toISOString() })
        .eq('id', appId);
      if (updErr) throw updErr;

      return res.json({ success: true, id: appId, status: 'approved' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Master Admin: Delete a Rukuniyat application
  router.delete('/rukuniyat/:id', requireMasterAdmin, async (req, res) => {
    const appId = req.params.id;
    try {
      const { error } = await supabase
        .from('rukuniyat_applications')
        .delete()
        .eq('id', appId);
      if (error) throw error;

      const { data: grantRow } = await supabase
        .from('app_settings')
        .select('value')
        .eq('id', 'rukuniyat_edit_grants')
        .maybeSingle();
      if (grantRow?.value && typeof grantRow.value === 'object' && grantRow.value[appId]) {
        const map = { ...grantRow.value };
        delete map[appId];
        await supabase.from('app_settings').upsert(
          { id: 'rukuniyat_edit_grants', value: map, updated_at: new Date().toISOString() },
          { onConflict: 'id' }
        );
      }

      return res.json({ success: true, id: appId });
    } catch (err) {
      console.error('Delete Rukuniyat error:', err);
      return res.status(500).json({ error: err.message });
    }
  });

  router.delete('/users/bulk', requireMasterAdmin, async (req, res) => {
    const { userIds } = req.body;
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ error: 'An array of userIds is required' });
    }

    try {
      // 1. Instantly delete from public.users table in one batch query
      try {
        await supabase.from('users').delete().in('id', userIds);
      } catch (dbErr) {
        console.warn('public.users batch delete notice:', dbErr.message);
      }

      // 2. High-speed concurrent deletion from auth.users (worker pool of 30)
      let deleted = 0;
      const concurrency = Math.min(30, userIds.length);
      let index = 0;

      async function worker() {
        while (index < userIds.length) {
          const uid = userIds[index++];
          try {
            const { error } = await supabase.auth.admin.deleteUser(uid);
            if (!error) deleted++;
          } catch (e) {
            // Continue with remaining
          }
        }
      }

      const workers = Array.from({ length: concurrency }, () => worker());
      await Promise.all(workers);

      res.json({ success: true, deletedCount: deleted || userIds.length });
    } catch (err) {
      console.error('Bulk delete users error:', err);
      res.status(500).json({ error: 'Failed to delete users: ' + err.message });
    }
  });

  return router;
};
