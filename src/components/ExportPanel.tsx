import React from 'react';
import { Download, FileArchive, FileImage, Grid2x2, Loader2, Printer } from 'lucide-react';
import { ExportMode, ExportSettings } from '../types';

interface ExportPanelProps {
  settings: ExportSettings;
  onChange: (patch: Partial<ExportSettings>) => void;
  csvHeaders: string[];
  ticketCount: number;
  templateWidth: number;
  templateHeight: number;
  exporting: boolean;
  progress: { current: number; total: number } | null;
  onExportBatch: () => void;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  settings,
  onChange,
  csvHeaders,
  ticketCount,
  templateWidth,
  templateHeight,
  exporting,
  progress,
  onExportBatch,
}) => {
  const modes: { id: ExportMode; title: string; desc: string; icon: React.ReactNode }[] = [
    {
      id: 'pdf-grid',
      title: 'Printable Multi-Page PDF',
      desc: 'Multiple tickets arranged per page for printing',
      icon: <Printer className="w-4 h-4" />,
    },
    {
      id: 'pdf-zip',
      title: 'ZIP of Individual PDFs',
      desc: 'Separate PDF file for each attendee',
      icon: <FileArchive className="w-4 h-4" />,
    },
    {
      id: 'png-zip',
      title: 'ZIP of Individual PNGs',
      desc: 'High-res PNG image for each attendee',
      icon: <FileImage className="w-4 h-4" />,
    },
  ];

  const effectiveCount = Math.max(1, ticketCount);
  const perPage = Math.max(1, settings.columns * settings.rowsPerPage);
  const totalPages = Math.ceil(effectiveCount / perPage);

  const handleAutoFit = () => {
    const isLandscapeTicket = templateWidth >= templateHeight;
    if (settings.pageOrientation === 'portrait') {
      onChange(isLandscapeTicket ? { columns: 2, rowsPerPage: 5 } : { columns: 3, rowsPerPage: 2 });
    } else {
      onChange(isLandscapeTicket ? { columns: 2, rowsPerPage: 3 } : { columns: 4, rowsPerPage: 2 });
    }
  };

  return (
    <div className="p-4 space-y-5 text-sm">
      {/* Mode Cards */}
      <div className="space-y-2">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Export Format
        </label>
        <div className="space-y-2">
          {modes.map((m) => {
            const active = settings.mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => onChange({ mode: m.id })}
                className={`w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                  active
                    ? 'bg-amber-400/12 border-amber-400/70 text-zinc-100'
                    : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.05] text-zinc-300'
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    active ? 'bg-amber-400 text-zinc-950' : 'bg-white/5 text-zinc-400'
                  }`}
                >
                  {m.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{m.title}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{m.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-page PDF Grid Settings */}
      {settings.mode === 'pdf-grid' && (
        <div className="space-y-3.5 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <Grid2x2 className="w-3.5 h-3.5" />
              Sheet Layout
            </span>
            <button
              onClick={handleAutoFit}
              className="text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Auto-Fit
            </button>
          </div>

          {/* Mini Sheet Visual Preview */}
          <div className="flex items-center gap-3">
            <div
              className="bg-zinc-950 border border-white/15 rounded-md p-1.5 shrink-0 flex items-center justify-center"
              style={{
                width: settings.pageOrientation === 'portrait' ? 56 : 74,
                height: settings.pageOrientation === 'portrait' ? 74 : 56,
              }}
            >
              <div
                className="w-full h-full grid gap-0.5"
                style={{
                  gridTemplateColumns: `repeat(${settings.columns}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${settings.rowsPerPage}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: Math.min(24, perPage) }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-[2px] bg-amber-400/35 border border-amber-400/60"
                  />
                ))}
              </div>
            </div>
            <div className="text-xs text-zinc-300 space-y-0.5">
              <div className="font-semibold text-zinc-100">
                {perPage} tickets / page
              </div>
              <div className="text-[11px] text-zinc-400">
                {effectiveCount} tickets → {totalPages} {totalPages === 1 ? 'page' : 'pages'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Page Size</label>
              <select
                value={settings.pageSize}
                onChange={(e) => onChange({ pageSize: e.target.value as 'a4' | 'letter' })}
                className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="a4">A4 (210×297mm)</option>
                <option value="letter">US Letter</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Orientation</label>
              <select
                value={settings.pageOrientation}
                onChange={(e) =>
                  onChange({ pageOrientation: e.target.value as 'portrait' | 'landscape' })
                }
                className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Columns ({settings.columns})
              </label>
              <input
                type="range"
                min={1}
                max={4}
                value={settings.columns}
                onChange={(e) => onChange({ columns: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Rows ({settings.rowsPerPage})
              </label>
              <input
                type="range"
                min={1}
                max={8}
                value={settings.rowsPerPage}
                onChange={(e) => onChange({ rowsPerPage: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Margin ({settings.marginMm}mm)
              </label>
              <input
                type="range"
                min={2}
                max={20}
                value={settings.marginMm}
                onChange={(e) => onChange({ marginMm: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Gap ({settings.gapMm}mm)
              </label>
              <input
                type="range"
                min={0}
                max={14}
                value={settings.gapMm}
                onChange={(e) => onChange({ gapMm: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer pt-1">
            <span>Show dashed cut guides</span>
            <input
              type="checkbox"
              checked={settings.showCutGuides}
              onChange={(e) => onChange({ showCutGuides: e.target.checked })}
              className="accent-amber-400 w-4 h-4"
            />
          </label>
        </div>
      )}

      {/* Common Export Options */}
      <div className="space-y-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
        {settings.mode !== 'pdf-grid' && (
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              File Naming Column
            </label>
            <select
              value={settings.nameColumn}
              onChange={(e) => onChange({ nameColumn: e.target.value })}
              className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
            >
              {csvHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] text-zinc-400 mb-1.5">Render Resolution</label>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-zinc-900 border border-white/10">
            {([1, 2, 3] as const).map((s) => (
              <button
                key={s}
                onClick={() => onChange({ scale: s })}
                className={`py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  settings.scale === s
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {s}x {s === 1 ? 'Fast' : s === 2 ? 'HD' : 'Ultra'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Progress & Export CTA */}
      {exporting && progress && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-amber-300 font-medium">
            <span>Rendering tickets...</span>
            <span>
              {progress.current} / {progress.total}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
            />
          </div>
        </div>
      )}

      <button
        disabled={exporting}
        onClick={onExportBatch}
        className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 disabled:opacity-60 text-zinc-950 font-bold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
      >
        {exporting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Download className="w-4 h-4" />
            Export {effectiveCount} {effectiveCount === 1 ? 'Ticket' : 'Tickets'}
          </>
        )}
      </button>
    </div>
  );
};
