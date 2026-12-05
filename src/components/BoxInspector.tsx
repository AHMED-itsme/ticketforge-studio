import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Database,
  Link2,
  QrCode,
  Trash2,
  Type,
} from 'lucide-react';
import { COLOR_SWATCHES, FONT_OPTIONS } from '../defaults';
import { FieldKind, TicketBox } from '../types';

interface BoxInspectorProps {
  box: TicketBox | null;
  csvHeaders: string[];
  onUpdate: (id: string, patch: Partial<TicketBox>) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export const BoxInspector: React.FC<BoxInspectorProps> = ({
  box,
  csvHeaders,
  onUpdate,
  onDuplicate,
  onDelete,
}) => {
  if (!box) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-6 text-zinc-400">
        <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-3">
          <Type className="w-5 h-5 text-amber-400/80" />
        </div>
        <p className="text-sm font-medium text-zinc-200">No Element Selected</p>
        <p className="text-xs text-zinc-500 mt-1 max-w-[220px]">
          Tap or click any field on the ticket canvas to customize its text, CSV column, QR link, or styling.
        </p>
      </div>
    );
  }

  const kinds: { id: FieldKind; label: string; icon: React.ReactNode }[] = [
    { id: 'csv', label: 'CSV Col', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'static', label: 'Static', icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'qr', label: 'QR Code', icon: <QrCode className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5 p-4 text-sm">
      {/* Header & actions */}
      <div className="flex items-center justify-between gap-2">
        <input
          type="text"
          value={box.label}
          onChange={(e) => onUpdate(box.id, { label: e.target.value })}
          className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-zinc-100 focus:outline-none focus:border-amber-400/60"
          placeholder="Layer Name"
        />
        <button
          onClick={() => onDuplicate(box.id)}
          title="Duplicate element"
          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition cursor-pointer"
        >
          <Copy className="w-4 h-4" />
        </button>
        <button
          onClick={() => onDelete(box.id)}
          title="Delete element"
          className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 transition cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Field Kind Switcher */}
      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
          Slot Type
        </label>
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10">
          {kinds.map((k) => {
            const active = box.kind === k.id;
            return (
              <button
                key={k.id}
                onClick={() => onUpdate(box.id, { kind: k.id })}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-zinc-950 shadow-sm'
                    : 'text-zinc-300 hover:bg-white/5'
                }`}
              >
                {k.icon}
                {k.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kind-specific data controls */}
      {box.kind === 'csv' && (
        <div className="space-y-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-amber-300/90 mb-1.5">
              CSV Column
            </label>
            <select
              value={box.csvColumn}
              onChange={(e) => onUpdate(box.id, { csvColumn: e.target.value })}
              className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
            >
              <option value="">-- Choose Column --</option>
              {csvHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Prefix</label>
              <input
                type="text"
                value={box.prefix}
                onChange={(e) => onUpdate(box.id, { prefix: e.target.value })}
                placeholder="e.g. #"
                className="w-full bg-zinc-900/90 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Fallback</label>
              <input
                type="text"
                value={box.fallbackText}
                onChange={(e) => onUpdate(box.id, { fallbackText: e.target.value })}
                placeholder="If empty"
                className="w-full bg-zinc-900/90 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>
        </div>
      )}

      {box.kind === 'static' && (
        <div className="space-y-2 p-3 rounded-xl bg-sky-500/5 border border-sky-500/20">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-sky-300/90">
            Fixed Text (Same on all tickets)
          </label>
          <textarea
            rows={2}
            value={box.staticText}
            onChange={(e) => onUpdate(box.id, { staticText: e.target.value })}
            placeholder="e.g. 24/08 or 18:00"
            className="w-full bg-zinc-900/90 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-sky-400 resize-none"
          />
        </div>
      )}

      {box.kind === 'qr' && (
        <div className="space-y-3 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/90 mb-1.5">
              <Link2 className="w-3.5 h-3.5" />
              Target URL (Event Page, Post, etc.)
            </label>
            <input
              type="url"
              value={box.qrUrl}
              onChange={(e) => onUpdate(box.id, { qrUrl: e.target.value })}
              placeholder="https://www.instagram.com/p/..."
              className="w-full bg-zinc-900/90 border border-white/15 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">QR Foreground</label>
              <div className="flex items-center gap-2 bg-zinc-900/80 border border-white/10 rounded-lg px-2 py-1">
                <input
                  type="color"
                  value={box.qrFgColor}
                  onChange={(e) => onUpdate(box.id, { qrFgColor: e.target.value })}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
                <span className="text-[11px] font-mono text-zinc-300">{box.qrFgColor}</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">QR Background</label>
              <div className="flex items-center gap-2 bg-zinc-900/80 border border-white/10 rounded-lg px-2 py-1">
                <input
                  type="color"
                  disabled={box.qrTransparentBg}
                  value={box.qrBgColor}
                  onChange={(e) => onUpdate(box.id, { qrBgColor: e.target.value })}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 disabled:opacity-30"
                />
                <span className="text-[11px] font-mono text-zinc-300">
                  {box.qrTransparentBg ? 'Clear' : box.qrBgColor}
                </span>
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
            <span>Transparent QR Background</span>
            <input
              type="checkbox"
              checked={box.qrTransparentBg}
              onChange={(e) => onUpdate(box.id, { qrTransparentBg: e.target.checked })}
              className="accent-emerald-400 w-4 h-4 rounded"
            />
          </label>

          <div>
            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
              <span>Quiet Zone Margin</span>
              <span>{box.qrMargin}</span>
            </div>
            <input
              type="range"
              min={0}
              max={4}
              step={1}
              value={box.qrMargin}
              onChange={(e) => onUpdate(box.id, { qrMargin: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>
      )}

      {/* Typography controls (CSV & Static only) */}
      {box.kind !== 'qr' && (
        <div className="space-y-3.5 pt-2 border-t border-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Typography
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Font Family</label>
            <select
              value={box.fontFamily}
              onChange={(e) => onUpdate(box.id, { fontFamily: e.target.value })}
              className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Size</span>
                <span className="font-mono text-zinc-200">{box.fontSize}px</span>
              </div>
              <input
                type="range"
                min={12}
                max={72}
                step={1}
                value={box.fontSize}
                onChange={(e) => onUpdate(box.id, { fontSize: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Weight</label>
              <select
                value={box.fontWeight}
                onChange={(e) =>
                  onUpdate(box.id, { fontWeight: e.target.value as TicketBox['fontWeight'] })
                }
                className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-400"
              >
                <option value="400">Regular (400)</option>
                <option value="500">Medium (500)</option>
                <option value="600">SemiBold (600)</option>
                <option value="700">Bold (700)</option>
                <option value="800">ExtraBold (800)</option>
              </select>
            </div>
          </div>

          {/* Color & quick swatches */}
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">Text Color</label>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="color"
                value={box.color}
                onChange={(e) => onUpdate(box.id, { color: e.target.value })}
                className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border border-white/15"
              />
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  onClick={() => onUpdate(box.id, { color: swatch })}
                  style={{ backgroundColor: swatch }}
                  className={`w-6 h-6 rounded-full border transition cursor-pointer ${
                    box.color.toLowerCase() === swatch.toLowerCase()
                      ? 'border-amber-400 scale-110 ring-2 ring-amber-400/40'
                      : 'border-white/20 hover:scale-105'
                  }`}
                  title={swatch}
                />
              ))}
            </div>
          </div>

          {/* Alignment */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Horizontal Align</label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5 border border-white/10">
                {(
                  [
                    { id: 'left', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                    { id: 'center', icon: <AlignCenter className="w-3.5 h-3.5" /> },
                    { id: 'right', icon: <AlignRight className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    onClick={() => onUpdate(box.id, { textAlign: a.id })}
                    className={`flex items-center justify-center py-1 rounded cursor-pointer transition ${
                      box.textAlign === a.id
                        ? 'bg-amber-400 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {a.icon}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Vertical Align</label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5 border border-white/10 text-[10px] font-semibold">
                {(['top', 'middle', 'bottom'] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => onUpdate(box.id, { verticalAlign: v })}
                    className={`py-1 rounded uppercase cursor-pointer transition ${
                      box.verticalAlign === v
                        ? 'bg-amber-400 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {v === 'middle' ? 'Mid' : v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-200 cursor-pointer">
              <span>Auto-shrink</span>
              <input
                type="checkbox"
                checked={box.autoShrink}
                onChange={(e) => onUpdate(box.id, { autoShrink: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-200 cursor-pointer">
              <span>Uppercase</span>
              <input
                type="checkbox"
                checked={box.uppercase}
                onChange={(e) => onUpdate(box.id, { uppercase: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-200 cursor-pointer">
              <span>Text Shadow</span>
              <input
                type="checkbox"
                checked={box.shadow}
                onChange={(e) => onUpdate(box.id, { shadow: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-zinc-200 cursor-pointer">
              <span>Italic</span>
              <input
                type="checkbox"
                checked={box.italic}
                onChange={(e) => onUpdate(box.id, { italic: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
          </div>
        </div>
      )}

      {/* Optional Box Backdrop */}
      <div className="space-y-2.5 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Slot Backdrop Tint
          </span>
          <span className="text-[11px] font-mono text-zinc-400">
            {Math.round(box.boxBgOpacity * 100)}%
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <input
            type="color"
            value={box.boxBgColor}
            onChange={(e) => onUpdate(box.id, { boxBgColor: e.target.value })}
            className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border border-white/15"
          />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={box.boxBgOpacity}
            onChange={(e) => onUpdate(box.id, { boxBgOpacity: Number(e.target.value) })}
            className="flex-1 accent-amber-400"
          />
        </div>
      </div>
    </div>
  );
};
