import { supabase } from '../config/supabaseClient';
import { API_URL } from '../config/apiConfig';
import { decode } from 'base64-arraybuffer';
import * as FileSystemLegacy from 'expo-file-system/legacy';

function inferExtensionAndMime({ fileName, mimeType, fallbackExt = 'jpg', fallbackMime = 'image/jpeg' }) {
  const cleanName = typeof fileName === 'string' ? fileName.trim() : '';
  const extMatch = cleanName.match(/\.([a-zA-Z0-9]{1,8})$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : fallbackExt;

  if (mimeType && typeof mimeType === 'string' && mimeType.includes('/')) {
    return { ext, contentType: mimeType };
  }

  const map = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    pdf: 'application/pdf',
    txt: 'text/plain',
    csv: 'text/csv',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    opus: 'audio/opus',
    zip: 'application/zip',
  };

  return {
    ext,
    contentType: map[ext] || fallbackMime,
  };
}

async function readUriAsBase64(uriOrBase64) {
  if (!uriOrBase64 || typeof uriOrBase64 !== 'string') {
    throw new Error('No file data provided for upload');
  }

  let data = uriOrBase64;
  if (data.startsWith('file://') || data.startsWith('content://')) {
    try {
      const { File: ModernFile } = require('expo-file-system');
      if (ModernFile) {
        const pickedFile = new ModernFile(data);
        data = await pickedFile.base64();
      } else {
        throw new Error('Modern File API unavailable');
      }
    } catch (modernErr) {
      if (data.startsWith('file://')) {
        data = await FileSystemLegacy.readAsStringAsync(data, {
          encoding: FileSystemLegacy.EncodingType.Base64,
        });
      } else {
        throw modernErr;
      }
    }
  }

  if (data.includes(';base64,')) {
    data = data.split(';base64,')[1];
  }

  return data.trim();
}

/**
 * Generalized attachment uploader for Images, Files, Audio, and Voice notes.
 */
export const uploadChatAttachmentToSupabase = async ({
  uri,
  base64,
  fileName,
  mimeType,
  folder = 'chat',
  bucket,
  prefix = 'file',
}) => {
  const cleanBase64 = await readUriAsBase64(base64 || uri);
  const { ext, contentType } = inferExtensionAndMime({
    fileName,
    mimeType,
    fallbackExt: prefix === 'img' ? 'jpg' : 'bin',
    fallbackMime: prefix === 'img' ? 'image/jpeg' : 'application/octet-stream',
  });

  const normalizedMime = String(contentType || '').toLowerCase();
  const isStandardImage = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'].includes(normalizedMime);
  const targetBucket = bucket || (isStandardImage && prefix === 'img' ? 'images' : 'chat-attachments');
  const effectiveBucket = (targetBucket === 'images' && !isStandardImage) ? 'chat-attachments' : targetBucket;

  const safeBaseName = fileName
    ? fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    : `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
  const uniqueName = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}-${safeBaseName}`;
  const filePath = `${folder}/${uniqueName}`;

  let publicUrl = null;
  let storagePath = filePath;

  if (supabase) {
    try {
      const arrayBuffer = decode(cleanBase64);
      const { data, error } = await supabase.storage
        .from(effectiveBucket)
        .upload(filePath, arrayBuffer, {
          contentType: normalizedMime || 'application/octet-stream',
          upsert: true,
          cacheControl: '3600',
        });

      if (!error && data) {
        const { data: publicUrlData } = supabase.storage
          .from(effectiveBucket)
          .getPublicUrl(data.path);

        if (publicUrlData?.publicUrl) {
          publicUrl = publicUrlData.publicUrl;
          storagePath = data.path;
        }
      } else if (error) {
        console.warn('Direct Supabase attachment upload failed, trying backend fallback:', error.message);
      }
    } catch (directErr) {
      console.warn('Direct attachment upload exception, trying backend fallback:', directErr?.message);
    }
  }

  if (!publicUrl) {
    const backendRes = await fetch(`${API_URL}/api/upload-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64Image: cleanBase64,
        folder,
        bucket: effectiveBucket,
        fileName: uniqueName,
        contentType: normalizedMime || 'application/octet-stream',
      }),
    });

    const backendData = await backendRes.json();
    if (backendRes.ok && backendData.url) {
      publicUrl = backendData.url;
      storagePath = backendData.path || filePath;
    } else {
      throw new Error(backendData.error || 'Server upload failed');
    }
  }

  return { url: publicUrl, path: storagePath, contentType: normalizedMime, fileName: fileName || uniqueName };
};

/**
 * Robust Image Upload to Supabase Storage
 * Supports raw Base64, Data URI, file:// and content:// URIs.
 */
export const uploadImageToSupabase = async (params, secondaryFolder = 'uploads') => {
  let base64Image = null;
  let bucket = 'images';
  let folder = 'uploads';
  let fileName = null;
  let mimeType = 'image/jpeg';

  if (typeof params === 'string') {
    base64Image = params;
    folder = secondaryFolder || 'uploads';
  } else if (params && typeof params === 'object') {
    base64Image = params.base64Image || params.image || params.uri || null;
    bucket = params.bucket || 'images';
    folder = params.folder || 'uploads';
    fileName = params.fileName || null;
    mimeType = params.mimeType || 'image/jpeg';
  }

  if (!base64Image) {
    throw new Error('No image data provided for upload');
  }

  return uploadChatAttachmentToSupabase({
    uri: base64Image.startsWith('file://') || base64Image.startsWith('content://') ? base64Image : null,
    base64: base64Image.startsWith('file://') || base64Image.startsWith('content://') ? null : base64Image,
    fileName: fileName || `img-${Date.now()}.jpg`,
    mimeType,
    folder,
    bucket,
    prefix: 'img',
  });
};
