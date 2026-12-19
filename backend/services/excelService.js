const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

/**
 * Generate a beautifully designed, A4-formatted Excel file for registered users.
 * Features:
 * - A4 Paper PageSetup (PaperSize: 9, Portrait, FitToWidth: 1, HorizontalCentered: true)
 * - Repeat print header rows on every page
 * - Two logos on top sides (Left: Logo_Ahle_Hadith, Right: JamatLogo)
 * - Large elegant heading: "SHARI JAMATE AHLE HADITH"
 * - Subtitle: "REGISTERED USERS DIRECTORY"
 * - Auto-adjusted column widths
 * - Professional Islamic Emerald theme with zebra rows & borders
 *
 * @param {Array} users Array of user objects
 * @returns {Promise<Buffer>} Excel file buffer
 */
async function generateUsersExcel(users = []) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'JamaitApp';
  workbook.lastModifiedBy = 'Shari Jamate Ahle Hadith Admin';
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet('Registered Users', {
    pageSetup: {
      paperSize: 9, // A4 ISO paper standard
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0, // Auto-flow pages vertically
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.45,
        bottom: 0.45,
        header: 0.2,
        footer: 0.2,
      },
      horizontalCentered: true,
    },
    views: [{ showGridLines: true }]
  });

  // Repeat table header row (Row 6) on every printed page
  worksheet.pageSetup.printTitlesRow = '6:6';

  // -------------------------------------------------------------
  // Embed Logos (Left & Right)
  // -------------------------------------------------------------
  const possibleAssetsDirs = [
    path.resolve(__dirname, '../../frontend/assets'),
    path.resolve(__dirname, '../assets'),
    path.resolve(process.cwd(), '../frontend/assets'),
    path.resolve(process.cwd(), 'frontend/assets'),
  ];

  let logo1Path = null;
  let logo2Path = null;

  for (const dir of possibleAssetsDirs) {
    const l1 = path.join(dir, 'Logo_Ahle_Hadith.png');
    const l2 = path.join(dir, 'JamatLogo.png');
    if (!logo1Path && fs.existsSync(l1)) logo1Path = l1;
    if (!logo2Path && fs.existsSync(l2)) logo2Path = l2;
  }

  // Fallbacks if one is missing
  if (!logo1Path && logo2Path) logo1Path = logo2Path;
  if (!logo2Path && logo1Path) logo2Path = logo1Path;

  // Add Left Logo (Column A, Rows 2-4)
  if (logo1Path && fs.existsSync(logo1Path)) {
    try {
      const logo1Id = workbook.addImage({
        filename: logo1Path,
        extension: 'png',
      });
      worksheet.addImage(logo1Id, {
        tl: { col: 0.15, row: 1.15 },
        ext: { width: 68, height: 68 },
        editAs: 'oneCell',
      });
    } catch (e) {
      console.warn('Could not embed left logo:', e.message);
    }
  }

  // Add Right Logo (Column G, Rows 2-4)
  if (logo2Path && fs.existsSync(logo2Path)) {
    try {
      const logo2Id = workbook.addImage({
        filename: logo2Path,
        extension: 'png',
      });
      worksheet.addImage(logo2Id, {
        tl: { col: 7.2, row: 1.15 },
        ext: { width: 68, height: 68 },
        editAs: 'oneCell',
      });
    } catch (e) {
      console.warn('Could not embed right logo:', e.message);
    }
  }

  // -------------------------------------------------------------
  // Row Heights Setup
  // -------------------------------------------------------------
  worksheet.getRow(1).height = 10; // Top margin
  worksheet.getRow(2).height = 32; // Main Header
  worksheet.getRow(3).height = 20; // Subtitle
  worksheet.getRow(4).height = 18; // Metadata
  worksheet.getRow(5).height = 10; // Spacing
  worksheet.getRow(6).height = 30; // Table Column Headers

  // -------------------------------------------------------------
  // Header Text (Merged Cells B to F)
  // -------------------------------------------------------------
  // Main Title: Shari Jamate Ahle Hadith
  worksheet.mergeCells('B2:G2');
  const titleCell = worksheet.getCell('B2');
  titleCell.value = 'SHARI JAMATE AHLE HADITH';
  titleCell.font = {
    name: 'Calibri',
    size: 20,
    bold: true,
    color: { argb: 'FF1B6B3C' }, // Deep Islamic Emerald
  };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Subtitle: Registered Users Directory
  worksheet.mergeCells('B3:G3');
  const subCell = worksheet.getCell('B3');
  subCell.value = 'REGISTERED USERS DIRECTORY';
  subCell.font = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FF2D3748' },
  };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Metadata: Date, Count, A4 paper note
  worksheet.mergeCells('B4:G4');
  const metaCell = worksheet.getCell('B4');
  const dateFormatted = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  metaCell.value = `Official Community Record | Exported: ${dateFormatted} | Total Records: ${users.length} | Format: A4`;
  metaCell.font = {
    name: 'Calibri',
    size: 9,
    italic: true,
    color: { argb: 'FF718096' },
  };
  metaCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // -------------------------------------------------------------
  // Table Columns Definition
  // -------------------------------------------------------------
  const columnsConfig = [
    { key: 'sno', header: 'S.NO', minWidth: 8, align: 'center' },
    { key: 'name', header: 'FULL NAME', minWidth: 26, align: 'left' },
    { key: 'occupation', header: 'OCCUPATION', minWidth: 20, align: 'left' },
    { key: 'phone', header: 'MOBILE NUMBER', minWidth: 17, align: 'center' },
    { key: 'email', header: 'EMAIL ADDRESS', minWidth: 28, align: 'left' },
    { key: 'aadhaar', header: 'AADHAAR NUMBER', minWidth: 18, align: 'center' },
    { key: 'role', header: 'ROLE', minWidth: 14, align: 'center' },
    { key: 'joined', header: 'REGISTRATION DATE', minWidth: 18, align: 'center' },
  ];

  // Render Header Row (Row 6)
  const headerRow = worksheet.getRow(6);
  columnsConfig.forEach((col, idx) => {
    const colNum = idx + 1;
    const cell = headerRow.getCell(colNum);
    cell.value = col.header;
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1B6B3C' },
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0E4424' } },
      bottom: { style: 'medium', color: { argb: 'FF0E4424' } },
      left: { style: 'thin', color: { argb: 'FF2D8550' } },
      right: { style: 'thin', color: { argb: 'FF2D8550' } },
    };
  });

  // Track max content length for each column to auto-adjust widths
  const maxContentLength = columnsConfig.map(c => c.header.length);

  // -------------------------------------------------------------
  // Render Data Rows (Rows 7+)
  // -------------------------------------------------------------
  users.forEach((user, index) => {
    const rowNum = 7 + index;
    const row = worksheet.getRow(rowNum);
    row.height = 23;

    const isEven = index % 2 === 0;
    const rowBgColor = isEven ? 'FFFFFFFF' : 'FFF4F9F5'; // Alternating clean mint-white

    // Format fields
    const snoVal = index + 1;
    const nameVal = user.name || 'N/A';
    const occupationVal = user.occupation || 'N/A';
    const phoneVal = user.phone || 'N/A';
    const emailVal = user.email || 'N/A';
    const aadhaarVal = user.aadhaar || 'N/A';
    const roleVal = user.role ? (user.role.charAt(0).toUpperCase() + user.role.slice(1).replace('_', ' ')) : 'User';
    
    let joinedVal = 'N/A';
    if (user.created_at) {
      try {
        joinedVal = new Date(user.created_at).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      } catch (e) {
        joinedVal = String(user.created_at).slice(0, 10);
      }
    }

    const rowData = [snoVal, nameVal, occupationVal, phoneVal, emailVal, aadhaarVal, roleVal, joinedVal];

    rowData.forEach((val, colIdx) => {
      const colNum = colIdx + 1;
      const cell = row.getCell(colNum);
      cell.value = val;
      cell.font = {
        name: 'Calibri',
        size: 10,
        color: { argb: 'FF1A202C' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: rowBgColor },
      };
      cell.alignment = {
        horizontal: columnsConfig[colIdx].align,
        vertical: 'middle',
        indent: columnsConfig[colIdx].align === 'left' ? 1 : 0,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      // Measure max length for auto-width
      const strLen = String(val).length;
      if (strLen > maxContentLength[colIdx]) {
        maxContentLength[colIdx] = strLen;
      }
    });
  });

  // -------------------------------------------------------------
  // Summary / Footer Row
  // -------------------------------------------------------------
  const summaryRowNum = 7 + users.length;
  const summaryRow = worksheet.getRow(summaryRowNum);
  summaryRow.height = 24;

  // Merge A to H for Total Users Count
  worksheet.mergeCells(`A${summaryRowNum}:H${summaryRowNum}`);
  for (let c = 1; c <= 8; c++) {
    const cell = summaryRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F5E9' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF1B6B3C' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E0' } },
      left: c === 1 ? { style: 'thin', color: { argb: 'FFCBD5E0' } } : undefined,
      right: c === 8 ? { style: 'thin', color: { argb: 'FFCBD5E0' } } : undefined,
    };
  }
  const sumLeftCell = worksheet.getCell(`A${summaryRowNum}`);
  sumLeftCell.value = `Total Registered Users: ${users.length}`;
  sumLeftCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1B6B3C' } };
  sumLeftCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  // -------------------------------------------------------------
  // Apply Auto-Adjusted Column Widths
  // -------------------------------------------------------------
  columnsConfig.forEach((cfg, idx) => {
    const colNum = idx + 1;
    const computedWidth = Math.max(cfg.minWidth, maxContentLength[idx] + 3);
    worksheet.getColumn(colNum).width = computedWidth;
  });

  // Return workbook buffer
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;
}

/**
 * Generate a print-ready A4 Portrait Excel file for Rukuniyat records with embedded logos
 * and EXACTLY 60 members per printed page (rows 1-60 on Page 1, 61-120 on Page 2, etc.).
 */
async function generateRukuniyatExcel(records = [], meta = {}) {
  const ROWS_PER_PAGE = 60;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'JamaitApp';
  workbook.lastModifiedBy = 'Shahri Jamiyat Ahl E Hadees Kurnool';
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet('Rukuniyat Records', {
    pageSetup: {
      paperSize: 9, // A4 ISO
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1, // Fit ALL 8 columns onto ONE page width
      fitToHeight: 0, // Honor explicit 60-row horizontal page breaks
      margins: {
        left: 0.18,
        right: 0.18,
        top: 0.22,
        bottom: 0.22,
        header: 0.08,
        footer: 0.08,
      },
      horizontalCentered: true,
    },
    views: [{ showGridLines: true, state: 'frozen', ySplit: 6 }],
  });

  // Repeat title + column header on every printed page
  worksheet.pageSetup.printTitlesRow = '1:6';

  // Use lightweight logo.png (70 KB) so mobile Excel/WPS never renders blank sheets from oversized images
  const possibleAssetsDirs = [
    path.resolve(__dirname, '../../frontend/assets'),
    path.resolve(__dirname, '../assets'),
    path.resolve(process.cwd(), '../frontend/assets'),
    path.resolve(process.cwd(), 'frontend/assets'),
  ];

  // Prefer compact 12 KB jamat_logo_card.jpg (exact Shahri Jamiyat Ahl E Hadees Kurnool logo!)
  let logo1Path = null;
  let logo2Path = null;
  let logoExt = 'jpeg';
  for (const dir of possibleAssetsDirs) {
    const exactJpg = path.join(dir, 'jamat_logo_card.jpg');
    const compact = path.join(dir, 'logo.png');
    const l2 = path.join(dir, 'JamatLogo.png');
    if (!logo1Path && fs.existsSync(exactJpg)) {
      logo1Path = exactJpg;
      logo2Path = exactJpg;
      logoExt = 'jpeg';
      break;
    }
    if (!logo1Path && fs.existsSync(compact)) {
      logo1Path = compact;
      logo2Path = compact;
      logoExt = 'png';
    } else if (!logo1Path && fs.existsSync(l2)) {
      logo1Path = l2;
      logo2Path = l2;
      logoExt = 'png';
    }
  }

  if (logo1Path && fs.existsSync(logo1Path)) {
    try {
      const logo1Id = workbook.addImage({ filename: logo1Path, extension: logoExt });
      worksheet.addImage(logo1Id, {
        tl: { col: 0.05, row: 0.3 },
        ext: { width: 42, height: 42 },
        editAs: 'oneCell',
      });
    } catch (e) {
      console.warn('Rukuniyat Excel left logo skip:', e.message);
    }
  }

  if (logo2Path && fs.existsSync(logo2Path)) {
    try {
      const logo2Id = workbook.addImage({ filename: logo2Path, extension: logoExt });
      worksheet.addImage(logo2Id, {
        tl: { col: 7.25, row: 0.3 },
        ext: { width: 42, height: 42 },
        editAs: 'oneCell',
      });
    } catch (e) {
      console.warn('Rukuniyat Excel right logo skip:', e.message);
    }
  }

  // Compact header rows (total ~71pt -> leaves full space for EXACTLY 60 rows on A4 Portrait!)
  worksheet.getRow(1).height = 6;
  worksheet.getRow(2).height = 20;
  worksheet.getRow(3).height = 13;
  worksheet.getRow(4).height = 12;
  worksheet.getRow(5).height = 4;
  worksheet.getRow(6).height = 16;

  worksheet.mergeCells('B2:G2');
  const titleCell = worksheet.getCell('B2');
  titleCell.value = 'SHAHRI JAMIYAT AHL E HADEES KURNOOL';
  titleCell.font = { name: 'Calibri', size: 13.5, bold: true, color: { argb: 'FF0C4324' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  worksheet.mergeCells('B3:G3');
  const subCell = worksheet.getCell('B3');
  subCell.value = 'RUKUNIYAT MEMBERSHIP RECORDS (60 MEMBERS / PAGE)';
  subCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF8F680D' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const exportDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const totalTxt = meta?.totalCount ? ` of ${Number(meta.totalCount).toLocaleString('en-IN')} total` : '';
  const filterTxt = meta?.searchQuery ? ` | Filter: "${meta.searchQuery}"` : '';

  worksheet.mergeCells('B4:G4');
  const metaCell = worksheet.getCell('B4');
  metaCell.value = `Exported: ${exportDate} | Records: ${records.length.toLocaleString('en-IN')}${totalTxt}${filterTxt} | A4 Portrait`;
  metaCell.font = { name: 'Calibri', size: 7.5, italic: true, color: { argb: 'FF4A5568' } };
  metaCell.alignment = { horizontal: 'center', vertical: 'middle' };

  for (let c = 1; c <= 8; c++) {
    worksheet.getRow(5).getCell(c).border = {
      bottom: { style: 'medium', color: { argb: 'FFD4AF37' } },
    };
  }

  const columnsConfig = [
    { key: 'sno', header: 'S.NO', width: 5.5, align: 'center' },
    { key: 'name', header: 'FULL NAME', width: 22, align: 'left' },
    { key: 'phone', header: 'MOBILE', width: 13, align: 'center' },
    { key: 'aadhaar', header: 'AADHAAR NO.', width: 16, align: 'center' },
    { key: 'address', header: 'DOOR NO. & AREA', width: 26, align: 'left' },
    { key: 'payment', header: 'PAYMENT', width: 12, align: 'center' },
    { key: 'status', header: 'STATUS', width: 10, align: 'center' },
    { key: 'date', header: 'DATE', width: 11, align: 'center' },
  ];

  const headerRow = worksheet.getRow(6);
  columnsConfig.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { name: 'Calibri', size: 7.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0C4324' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF082E18' } },
      bottom: { style: 'medium', color: { argb: 'FFD4AF37' } },
      left: { style: 'thin', color: { argb: 'FF2D8550' } },
      right: { style: 'thin', color: { argb: 'FF2D8550' } },
    };
  });

  records.forEach((rec, index) => {
    const rowNum = 7 + index;
    const row = worksheet.getRow(rowNum);
    row.height = 11.4; // 60 * 11.4 = 684pt -> exact fit on A4 Portrait!

    const bgColor = index % 2 === 0 ? 'FFFFFFFF' : 'FFF4F9F5';
    const rawAadhaar = String(rec?.aadhaar || '').replace(/\D/g, '').slice(0, 12);
    const aadhaarFormatted =
      rawAadhaar.length >= 4
        ? `XXXX XXXX ${rawAadhaar.slice(-4)}`
        : 'XXXX XXXX XXXX';

    const door = String(rec?.door_no || '').trim();
    const area = String(rec?.area || '').trim();
    const combinedAddr = door && area ? `D.No ${door}, ${area}` : door || area || '-';

    const rawPayStatus = String(rec?.payment_status || '').toLowerCase();
    const isRowPaid = rawPayStatus === 'paid' || rawPayStatus === 'completed';
    const payStatus = isRowPaid ? 'PAID' : 'PENDING';
    const payAmt = Number(rec?.payment_amount) || 0;
    const payDisplay = payAmt > 0 ? `${payStatus} Rs.${payAmt}` : payStatus;

    const statusUpper = isRowPaid ? 'APPROVED' : String(rec?.status || 'pending').toUpperCase();
    let statusColor = 'FF92400E';
    let statusBg = 'FFFEF3C7';
    if (statusUpper === 'APPROVED' || statusUpper === 'VERIFIED') {
      statusColor = 'FF166534';
      statusBg = 'FFDCFCE7';
    } else if (statusUpper === 'REJECTED') {
      statusColor = 'FF991B1B';
      statusBg = 'FFFEE2E2';
    }

    let dateVal = '-';
    if (rec?.created_at) {
      try {
        dateVal = new Date(rec.created_at).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
      } catch (_) {
        dateVal = String(rec.created_at).slice(0, 10);
      }
    }

    const rowData = [
      index + 1,
      rec?.name || '-',
      String(rec?.phone || '-'),
      aadhaarFormatted,
      combinedAddr,
      payDisplay,
      statusUpper,
      dateVal,
    ];

    rowData.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = {
        name: 'Calibri',
        size: 7,
        bold: colIdx === 0 || colIdx === 6,
        color: { argb: colIdx === 6 ? statusColor : 'FF1A202C' },
      };
      if (colIdx === 2 || colIdx === 3) {
        cell.numFmt = '@';
      }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: colIdx === 6 ? statusBg : bgColor },
      };
      cell.alignment = {
        horizontal: columnsConfig[colIdx].align,
        vertical: 'middle',
        shrinkToFit: true,
      };
      cell.border = {
        top: { style: 'hair', color: { argb: 'FFD0DFD5' } },
        bottom: { style: 'hair', color: { argb: 'FFD0DFD5' } },
        left: { style: 'hair', color: { argb: 'FFD0DFD5' } },
        right: { style: 'hair', color: { argb: 'FFD0DFD5' } },
      };
    });

    // EXACT hard horizontal page break after every 60th member!
    if ((index + 1) % ROWS_PER_PAGE === 0 && index + 1 < records.length) {
      row.addPageBreak();
    }
  });

  const summaryRowNum = 7 + records.length;
  const summaryRow = worksheet.getRow(summaryRowNum);
  summaryRow.height = 16;
  worksheet.mergeCells(`A${summaryRowNum}:H${summaryRowNum}`);
  for (let c = 1; c <= 8; c++) {
    const cell = summaryRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F5E9' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0C4324' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E0' } },
    };
  }
  const sumCell = worksheet.getCell(`A${summaryRowNum}`);
  sumCell.value = `Total Exported: ${records.length.toLocaleString('en-IN')}${totalTxt}  •  60 Members Per Page  •  Shahri Jamiyat Ahl E Hadees Kurnool`;
  sumCell.font = { name: 'Calibri', size: 7.5, bold: true, color: { argb: 'FF0C4324' } };
  sumCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  columnsConfig.forEach((cfg, idx) => {
    worksheet.getColumn(idx + 1).width = cfg.width;
  });

  worksheet.autoFilter = `A6:H${Math.max(6, 6 + records.length)}`;
  worksheet.pageSetup.printArea = `A1:H${summaryRowNum}`;

  return workbook.xlsx.writeBuffer();
}

module.exports = { generateUsersExcel, generateRukuniyatExcel };
