import QRCode from 'qrcode';
import { TicketBox } from '../types';

let measureCtx: CanvasRenderingContext2D | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (!measureCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    measureCtx = c.getContext('2d');
  }
  return measureCtx;
}

export function resolveBoxText(box: TicketBox, row?: Record<string, string>): string {
  if (box.kind === 'static') {
    const val = box.staticText ?? '';
    return box.uppercase ? val.toUpperCase() : val;
  }
  if (box.kind === 'csv') {
    const raw = row && box.csvColumn ? (row[box.csvColumn] ?? '').trim() : '';
    const base = raw.length > 0 ? raw : box.fallbackText;
    const combined = `${box.prefix}${base}${box.suffix}`;
    return box.uppercase ? combined.toUpperCase() : combined;
  }
  return '';
}

export function buildCanvasFont(box: TicketBox, fontSizePx: number): string {
  const style = box.italic ? 'italic ' : '';
  return `${style}${box.fontWeight} ${fontSizePx}px ${box.fontFamily}`;
}

/**
 * Computes the fitted font size (in template-pixel units) so text fits inside boxWidthPx.
 * Used identically by both the interactive DOM preview and the Canvas exporter.
 */
export function computeFittedFontSize(
  box: TicketBox,
  text: string,
  boxWidthPx: number,
  boxHeightPx: number,
  baseFontSizePx: number
): number {
  if (!box.autoShrink || !text.trim()) {
    return Math.min(baseFontSizePx, Math.max(8, boxHeightPx * 0.88));
  }
  const ctx = getMeasureCtx();
  if (!ctx) return baseFontSizePx;

  const usableWidth = Math.max(12, boxWidthPx - 12);
  const maxByHeight = Math.max(8, boxHeightPx * 0.88);
  let size = Math.min(baseFontSizePx, maxByHeight);
  const minSize = Math.max(8, baseFontSizePx * 0.38);

  const lines = text.split('\n');
  while (size > minSize) {
    ctx.font = buildCanvasFont(box, size);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const extraSpacing = box.letterSpacing > 0 ? Math.max(...lines.map((l) => Math.max(0, l.length - 1))) * box.letterSpacing : 0;
    if (widest + extraSpacing <= usableWidth) {
      break;
    }
    size -= 0.5;
  }
  return size;
}

const qrCache = new Map<string, HTMLCanvasElement>();

export async function getQrCanvas(
  url: string,
  fgColor: string,
  bgColor: string,
  transparentBg: boolean,
  margin: number,
  pixelSize: number
): Promise<HTMLCanvasElement> {
  const safeUrl = url.trim() || 'https://instagram.com';
  const size = Math.max(128, Math.min(1024, Math.round(pixelSize)));
  const key = `${safeUrl}|${fgColor}|${bgColor}|${transparentBg}|${margin}|${size}`;
  const existing = qrCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, safeUrl, {
    width: size,
    margin,
    errorCorrectionLevel: 'M',
    color: {
      dark: fgColor,
      light: transparentBg ? '#00000000' : bgColor,
    },
  });
  // Keep cache bounded
  if (qrCache.size > 50) {
    qrCache.clear();
  }
  qrCache.set(key, canvas);
  return canvas;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(0,0,0,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export async function renderTicketToCanvas(
  templateImg: HTMLImageElement,
  templateWidth: number,
  templateHeight: number,
  boxes: TicketBox[],
  row: Record<string, string> | undefined,
  scale: number
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(templateWidth * scale);
  canvas.height = Math.round(templateHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(templateImg, 0, 0, canvas.width, canvas.height);

  for (const box of boxes) {
    const bx = box.x * canvas.width;
    const by = box.y * canvas.height;
    const bw = box.width * canvas.width;
    const bh = box.height * canvas.height;

    // Optional box backdrop
    if (box.boxBgOpacity > 0) {
      ctx.save();
      drawRoundedRectPath(ctx, bx, by, bw, bh, box.boxBorderRadius * scale);
      ctx.fillStyle = hexToRgba(box.boxBgColor, box.boxBgOpacity);
      ctx.fill();
      ctx.restore();
    }

    if (box.kind === 'qr') {
      const side = Math.min(bw, bh);
      const qx = bx + (bw - side) / 2;
      const qy = by + (bh - side) / 2;
      const qrCanvas = await getQrCanvas(
        box.qrUrl,
        box.qrFgColor,
        box.qrBgColor,
        box.qrTransparentBg,
        box.qrMargin,
        side * 1.5
      );
      ctx.save();
      if (box.boxBorderRadius > 0) {
        drawRoundedRectPath(ctx, qx, qy, side, side, box.boxBorderRadius * scale);
        ctx.clip();
      }
      ctx.drawImage(qrCanvas, qx, qy, side, side);
      ctx.restore();
      continue;
    }

    // Text box (csv or static)
    const text = resolveBoxText(box, row);
    if (!text) continue;

    const baseFontPx = box.fontSize * (templateHeight / 640);
    const fittedBasePx = computeFittedFontSize(
      box,
      text,
      box.width * templateWidth,
      box.height * templateHeight,
      baseFontPx
    );
    const drawFontPx = fittedBasePx * scale;

    ctx.save();
    drawRoundedRectPath(ctx, bx, by, bw, bh, box.boxBorderRadius * scale);
    ctx.clip();

    ctx.font = buildCanvasFont(box, drawFontPx);
    ctx.fillStyle = box.color;
    ctx.textBaseline = 'middle';

    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${box.letterSpacing * scale}px`;
    }

    if (box.shadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 6 * scale;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2 * scale;
    }

    const padX = 6 * scale;
    let tx = bx + padX;
    if (box.textAlign === 'center') {
      ctx.textAlign = 'center';
      tx = bx + bw / 2;
    } else if (box.textAlign === 'right') {
      ctx.textAlign = 'right';
      tx = bx + bw - padX;
    } else {
      ctx.textAlign = 'left';
    }

    const lines = text.split('\n');
    const lineHeight = drawFontPx * 1.18;
    const totalTextHeight = lines.length * lineHeight;

    let startY = by + bh / 2 - totalTextHeight / 2 + lineHeight / 2;
    if (box.verticalAlign === 'top') {
      startY = by + 6 * scale + lineHeight / 2;
    } else if (box.verticalAlign === 'bottom') {
      startY = by + bh - 6 * scale - totalTextHeight + lineHeight / 2;
    }

    lines.forEach((line, idx) => {
      ctx.fillText(line, tx, startY + idx * lineHeight);
    });

    ctx.restore();
  }

  return canvas;
}
