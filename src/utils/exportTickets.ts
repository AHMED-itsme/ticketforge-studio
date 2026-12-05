import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { CsvDataset, ExportSettings, TicketBox } from '../types';
import { renderTicketToCanvas } from './renderTicket';

function sanitizeFileName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function getTicketBaseName(
  row: Record<string, string> | undefined,
  index: number,
  nameColumn: string
): string {
  const num = String(index + 1).padStart(3, '0');
  const rawName = row && nameColumn ? (row[nameColumn] ?? '').trim() : '';
  const clean = rawName ? sanitizeFileName(rawName) : 'ticket';
  return `${num}_${clean || 'ticket'}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG'));
    }, 'image/png');
  });
}

export async function downloadSingleTicketPng(
  templateImg: HTMLImageElement,
  templateWidth: number,
  templateHeight: number,
  boxes: TicketBox[],
  row: Record<string, string> | undefined,
  index: number,
  nameColumn: string,
  scale: number
) {
  const canvas = await renderTicketToCanvas(templateImg, templateWidth, templateHeight, boxes, row, scale);
  const blob = await canvasToBlob(canvas);
  const baseName = getTicketBaseName(row, index, nameColumn);
  triggerBlobDownload(blob, `${baseName}.png`);
}

export async function downloadSingleTicketPdf(
  templateImg: HTMLImageElement,
  templateWidth: number,
  templateHeight: number,
  boxes: TicketBox[],
  row: Record<string, string> | undefined,
  index: number,
  nameColumn: string,
  scale: number
) {
  const canvas = await renderTicketToCanvas(templateImg, templateWidth, templateHeight, boxes, row, scale);
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const orientation = templateWidth >= templateHeight ? 'landscape' : 'portrait';
  // Use mm scaled cleanly around 200mm wide (or proportional)
  const pdfW = templateWidth >= templateHeight ? 210 : 148;
  const pdfH = (pdfW * templateHeight) / templateWidth;
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [pdfW, pdfH],
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  const baseName = getTicketBaseName(row, index, nameColumn);
  pdf.save(`${baseName}.pdf`);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function generateTicketPayload(
  templateImg: HTMLImageElement,
  templateWidth: number,
  templateHeight: number,
  boxes: TicketBox[],
  row: Record<string, string> | undefined,
  index: number,
  nameColumn: string,
  scale: number,
  format: 'pdf' | 'png'
): Promise<{
  fileBase64: string;
  fileName: string;
  mimeType: 'application/pdf' | 'image/png';
}> {
  const canvas = await renderTicketToCanvas(
    templateImg,
    templateWidth,
    templateHeight,
    boxes,
    row,
    scale
  );
  const baseName = getTicketBaseName(row, index, nameColumn);

  if (format === 'png') {
    const dataUrl = canvas.toDataURL('image/png', 1.0);
    const fileBase64 = dataUrl.split(',')[1] ?? '';
    return {
      fileBase64,
      fileName: `${baseName}.png`,
      mimeType: 'image/png',
    };
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const orientation = templateWidth >= templateHeight ? 'landscape' : 'portrait';
  const pdfW = templateWidth >= templateHeight ? 210 : 148;
  const pdfH = (pdfW * templateHeight) / templateWidth;
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [pdfW, pdfH],
  });
  pdf.addImage(dataUrl, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  const ab = pdf.output('arraybuffer');
  return {
    fileBase64: arrayBufferToBase64(ab),
    fileName: `${baseName}.pdf`,
    mimeType: 'application/pdf',
  };
}

export async function runBatchExport(
  templateImg: HTMLImageElement,
  templateWidth: number,
  templateHeight: number,
  boxes: TicketBox[],
  dataset: CsvDataset,
  settings: ExportSettings,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const rows = dataset.rows.length > 0 ? dataset.rows : [{}];
  const total = rows.length;

  if (settings.mode === 'png-zip') {
    const zip = new JSZip();
    for (let i = 0; i < total; i++) {
      onProgress?.(i + 1, total);
      const canvas = await renderTicketToCanvas(
        templateImg,
        templateWidth,
        templateHeight,
        boxes,
        rows[i],
        settings.scale
      );
      const blob = await canvasToBlob(canvas);
      const baseName = getTicketBaseName(rows[i], i, settings.nameColumn);
      zip.file(`${baseName}.png`, blob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(zipBlob, `tickets_png_${total}.zip`);
    return;
  }

  if (settings.mode === 'pdf-zip') {
    const zip = new JSZip();
    const orientation = templateWidth >= templateHeight ? 'landscape' : 'portrait';
    const pdfW = templateWidth >= templateHeight ? 210 : 148;
    const pdfH = (pdfW * templateHeight) / templateWidth;

    for (let i = 0; i < total; i++) {
      onProgress?.(i + 1, total);
      const canvas = await renderTicketToCanvas(
        templateImg,
        templateWidth,
        templateHeight,
        boxes,
        rows[i],
        settings.scale
      );
      const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF({
        orientation,
        unit: 'mm',
        format: [pdfW, pdfH],
      });
      pdf.addImage(dataUrl, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
      const pdfBlob = pdf.output('blob');
      const baseName = getTicketBaseName(rows[i], i, settings.nameColumn);
      zip.file(`${baseName}.pdf`, pdfBlob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(zipBlob, `tickets_pdf_${total}.zip`);
    return;
  }

  // Multi-page printable PDF with multiple tickets per page
  const pageSizes = {
    a4: { w: 210, h: 297 },
    letter: { w: 215.9, h: 279.4 },
  };
  const baseSize = pageSizes[settings.pageSize];
  const pageW = settings.pageOrientation === 'landscape' ? baseSize.h : baseSize.w;
  const pageH = settings.pageOrientation === 'landscape' ? baseSize.w : baseSize.h;

  const pdf = new jsPDF({
    orientation: settings.pageOrientation,
    unit: 'mm',
    format: settings.pageSize,
  });

  const cols = Math.max(1, settings.columns);
  const rowsPerPage = Math.max(1, settings.rowsPerPage);
  const perPage = cols * rowsPerPage;
  const margin = Math.max(2, settings.marginMm);
  const gap = Math.max(0, settings.gapMm);

  const availW = pageW - margin * 2 - gap * (cols - 1);
  const availH = pageH - margin * 2 - gap * (rowsPerPage - 1);
  const cellW = availW / cols;
  const cellH = availH / rowsPerPage;

  const ticketAspect = templateWidth / templateHeight;
  let drawW = cellW;
  let drawH = drawW / ticketAspect;
  if (drawH > cellH) {
    drawH = cellH;
    drawW = drawH * ticketAspect;
  }

  for (let i = 0; i < total; i++) {
    onProgress?.(i + 1, total);
    const slotOnPage = i % perPage;
    if (i > 0 && slotOnPage === 0) {
      pdf.addPage();
    }

    const colIdx = slotOnPage % cols;
    const rowIdx = Math.floor(slotOnPage / cols);
    const cellX = margin + colIdx * (cellW + gap);
    const cellY = margin + rowIdx * (cellH + gap);

    const drawX = cellX + (cellW - drawW) / 2;
    const drawY = cellY + (cellH - drawH) / 2;

    const canvas = await renderTicketToCanvas(
      templateImg,
      templateWidth,
      templateHeight,
      boxes,
      rows[i],
      settings.scale
    );
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(dataUrl, 'JPEG', drawX, drawY, drawW, drawH, undefined, 'FAST');

    if (settings.showCutGuides) {
      pdf.setDrawColor(160, 160, 160);
      pdf.setLineWidth(0.2);
      pdf.setLineDashPattern([1.5, 1.5], 0);
      pdf.rect(drawX, drawY, drawW, drawH);
      pdf.setLineDashPattern([], 0);
    }
  }

  pdf.save(`tickets_printable_${total}.pdf`);
}
