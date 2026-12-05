import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  EyeOff,
  FileImage,
  ImagePlus,
  Layers,
  Link2,
  MessageCircle,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Type,
} from 'lucide-react';
import { BoxInspector } from './components/BoxInspector';
import { CsvPanel } from './components/CsvPanel';
import { ExportPanel } from './components/ExportPanel';
import { TicketCanvasEditor } from './components/TicketCanvasEditor';
import { WhatsAppPanel } from './components/WhatsAppPanel';
import {
  createNewBox,
  DEFAULT_BOXES,
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_TEMPLATE_HEIGHT,
  DEFAULT_TEMPLATE_URL,
  DEFAULT_TEMPLATE_WIDTH,
} from './defaults';
import { CsvDataset, ExportSettings, SavedPreset, TicketBox } from './types';
import {
  buildDatasetFromRaw,
  guessNameColumn,
  guessPhoneColumn,
  parseCsvString,
  SAMPLE_CSV,
} from './utils/csv';
import {
  downloadSingleTicketPdf,
  downloadSingleTicketPng,
  runBatchExport,
} from './utils/exportTickets';

const STORAGE_KEY_WORKSPACE = 'ticketforge_studio_workspace_v1';
const STORAGE_KEY_PRESETS = 'ticketforge_studio_presets_v1';

type LeftTab = 'fields' | 'csv';
type RightTab = 'inspector' | 'export' | 'whatsapp';
type MobileTab = 'fields' | 'inspector' | 'csv' | 'export' | 'whatsapp';

export function App() {
  const [templateUrl, setTemplateUrl] = useState<string>(DEFAULT_TEMPLATE_URL);
  const [templateSize, setTemplateSize] = useState({
    width: DEFAULT_TEMPLATE_WIDTH,
    height: DEFAULT_TEMPLATE_HEIGHT,
  });
  const templateImgRef = useRef<HTMLImageElement | null>(null);
  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);

  const [boxes, setBoxes] = useState<TicketBox[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_WORKSPACE);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.boxes) && parsed.boxes.length > 0) {
          return parsed.boxes;
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_BOXES;
  });

  const [selectedId, setSelectedId] = useState<string | null>(DEFAULT_BOXES[0].id);
  const [previewOnly, setPreviewOnly] = useState(false);

  const [dataset, setDataset] = useState<CsvDataset>(() =>
    parseCsvString(SAMPLE_CSV, 'sample_attendees.csv', true)
  );
  const [activeRowIndex, setActiveRowIndex] = useState(0);

  const [exportSettings, setExportSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ current: number; total: number } | null>(
    null
  );

  const [leftTab, setLeftTab] = useState<LeftTab>('fields');
  const [rightTab, setRightTab] = useState<RightTab>('inspector');
  const [mobileTab, setMobileTab] = useState<MobileTab>('fields');

  const [presets, setPresets] = useState<SavedPreset[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PRESETS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  const templateInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Keep HTMLImageElement loaded for canvas rendering
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      templateImgRef.current = img;
      setTemplateImg(img);
      setTemplateSize({
        width: img.naturalWidth || DEFAULT_TEMPLATE_WIDTH,
        height: img.naturalHeight || DEFAULT_TEMPLATE_HEIGHT,
      });
    };
    img.src = templateUrl;
  }, [templateUrl]);

  // Restore saved template if user stored one
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_WORKSPACE);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.templateUrl === 'string' && parsed.templateUrl.length > 0) {
          setTemplateUrl(parsed.templateUrl);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Auto-save boxes + templateDataUrl (when <= 2.5MB) to localStorage
  useEffect(() => {
    try {
      const payload = {
        boxes,
        templateUrl: templateUrl.length < 2_500_000 ? templateUrl : DEFAULT_TEMPLATE_URL,
      };
      localStorage.setItem(STORAGE_KEY_WORKSPACE, JSON.stringify(payload));
    } catch {
      // ignore quota errors for very large images
    }
  }, [boxes, templateUrl]);

  const updateBox = useCallback((id: string, patch: Partial<TicketBox>) => {
    setBoxes((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }, []);

  const addBox = (kind: TicketBox['kind']) => {
    const defaultCol = dataset.headers[0] ?? '';
    const next = createNewBox(kind, boxes.length, defaultCol);
    setBoxes((prev) => [...prev, next]);
    setSelectedId(next.id);
    setRightTab('inspector');
    setPreviewOnly(false);
  };

  const duplicateBox = (id: string) => {
    const target = boxes.find((b) => b.id === id);
    if (!target) return;
    const copy: TicketBox = {
      ...target,
      id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `${target.label} (Copy)`,
      x: Math.min(0.88, target.x + 0.025),
      y: Math.min(0.88, target.y + 0.025),
    };
    setBoxes((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  };

  const deleteBox = useCallback((id: string) => {
    setBoxes((prev) => prev.filter((b) => b.id !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
  }, []);

  // Keyboard nudging & deletion
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!selectedId || previewOnly) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const step = e.shiftKey ? 0.01 : 0.002;
      const selected = boxes.find((b) => b.id === selectedId);
      if (!selected) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateBox(selectedId, { x: Math.max(0, selected.x - step) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateBox(selectedId, { x: Math.min(1 - selected.width, selected.x + step) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateBox(selectedId, { y: Math.max(0, selected.y - step) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateBox(selectedId, { y: Math.min(1 - selected.height, selected.y + step) });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteBox(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, previewOnly, boxes, updateBox, deleteBox]);

  // CSV handlers with smart column auto-remapping
  const handleLoadCsvText = (text: string, fileName: string, forceHeader?: boolean) => {
    const parsed = parseCsvString(text, fileName, forceHeader);
    setDataset(parsed);
    setActiveRowIndex(0);

    if (parsed.headers.length > 0) {
      const guessedName = guessNameColumn(parsed.headers);
      const guessedPhone = guessPhoneColumn(parsed.headers);

      setBoxes((prev) =>
        prev.map((b) => {
          if (b.kind !== 'csv') return b;
          if (parsed.headers.includes(b.csvColumn)) return b;
          if (b.id === 'box-name' || /name|nom/i.test(b.label)) {
            return { ...b, csvColumn: guessedName };
          }
          if (b.id === 'box-phone' || /phone|tel/i.test(b.label)) {
            return { ...b, csvColumn: guessedPhone };
          }
          return { ...b, csvColumn: parsed.headers[0] };
        })
      );

      setExportSettings((prev) => ({
        ...prev,
        nameColumn: parsed.headers.includes(prev.nameColumn) ? prev.nameColumn : guessedName,
      }));
      showToast(`Loaded ${parsed.rows.length} rows from ${fileName}`);
    }
  };

  const handleToggleHeader = (hasHeader: boolean) => {
    const rebuilt = buildDatasetFromRaw(
      dataset.rawRows,
      dataset.fileName,
      hasHeader,
      dataset.delimiter
    );
    setDataset(rebuilt);
    setActiveRowIndex(0);
    if (rebuilt.headers.length > 0) {
      const guessedName = guessNameColumn(rebuilt.headers);
      const guessedPhone = guessPhoneColumn(rebuilt.headers);
      setBoxes((prev) =>
        prev.map((b) => {
          if (b.kind !== 'csv') return b;
          if (rebuilt.headers.includes(b.csvColumn)) return b;
          if (/phone|tel/i.test(b.label)) return { ...b, csvColumn: guessedPhone };
          return { ...b, csvColumn: guessedName };
        })
      );
      setExportSettings((prev) => ({ ...prev, nameColumn: guessedName }));
    }
  };

  const handleTemplateUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTemplateUrl(reader.result);
        showToast(`Loaded template: ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetDefault = () => {
    setTemplateUrl(DEFAULT_TEMPLATE_URL);
    setBoxes(DEFAULT_BOXES);
    setSelectedId(DEFAULT_BOXES[0].id);
    showToast('Restored default ticket template & layout');
  };

  const handleSavePreset = () => {
    const name = window.prompt('Preset name:', `Layout ${presets.length + 1}`);
    if (!name) return;
    const preset: SavedPreset = {
      id: `preset-${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      boxes,
    };
    const next = [preset, ...presets].slice(0, 12);
    setPresets(next);
    try {
      localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(`Saved preset "${name}"`);
  };

  const handleLoadPreset = (presetId: string) => {
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setBoxes(found.boxes);
    setSelectedId(found.boxes[0]?.id ?? null);
    showToast(`Loaded "${found.name}"`);
  };

  const handleExportBatch = async () => {
    const img = templateImgRef.current;
    if (!img) {
      showToast('Template image is still loading...');
      return;
    }
    setExporting(true);
    setExportProgress({ current: 0, total: Math.max(1, dataset.rows.length) });
    try {
      await runBatchExport(
        img,
        templateSize.width,
        templateSize.height,
        boxes,
        dataset,
        exportSettings,
        (current, total) => setExportProgress({ current, total })
      );
      showToast('Export complete!');
    } catch (err) {
      console.error(err);
      showToast('Export failed — check console for details');
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  };

  const currentRow = dataset.rows[activeRowIndex];
  const selectedBox = boxes.find((b) => b.id === selectedId) ?? null;
  const displayAttendeeName =
    currentRow && exportSettings.nameColumn
      ? currentRow[exportSettings.nameColumn] || `Ticket #${activeRowIndex + 1}`
      : `Ticket #${activeRowIndex + 1}`;

  // Shared Fields + Quick Settings panel content
  const renderFieldsPanel = () => {
    const qrBoxes = boxes.filter((b) => b.kind === 'qr');
    const staticBoxes = boxes.filter((b) => b.kind === 'static');

    return (
      <div className="p-4 space-y-5 text-sm">
        {/* Add Elements */}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
            Add Blank Slot
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => addBox('csv')}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 text-amber-300 transition cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span className="text-[11px] font-semibold">CSV Box</span>
            </button>
            <button
              onClick={() => addBox('static')}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-sky-400/10 hover:bg-sky-400/20 border border-sky-400/30 text-sky-300 transition cursor-pointer"
            >
              <Type className="w-4 h-4" />
              <span className="text-[11px] font-semibold">Static Box</span>
            </button>
            <button
              onClick={() => addBox('qr')}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-emerald-400/10 hover:bg-emerald-400/20 border border-emerald-400/30 text-emerald-300 transition cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span className="text-[11px] font-semibold">QR Code</span>
            </button>
          </div>
        </div>

        {/* Quick Global Inputs (Static fields & QR Link right at hand) */}
        {(staticBoxes.length > 0 || qrBoxes.length > 0) && (
          <div className="space-y-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              Event Quick Fill (Applies to All)
            </div>

            {qrBoxes.map((qb) => (
              <div key={qb.id}>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 mb-1">
                  <Link2 className="w-3 h-3 text-emerald-400" />
                  {qb.label} URL
                </label>
                <input
                  type="url"
                  value={qb.qrUrl}
                  onChange={(e) => updateBox(qb.id, { qrUrl: e.target.value })}
                  placeholder="https://example.com/event"
                  className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
              </div>
            ))}

            {staticBoxes.map((sb) => (
              <div key={sb.id}>
                <label className="block text-[11px] text-zinc-400 mb-1">{sb.label}</label>
                <input
                  type="text"
                  value={sb.staticText}
                  onChange={(e) => updateBox(sb.id, { staticText: e.target.value })}
                  className="w-full bg-zinc-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-sky-400"
                />
              </div>
            ))}
          </div>
        )}

        {/* Layers List */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Canvas Layers ({boxes.length})
            </span>
            <button
              onClick={() => addBox('csv')}
              className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
          <div className="space-y-1.5">
            {boxes.map((b) => {
              const active = b.id === selectedId;
              const badge =
                b.kind === 'qr'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : b.kind === 'csv'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    : 'bg-sky-500/20 text-sky-300 border-sky-500/30';
              return (
                <button
                  key={b.id}
                  onClick={() => {
                    setSelectedId(b.id);
                    setRightTab('inspector');
                    setPreviewOnly(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-amber-400/12 border-amber-400/60 text-zinc-100'
                      : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{b.label}</div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {b.kind === 'csv'
                        ? `CSV → ${b.csvColumn || 'unmapped'}`
                        : b.kind === 'static'
                          ? `Fixed → "${b.staticText}"`
                          : b.qrUrl || 'No URL'}
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border shrink-0 ${badge}`}
                  >
                    {b.kind}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0b0d12] text-zinc-100 lg:overflow-hidden">
      {/* Hidden file input for blank template image */}
      <input
        ref={templateInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleTemplateUpload}
      />

      {/* Top Navigation Bar */}
      <header className="h-14 shrink-0 border-b border-white/10 bg-[#10131a]/90 backdrop-blur-md px-3 lg:px-5 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-zinc-950 font-black text-sm shadow-md shadow-amber-500/20 shrink-0">
            T
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight text-zinc-100 truncate">
              TicketForge Studio
            </h1>
            <p className="text-[11px] text-zinc-400 hidden sm:block truncate">
              Visual drag-and-drop CSV & QR ticket generator
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => templateInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Upload Blank Image</span>
            <span className="sm:hidden">Image</span>
          </button>

          <button
            onClick={handleResetDefault}
            title="Restore default blank ticket & layout"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-300 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Default Preset</span>
          </button>

          <button
            onClick={handleSavePreset}
            title="Save current layout locally"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-300 transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Save Layout</span>
          </button>

          {presets.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleLoadPreset(e.target.value);
                e.target.value = '';
              }}
              className="hidden md:block bg-zinc-900 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-zinc-300 max-w-[130px]"
            >
              <option value="" disabled>
                Load Layout...
              </option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => setPreviewOnly((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
              previewOnly
                ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-200'
            }`}
          >
            {previewOnly ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{previewOnly ? 'Editing Off' : 'Clean Preview'}</span>
          </button>

          <button
            onClick={() => {
              setRightTab('whatsapp');
              setMobileTab('whatsapp');
            }}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs transition cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">WhatsApp</span>
          </button>

          <button
            onClick={() => {
              setRightTab('export');
              setMobileTab('export');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-zinc-950 font-bold text-xs shadow-md shadow-amber-500/20 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex flex-col w-80 shrink-0 border-r border-white/10 bg-[#10131a]">
          <div className="grid grid-cols-2 p-1.5 gap-1 border-b border-white/10 bg-black/20">
            <button
              onClick={() => setLeftTab('fields')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                leftTab === 'fields'
                  ? 'bg-white/10 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Fields & Setup
            </button>
            <button
              onClick={() => setLeftTab('csv')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                leftTab === 'csv'
                  ? 'bg-white/10 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              CSV ({dataset.rows.length})
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {leftTab === 'fields' ? (
              renderFieldsPanel()
            ) : (
              <CsvPanel
                dataset={dataset}
                activeRowIndex={activeRowIndex}
                onSelectRow={setActiveRowIndex}
                onLoadCsvText={handleLoadCsvText}
                onToggleHeader={handleToggleHeader}
              />
            )}
          </div>
        </aside>

        {/* Center Interactive Stage */}
        <main className="flex-1 flex flex-col min-w-0 checker-bg relative">
          <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-6 lg:p-8 overflow-auto">
            <TicketCanvasEditor
              templateUrl={templateUrl}
              templateWidth={templateSize.width}
              templateHeight={templateSize.height}
              boxes={boxes}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                if (id) setRightTab('inspector');
              }}
              onUpdateBox={updateBox}
              currentRow={currentRow}
              previewOnly={previewOnly}
            />

            {/* Attendee Stepper + Quick Single Downloads */}
            <div className="mt-4 w-full max-w-[960px] flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#121620]/90 border border-white/10 backdrop-blur-md shadow-xl">
              <div className="flex items-center gap-1.5">
                <button
                  disabled={dataset.rows.length <= 1}
                  onClick={() =>
                    setActiveRowIndex((i) =>
                      i <= 0 ? Math.max(0, dataset.rows.length - 1) : i - 1
                    )
                  }
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-zinc-200 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="px-2 text-xs">
                  <span className="text-zinc-400 font-mono mr-1.5">
                    {dataset.rows.length > 0 ? `${activeRowIndex + 1}/${dataset.rows.length}` : '0/0'}
                  </span>
                  <span className="font-semibold text-zinc-100">{displayAttendeeName}</span>
                </div>
                <button
                  disabled={dataset.rows.length <= 1}
                  onClick={() =>
                    setActiveRowIndex((i) => (i >= dataset.rows.length - 1 ? 0 : i + 1))
                  }
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-zinc-200 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                <span className="hidden sm:inline font-mono">
                  {templateSize.width}×{templateSize.height}px
                </span>
                <button
                  onClick={() => {
                    if (templateImgRef.current) {
                      downloadSingleTicketPng(
                        templateImgRef.current,
                        templateSize.width,
                        templateSize.height,
                        boxes,
                        currentRow,
                        activeRowIndex,
                        exportSettings.nameColumn,
                        exportSettings.scale
                      );
                    }
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-medium cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5 text-amber-400" />
                  PNG
                </button>
                <button
                  onClick={() => {
                    if (templateImgRef.current) {
                      downloadSingleTicketPdf(
                        templateImgRef.current,
                        templateSize.width,
                        templateSize.height,
                        boxes,
                        currentRow,
                        activeRowIndex,
                        exportSettings.nameColumn,
                        exportSettings.scale
                      );
                    }
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  PDF
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* Desktop Right Sidebar (Inspector / Export / WhatsApp) */}
        <aside className="hidden lg:flex flex-col w-80 shrink-0 border-l border-white/10 bg-[#10131a]">
          <div className="grid grid-cols-3 p-1.5 gap-1 border-b border-white/10 bg-black/20">
            <button
              onClick={() => setRightTab('inspector')}
              className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                rightTab === 'inspector'
                  ? 'bg-white/10 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Style
            </button>
            <button
              onClick={() => setRightTab('export')}
              className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                rightTab === 'export'
                  ? 'bg-white/10 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
            <button
              onClick={() => setRightTab('whatsapp')}
              className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                rightTab === 'whatsapp'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WA Send
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {rightTab === 'inspector' && (
              <BoxInspector
                box={selectedBox}
                csvHeaders={dataset.headers}
                onUpdate={updateBox}
                onDuplicate={duplicateBox}
                onDelete={deleteBox}
              />
            )}
            {rightTab === 'export' && (
              <ExportPanel
                settings={exportSettings}
                onChange={(patch) => setExportSettings((p) => ({ ...p, ...patch }))}
                csvHeaders={dataset.headers}
                ticketCount={dataset.rows.length}
                templateWidth={templateSize.width}
                templateHeight={templateSize.height}
                exporting={exporting}
                progress={exportProgress}
                onExportBatch={handleExportBatch}
              />
            )}
            <div className={rightTab === 'whatsapp' ? 'block' : 'hidden'}>
              <WhatsAppPanel
                dataset={dataset}
                boxes={boxes}
                templateImg={templateImg}
                templateWidth={templateSize.width}
                templateHeight={templateSize.height}
                scale={exportSettings.scale}
                onNotify={showToast}
              />
            </div>
          </div>
        </aside>

        {/* Mobile Bottom Panel & Tab Switcher */}
        <section className="lg:hidden flex flex-col border-t border-white/10 bg-[#10131a]">
          <div className="grid grid-cols-5 border-b border-white/10 bg-black/30">
            {(
              [
                { id: 'fields', label: 'Fields', icon: <Layers className="w-4 h-4" /> },
                { id: 'inspector', label: 'Style', icon: <Sliders className="w-4 h-4" /> },
                { id: 'csv', label: `CSV`, icon: <Database className="w-4 h-4" /> },
                { id: 'export', label: 'Export', icon: <Download className="w-4 h-4" /> },
                { id: 'whatsapp', label: 'WA', icon: <MessageCircle className="w-4 h-4" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setMobileTab(t.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition cursor-pointer ${
                  mobileTab === t.id
                    ? t.id === 'whatsapp'
                      ? 'text-emerald-400 border-b-2 border-emerald-400 bg-white/[0.03]'
                      : 'text-amber-400 border-b-2 border-amber-400 bg-white/[0.03]'
                    : 'text-zinc-400'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="max-h-[45vh] overflow-y-auto">
            {mobileTab === 'fields' && renderFieldsPanel()}
            {mobileTab === 'inspector' && (
              <BoxInspector
                box={selectedBox}
                csvHeaders={dataset.headers}
                onUpdate={updateBox}
                onDuplicate={duplicateBox}
                onDelete={deleteBox}
              />
            )}
            {mobileTab === 'csv' && (
              <CsvPanel
                dataset={dataset}
                activeRowIndex={activeRowIndex}
                onSelectRow={setActiveRowIndex}
                onLoadCsvText={handleLoadCsvText}
                onToggleHeader={handleToggleHeader}
              />
            )}
            {mobileTab === 'export' && (
              <ExportPanel
                settings={exportSettings}
                onChange={(patch) => setExportSettings((p) => ({ ...p, ...patch }))}
                csvHeaders={dataset.headers}
                ticketCount={dataset.rows.length}
                templateWidth={templateSize.width}
                templateHeight={templateSize.height}
                exporting={exporting}
                progress={exportProgress}
                onExportBatch={handleExportBatch}
              />
            )}
            <div className={mobileTab === 'whatsapp' ? 'block' : 'hidden'}>
              <WhatsAppPanel
                dataset={dataset}
                boxes={boxes}
                templateImg={templateImg}
                templateWidth={templateSize.width}
                templateHeight={templateSize.height}
                scale={exportSettings.scale}
                onNotify={showToast}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-zinc-900 border border-amber-400/50 text-xs font-medium text-amber-200 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
