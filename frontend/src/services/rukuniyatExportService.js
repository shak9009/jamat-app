import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';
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

  const rows = records.map((rec, idx) => ({
    sno: String(idx + 1),
    name: truncateText(rec?.name || '-', 31),
    phone: truncateText(rec?.phone || '-', 13),
    aadhaar: truncateText(formatAadhaarDisplay(rec?.aadhaar), 15),
    address: truncateText(combineDoorAndArea(rec), 38),
    status: truncateText((rec?.status || 'pending').toUpperCase(), 9),
    date: truncateText(formatRecordDate(rec?.created_at), 10),
  }));

  const HEADER_TOP = PAGE_H - 16; // 826
  const HEADER_H = 44; // down to 782
  const TABLE_TOP = HEADER_TOP - HEADER_H - 6; // 776
  const HEADER_ROW_H = 18; // down to 758
  const DATA_ROW_H = 12; // 60 * 12 = 720 -> bottom at 38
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

    // Emerald Title Banner (#0c4324)
    ops.push('0.047 0.263 0.141 rg');
    ops.push(`${MARGIN} ${HEADER_TOP - HEADER_H} ${TABLE_W} ${HEADER_H} re f`);

    // Gold accent stripe (#d4af37)
    ops.push('0.831 0.686 0.216 rg');
    ops.push(`${MARGIN} ${HEADER_TOP - HEADER_H - 2.5} ${TABLE_W} 2.5 re f`);

    // Title & meta text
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

    // Table header row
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
        // Zebra fill
        if (rIdx % 2 === 1) {
          ops.push('0.953 0.976 0.961 rg');
        } else {
          ops.push('1 1 1 rg');
        }
        ops.push(`${MARGIN} ${yBottom} ${TABLE_W} ${DATA_ROW_H} re f`);

        // Bottom hairline divider
        ops.push('0.84 0.89 0.86 RG 0.35 w');
        ops.push(`${MARGIN} ${yBottom} m ${MARGIN + TABLE_W} ${yBottom} l S`);

        let cx = MARGIN;
        columns.forEach((col) => {
          const val = row[col.key];
          if (col.key === 'status') {
            if (val === 'APPROVED' || val === 'VERIFIED') {
              ops.push('0.086 0.396 0.204 rg');
            } else if (val === 'REJECTED') {
              ops.push('0.600 0.106 0.106 rg');
            } else {
              ops.push('0.573 0.251 0.055 rg');
            }
          } else {
            ops.push('0.10 0.14 0.12 rg');
          }
          const isBold = col.key === 'sno' || col.key === 'status';
          ops.push(`BT ${isBold ? '/F2' : '/F1'} 6.2 Tf`);
          ops.push(`${cx + 3} ${yBottom + 3.6} Td (${sanitizePdfText(val)}) Tj ET`);
          cx += col.width;
        });
      });

      // Outer border + column vertical dividers
      const tableBottom = TABLE_TOP - HEADER_ROW_H - pageRows.length * DATA_ROW_H;
      ops.push('0.65 0.76 0.69 RG 0.5 w');
      ops.push(
        `${MARGIN} ${tableBottom} ${TABLE_W} ${HEADER_ROW_H + pageRows.length * DATA_ROW_H} re S`
      );
      let vx = MARGIN;
      for (let i = 0; i < columns.length - 1; i++) {
        vx += columns[i].width;
        ops.push(`${vx} ${tableBottom} m ${vx} ${TABLE_TOP} l S`);
      }
    }

    // Footer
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
    ops.push(
      `${MARGIN + TABLE_W - 60} ${FOOTER_Y} Td (Page ${pageIndex + 1} of ${totalPages}) Tj ET`
    );

    return ops.join('\n');
  });

  // Assemble PDF objects
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  );
  const fontBoldId = addObj(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  );

  const pageIds = [];
  pageStreams.forEach((streamContent) => {
    const contentId = addObj(
      `<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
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
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return pdf;
}

/**
 * Clean pure-JS Excel (.xlsx) fallback (used only if backend ExcelJS logo service is offline).
 * Keeps Phone & Aadhaar strictly text-typed so Excel never shows scientific notation.
 */
export function buildRukuniyatExcelBase64(records = [], meta = {}) {
  const today = formatRecordDateFull(new Date().toISOString());
  const aoa = [
    ['SHAHAR JAMAAT-E-AHLE HADEES, KURNOOL'],
    ['RUKUNIYAT MEMBERSHIP RECORDS DIRECTORY'],
    [
      `Generated: ${today} | Exported: ${records.length.toLocaleString('en-IN')}${
        meta?.totalCount ? ` of ${Number(meta.totalCount).toLocaleString('en-IN')} total` : ''
      }`,
    ],
    [],
    [
      'S.No',
      'Full Name',
      'Mobile Number',
      'Aadhaar Number',
      'Door No. & Area',
      'Payment Status',
      'Status',
      'Photo URL',
      'Registered Date',
    ],
  ];

  records.forEach((rec, idx) => {
    const payStatus = String(rec?.payment_status || 'pending').toUpperCase();
    const payAmt = Number(rec?.payment_amount) || 0;
    aoa.push([
      idx + 1,
      rec?.name || '-',
      String(rec?.phone || '-'),
      formatAadhaarDisplay(rec?.aadhaar),
      combineDoorAndArea(rec),
      payAmt > 0 ? `${payStatus} (Rs.${payAmt})` : payStatus,
      (rec?.status || 'pending').toUpperCase(),
      rec?.photo_url || '-',
      formatRecordDateFull(rec?.created_at),
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Force phone & Aadhaar cells as string type ('s') so Excel never turns them into 9.9E+11
  for (let r = 5; r < 5 + records.length; r++) {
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
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 8 } },
  ];
  ws['!cols'] = [
    { wch: 7 },
    { wch: 25 },
    { wch: 16 },
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 12 },
    { wch: 30 },
    { wch: 15 },
  ];

  const wb = XLSX.utils.book_new();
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
 * Exports Rukuniyat records as a branded Excel file WITH embedded Jamat logos via backend ExcelJS.
 * Automatically falls back to properly formatted pure-JS .xlsx if the backend is offline/unreachable.
 */
export async function exportRukuniyatExcel(records = [], options = {}) {
  const { token = null, searchQuery = '', limit = 5000, totalCount = null } = options;
  const stamp = new Date().toISOString().slice(0, 10);
  let fileName = `Shahar_Jamat_Rukuniyat_${stamp}.xlsx`;
  let usedLogoBackend = false;

  if (token) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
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
          dialogTitle: 'Shahar Jamaat-e-Ahle Hadees - Rukuniyat Excel',
        });
        usedLogoBackend = true;
        return { fileName, count: json.count || records.length, withLogo: true };
      }
    } catch (err) {
      console.warn('Backend logo Excel fallback to local xlsx:', err?.message);
    } finally {
      clearTimeout(timer);
    }
  }

  if (!usedLogoBackend) {
    const base64 = buildRukuniyatExcelBase64(records, { totalCount });
    await saveOrShareBase64({
      base64,
      fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      uti: 'com.microsoft.excel.xlsx',
      dialogTitle: 'Shahar Jamaat-e-Ahle Hadees - Rukuniyat Excel',
    });
  }
  return { fileName, count: records.length, withLogo: false };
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
