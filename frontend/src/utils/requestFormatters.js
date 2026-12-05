const INTERNAL_KEYS = new Set(['user_id', 'userid', 'masjidid', 'masjid_id', 'id']);

const LABEL_MAP = {
  name: 'Full Name',
  phone: 'Mobile',
  mobile: 'Mobile',
  email: 'Email',
  aadhar: 'Aadhaar',
  aadhaar: 'Aadhaar',
  masjidname: 'Masjid',
  masjid_name: 'Masjid',
  area: 'Area / Address',
  address: 'Address',
  message: 'Message',
  reason: 'Reason',
  note: 'Note',
  occupation: 'Occupation',
};

function formatFieldLabel(rawKey) {
  const normalized = String(rawKey || '').trim().toLowerCase();
  if (LABEL_MAP[normalized]) return LABEL_MAP[normalized];
  return String(rawKey || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Parse a stored request message (which may contain a prefix + embedded JSON object)
 * into clean display header, structured fields, raw parsed payload, and plain text.
 */
export function parseRequestDetails(rawMessage) {
  if (rawMessage && typeof rawMessage === 'object' && !Array.isArray(rawMessage)) {
    return buildResult('', rawMessage, null);
  }

  const text = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (!text) {
    return { header: '', fields: [], payload: null, plainText: 'No details provided.' };
  }

  const jsonStart = text.indexOf('{');
  const jsonEnd = text.lastIndexOf('}');

  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    const prefix = text.slice(0, jsonStart).replace(/[:\s-]+$/, '').trim();
    const candidate = text.slice(jsonStart, jsonEnd + 1);
    const suffix = text.slice(jsonEnd + 1).trim();

    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return buildResult(prefix, parsed, suffix);
      }
    } catch (_) {
      // Fallback below: strip raw braces if JSON is slightly malformed
      const stripped = text.replace(/[{}"]/g, '').replace(/\s*,\s*/g, '\n').trim();
      return { header: prefix, fields: [], payload: null, plainText: stripped || text };
    }
  }

  return { header: '', fields: [], payload: null, plainText: text };
}

function buildResult(header, parsedObj, suffix) {
  const fields = [];
  for (const [key, value] of Object.entries(parsedObj)) {
    if (INTERNAL_KEYS.has(String(key).toLowerCase())) continue;
    if (value === null || value === undefined || String(value).trim() === '') continue;
    const formattedValue =
      typeof value === 'object'
        ? JSON.stringify(value).replace(/[{}"]/g, '').replace(/,/g, ', ')
        : String(value).trim();
    fields.push({
      key,
      label: formatFieldLabel(key),
      value: formattedValue,
    });
  }

  if (suffix) {
    fields.push({ key: 'details', label: 'Details', value: suffix });
  }

  const lines = fields.map((f) => `${f.label}: ${f.value}`);
  const plainText = header
    ? [header, ...lines].filter(Boolean).join('\n')
    : lines.join('\n') || 'Request details submitted.';

  return {
    header,
    fields,
    payload: parsedObj,
    plainText,
  };
}
