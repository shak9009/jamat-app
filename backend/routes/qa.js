const express = require('express');
const { supabase } = require('../config/supabaseClient');
const { verifyToken, requireAuth, requireMasterAdmin } = require('../middleware/authMiddleware');
const CryptoJS = require('crypto-js');

const rawSecret = process.env.CHAT_ENCRYPTION_KEY || process.env.EXPO_PUBLIC_ENCRYPTION_KEY || '';
const SECRET_KEY = String(rawSecret).trim().replace(/^["']|["']$/g, '');
const MESSAGE_ENVELOPE_PREFIX = '__JMSG_V1__:';

function decryptText(ciphertext) {
  if (!ciphertext || !SECRET_KEY) return ciphertext || '';
  let current = String(ciphertext);
  for (let pass = 0; pass < 2; pass++) {
    if (!current.startsWith('U2FsdGVkX1')) break;
    try {
      const bytes = CryptoJS.AES.decrypt(current, SECRET_KEY);
      const originalText = bytes.toString(CryptoJS.enc.Utf8);
      if (!originalText) break;
      current = originalText;
    } catch (err) {
      break;
    }
  }
  return current;
}

function encryptText(text) {
  if (!text || !SECRET_KEY) return text;
  try {
    return CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
  } catch (err) {
    return text;
  }
}

function encodeEnvelope({ text = '', edited = false, editedAt = null, attachment = null }) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  const hasRichAttachment = Boolean(attachment && attachment.kind && attachment.kind !== 'image');

  if (!edited && !hasRichAttachment) {
    if (cleanText) return cleanText;
    return attachment?.url ? '(Image Only)' : '';
  }

  return `${MESSAGE_ENVELOPE_PREFIX}${JSON.stringify({
    text: cleanText,
    edited: Boolean(edited),
    editedAt: editedAt || null,
    attachment: attachment || null,
  })}`;
}

function decodeEnvelope(decryptedText, imageUrl) {
  const str = typeof decryptedText === 'string' ? decryptedText : '';
  if (str.startsWith(MESSAGE_ENVELOPE_PREFIX)) {
    try {
      const parsed = JSON.parse(str.slice(MESSAGE_ENVELOPE_PREFIX.length));
      return {
        text: typeof parsed?.text === 'string' ? parsed.text : '',
        edited: Boolean(parsed?.edited),
        editedAt: parsed?.editedAt || null,
        attachment: parsed?.attachment || (imageUrl ? { kind: 'image', url: imageUrl } : null),
      };
    } catch (_) {}
  }

  return {
    text: str === '(Image Only)' ? '' : str,
    edited: false,
    editedAt: null,
    attachment: imageUrl ? { kind: 'image', url: imageUrl } : null,
  };
}

function getPreviewSummary(decryptedText, imageUrl) {
  const parsed = decodeEnvelope(decryptedText, imageUrl);
  if (parsed.text) return parsed.text;
  if (parsed.attachment?.kind === 'voice') return '🎤 Voice message';
  if (parsed.attachment?.kind === 'audio') return `🎵 ${parsed.attachment.name || 'Audio'}`;
  if (parsed.attachment?.kind === 'file') return `📎 ${parsed.attachment.name || 'Document'}`;
  if (parsed.attachment?.kind === 'image' || imageUrl) return '📷 Image';
  return '';
}

module.exports = function() {
  const router = express.Router();

  // Authenticate all Q&A support routes so normal admins cannot access user conversations
  router.use(verifyToken);
  router.use(requireAuth);

  // ------------------------------------------------------------------
  // GET /api/qa/chats
  // Returns all active chats grouped by user (Master Admin ONLY)
  // ------------------------------------------------------------------
  router.get('/chats', requireMasterAdmin, async (req, res) => {
    try {
      const { data: messages, error } = await supabase
        .from('support_messages')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const chatsMap = new Map();
      const targetUserIds = Array.from(
        new Set(
          (messages || [])
            .map((m) => (m.receiver_id ? m.receiver_id : m.sender_id))
            .filter(Boolean)
        )
      );

      // Batch fetch all participant profiles in ONE query (eliminates slow N+1 round-trips)
      const userCache = {};
      if (targetUserIds.length > 0) {
        const { data: uRows } = await supabase
          .from('users')
          .select('id, name, email, phone, role, image_url')
          .in('id', targetUserIds);
        (uRows || []).forEach((u) => {
          userCache[u.id] = u;
        });
      }

      for (const msg of (messages || [])) {
        const targetUserId = msg.receiver_id ? msg.receiver_id : msg.sender_id;
        if (!targetUserId) continue;

        const targetUser = userCache[targetUserId] || { id: targetUserId, name: 'User' };
        if (targetUser.role === 'master_admin') continue;
        const decryptedRaw = msg.text ? decryptText(msg.text) : '';

        if (!chatsMap.has(targetUserId)) {
          chatsMap.set(targetUserId, {
            userId: targetUserId,
            userName: targetUser.name || 'User',
            userEmail: targetUser.email || '',
            userPhone: targetUser.phone || '',
            userRole: targetUser.role || 'user',
            userImage: targetUser.image_url || null,
            lastMessage: getPreviewSummary(decryptedRaw, msg.image_url),
            lastMessageTime: msg.created_at,
            unreadCount: (!msg.receiver_id && !msg.is_read) ? 1 : 0
          });
        } else {
          if (!msg.receiver_id && !msg.is_read) {
            chatsMap.get(targetUserId).unreadCount += 1;
          }
        }
      }

      const chatList = Array.from(chatsMap.values());
      res.json({ success: true, chats: chatList });
    } catch (err) {
      console.error('Error fetching QA chats:', err);
      res.status(500).json({ error: err.message || 'Failed to fetch chats' });
    }
  });

  // ------------------------------------------------------------------
  // GET /api/qa/messages
  // Returns all messages for a specific user ID (Master Admin) or own thread (User / Admin)
  // ------------------------------------------------------------------
  router.get('/messages', async (req, res) => {
    const isMasterAdmin = req.user.role === 'master_admin';
    const requestedUserId = req.query.userId;

    if (!isMasterAdmin && requestedUserId && String(requestedUserId) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Forbidden: Only Master Admin can view user messages' });
    }

    const userId = isMasterAdmin ? requestedUserId : req.user.id;
    const viewerIsMasterAdmin = isMasterAdmin && req.query.isAdmin === 'true';

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    try {
      const { data, error } = await supabase
        .from('support_messages')
        .select('*')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const decryptedMessages = (data || []).map(m => ({
        ...m,
        text: m.text ? decryptText(m.text) : ''
      }));

      // Mark incoming unread messages as read when the recipient actively opens the chat
      if (req.query.markRead !== 'false' && data && data.length > 0) {
        const unreadIds = data
          .filter((m) =>
            viewerIsMasterAdmin
              ? m.sender_id === userId && !m.is_read
              : m.receiver_id === userId && m.sender_id !== userId && !m.is_read
          )
          .map((m) => m.id);

        if (unreadIds.length > 0) {
          await supabase
            .from('support_messages')
            .update({ is_read: true })
            .in('id', unreadIds);
        }
      }

      res.json({ success: true, messages: decryptedMessages });
    } catch (err) {
      console.error('Error fetching QA messages:', err);
      res.status(500).json({ error: err.message || 'Failed to fetch messages' });
    }
  });

  // ------------------------------------------------------------------
  // POST /api/qa/send
  // Sends a support message (text, image, file, audio, or voice note)
  // ------------------------------------------------------------------
  router.post('/send', async (req, res) => {
    const { receiver_id, text, image_url, attachment } = req.body;
    const sender_id = req.user.id;
    const isMasterAdmin = req.user.role === 'master_admin';
    const resolvedReceiverId = isMasterAdmin ? (receiver_id || null) : null;

    const attachmentUrl = image_url || attachment?.url || null;
    if (!text && !attachmentUrl) {
      return res.status(400).json({ error: 'Message text or attachment is required' });
    }

    try {
      const plainPayload = encodeEnvelope({
        text: typeof text === 'string' ? text : '',
        attachment: attachment || (attachmentUrl ? { kind: 'image', url: attachmentUrl } : null),
      });
      const encryptedText = encryptText(plainPayload);

      const { data, error } = await supabase
        .from('support_messages')
        .insert([{
          sender_id,
          receiver_id: resolvedReceiverId,
          text: encryptedText,
          image_url: attachmentUrl,
          is_read: false
        }])
        .select()
        .single();

      if (error) throw error;

      res.json({
        success: true,
        message: {
          ...data,
          text: plainPayload
        }
      });
    } catch (err) {
      console.error('Error sending QA message:', err);
      res.status(500).json({ error: err.message || 'Failed to send message' });
    }
  });

  // ------------------------------------------------------------------
  // PUT /api/qa/messages/:id
  // Allows original sender to edit a sent message while keeping attachments intact
  // ------------------------------------------------------------------
  router.put('/messages/:id', async (req, res) => {
    const { id } = req.params;
    const { text } = req.body;
    const sender_id = req.user.id;

    if (!id) {
      return res.status(400).json({ error: 'Message id is required' });
    }

    const nextText = typeof text === 'string' ? text.trim() : '';
    if (!nextText) {
      return res.status(400).json({ error: 'Updated message text cannot be empty' });
    }

    try {
      const { data: existing, error: fetchError } = await supabase
        .from('support_messages')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !existing) {
        return res.status(404).json({ error: 'Message not found' });
      }

      if (String(existing.sender_id) !== String(sender_id)) {
        return res.status(403).json({ error: 'You can only edit your own messages' });
      }

      const decryptedExisting = existing.text ? decryptText(existing.text) : '';
      const parsedExisting = decodeEnvelope(decryptedExisting, existing.image_url);

      const updatedPayload = encodeEnvelope({
        text: nextText,
        edited: true,
        editedAt: new Date().toISOString(),
        attachment: parsedExisting.attachment,
      });

      const { data: updatedRow, error: updateError } = await supabase
        .from('support_messages')
        .update({ text: encryptText(updatedPayload) })
        .eq('id', id)
        .select()
        .single();

      if (updateError) throw updateError;

      res.json({
        success: true,
        message: {
          ...updatedRow,
          text: updatedPayload,
        }
      });
    } catch (err) {
      console.error('Error editing QA message:', err);
      res.status(500).json({ error: err.message || 'Failed to edit message' });
    }
  });

  // ------------------------------------------------------------------
  // POST /api/qa/mark-read
  // ------------------------------------------------------------------
  router.post('/mark-read', requireMasterAdmin, async (req, res) => {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    try {
      await supabase
        .from('support_messages')
        .update({ is_read: true })
        .eq('sender_id', userId)
        .eq('is_read', false);

      res.json({ success: true });
    } catch (err) {
      console.error('Error marking QA read:', err);
      res.status(500).json({ error: err.message || 'Failed to mark as read' });
    }
  });

  return router;
};
