import CryptoJS from 'crypto-js';

// Secret key used to encrypt/decrypt Q&A messages — provided via EXPO_PUBLIC_ENCRYPTION_KEY in .env
const SECRET_KEY = process.env.EXPO_PUBLIC_ENCRYPTION_KEY || '';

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
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_KEY);
    const originalText = bytes.toString(CryptoJS.enc.Utf8);

    // Fallback to original text if not encrypted or plain string
    if (!originalText) return ciphertext;

    return originalText;
  } catch (err) {
    return ciphertext;
  }
};
