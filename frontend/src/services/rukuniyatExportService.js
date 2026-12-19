import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';
import QRCodeCore from 'qrcode/lib/core/qrcode';
import { API_URL } from '../config/apiConfig';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function asciiToBase64(str) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    const a = str.charCodeAt(i++) & 0xff;
    const b = i < str.length ? str.charCodeAt(i++) & 0xff : NaN;
    const c = i < str.length ? str.charCodeAt(i++) & 0xff : NaN;

    const b1 = a >> 2;
    const b2 = ((a & 3) << 4) | (Number.isNaN(b) ? 0 : b >> 4);
    const b3 = Number.isNaN(b) ? 64 : ((b & 15) << 2) | (Number.isNaN(c) ? 0 : c >> 6);
    const b4 = Number.isNaN(c) ? 64 : c & 63;

    out +=
      BASE64_CHARS[b1] +
      BASE64_CHARS[b2] +
      (b3 === 64 ? '=' : BASE64_CHARS[b3]) +
      (b4 === 64 ? '=' : BASE64_CHARS[b4]);
  }
  return out;
}

function sanitizePdfText(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .trim();
}

function truncateText(value, maxChars) {
  const clean = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 2))}..`;
}

function formatRecordDate(isoDate) {
  if (!isoDate) return '-';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return String(isoDate).slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yyyy}`;
}

function formatRecordDateFull(isoDate) {
  if (!isoDate) return '-';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return String(isoDate).slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function formatDateTimePdf(isoDate) {
  if (!isoDate) return '-';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return String(isoDate).slice(0, 16);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAadhaarDisplay(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  }
  return String(raw || '-');
}

function combineDoorAndArea(record) {
  const door = String(record?.door_no || '').trim();
  const area = String(record?.area || '').trim();
  if (door && area) return `D.No ${door}, ${area}`;
  return door || area || '-';
}

function getMemberCode(record) {
  const raw = String(record?.id || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (raw.length >= 8) return `RKN-${raw.slice(0, 8)}`;
  return `RKN-${String(record?.phone || 'MEMBER').slice(-6)}`;
}

function base64ToBytes(b64) {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  if (!len) return new Uint8Array(0);
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array(Math.max(0, Math.floor((len * 3) / 4) - pad));
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const e1 = BASE64_CHARS.indexOf(clean[i]);
    const e2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const e3 = BASE64_CHARS.indexOf(clean[i + 2]);
    const e4 = BASE64_CHARS.indexOf(clean[i + 3]);
    const n1 = e1 >= 0 ? e1 : 0;
    const n2 = e2 >= 0 ? e2 : 0;
    const n3 = e3 >= 0 ? e3 : 0;
    const n4 = e4 >= 0 ? e4 : 0;
    out[p++] = (n1 << 2) | (n2 >> 4);
    if (e3 >= 0 && clean[i + 2] !== '=') out[p++] = ((n2 & 15) << 4) | (n3 >> 2);
    if (e4 >= 0 && clean[i + 3] !== '=') out[p++] = ((n3 & 3) << 6) | n4;
  }
  return out.subarray(0, p);
}

function bytesToBase64(bytes) {
  let out = '';
  let i = 0;
  const len = bytes.length;
  while (i < len) {
    const a = bytes[i++];
    const hasB = i < len;
    const b = hasB ? bytes[i++] : 0;
    const hasC = i < len;
    const c = hasC ? bytes[i++] : 0;

    const b1 = a >> 2;
    const b2 = ((a & 3) << 4) | (b >> 4);
    const b3 = hasB ? ((b & 15) << 2) | (c >> 6) : 64;
    const b4 = hasC ? c & 63 : 64;

    out +=
      BASE64_CHARS[b1] +
      BASE64_CHARS[b2] +
      (b3 === 64 ? '=' : BASE64_CHARS[b3]) +
      (b4 === 64 ? '=' : BASE64_CHARS[b4]);
  }
  return out;
}

function asciiToBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatBytes(chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function getJpegInfo(bytes) {
  if (!bytes || bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      continue;
    }
    if (offset + 2 > bytes.length) break;
    const segLen = (bytes[offset] << 8) | bytes[offset + 1];
    if (segLen < 2 || offset + segLen > bytes.length) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 8) {
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const components = bytes[offset + 7];
      if (width > 0 && height > 0) {
        return { width, height, components };
      }
      return null;
    }
    offset += segLen;
  }
  return null;
}

function buildQrPdfOps(qrPayload, x, y, boxSize) {
  const qr = QRCodeCore.create(String(qrPayload || 'SJAH-KRNL'), {
    errorCorrectionLevel: 'M',
  });
  const count = qr.modules.size;
  const quiet = 2; // quiet-zone modules around QR for reliable scanning
  const totalModules = count + quiet * 2;
  const modSize = boxSize / totalModules;

  const ops = [];
  // Crisp white background & thin border
  ops.push('1 1 1 rg');
  ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${boxSize.toFixed(2)} ${boxSize.toFixed(2)} re f`);
  ops.push('0.831 0.686 0.216 RG 0.8 w');
  ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${boxSize.toFixed(2)} ${boxSize.toFixed(2)} re S`);
  // Scannable dark emerald/black modules
  ops.push('0.035 0.145 0.082 rg');
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.modules.get(r, c)) {
        const mx = x + (c + quiet) * modSize;
        const my = y + (count - 1 - r + quiet) * modSize;
        ops.push(`${mx.toFixed(3)} ${my.toFixed(3)} ${(modSize + 0.05).toFixed(3)} ${(modSize + 0.05).toFixed(3)} re f`);
      }
    }
  }
  return ops;
}

async function loadPhotoAsJpegBytes(photoUri) {
  if (!photoUri || typeof photoUri !== 'string') return null;
  const uri = photoUri.trim();
  if (!uri) return null;

  try {
    let bytes = null;
    if (uri.startsWith('data:')) {
      const idx = uri.indexOf(';base64,');
      if (idx === -1) return null;
      bytes = base64ToBytes(uri.slice(idx + 8));
    } else if (Platform.OS === 'web') {
      const res = await fetch(uri);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      bytes = new Uint8Array(buf);
    } else if (uri.startsWith('file://') || uri.startsWith('content://')) {
      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      bytes = base64ToBytes(b64);
    } else if (uri.startsWith('http://') || uri.startsWith('https://')) {
      const tmpFile = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}rkn_photo_${Date.now()}.jpg`;
      try {
        const dl = await FileSystem.downloadAsync(uri, tmpFile);
        if (dl?.status === 200 && dl?.uri) {
          const b64 = await FileSystem.readAsStringAsync(dl.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          bytes = base64ToBytes(b64);
        }
      } finally {
        FileSystem.deleteAsync(tmpFile, { idempotent: true }).catch(() => {});
      }
    }

    if (bytes && getJpegInfo(bytes)) {
      return bytes;
    }
  } catch (err) {
    console.warn('ID card PDF photo load skipped:', err?.message || err);
  }
  return null;
}

function assembleSinglePagePdfBytes(pageW, pageH, streamContent, imageObj = null) {
  const objChunks = []; // array of Uint8Array bodies (index = objNum - 1)
  const addAsciiObj = (body) => {
    objChunks.push(asciiToBytes(body));
    return objChunks.length;
  };
  const addBinaryObj = (headerAscii, binaryBytes, footerAscii) => {
    objChunks.push(concatBytes([asciiToBytes(headerAscii), binaryBytes, asciiToBytes(footerAscii)]));
    return objChunks.length;
  };

  const catalogId = addAsciiObj('');
  const pagesId = addAsciiObj('');
  const f1 = addAsciiObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = addAsciiObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  let xObjEntry = '';
  if (imageObj?.bytes && imageObj?.info) {
    const { width, height, components } = imageObj.info;
    const cs =
      components === 1 ? '/DeviceGray' : components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    const imgId = addBinaryObj(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
        `/ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageObj.bytes.length} >>\nstream\n`,
      imageObj.bytes,
      '\nendstream'
    );
    xObjEntry = ` /XObject << /Im1 ${imgId} 0 R >>`;
  }

  const contentId = addAsciiObj(`<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`);
  const pageId = addAsciiObj(
    `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${xObjEntry} >> /Contents ${contentId} 0 R >>`
  );

  objChunks[catalogId - 1] = asciiToBytes(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objChunks[pagesId - 1] = asciiToBytes(`<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`);

  const parts = [asciiToBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  let byteOffset = parts[0].length;
  const offsets = [0];

  objChunks.forEach((bodyBytes, idx) => {
    offsets.push(byteOffset);
    const head = asciiToBytes(`${idx + 1} 0 obj\n`);
    const tail = asciiToBytes('\nendobj\n');
    parts.push(head, bodyBytes, tail);
    byteOffset += head.length + bodyBytes.length + tail.length;
  });

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objChunks.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objChunks.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objChunks.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  parts.push(asciiToBytes(xref));

  return concatBytes(parts);
}

/**
 * Pure-JS downloadable wide landscape Rukuniyat Identity Card PDF (430 x 265 pt)
 * WITH REAL scannable vector QR Code AND REAL embedded member JPEG photo!
 * Zero native modules — 100% OTA-safe on Android, iOS & Web.
 */
export function buildRukuniyatIdCardPdfBytes(record = {}, options = {}) {
  const { photoJpegBytes = null } = options;
  const photoInfo = photoJpegBytes ? getJpegInfo(photoJpegBytes) : null;
  const hasPhoto = Boolean(photoJpegBytes && photoInfo);

  const W = 430;
  const H = 265;
  const memberCode = getMemberCode(record);
  const payStatusRaw = String(record?.payment_status || '').toLowerCase();
  const isPaid = payStatusRaw === 'paid' || payStatusRaw === 'completed';
  const statusUpper = isPaid ? 'APPROVED' : String(record?.status || 'pending').toUpperCase();
  const payLabel = isPaid
    ? `COMPLETE (Rs.${Number(record?.payment_amount) || 0})`
    : `PENDING (Rs.${Number(record?.payment_amount) || 0})`;
  const address = combineDoorAndArea(record);
  const regDate = formatDateTimePdf(record?.created_at);
  const qrPayload = `SJAH-KRNL|${memberCode}|${record?.name || ''}|${record?.phone || ''}`;

  const ops = [];
  // Outer card background
  ops.push('0.98 0.99 0.98 rg');
  ops.push(`0 0 ${W} ${H} re f`);
  // Gold border
  ops.push('0.831 0.686 0.216 RG 4 w');
  ops.push(`4 4 ${W - 8} ${H - 8} re S`);

  // Top emerald header banner
  ops.push('0.047 0.263 0.141 rg');
  ops.push(`6 ${H - 64} ${W - 12} 58 re f`);
  // Gold stripe under header
  ops.push('0.831 0.686 0.216 rg');
  ops.push(`6 ${H - 67} ${W - 12} 3 re f`);

  // Header emblem box
  ops.push('1 0.843 0.416 rg');
  ops.push('16 212 36 36 re f');
  ops.push('0.047 0.263 0.141 rg');
  ops.push('BT /F2 9 Tf 21 227 Td (SJAH) Tj ET');

  // Organization Name
  ops.push('1 0.843 0.416 rg');
  ops.push('BT /F2 13.5 Tf 62 234 Td (SHAHAR JAMAAT-E-AHLE HADEES, KURNOOL) Tj ET');
  ops.push('0.88 0.96 0.91 rg');
  ops.push('BT /F2 8.5 Tf 62 218 Td (OFFICIAL RUKUNIYAT IDENTITY CARD) Tj ET');

  // Left member photo box (real JPEG cover-cropped inside gold border!)
  const px = 18;
  const py = 82;
  const pw = 78;
  const ph = 98;
  ops.push('0.93 0.96 0.94 rg');
  ops.push(`${px} ${py} ${pw} ${ph} re f`);
  if (hasPhoto) {
    // Aspect-fill (cover) inside clip rect so photo is NEVER stretched
    const scale = Math.max(pw / photoInfo.width, ph / photoInfo.height);
    const drawW = photoInfo.width * scale;
    const drawH = photoInfo.height * scale;
    const drawX = px - (drawW - pw) / 2;
    const drawY = py - (drawH - ph) / 2;
    ops.push('q');
    ops.push(`${px} ${py} ${pw} ${ph} re W n`);
    ops.push(`${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm`);
    ops.push('/Im1 Do');
    ops.push('Q');
  } else {
    ops.push('0.35 0.47 0.40 rg');
    ops.push(`BT /F2 8 Tf ${px + 20} ${py + 52} Td (MEMBER) Tj ET`);
    ops.push(`BT /F2 8 Tf ${px + 22} ${py + 40} Td (PHOTO) Tj ET`);
  }
  ops.push('0.831 0.686 0.216 RG 1.5 w');
  ops.push(`${px} ${py} ${pw} ${ph} re S`);

  // Status pill under photo
  if (statusUpper === 'APPROVED' || statusUpper === 'VERIFIED') {
    ops.push('0.86 0.99 0.91 rg');
  } else if (statusUpper === 'REJECTED') {
    ops.push('0.99 0.89 0.89 rg');
  } else {
    ops.push('1 0.95 0.78 rg');
  }
  ops.push(`${px} 56 ${pw} 19 re f`);
  ops.push('0.05 0.26 0.14 rg');
  ops.push(`BT /F2 7.8 Tf ${px + 13} 62 Td (${sanitizePdfText(statusUpper)}) Tj ET`);

  // Center details grid (calibrated x=108..328 so ZERO overlap with QR code on right!)
  ops.push('0.047 0.263 0.141 rg');
  ops.push(`BT /F2 8.5 Tf 108 170 Td (ID: ${sanitizePdfText(memberCode)}) Tj ET`);

  ops.push('0.06 0.14 0.09 rg');
  ops.push(`BT /F2 13 Tf 108 151 Td (${sanitizePdfText(truncateText(record?.name || 'Member', 26))}) Tj ET`);

  ops.push('0.35 0.46 0.40 rg');
  ops.push('BT /F2 6.6 Tf 108 131 Td (MOBILE NUMBER) Tj ET');
  ops.push('BT /F2 6.6 Tf 205 131 Td (AADHAAR NUMBER) Tj ET');
  ops.push('0.10 0.15 0.12 rg');
  ops.push(`BT /F2 9.2 Tf 108 119 Td (${sanitizePdfText(record?.phone || '-')}) Tj ET`);
  ops.push(`BT /F2 9.2 Tf 205 119 Td (${sanitizePdfText(formatAadhaarDisplay(record?.aadhaar))}) Tj ET`);

  ops.push('0.35 0.46 0.40 rg');
  ops.push('BT /F2 6.6 Tf 108 100 Td (DOOR NO. & AREA) Tj ET');
  ops.push('0.10 0.15 0.12 rg');
  ops.push(`BT /F2 8.6 Tf 108 88 Td (${sanitizePdfText(truncateText(address, 34))}) Tj ET`);

  ops.push('0.35 0.46 0.40 rg');
  ops.push('BT /F2 6.6 Tf 108 69 Td (PAYMENT STATUS) Tj ET');
  if (isPaid) ops.push('0.08 0.50 0.24 rg');
  else ops.push('0.70 0.33 0.04 rg');
  ops.push(`BT /F2 8.4 Tf 108 57 Td (${sanitizePdfText(truncateText(payLabel, 30))}) Tj ET`);

  // Right side: REAL Scannable Vector QR Code
  const qrOps = buildQrPdfOps(qrPayload, 336, 94, 76);
  ops.push(...qrOps);
  ops.push('0.047 0.263 0.141 rg');
  ops.push('BT /F2 6.2 Tf 346 82 Td (SCAN TO VERIFY) Tj ET');

  // Footer strip
  ops.push('0.047 0.263 0.141 rg');
  ops.push(`6 6 ${W - 12} 28 re f`);
  ops.push('1 0.843 0.416 rg');
  ops.push(`BT /F2 7.5 Tf 18 17 Td (Registered: ${sanitizePdfText(regDate)}) Tj ET`);
  ops.push('1 1 1 rg');
  ops.push('BT /F1 7.2 Tf 245 17 Td (Shahar Jamaat-e-Ahle Hadees, Kurnool, A.P.) Tj ET');

  return assembleSinglePagePdfBytes(
    W,
    H,
    ops.join('\n'),
    hasPhoto ? { bytes: photoJpegBytes, info: photoInfo } : null
  );
}

export function buildRukuniyatIdCardPdfString(record = {}, options = {}) {
  const bytes = buildRukuniyatIdCardPdfBytes(record, options);
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return str;
}

export async function exportRukuniyatIdCardPdf(record = {}, localPhotoUri = null) {
  const code = getMemberCode(record);
  const fileName = `Rukuniyat_ID_Card_${code}.pdf`;
  const photoCandidate = record?.photo_url || localPhotoUri || null;
  const photoJpegBytes = await loadPhotoAsJpegBytes(photoCandidate);
  const pdfBytes = buildRukuniyatIdCardPdfBytes(record, { photoJpegBytes });
  const base64 = bytesToBase64(pdfBytes);
  await saveOrShareBase64({
    base64,
    fileName,
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
    dialogTitle: 'Rukuniyat Identity Card PDF',
  });
  return { fileName, code, hasPhoto: Boolean(photoJpegBytes), hasQr: true };
}

/**
 * Pure-JS A4 Portrait PDF (%PDF-1.4) builder with EXACTLY 60 records per page.
 * Zero native dependencies — 100% OTA-safe on Android & iOS.
 */
export function buildRukuniyatPdfString(records = []) {
  const PAGE_W = 595; // A4 Portrait points
  const PAGE_H = 842;
  const MARGIN = 16;
  const TABLE_W = PAGE_W - MARGIN * 2; // 563 pt exact
  const ROWS_PER_PAGE = 60;

  const columns = [
    { key: 'sno', label: 'S.No', width: 30, maxChars: 6 },
    { key: 'name', label: 'Name', width: 128, maxChars: 31 },
    { key: 'phone', label: 'Phone', width: 66, maxChars: 13 },
    { key: 'aadhaar', label: 'Aadhaar', width: 86, maxChars: 15 },
    { key: 'address', label: 'Door No. & Area', width: 153, maxChars: 38 },
    { key: 'status', label: 'Status', width: 48, maxChars: 9 },
    { key: 'date', label: 'Date', width: 52, maxChars: 10 },
  ];

  const rows = records.map((rec, idx) => {
    const rawPay = String(rec?.payment_status || '').toLowerCase();
    const isRowPaid = rawPay === 'paid' || rawPay === 'completed';
    const effectiveStatus = isRowPaid ? 'APPROVED' : (rec?.status || 'pending').toUpperCase();
    return {
      sno: String(idx + 1),
      name: truncateText(rec?.name || '-', 31),
      phone: truncateText(rec?.phone || '-', 13),
      aadhaar: truncateText(formatAadhaarDisplay(rec?.aadhaar), 15),
      address: truncateText(combineDoorAndArea(rec), 38),
      status: truncateText(effectiveStatus, 9),
      date: truncateText(formatRecordDate(rec?.created_at), 10),
    };
  });

  const HEADER_TOP = PAGE_H - 16;
  const HEADER_H = 44;
  const TABLE_TOP = HEADER_TOP - HEADER_H - 6;
  const HEADER_ROW_H = 18;
  const DATA_ROW_H = 12; // 60 * 12 = 720 pt exact
  const FOOTER_Y = 18;

  const pagesRows = [];
  if (rows.length === 0) {
    pagesRows.push([]);
  } else {
    for (let i = 0; i < rows.length; i += ROWS_PER_PAGE) {
      pagesRows.push(rows.slice(i, i + ROWS_PER_PAGE));
    }
  }

  const generatedAt = formatRecordDateFull(new Date().toISOString());
  const totalPages = pagesRows.length;

  const pageStreams = pagesRows.map((pageRows, pageIndex) => {
    const ops = [];

    ops.push('0.047 0.263 0.141 rg');
    ops.push(`${MARGIN} ${HEADER_TOP - HEADER_H} ${TABLE_W} ${HEADER_H} re f`);
    ops.push('0.831 0.686 0.216 rg');
    ops.push(`${MARGIN} ${HEADER_TOP - HEADER_H - 2.5} ${TABLE_W} 2.5 re f`);

    ops.push('1 1 1 rg');
    ops.push('BT /F2 12.5 Tf');
    ops.push(`${MARGIN + 10} ${HEADER_TOP - 19} Td (SHAHAR JAMAAT-E-AHLE HADEES, KURNOOL) Tj ET`);
    ops.push('0.87 0.95 0.90 rg');
    ops.push('BT /F1 8 Tf');
    ops.push(`${MARGIN + 10} ${HEADER_TOP - 33} Td (Rukuniyat Membership Directory  |  60 Records Per Page  |  A4 Portrait) Tj ET`);

    ops.push('1 0.89 0.56 rg');
    ops.push('BT /F2 8 Tf');
    ops.push(`${MARGIN + TABLE_W - 140} ${HEADER_TOP - 19} Td (Total Records: ${records.length}) Tj ET`);
    ops.push('BT /F1 7.5 Tf');
    ops.push(`${MARGIN + TABLE_W - 140} ${HEADER_TOP - 33} Td (Generated: ${sanitizePdfText(generatedAt)}) Tj ET`);

    ops.push('0.106 0.420 0.235 rg');
    ops.push(`${MARGIN} ${TABLE_TOP - HEADER_ROW_H} ${TABLE_W} ${HEADER_ROW_H} re f`);

    let colX = MARGIN;
    ops.push('1 0.92 0.65 rg');
    columns.forEach((col) => {
      ops.push('BT /F2 6.8 Tf');
      ops.push(`${colX + 3.5} ${TABLE_TOP - 12} Td (${sanitizePdfText(col.label)}) Tj ET`);
      colX += col.width;
    });

    if (pageRows.length === 0) {
      const emptyY = TABLE_TOP - HEADER_ROW_H - 28;
      ops.push('0.96 0.98 0.96 rg');
      ops.push(`${MARGIN} ${emptyY} ${TABLE_W} 28 re f`);
      ops.push('0.35 0.35 0.35 rg');
      ops.push('BT /F1 9 Tf');
      ops.push(`${MARGIN + 14} ${emptyY + 10} Td (No Rukuniyat applications recorded yet.) Tj ET`);
    } else {
      pageRows.forEach((row, rIdx) => {
        const yBottom = TABLE_TOP - HEADER_ROW_H - (rIdx + 1) * DATA_ROW_H;
        ops.push(rIdx % 2 === 1 ? '0.953 0.976 0.961 rg' : '1 1 1 rg');
        ops.push(`${MARGIN} ${yBottom} ${TABLE_W} ${DATA_ROW_H} re f`);

        ops.push('0.84 0.89 0.86 RG 0.35 w');
        ops.push(`${MARGIN} ${yBottom} m ${MARGIN + TABLE_W} ${yBottom} l S`);

        let cx = MARGIN;
        columns.forEach((col) => {
          const val = row[col.key];
          if (col.key === 'status') {
            if (val === 'APPROVED' || val === 'VERIFIED') ops.push('0.086 0.396 0.204 rg');
            else if (val === 'REJECTED') ops.push('0.600 0.106 0.106 rg');
            else ops.push('0.573 0.251 0.055 rg');
          } else {
            ops.push('0.10 0.14 0.12 rg');
          }
          ops.push(`BT ${col.key === 'sno' || col.key === 'status' ? '/F2' : '/F1'} 6.2 Tf`);
          ops.push(`${cx + 3} ${yBottom + 3.6} Td (${sanitizePdfText(val)}) Tj ET`);
          cx += col.width;
        });
      });

      const tableBottom = TABLE_TOP - HEADER_ROW_H - pageRows.length * DATA_ROW_H;
      ops.push('0.65 0.76 0.69 RG 0.5 w');
      ops.push(`${MARGIN} ${tableBottom} ${TABLE_W} ${HEADER_ROW_H + pageRows.length * DATA_ROW_H} re S`);
      let vx = MARGIN;
      for (let i = 0; i < columns.length - 1; i++) {
        vx += columns[i].width;
        ops.push(`${vx} ${tableBottom} m ${vx} ${TABLE_TOP} l S`);
      }
    }

    ops.push('0.78 0.84 0.80 RG 0.4 w');
    ops.push(`${MARGIN} ${FOOTER_Y + 9} m ${MARGIN + TABLE_W} ${FOOTER_Y + 9} l S`);
    ops.push('0.36 0.42 0.39 rg');
    ops.push('BT /F1 6.8 Tf');
    ops.push(
      `${MARGIN} ${FOOTER_Y} Td (Shahar Jamaat-e-Ahle Hadees, Kurnool  |  Rukuniyat Export  |  Rows ${
        pageRows.length ? pageIndex * ROWS_PER_PAGE + 1 : 0
      }-${pageIndex * ROWS_PER_PAGE + pageRows.length} of ${records.length}) Tj ET`
    );
    ops.push('BT /F2 6.8 Tf');
    ops.push(`${MARGIN + TABLE_W - 60} ${FOOTER_Y} Td (Page ${pageIndex + 1} of ${totalPages}) Tj ET`);

    return ops.join('\n');
  });

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  pageStreams.forEach((streamContent) => {
    const contentId = addObj(`<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  });

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}

/**
 * Print-ready pure-JS Excel (.xlsx) fallback (full data, exact 8 columns, string-typed Phone/Aadhaar,
 * compact A4 Portrait row heights & margins). Used ONLY when backend ExcelJS logo service is offline.
 */
export function buildRukuniyatExcelBase64(records = [], meta = {}) {
  const today = formatRecordDateFull(new Date().toISOString());
  const aoa = [
    ['SHAHAR JAMAAT-E-AHLE HADEES, KURNOOL'],
    ['RUKUNIYAT MEMBERSHIP RECORDS (60 MEMBERS / PAGE)'],
    [
      `Exported: ${today} | Records: ${records.length.toLocaleString('en-IN')}${
        meta?.totalCount ? ` of ${Number(meta.totalCount).toLocaleString('en-IN')} total` : ''
      } | A4 Portrait`,
    ],
    [],
    ['S.NO', 'FULL NAME', 'MOBILE', 'AADHAAR NO.', 'DOOR NO. & AREA', 'PAYMENT', 'STATUS', 'DATE'],
  ];

  records.forEach((rec, idx) => {
    const rawPay = String(rec?.payment_status || '').toLowerCase();
    const isRowPaid = rawPay === 'paid' || rawPay === 'completed';
    const payStatus = isRowPaid ? 'COMPLETE' : 'PENDING';
    const payAmt = Number(rec?.payment_amount) || 0;
    aoa.push([
      idx + 1,
      rec?.name || '-',
      String(rec?.phone || '-'),
      formatAadhaarDisplay(rec?.aadhaar),
      combineDoorAndArea(rec),
      payAmt > 0 ? `${payStatus} Rs.${payAmt}` : payStatus,
      isRowPaid ? 'APPROVED' : (rec?.status || 'pending').toUpperCase(),
      formatRecordDateFull(rec?.created_at),
    ]);
  });

  aoa.push([
    `Total Exported: ${records.length.toLocaleString('en-IN')} members  |  60 Members Per Page  |  Shahar Jamaat-e-Ahle Hadees, Kurnool`,
  ]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const lastDataRow = 5 + records.length;

  for (let r = 5; r < lastDataRow; r++) {
    const phoneRef = XLSX.utils.encode_cell({ r, c: 2 });
    const aadhaarRef = XLSX.utils.encode_cell({ r, c: 3 });
    if (ws[phoneRef]) {
      ws[phoneRef].t = 's';
      ws[phoneRef].z = '@';
    }
    if (ws[aadhaarRef]) {
      ws[aadhaarRef].t = 's';
      ws[aadhaarRef].z = '@';
    }
  }

  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } },
    { s: { r: lastDataRow, c: 0 }, e: { r: lastDataRow, c: 7 } },
  ];
  ws['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 13 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 10 },
    { wch: 12 },
  ];
  ws['!rows'] = [
    { hpt: 20 },
    { hpt: 14 },
    { hpt: 12 },
    { hpt: 5 },
    { hpt: 16 },
    ...records.map(() => ({ hpt: 11.4 })),
    { hpt: 16 },
  ];
  ws['!margins'] = { left: 0.18, right: 0.18, top: 0.22, bottom: 0.22, header: 0.08, footer: 0.08 };
  ws['!autofilter'] = { ref: `A5:H${Math.max(5, lastDataRow)}` };

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: 'Shahar Jamaat-e-Ahle Hadees Rukuniyat Records',
    Author: 'JamaitApp',
  };
  XLSX.utils.book_append_sheet(wb, ws, 'Rukuniyat');
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}

async function saveOrShareBase64({ base64, fileName, mimeType, uti, dialogTitle }) {
  if (Platform.OS === 'web') {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return fileName;
  }

  const fileUri = `${FileSystem.documentDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(fileUri, {
      mimeType,
      dialogTitle,
      UTI: uti,
    });
  }
  return fileUri;
}

/**
 * Exports Rukuniyat records as a print-ready Excel file (60 members/page + logos) via backend ExcelJS.
 * Falls back cleanly to a FULL-DATA pure-JS .xlsx (never 10 rows / never empty!) if backend sleeps.
 */
export async function exportRukuniyatExcel(fallbackRecords = [], options = {}) {
  const { token = null, searchQuery = '', limit = 1200, totalCount = null } = options;
  const stamp = new Date().toISOString().slice(0, 10);
  let fileName = `Shahar_Jamat_Rukuniyat_${stamp}.xlsx`;

  if (token) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const response = await fetch(`${API_URL}/api/admin/rukuniyat/export-excel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          searchQuery,
          limit,
          returnBase64: true,
        }),
        signal: controller.signal,
      });
      const json = await response.json();
      if (response.ok && json?.base64) {
        fileName = json.fileName || fileName;
        await saveOrShareBase64({
          base64: json.base64,
          fileName,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          uti: 'com.microsoft.excel.xlsx',
          dialogTitle: 'Shahar Jamaat-e-Ahle Hadees - Rukuniyat Excel (60/page)',
        });
        return {
          fileName,
          count: json.count || fallbackRecords.length,
          withLogo: true,
          pages: Math.max(1, Math.ceil((json.count || fallbackRecords.length) / 60)),
        };
      }
    } catch (err) {
      console.warn('Backend ExcelJS fallback to local xlsx:', err?.message);
    } finally {
      clearTimeout(timer);
    }
  }

  const base64 = buildRukuniyatExcelBase64(fallbackRecords, { totalCount });
  await saveOrShareBase64({
    base64,
    fileName,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    uti: 'com.microsoft.excel.xlsx',
    dialogTitle: 'Shahar Jamaat-e-Ahle Hadees - Rukuniyat Excel (60/page)',
  });
  return {
    fileName,
    count: fallbackRecords.length,
    withLogo: false,
    pages: Math.max(1, Math.ceil(fallbackRecords.length / 60)),
  };
}

export async function exportRukuniyatPdf(records = []) {
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `Shahar_Jamat_Rukuniyat_${stamp}.pdf`;
  const pdfString = buildRukuniyatPdfString(records);
  const base64 = asciiToBase64(pdfString);
  await saveOrShareBase64({
    base64,
    fileName,
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
    dialogTitle: 'Shahar Jamaat-e-Ahle Hadees - Rukuniyat PDF (60/page)',
  });
  return { fileName, count: records.length, pages: Math.max(1, Math.ceil(records.length / 60)) };
}
