export const MESSAGE_ENVELOPE_PREFIX = '__JMSG_V1__:';

/**
 * Encodes chat text + optional edited flag / rich attachment metadata
 * into a string compatible with the existing encrypted support_messages.text column.
 */
export function encodeChatPayload({ text = '', edited = false, editedAt = null, attachment = null } = {}) {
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

/**
 * Decodes decrypted support_messages.text + image_url into normalized fields.
 */
export function decodeChatPayload(rawText = '', imageUrl = null) {
  const str = typeof rawText === 'string' ? rawText : '';

  if (str.startsWith(MESSAGE_ENVELOPE_PREFIX)) {
    try {
      const parsed = JSON.parse(str.slice(MESSAGE_ENVELOPE_PREFIX.length));
      const attachment = parsed?.attachment
        ? {
            ...parsed.attachment,
            url: parsed.attachment.url || imageUrl || null,
          }
        : (imageUrl ? { kind: 'image', url: imageUrl } : null);

      return {
        text: typeof parsed?.text === 'string' ? parsed.text : '',
        edited: Boolean(parsed?.edited),
        editedAt: parsed?.editedAt || null,
        attachment,
      };
    } catch (_) {
      // Fallback to raw text if malformed
    }
  }

  const displayText = str === '(Image Only)' ? '' : str;
  return {
    text: displayText,
    edited: false,
    editedAt: null,
    attachment: imageUrl ? { kind: 'image', url: imageUrl } : null,
  };
}

export function getChatPreviewText(rawText = '', imageUrl = null) {
  const parsed = decodeChatPayload(rawText, imageUrl);
  if (parsed.text) return parsed.text;
  if (parsed.attachment?.kind === 'voice') return '🎤 Voice message';
  if (parsed.attachment?.kind === 'audio') return `🎵 ${parsed.attachment.name || 'Audio'}`;
  if (parsed.attachment?.kind === 'file') return `📎 ${parsed.attachment.name || 'Document'}`;
  if (parsed.attachment?.kind === 'image' || imageUrl) return '📷 Image';
  return '';
}
