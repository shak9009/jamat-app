import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';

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
  const clean = String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E]/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 3))}...`;
}

function wrapTextLines(value, maxChars, maxLines = 2) {
  const clean = String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E]/g, ' ').trim();
  if (!clean) return ['-'];
  const words = clean.split(/\s+/);
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    } else if (`${current} ${word}`.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(truncateText(rest, maxChars));
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function formatRecordDate(isoDate) {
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
 * Pure-JS A4 Landscape PDF (%PDF-1.4) builder with exact xref byte offsets.
 * Requires zero native modules — 100% OTA-safe on Android & iOS.
 */
export function buildRukuniyatPdfString(records = []) {
  const PAGE_W = 842; // A4 landscape points
  const PAGE_H = 595;
  const MARGIN = 32;
  const TABLE_W = PAGE_W - MARGIN * 2; // 778 pt

  const columns = [
    { key: 'sno', label: 'S.No', width: 38, maxChars: 5 },
    { key: 'name', label: 'Name', width: 145, maxChars: 25 },
    { key: 'phone', label: 'Phone No.', width: 92, maxChars: 14 },
    { key: 'aadhaar', label: 'Aadhaar No.', width: 112, maxChars: 16 },
    { key: 'address', label: 'Door No. & Area', width: 226, maxChars: 40 },
    { key: 'status', label: 'Status', width: 75, maxChars: 11 },
    { key: 'date', label: 'Date', width: 90, maxChars: 12 },
  ];

  const rows = records.map((rec, idx) => ({
    sno: String(idx + 1),
    name: wrapTextLines(rec?.name || '-', 25, 2),
    phone: truncateText(rec?.phone || '-', 14),
    aadhaar: truncateText(formatAadhaarDisplay(rec?.aadhaar), 16),
    address: wrapTextLines(combineDoorAndArea(rec), 40, 2),
    status: truncateText((rec?.status || 'pending').toUpperCase(), 11),
    date: truncateText(formatRecordDate(rec?.created_at), 12),
  }));

  const HEADER_TOP = PAGE_H - 30;
  const TABLE_TOP = PAGE_H - 112;
  const HEADER_ROW_H = 26;
  const DATA_ROW_H = 30;
  const FOOTER_Y = 24;
  const usableHeight = TABLE_TOP - HEADER_ROW_H - (FOOTER_Y + 18);
  const rowsPerPage = Math.max(1, Math.floor(usableHeight / DATA_ROW_H));

  const pagesRows = [];
  if (rows.length === 0) {
    pagesRows.push([]);
  } else {
    for (let i = 0; i < rows.length; i += rowsPerPage) {
      pagesRows.push(rows.slice(i, i + rowsPerPage));
    }
  }

  const generatedAt = formatRecordDate(new Date().toISOString());
  const totalPages = pagesRows.length;

  const pageStreams = pagesRows.map((pageRows, pageIndex) => {
    const ops = [];

    // Title Banner (#0e4d29)
    ops.push('0.055 0.302 0.161 rg');
    ops.push(`${MARGIN} ${HEADER_TOP - 54} ${TABLE_W} 54 re f`);

    // Gold bottom accent bar (#d4af37)
    ops.push('0.831 0.686 0.216 rg');
    ops.push(`${MARGIN} ${HEADER_TOP - 57} ${TABLE_W} 3 re f`);

    // Title text
    ops.push('1 1 1 rg');
    ops.push('BT /F2 17 Tf');
    ops.push(`${MARGIN + 16} ${HEADER_TOP - 26} Td (SHARI JAMATE AHLE HADITH) Tj ET`);

    ops.push('0.87 0.95 0.90 rg');
    ops.push('BT /F1 10.5 Tf');
    ops.push(`${MARGIN + 16} ${HEADER_TOP - 44} Td (Rukuniyat Membership Records Directory) Tj ET`);

    // Meta line on right
    ops.push('1 0.89 0.56 rg');
    ops.push('BT /F2 9.5 Tf');
    ops.push(
      `${MARGIN + TABLE_W - 185} ${HEADER_TOP - 26} Td (Total Records: ${records.length}) Tj ET`
    );
    ops.push('BT /F1 9 Tf');
    ops.push(
      `${MARGIN + TABLE_W - 185} ${HEADER_TOP - 42} Td (Generated: ${sanitizePdfText(generatedAt)}) Tj ET`
    );

    // Table header row
    ops.push('0.106 0.420 0.235 rg');
    ops.push(`${MARGIN} ${TABLE_TOP - HEADER_ROW_H} ${TABLE_W} ${HEADER_ROW_H} re f`);

    let colX = MARGIN;
    ops.push('1 1 1 rg');
    columns.forEach((col) => {
      ops.push('BT /F2 9.5 Tf');
      ops.push(`${colX + 6} ${TABLE_TOP - 17} Td (${sanitizePdfText(col.label)}) Tj ET`);
      colX += col.width;
    });

    // Rows
    if (pageRows.length === 0) {
      const emptyY = TABLE_TOP - HEADER_ROW_H - 34;
      ops.push('0.96 0.98 0.96 rg');
      ops.push(`${MARGIN} ${emptyY} ${TABLE_W} 34 re f`);
      ops.push('0.35 0.35 0.35 rg');
      ops.push('BT /F1 10 Tf');
      ops.push(
        `${MARGIN + 18} ${emptyY + 13} Td (No Rukuniyat applications recorded yet.) Tj ET`
      );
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

        // Row bottom border
        ops.push('0.82 0.88 0.84 RG 0.5 w');
        ops.push(`${MARGIN} ${yBottom} m ${MARGIN + TABLE_W} ${yBottom} l S`);

        let cx = MARGIN;
        ops.push('0.12 0.16 0.14 rg');

        columns.forEach((col) => {
          const val = row[col.key];
          if (Array.isArray(val)) {
            if (val.length === 1) {
              ops.push('BT /F1 8.5 Tf');
              ops.push(`${cx + 6} ${yBottom + 12} Td (${sanitizePdfText(val[0])}) Tj ET`);
            } else {
              ops.push('BT /F1 8 Tf');
              ops.push(`${cx + 6} ${yBottom + 17} Td (${sanitizePdfText(val[0])}) Tj ET`);
              ops.push('BT /F1 8 Tf');
              ops.push(`${cx + 6} ${yBottom + 7} Td (${sanitizePdfText(val[1])}) Tj ET`);
            }
          } else {
            ops.push(`BT ${col.key === 'sno' || col.key === 'status' ? '/F2' : '/F1'} 8.5 Tf`);
            ops.push(`${cx + 6} ${yBottom + 12} Td (${sanitizePdfText(val)}) Tj ET`);
          }
          cx += col.width;
        });
      });

      // Outer border + vertical dividers
      const tableBottom = TABLE_TOP - HEADER_ROW_H - pageRows.length * DATA_ROW_H;
      ops.push('0.70 0.79 0.73 RG 0.6 w');
      ops.push(`${MARGIN} ${tableBottom} ${TABLE_W} ${HEADER_ROW_H + pageRows.length * DATA_ROW_H} re S`);
      let vx = MARGIN;
      for (let i = 0; i < columns.length - 1; i++) {
        vx += columns[i].width;
        ops.push(`${vx} ${tableBottom} m ${vx} ${TABLE_TOP} l S`);
      }
    }

    // Footer
    ops.push('0.78 0.84 0.80 RG 0.5 w');
    ops.push(`${MARGIN} ${FOOTER_Y + 12} m ${MARGIN + TABLE_W} ${FOOTER_Y + 12} l S`);
    ops.push('0.40 0.45 0.42 rg');
    ops.push('BT /F1 8 Tf');
    ops.push(
      `${MARGIN} ${FOOTER_Y} Td (Shari Jamate Ahle Hadith - Rukuniyat Export (Confidential)) Tj ET`
    );
    ops.push('BT /F1 8 Tf');
    ops.push(
      `${MARGIN + TABLE_W - 68} ${FOOTER_Y} Td (Page ${pageIndex + 1} of ${totalPages}) Tj ET`
    );

    return ops.join('\n');
  });

  // Assemble PDF objects
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length; // 1-based object ID
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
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
 * Pure-JS Excel (.xlsx) base64 builder using already-installed xlsx package.
 */
export function buildRukuniyatExcelBase64(records = []) {
  const today = formatRecordDate(new Date().toISOString());
  const aoa = [
    ['SHARI JAMATE AHLE HADITH - RUKUNIYAT DIRECTORY'],
    [`Generated on: ${today}   |   Total Records: ${records.length}`],
    [],
    ['S.No', 'Name', 'Phone Number', 'Aadhaar Number', 'Door No. & Area', 'Door No.', 'Area', 'Status', 'Date'],
  ];

  records.forEach((rec, idx) => {
    aoa.push([
      idx + 1,
      rec?.name || '',
      rec?.phone || '',
      formatAadhaarDisplay(rec?.aadhaar),
      combineDoorAndArea(rec),
      rec?.door_no || '',
      rec?.area || '',
      (rec?.status || 'pending').toUpperCase(),
      formatRecordDate(rec?.created_at),
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
  ];
  ws['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 30 },
    { wch: 12 },
    { wch: 22 },
    { wch: 12 },
    { wch: 14 },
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

export async function exportRukuniyatExcel(records = []) {
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `Rukuniyat_Records_${stamp}.xlsx`;
  const base64 = buildRukuniyatExcelBase64(records);
  return saveOrShareBase64({
    base64,
    fileName,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    uti: 'com.microsoft.excel.xlsx',
    dialogTitle: 'Shari Jamate Ahle Hadith - Rukuniyat Excel',
  });
}

export async function exportRukuniyatPdf(records = []) {
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `Rukuniyat_Records_${stamp}.pdf`;
  const pdfString = buildRukuniyatPdfString(records);
  const base64 = asciiToBase64(pdfString);
  return saveOrShareBase64({
    base64,
    fileName,
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
    dialogTitle: 'Shari Jamate Ahle Hadith - Rukuniyat PDF',
  });
}
