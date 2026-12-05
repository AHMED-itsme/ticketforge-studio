import React, { useEffect, useRef, useState } from 'react';
import { TicketBox } from '../types';
import {
  computeFittedFontSize,
  getQrCanvas,
  hexToRgba,
  resolveBoxText,
} from '../utils/renderTicket';

interface TicketCanvasEditorProps {
  templateUrl: string;
  templateWidth: number;
  templateHeight: number;
  boxes: TicketBox[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdateBox: (id: string, patch: Partial<TicketBox>) => void;
  currentRow?: Record<string, string>;
  previewOnly: boolean;
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragState {
  id: string;
  mode: 'move' | HandleDir;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

const HANDLE_CURSORS: Record<HandleDir, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

const HANDLE_POSITIONS: Record<HandleDir, string> = {
  nw: '-top-1.5 -left-1.5',
  n: '-top-1.5 left-1/2 -translate-x-1/2',
  ne: '-top-1.5 -right-1.5',
  e: 'top-1/2 -right-1.5 -translate-y-1/2',
  se: '-bottom-1.5 -right-1.5',
  s: '-bottom-1.5 left-1/2 -translate-x-1/2',
  sw: '-bottom-1.5 -left-1.5',
  w: 'top-1/2 -left-1.5 -translate-y-1/2',
};

function QrLivePreview({ box }: { box: TicketBox }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    getQrCanvas(
      box.qrUrl,
      box.qrFgColor,
      box.qrBgColor,
      box.qrTransparentBg,
      box.qrMargin,
      360
    )
      .then((c) => {
        if (active) setDataUrl(c.toDataURL('image/png'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [box.qrUrl, box.qrFgColor, box.qrBgColor, box.qrTransparentBg, box.qrMargin]);

  if (!dataUrl) return null;
  return (
    <div className="w-full h-full flex items-center justify-center pointer-events-none select-none overflow-hidden">
      <img
        src={dataUrl}
        alt="QR Preview"
        className="max-w-full max-h-full aspect-square object-contain"
        draggable={false}
      />
    </div>
  );
}

export const TicketCanvasEditor: React.FC<TicketCanvasEditorProps> = ({
  templateUrl,
  templateWidth,
  templateHeight,
  boxes,
  selectedId,
  onSelect,
  onUpdateBox,
  currentRow,
  previewOnly,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 800, height: 320 });
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [snapLines, setSnapLines] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [templateWidth, templateHeight]);

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - dragState.startClientX) / rect.width;
      const dy = (e.clientY - dragState.startClientY) / rect.height;

      const minW = 0.04;
      const minH = 0.04;

      if (dragState.mode === 'move') {
        let nx = Math.max(0, Math.min(1 - dragState.origW, dragState.origX + dx));
        let ny = Math.max(0, Math.min(1 - dragState.origH, dragState.origY + dy));

        // Smart snapping to ticket center and other boxes
        const snapThresh = 0.009;
        let snappedX: number | null = null;
        let snappedY: number | null = null;

        const targetXs = [0.5];
        const targetYs = [0.5];
        boxes.forEach((other) => {
          if (other.id === dragState.id) return;
          targetXs.push(other.x, other.x + other.width / 2, other.x + other.width);
          targetYs.push(other.y, other.y + other.height / 2, other.y + other.height);
        });

        const cx = nx + dragState.origW / 2;
        const right = nx + dragState.origW;
        for (const tx of targetXs) {
          if (Math.abs(nx - tx) < snapThresh) {
            nx = tx;
            snappedX = tx;
            break;
          }
          if (Math.abs(cx - tx) < snapThresh) {
            nx = tx - dragState.origW / 2;
            snappedX = tx;
            break;
          }
          if (Math.abs(right - tx) < snapThresh) {
            nx = tx - dragState.origW;
            snappedX = tx;
            break;
          }
        }

        const cy = ny + dragState.origH / 2;
        const bottom = ny + dragState.origH;
        for (const ty of targetYs) {
          if (Math.abs(ny - ty) < snapThresh) {
            ny = ty;
            snappedY = ty;
            break;
          }
          if (Math.abs(cy - ty) < snapThresh) {
            ny = ty - dragState.origH / 2;
            snappedY = ty;
            break;
          }
          if (Math.abs(bottom - ty) < snapThresh) {
            ny = ty - dragState.origH;
            snappedY = ty;
            break;
          }
        }

        setSnapLines({ x: snappedX, y: snappedY });
        onUpdateBox(dragState.id, {
          x: Math.max(0, Math.min(1 - dragState.origW, nx)),
          y: Math.max(0, Math.min(1 - dragState.origH, ny)),
        });
        return;
      }

      // Resizing
      let nx = dragState.origX;
      let ny = dragState.origY;
      let nw = dragState.origW;
      let nh = dragState.origH;
      const dir = dragState.mode;

      if (dir.includes('e')) {
        nw = Math.max(minW, Math.min(1 - dragState.origX, dragState.origW + dx));
      }
      if (dir.includes('s')) {
        nh = Math.max(minH, Math.min(1 - dragState.origY, dragState.origH + dy));
      }
      if (dir.includes('w')) {
        const clampedDx = Math.max(-dragState.origX, Math.min(dragState.origW - minW, dx));
        nx = dragState.origX + clampedDx;
        nw = dragState.origW - clampedDx;
      }
      if (dir.includes('n')) {
        const clampedDy = Math.max(-dragState.origY, Math.min(dragState.origH - minH, dy));
        ny = dragState.origY + clampedDy;
        nh = dragState.origH - clampedDy;
      }

      onUpdateBox(dragState.id, { x: nx, y: ny, width: nw, height: nh });
    };

    const handleUp = () => {
      setDragState(null);
      setSnapLines({ x: null, y: null });
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragState, boxes, onUpdateBox]);

  const stageScale = stageSize.height / templateHeight;

  const startDrag = (e: React.PointerEvent, box: TicketBox, mode: DragState['mode']) => {
    if (previewOnly) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect(box.id);
    setDragState({
      id: box.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: box.x,
      origY: box.y,
      origW: box.width,
      origH: box.height,
    });
  };

  return (
    <div
      className="relative w-full flex items-center justify-center select-none"
      onPointerDown={() => {
        if (!previewOnly) onSelect(null);
      }}
    >
      <div
        ref={stageRef}
        className="relative w-full max-w-[960px] rounded-xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-white/10 bg-zinc-900"
        style={{
          aspectRatio: `${templateWidth} / ${templateHeight}`,
        }}
      >
        <img
          src={templateUrl}
          alt="Ticket Template"
          className="w-full h-full object-fill pointer-events-none select-none block"
          draggable={false}
        />

        {/* Snap guide lines */}
        {!previewOnly && snapLines.x !== null && (
          <div
            className="absolute top-0 bottom-0 w-px bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.9)] pointer-events-none z-30"
            style={{ left: `${snapLines.x * 100}%` }}
          />
        )}
        {!previewOnly && snapLines.y !== null && (
          <div
            className="absolute left-0 right-0 h-px bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.9)] pointer-events-none z-30"
            style={{ top: `${snapLines.y * 100}%` }}
          />
        )}

        {/* Interactive boxes */}
        {boxes.map((box) => {
          const isSelected = !previewOnly && selectedId === box.id;
          const text = resolveBoxText(box, currentRow);
          const baseFontPx = box.fontSize * (templateHeight / 640);
          const fittedBasePx =
            box.kind === 'qr'
              ? 16
              : computeFittedFontSize(
                  box,
                  text,
                  box.width * templateWidth,
                  box.height * templateHeight,
                  baseFontPx
                );
          const previewFontPx = fittedBasePx * stageScale;

          const justify =
            box.verticalAlign === 'top'
              ? 'flex-start'
              : box.verticalAlign === 'bottom'
                ? 'flex-end'
                : 'center';

          const kindBadgeColor =
            box.kind === 'qr'
              ? 'bg-emerald-500 text-zinc-950'
              : box.kind === 'csv'
                ? 'bg-amber-400 text-zinc-950'
                : 'bg-sky-400 text-zinc-950';

          return (
            <div
              key={box.id}
              onPointerDown={(e) => startDrag(e, box, 'move')}
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.width * 100}%`,
                height: `${box.height * 100}%`,
                touchAction: previewOnly ? 'auto' : 'none',
                borderRadius: `${box.boxBorderRadius * stageScale}px`,
                backgroundColor:
                  box.boxBgOpacity > 0 ? hexToRgba(box.boxBgColor, box.boxBgOpacity) : 'transparent',
              }}
              className={`absolute group transition-shadow ${
                previewOnly
                  ? 'pointer-events-none'
                  : isSelected
                    ? 'z-20 cursor-move ring-2 ring-amber-400 shadow-[0_0_0_1px_rgba(0,0,0,0.5)]'
                    : 'z-10 cursor-move hover:ring-1 hover:ring-amber-300/70 ring-1 ring-white/15 border-dashed'
              }`}
            >
              {/* Floating mini label when selected or hovered */}
              {!previewOnly && (
                <div
                  className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide whitespace-nowrap pointer-events-none transition-opacity ${kindBadgeColor} ${
                    isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-90'
                  }`}
                >
                  {box.label}
                </div>
              )}

              {/* Content */}
              {box.kind === 'qr' ? (
                <div
                  className="w-full h-full overflow-hidden"
                  style={{ borderRadius: `${box.boxBorderRadius * stageScale}px` }}
                >
                  <QrLivePreview box={box} />
                </div>
              ) : (
                <div
                  className="w-full h-full flex flex-col overflow-hidden pointer-events-none"
                  style={{
                    justifyContent: justify,
                    paddingLeft: `${6 * stageScale}px`,
                    paddingRight: `${6 * stageScale}px`,
                    paddingTop: box.verticalAlign === 'top' ? `${6 * stageScale}px` : 0,
                    paddingBottom: box.verticalAlign === 'bottom' ? `${6 * stageScale}px` : 0,
                  }}
                >
                  <div
                    className="whitespace-pre-wrap break-words leading-[1.18]"
                    style={{
                      fontFamily: box.fontFamily,
                      fontSize: `${previewFontPx}px`,
                      fontWeight: box.fontWeight,
                      fontStyle: box.italic ? 'italic' : 'normal',
                      color: box.color,
                      textAlign: box.textAlign,
                      letterSpacing: `${box.letterSpacing * stageScale}px`,
                      textShadow: box.shadow ? `0 ${2 * stageScale}px ${6 * stageScale}px rgba(0,0,0,0.65)` : 'none',
                    }}
                  >
                    {text || (previewOnly ? '' : `[${box.label}]`)}
                  </div>
                </div>
              )}

              {/* 8 Resize handles when selected */}
              {isSelected &&
                (Object.keys(HANDLE_POSITIONS) as HandleDir[]).map((dir) => (
                  <div
                    key={dir}
                    onPointerDown={(e) => startDrag(e, box, dir)}
                    style={{ cursor: HANDLE_CURSORS[dir], touchAction: 'none' }}
                    className={`absolute w-3.5 h-3.5 md:w-3 md:h-3 rounded-full bg-amber-400 border-2 border-zinc-950 shadow-md ${HANDLE_POSITIONS[dir]}`}
                  />
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
