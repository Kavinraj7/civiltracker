import { Quotation } from '@/types';
import { CLIENT_LOGO_BASE64 } from '@/lib/clientLogo';
import { QUOTATION_SPEC_SECTIONS } from '@/lib/quotationTemplate';
import { formatDate } from '@/lib/utils';

const PAGE_W = 595.28; // A4 Portrait width in pt
const PAGE_H = 841.89; // A4 Portrait height in pt
const MARGIN_X = 42;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 511.28 pt
const MARGIN_TOP = 36;
const MARGIN_BOTTOM = 46;

// Exact Adobe Type1 AFM glyph widths (in 1/1000 em) for WinAnsi ASCII 32..126
const HELVETICA_WIDTHS: number[] = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD_WIDTHS: number[] = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

function sanitizePdfText(input: string): string {
  return (input || '')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/\u00BE/g, '3/4')
    .replace(/\u00BD/g, '1/2')
    .replace(/\u00BC/g, '1/4')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(text: string): string {
  return sanitizePdfText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatRupeesAscii(amount: number): string {
  const num = Number(amount) || 0;
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(num)}`;
}

function measureTextWidth(text: string, fontSize: number, bold = false): number {
  const clean = sanitizePdfText(text);
  const table = bold ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  let units = 0;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      units += table[code - 32];
    } else {
      units += 556;
    }
  }
  return (units / 1000) * fontSize;
}

function wrapText(text: string, maxWidth: number, fontSize: number, bold = false): string[] {
  const raw = (text || '').trim();
  if (!raw) return [''];
  // Preserve explicit line breaks BEFORE sanitizing non-printable characters
  const paragraphs = raw.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const cleanPara = sanitizePdfText(para).trim();
    if (!cleanPara) {
      lines.push('');
      continue;
    }
    const words = cleanPara.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (measureTextWidth(candidate, fontSize, bold) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function base64ToUint8Array(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function asciiToBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

export function generateQuotationPdfBytes(quotation: Quotation): Uint8Array {
  const pageStreams: string[][] = [[]];
  let currentPageIdx = 0;
  let cursorY = PAGE_H - MARGIN_TOP;

  const stream = () => pageStreams[currentPageIdx];

  const newPage = () => {
    pageStreams.push([]);
    currentPageIdx = pageStreams.length - 1;
    cursorY = PAGE_H - MARGIN_TOP;
  };

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN_BOTTOM) {
      newPage();
    }
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    options?: {
      size?: number;
      bold?: boolean;
      rgb?: [number, number, number];
      align?: 'left' | 'right' | 'center';
      boxWidth?: number;
    }
  ) => {
    const size = options?.size ?? 10;
    const bold = options?.bold ?? false;
    const [r, g, b] = options?.rgb ?? [0.06, 0.09, 0.16];
    const fontKey = bold ? '/F2' : '/F1';
    const w = measureTextWidth(text, size, bold);

    let drawX = x;
    if (options?.align === 'right') {
      drawX = (options.boxWidth ? x + options.boxWidth : x) - w;
    } else if (options?.align === 'center' && options.boxWidth) {
      drawX = x + Math.max(0, (options.boxWidth - w) / 2);
    }

    stream().push(
      `BT ${fontKey} ${size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfString(text)}) Tj ET`
    );
  };

  const fillRect = (x: number, yBottom: number, w: number, h: number, rgb: [number, number, number]) => {
    stream().push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`
    );
  };

  const strokeRect = (x: number, yBottom: number, w: number, h: number, rgb: [number, number, number], lineWidth = 0.6) => {
    stream().push(
      `q ${lineWidth.toFixed(2)} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`
    );
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number], lineWidth = 0.7) => {
    stream().push(
      `q ${lineWidth.toFixed(2)} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`
    );
  };

  // 1. Centered ELITE HOMES Logo at top
  const logoW = 140;
  const logoH = logoW * (613 / 1024); // ~83.8 pt
  const logoX = (PAGE_W - logoW) / 2;
  const logoY = cursorY - logoH;
  stream().push(`q ${logoW.toFixed(2)} 0 0 ${logoH.toFixed(2)} ${logoX.toFixed(2)} ${logoY.toFixed(2)} cm /Im1 Do Q`);
  cursorY = logoY - 12;

  // Divider line under logo
  drawLine(MARGIN_X, cursorY, PAGE_W - MARGIN_X, cursorY, [0.82, 0.85, 0.90], 0.9);
  cursorY -= 18;

  // 2. Two-column Header Block matching Preview:
  //    Left: QUOTATION -> To -> recipient lines one after another
  //    Right: Date at top right corner -> Ref right underneath
  const headerStartY = cursorY;

  // Right column
  const dateDisplay = quotation.date ? formatDate(quotation.date) : '';
  drawText(`Date: ${dateDisplay}`, PAGE_W - MARGIN_X, headerStartY, {
    size: 10,
    bold: true,
    align: 'right',
    rgb: [0.09, 0.13, 0.2],
  });
  let rightBottomY = headerStartY - 14;
  if (quotation.quotationNumber) {
    drawText(`Ref: ${quotation.quotationNumber}`, PAGE_W - MARGIN_X, rightBottomY, {
      size: 8.5,
      bold: false,
      align: 'right',
      rgb: [0.39, 0.45, 0.55],
    });
    rightBottomY -= 12;
  }

  // Left column
  drawText('QUOTATION', MARGIN_X, headerStartY, {
    size: 9.5,
    bold: true,
    rgb: [0.39, 0.45, 0.55],
  });
  let leftY = headerStartY - 17;
  drawText('To', MARGIN_X, leftY, { size: 10.5, bold: true, rgb: [0.06, 0.09, 0.16] });
  leftY -= 15;

  const toLines = wrapText(quotation.toRecipient || '', 320, 10, false);
  for (const line of toLines) {
    if (line === '') {
      leftY -= 7;
      continue;
    }
    drawText(line, MARGIN_X + 10, leftY, { size: 10, rgb: [0.15, 0.2, 0.28] });
    leftY -= 14;
  }

  cursorY = Math.min(leftY, rightBottomY) - 12;

  // 4. Intro Paragraph
  const introLines = wrapText(quotation.introText || '', CONTENT_W, 10, false);
  for (const line of introLines) {
    ensureSpace(14);
    drawText(line, MARGIN_X, cursorY, { size: 10, bold: false, rgb: [0.09, 0.13, 0.2] });
    cursorY -= 14;
  }
  cursorY -= 10;

  // 5. Work Items Table (SL No, Description of work, Qty, Amount)
  const colWidths = [48, 293.28, 75, 95]; // sum = 511.28
  const colXs = [
    MARGIN_X,
    MARGIN_X + colWidths[0],
    MARGIN_X + colWidths[0] + colWidths[1],
    MARGIN_X + colWidths[0] + colWidths[1] + colWidths[2],
  ];

  const drawTableHeader = () => {
    const headerH = 24;
    ensureSpace(headerH + 22);
    const yBottom = cursorY - headerH;
    fillRect(MARGIN_X, yBottom, CONTENT_W, headerH, [0.118, 0.161, 0.231]);
    strokeRect(MARGIN_X, yBottom, CONTENT_W, headerH, [0.118, 0.161, 0.231], 0.6);

    const textY = yBottom + 8.5;
    drawText('SL No', colXs[0], textY, { size: 9, bold: true, align: 'center', boxWidth: colWidths[0], rgb: [1, 1, 1] });
    drawText('Description of work', colXs[1] + 8, textY, { size: 9, bold: true, rgb: [1, 1, 1] });
    drawText('Qty', colXs[2], textY, { size: 9, bold: true, align: 'center', boxWidth: colWidths[2], rgb: [1, 1, 1] });
    drawText('Amount', colXs[3], textY, { size: 9, bold: true, align: 'right', boxWidth: colWidths[3] - 8, rgb: [1, 1, 1] });

    cursorY = yBottom;
  };

  drawTableHeader();

  const items = quotation.items || [];
  items.forEach((item, idx) => {
    const descLines = wrapText(item.description || '-', colWidths[1] - 16, 9.2, false);
    const qtyLines = wrapText(item.qty || '-', colWidths[2] - 10, 9.2, false);
    const maxLines = Math.max(1, descLines.length, qtyLines.length);
    const rowH = Math.max(24, maxLines * 13 + 11);

    if (cursorY - rowH < MARGIN_BOTTOM) {
      newPage();
      drawTableHeader();
    }

    const yBottom = cursorY - rowH;
    if (idx % 2 === 1) {
      fillRect(MARGIN_X, yBottom, CONTENT_W, rowH, [0.973, 0.980, 0.988]);
    }

    // Borders
    strokeRect(colXs[0], yBottom, colWidths[0], rowH, [0.78, 0.82, 0.88], 0.5);
    strokeRect(colXs[1], yBottom, colWidths[1], rowH, [0.78, 0.82, 0.88], 0.5);
    strokeRect(colXs[2], yBottom, colWidths[2], rowH, [0.78, 0.82, 0.88], 0.5);
    strokeRect(colXs[3], yBottom, colWidths[3], rowH, [0.78, 0.82, 0.88], 0.5);

    const firstLineY = cursorY - 14.5;
    drawText(item.slNo || String(idx + 1), colXs[0], firstLineY, {
      size: 9.2,
      bold: true,
      align: 'center',
      boxWidth: colWidths[0],
      rgb: [0.2, 0.25, 0.33],
    });

    descLines.forEach((line, lIdx) => {
      if (!line) return;
      drawText(line, colXs[1] + 8, firstLineY - lIdx * 13, {
        size: 9.2,
        rgb: [0.09, 0.13, 0.2],
      });
    });

    qtyLines.forEach((line, lIdx) => {
      if (!line) return;
      drawText(line, colXs[2], firstLineY - lIdx * 13, {
        size: 9.2,
        align: 'center',
        boxWidth: colWidths[2],
        rgb: [0.15, 0.2, 0.28],
      });
    });

    drawText(formatRupeesAscii(item.amount), colXs[3], firstLineY, {
      size: 9.2,
      bold: true,
      align: 'right',
      boxWidth: colWidths[3] - 8,
      rgb: [0.06, 0.09, 0.16],
    });

    cursorY = yBottom;
  });

  // Total Row
  const computedTotal = items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
  const totalRowH = 25;
  if (cursorY - totalRowH < MARGIN_BOTTOM) {
    newPage();
    drawTableHeader();
  }
  const totalYBottom = cursorY - totalRowH;
  fillRect(MARGIN_X, totalYBottom, CONTENT_W, totalRowH, [0.996, 0.953, 0.78]);
  strokeRect(MARGIN_X, totalYBottom, CONTENT_W - colWidths[3], totalRowH, [0.85, 0.65, 0.25], 0.7);
  strokeRect(colXs[3], totalYBottom, colWidths[3], totalRowH, [0.85, 0.65, 0.25], 0.7);

  drawText('Total Amount', MARGIN_X, totalYBottom + 8.5, {
    size: 9.8,
    bold: true,
    align: 'right',
    boxWidth: CONTENT_W - colWidths[3] - 10,
    rgb: [0.35, 0.2, 0.02],
  });
  drawText(formatRupeesAscii(quotation.totalAmount || computedTotal), colXs[3], totalYBottom + 8.5, {
    size: 10,
    bold: true,
    align: 'right',
    boxWidth: colWidths[3] - 8,
    rgb: [0.35, 0.2, 0.02],
  });
  cursorY = totalYBottom - 20;

  // 6. Specifications Sections
  for (const section of QUOTATION_SPEC_SECTIONS) {
    ensureSpace(26);
    drawText(section.title, MARGIN_X, cursorY, { size: 9.6, bold: true, rgb: [0.06, 0.09, 0.16] });
    cursorY -= 13;

    for (const clause of section.items) {
      const wrapped = wrapText(clause, CONTENT_W - 14, 8.9, false);
      ensureSpace(wrapped.length * 11.5 + 2);
      for (const wLine of wrapped) {
        drawText(wLine, MARGIN_X + 10, cursorY, { size: 8.9, rgb: [0.2, 0.25, 0.33] });
        cursorY -= 11.5;
      }
    }
    cursorY -= 6;
  }

  // 7. Extra Amenities Note + 8. Signature / Regards (with clean separation & generous gap above Regards)
  const noteLines = wrapText(quotation.extraAmenitiesNote || '', CONTENT_W, 9.2, true);
  const closingBlockHeight = 14 + 14 + noteLines.length * 13 + 30 + 30;
  ensureSpace(closingBlockHeight);

  cursorY -= 10;
  drawLine(MARGIN_X, cursorY, PAGE_W - MARGIN_X, cursorY, [0.86, 0.89, 0.93], 0.7);
  cursorY -= 16;

  for (const nLine of noteLines) {
    drawText(nLine, MARGIN_X, cursorY, { size: 9.2, bold: true, rgb: [0.12, 0.16, 0.23] });
    cursorY -= 13;
  }

  // Generous gap before Regards
  cursorY -= 26;
  drawText('Regards:', MARGIN_X, cursorY, { size: 10, bold: true, rgb: [0.06, 0.09, 0.16] });
  cursorY -= 15;
  drawText(quotation.regardsName || 'RiyazAhmed,', MARGIN_X, cursorY, {
    size: 10.5,
    bold: true,
    rgb: [0.06, 0.09, 0.16],
  });

  // Add subtle footer to every page
  const totalPages = pageStreams.length;
  for (let p = 0; p < totalPages; p++) {
    const footerCmd = `BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 ${MARGIN_X.toFixed(2)} 24.00 Tm (ELITE HOMES - Quotation) Tj ET`;
    const pageLabel = `Page ${p + 1} of ${totalPages}`;
    const pW = measureTextWidth(pageLabel, 8, false);
    const pageNumCmd = `BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 ${(PAGE_W - MARGIN_X - pW).toFixed(2)} 24.00 Tm (${escapePdfString(pageLabel)}) Tj ET`;
    pageStreams[p].push(footerCmd, pageNumCmd);
  }

  // Assemble PDF binary objects
  const logoBytes = base64ToUint8Array(CLIENT_LOGO_BASE64);
  const objects: Uint8Array[] = [];

  const pageObjNumbers: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    pageObjNumbers.push(6 + i * 2);
  }

  objects.push(asciiToBytes(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`));
  objects.push(
    asciiToBytes(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`
    )
  );
  objects.push(
    asciiToBytes(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`)
  );
  objects.push(
    asciiToBytes(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`)
  );

  const imgHeader = asciiToBytes(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width 1024 /Height 613 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoBytes.length} >>\nstream\n`
  );
  const imgFooter = asciiToBytes(`\nendstream\nendobj\n`);
  const imgCombined = new Uint8Array(imgHeader.length + logoBytes.length + imgFooter.length);
  imgCombined.set(imgHeader, 0);
  imgCombined.set(logoBytes, imgHeader.length);
  imgCombined.set(imgFooter, imgHeader.length + logoBytes.length);
  objects.push(imgCombined);

  for (let i = 0; i < totalPages; i++) {
    const pageObjNum = 6 + i * 2;
    const contentObjNum = pageObjNum + 1;
    const streamStr = pageStreams[i].join('\n');
    const streamBytes = asciiToBytes(streamStr);

    objects.push(
      asciiToBytes(
        `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
      )
    );
    objects.push(
      asciiToBytes(
        `${contentObjNum} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`
      )
    );
  }

  const headerBytes = asciiToBytes(`%PDF-1.4\n%\xFF\xFF\xFF\xFF\n`);
  const offsets: number[] = [0];
  let currentOffset = headerBytes.length;

  for (const obj of objects) {
    offsets.push(currentOffset);
    currentOffset += obj.length;
  }

  const xrefOffset = currentOffset;
  let xrefStr = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xrefStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailerStr = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const xrefBytes = asciiToBytes(xrefStr + trailerStr);

  const totalLen = currentOffset + xrefBytes.length;
  const pdf = new Uint8Array(totalLen);
  let pos = 0;
  pdf.set(headerBytes, pos);
  pos += headerBytes.length;
  for (const obj of objects) {
    pdf.set(obj, pos);
    pos += obj.length;
  }
  pdf.set(xrefBytes, pos);

  return pdf;
}

export function downloadQuotationPdf(quotation: Quotation): void {
  const bytes = generateQuotationPdfBytes(quotation);
  const arrayBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arrayBuffer).set(bytes);
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const safeClient = (quotation.toRecipient || 'Client')
    .split(/\r?\n/)[0]
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32) || 'Client';
  const fileName = `ELITE_HOMES_Quotation_${safeClient}_${quotation.date || 'Document'}.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
