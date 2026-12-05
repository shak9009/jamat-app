import CryptoJS from 'crypto-js';

// Secret key used to encrypt/decrypt Q&A messages — provided via EXPO_PUBLIC_ENCRYPTION_KEY in .env
const SECRET_KEY = String(process.env.EXPO_PUBLIC_ENCRYPTION_KEY || '')
  .trim()
  .replace(/^["']|["']$/g, '');

export const encryptMessage = (text) => {
  if (!text || !SECRET_KEY) return text;
  try {
    return CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
  } catch (err) {
    console.error('Encryption failed:', err);
    return text;
  }
};

export const decryptMessage = (ciphertext) => {
  if (!ciphertext || !SECRET_KEY) return ciphertext;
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
};
