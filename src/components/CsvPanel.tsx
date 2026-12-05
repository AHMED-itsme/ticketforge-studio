import React, { useRef, useState } from 'react';
import { ClipboardPaste, FileSpreadsheet, Sparkles, Upload } from 'lucide-react';
import { CsvDataset } from '../types';
import { SAMPLE_CSV } from '../utils/csv';

interface CsvPanelProps {
  dataset: CsvDataset;
  activeRowIndex: number;
  onSelectRow: (index: number) => void;
  onLoadCsvText: (text: string, fileName: string, forceHeader?: boolean) => void;
  onToggleHeader: (hasHeader: boolean) => void;
}

export const CsvPanel: React.FC<CsvPanelProps> = ({
  dataset,
  activeRowIndex,
  onSelectRow,
  onLoadCsvText,
  onToggleHeader,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoadCsvText(reader.result, file.name);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="p-4 space-y-4 text-sm">
      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition ${
          dragging
            ? 'border-amber-400 bg-amber-400/10'
            : 'border-white/15 bg-white/[0.03] hover:border-amber-400/50 hover:bg-white/[0.05]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />
        <Upload className="w-5 h-5 text-amber-400 mx-auto mb-1.5" />
        <p className="text-xs font-semibold text-zinc-100">Drop CSV file or click to browse</p>
        <p className="text-[11px] text-zinc-500 mt-0.5">
          Supports comma, semicolon (;), or tab separated
        </p>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setPasteOpen((v) => !v)}
          className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition cursor-pointer"
        >
          <ClipboardPaste className="w-3.5 h-3.5 text-amber-400" />
          Paste CSV
        </button>
        <button
          onClick={() => onLoadCsvText(SAMPLE_CSV, 'sample_attendees.csv', true)}
          className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Load Sample
        </button>
      </div>

      {pasteOpen && (
        <div className="space-y-2 p-3 rounded-xl bg-zinc-900 border border-white/15">
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`Full Name,Phone Number\nAlex Rivera,+1 555 010 1001`}
            className="w-full bg-zinc-950 border border-white/10 rounded-lg p-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-amber-400"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setPasteOpen(false)}
              className="px-2.5 py-1 rounded-md text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (pasteText.trim()) {
                  onLoadCsvText(pasteText, 'pasted_list.csv');
                  setPasteOpen(false);
                }
              }}
              className="px-3 py-1 rounded-md text-xs font-semibold bg-amber-400 text-zinc-950 hover:bg-amber-300 cursor-pointer"
            >
              Apply CSV
            </button>
          </div>
        </div>
      )}

      {/* Dataset status & header toggle */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {dataset.fileName}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold shrink-0">
            {dataset.rows.length} rows
          </span>
        </div>

        <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer pt-1 border-t border-white/10">
          <span>First row is column headers</span>
          <input
            type="checkbox"
            checked={dataset.hasHeader}
            onChange={(e) => onToggleHeader(e.target.checked)}
            className="accent-amber-400 w-4 h-4"
          />
        </label>

        {dataset.headers.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {dataset.headers.map((h) => (
              <span
                key={h}
                className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] text-zinc-300"
              >
                {h}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Attendee preview selector */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
          Attendee Preview List
        </div>
        <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
          {dataset.rows.map((row, idx) => {
            const active = idx === activeRowIndex;
            const primary = dataset.headers[0] ? row[dataset.headers[0]] : `Row ${idx + 1}`;
            const secondary = dataset.headers[1] ? row[dataset.headers[1]] : '';
            return (
              <button
                key={idx}
                onClick={() => onSelectRow(idx)}
                className={`w-full text-left px-2.5 py-2 rounded-lg border transition cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-amber-400/15 border-amber-400/60 text-zinc-100'
                    : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.06] text-zinc-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">
                    <span className="text-zinc-500 mr-1.5 font-mono">#{idx + 1}</span>
                    {primary || '(Empty)'}
                  </div>
                  {secondary && (
                    <div className="text-[11px] text-zinc-400 truncate pl-5">{secondary}</div>
                  )}
                </div>
              </button>
            );
          })}
          {dataset.rows.length === 0 && (
            <div className="text-xs text-zinc-500 py-4 text-center">No rows loaded yet.</div>
          )}
        </div>
      </div>
    </div>
  );
};
