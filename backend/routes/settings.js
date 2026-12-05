const express = require('express');
const { supabase } = require('../config/supabaseClient');

module.exports = () => {
  const router = express.Router();

  // GET Settings (with cache-control to minimize egress)
  router.get('/', async (req, res) => {
    try {
      const { data, error } = await supabase.from('app_settings').select('*').eq('id', '1').single();
      
      res.setHeader('Cache-Control', 'public, max-age=3600');
      
      if (error || !data) {
        return res.json({ app_name: 'JamaitApp', logo_url: null });
      }

      return res.json(data);
    } catch (err) {
      console.error('Settings GET Error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // PUT Settings (Master Admin only)
  router.put('/', async (req, res) => {
    try {
      const { app_name, logo_url } = req.body;

      const { data, error } = await supabase
        .from('app_settings')
        .upsert({
          id: '1',
          app_name, 
          logo_url, 
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) throw error;
      return res.json({ message: 'Settings updated successfully', data });
    } catch (err) {
      console.error('Settings PUT Error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST Upload Image / File / Audio (Fallback server-side upload with service role key)
  router.post('/upload-image', async (req, res) => {
    try {
      let { base64Image, folder = 'uploads', bucket = 'images', fileName, contentType = 'image/jpeg' } = req.body;
      if (!base64Image) {
        return res.status(400).json({ error: 'base64Image is required' });
      }

      if (base64Image.includes(';base64,')) {
        base64Image = base64Image.split(';base64,')[1];
      }

      const normalizedMime = String(contentType || 'application/octet-stream').toLowerCase();
      const isStandardImage = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'].includes(normalizedMime);
      const targetBucket = (bucket === 'images' && !isStandardImage) ? 'chat-attachments' : (bucket || 'chat-attachments');

      const buffer = Buffer.from(base64Image, 'base64');
      const name = fileName || `file-${Date.now()}-${Math.random().toString(36).substring(2, 8)}.bin`;
      const filePath = `${folder}/${name}`;

      try {
        await supabase.storage.createBucket(targetBucket, {
          public: true,
          allowedMimeTypes: targetBucket === 'chat-attachments' ? null : undefined,
        });
      } catch (_) {}

      let finalBucket = targetBucket;
      let { error } = await supabase.storage
        .from(finalBucket)
        .upload(filePath, buffer, {
          contentType: normalizedMime,
          upsert: true
        });

      // Retry into unrestricted chat-attachments bucket if target bucket rejects MIME type
      if (error && finalBucket !== 'chat-attachments' && /mime/i.test(error.message || '')) {
        finalBucket = 'chat-attachments';
        try {
          await supabase.storage.createBucket('chat-attachments', { public: true, allowedMimeTypes: null });
        } catch (_) {}
        const retry = await supabase.storage
          .from(finalBucket)
          .upload(filePath, buffer, {
            contentType: normalizedMime,
            upsert: true
          });
        error = retry.error;
      }

      if (error) throw error;

      const { data: publicUrlData } = supabase.storage
        .from(finalBucket)
        .getPublicUrl(filePath);

      return res.json({ url: publicUrlData.publicUrl, path: filePath, bucket: finalBucket });
    } catch (err) {
      console.error('File Upload Error:', err);
      return res.status(500).json({ error: err.message || 'Failed to upload file' });
    }
  });

  return router;
};
