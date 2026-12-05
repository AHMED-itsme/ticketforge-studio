import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { CsvDataset, TicketBox } from '../types';
import { guessNameColumn, guessPhoneColumn } from '../utils/csv';
import { generateTicketPayload } from '../utils/exportTickets';
import { interpolateMessage, normalizePhoneNumber } from '../utils/phone';

interface WhatsAppPanelProps {
  dataset: CsvDataset;
  boxes: TicketBox[];
  templateImg: HTMLImageElement | null;
  templateWidth: number;
  templateHeight: number;
  scale: 1 | 2 | 3;
  onNotify: (msg: string) => void;
}

type WaState = 'offline' | 'disconnected' | 'launching' | 'loading' | 'qr_needed' | 'ready' | 'error';

interface WaStatusResponse {
  connected: boolean;
  state: Exclude<WaState, 'offline'>;
  error?: string;
  qrImageBase64?: string;
}

type RowDeliveryState = 'pending' | 'sending' | 'sent' | 'invalid' | 'failed';

interface RowDeliveryInfo {
  state: RowDeliveryState;
  detail?: string;
}

export const WhatsAppPanel: React.FC<WhatsAppPanelProps> = ({
  dataset,
  boxes,
  templateImg,
  templateWidth,
  templateHeight,
  scale,
  onNotify,
}) => {
  const [waState, setWaState] = useState<WaState>('disconnected');
  const [waError, setWaError] = useState<string | undefined>();
  const [qrImageBase64, setQrImageBase64] = useState<string | undefined>();
  const [connecting, setConnecting] = useState(false);
  const [showWindow, setShowWindow] = useState(false);

  const [phoneCol, setPhoneCol] = useState<string>(() => guessPhoneColumn(dataset.headers));
  const [nameCol, setNameCol] = useState<string>(() => guessNameColumn(dataset.headers));
  const [countryCode, setCountryCode] = useState<string>('212');
  const [format, setFormat] = useState<'pdf' | 'png'>('pdf');
  const [messageTemplate, setMessageTemplate] = useState<string>(
    'Hi {Full Name}, here is your event ticket! 🎟️✨'
  );
  const [minDelaySec, setMinDelaySec] = useState<number>(6);
  const [maxDelaySec, setMaxDelaySec] = useState<number>(12);

  const [testPhone, setTestPhone] = useState<string>('');
  const [testing, setTesting] = useState<boolean>(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);

  const [rowStatuses, setRowStatuses] = useState<Record<number, RowDeliveryInfo>>({});
  const [running, setRunning] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  const stopRef = useRef(false);
  const pauseRef = useRef(false);

  // Sync default columns & reset queue when dataset changes
  useEffect(() => {
    if (!dataset.headers.includes(phoneCol)) {
      setPhoneCol(guessPhoneColumn(dataset.headers));
    }
    if (!dataset.headers.includes(nameCol)) {
      setNameCol(guessNameColumn(dataset.headers));
    }
    setRowStatuses({});
  }, [dataset, phoneCol, nameCol]);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/wa/status?qr=1');
      if (!res.ok) throw new Error('Server error');
      const data = (await res.json()) as WaStatusResponse;
      setWaState(data.state);
      setWaError(data.error);
      setQrImageBase64(data.qrImageBase64);
    } catch {
      setWaState('offline');
      setWaError(undefined);
      setQrImageBase64(undefined);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, 2500);
    return () => clearInterval(timer);
  }, [fetchStatus]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await fetch('/api/wa/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showWindow }),
      });
      const data = (await res.json()) as WaStatusResponse;
      setWaState(data.state);
      setWaError(data.error);
      setQrImageBase64(data.qrImageBase64);
      if (data.state === 'qr_needed') {
        onNotify('Scan the WhatsApp QR code shown below');
      }
    } catch {
      setWaState('offline');
      onNotify('WhatsApp backend server is offline');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await fetch('/api/wa/disconnect', { method: 'POST' }).catch(() => {});
    fetchStatus();
  };

  const handleResetSession = async () => {
    await fetch('/api/wa/reset-session', { method: 'POST' }).catch(() => {});
    onNotify('WhatsApp session cleared');
    fetchStatus();
  };

  const normalizedRows = useMemo(() => {
    return dataset.rows.map((row, idx) => {
      const rawPhone = phoneCol ? row[phoneCol] ?? '' : '';
      const norm = normalizePhoneNumber(rawPhone, countryCode);
      const displayName = nameCol ? row[nameCol] || `Attendee #${idx + 1}` : `Attendee #${idx + 1}`;
      return { idx, row, norm, displayName };
    });
  }, [dataset.rows, phoneCol, nameCol, countryCode]);

  const validCount = normalizedRows.filter((r) => r.norm.valid).length;
  const sentCount = normalizedRows.filter((r) => rowStatuses[r.idx]?.state === 'sent').length;
  const failedCount = normalizedRows.filter(
    (r) => rowStatuses[r.idx]?.state === 'failed' || rowStatuses[r.idx]?.state === 'invalid'
  ).length;
  const pendingCount = normalizedRows.filter((r) => {
    const st = rowStatuses[r.idx]?.state ?? 'pending';
    return r.norm.valid && (st === 'pending' || st === 'sending');
  }).length;

  const sleepWithPauseAndStop = async (totalSec: number): Promise<boolean> => {
    for (let s = totalSec; s > 0; s--) {
      if (stopRef.current) {
        setCountdownSec(null);
        return false;
      }
      setCountdownSec(s);
      await new Promise((r) => setTimeout(r, 1000));
      while (pauseRef.current && !stopRef.current) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    setCountdownSec(null);
    return !stopRef.current;
  };

  const handleSendTest = async () => {
    if (!templateImg) {
      onNotify('Template image is still loading');
      return;
    }
    const norm = normalizePhoneNumber(testPhone, countryCode);
    if (!norm.valid) {
      onNotify('Enter a valid test phone number');
      return;
    }
    if (waState !== 'ready') {
      onNotify('Connect & scan WhatsApp Web first');
      return;
    }

    setTesting(true);
    setTestError(null);
    setTestSuccess(null);
    try {
      const sampleRow = dataset.rows[0];
      const payload = await generateTicketPayload(
        templateImg,
        templateWidth,
        templateHeight,
        boxes,
        sampleRow,
        0,
        nameCol,
        scale,
        format
      );
      const msg = interpolateMessage(messageTemplate, sampleRow);
      const res = await fetch('/api/wa/send-one', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: norm.digits,
          message: msg,
          ...payload,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        const okMsg = `Test ticket sent to ${norm.display}!`;
        setTestSuccess(okMsg);
        onNotify(okMsg);
      } else {
        const errMsg = data.error || 'Test send failed';
        setTestError(errMsg);
        onNotify('Test failed — see details below');
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to reach WhatsApp sender server';
      setTestError(errMsg);
      onNotify('Failed to reach WhatsApp sender server');
    } finally {
      setTesting(false);
    }
  };

  const startBatch = async (includeFailed: boolean) => {
    if (!templateImg) {
      onNotify('Template image is still loading');
      return;
    }
    if (waState !== 'ready') {
      onNotify('Connect & scan WhatsApp Web first');
      return;
    }

    const targets = normalizedRows.filter(({ idx, norm }) => {
      if (!norm.valid) return false;
      const st = rowStatuses[idx]?.state ?? 'pending';
      if (st === 'sent') return false;
      if (!includeFailed && (st === 'failed' || st === 'invalid')) return false;
      return true;
    });

    if (targets.length === 0) {
      onNotify('No pending valid numbers to send');
      return;
    }

    stopRef.current = false;
    pauseRef.current = false;
    setPaused(false);
    setRunning(true);

    for (let t = 0; t < targets.length; t++) {
      if (stopRef.current) break;

      while (pauseRef.current && !stopRef.current) {
        await new Promise((r) => setTimeout(r, 300));
      }
      if (stopRef.current) break;

      const { idx, row, norm } = targets[t];
      setRowStatuses((prev) => ({
        ...prev,
        [idx]: { state: 'sending' },
      }));

      try {
        const payload = await generateTicketPayload(
          templateImg,
          templateWidth,
          templateHeight,
          boxes,
          row,
          idx,
          nameCol,
          scale,
          format
        );
        const msg = interpolateMessage(messageTemplate, row);

        const res = await fetch('/api/wa/send-one', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: norm.digits,
            message: msg,
            ...payload,
          }),
        });
        const data = await res.json();
        if (data.ok) {
          setRowStatuses((prev) => ({
            ...prev,
            [idx]: { state: 'sent' },
          }));
        } else if (data.invalidNumber) {
          setRowStatuses((prev) => ({
            ...prev,
            [idx]: { state: 'invalid', detail: data.error || 'Not on WhatsApp' },
          }));
        } else {
          setRowStatuses((prev) => ({
            ...prev,
            [idx]: { state: 'failed', detail: data.error || 'Send error' },
          }));
        }
      } catch (err) {
        setRowStatuses((prev) => ({
          ...prev,
          [idx]: {
            state: 'failed',
            detail: err instanceof Error ? err.message : 'Network error',
          },
        }));
      }

      // Safe randomized delay before next attendee
      if (t < targets.length - 1 && !stopRef.current) {
        const minS = Math.max(2, Math.min(minDelaySec, maxDelaySec));
        const maxS = Math.max(minS, maxDelaySec);
        const waitSec = Math.floor(Math.random() * (maxS - minS + 1)) + minS;
        const shouldContinue = await sleepWithPauseAndStop(waitSec);
        if (!shouldContinue) break;
      }
    }

    setRunning(false);
    setPaused(false);
    setCountdownSec(null);
    onNotify(stopRef.current ? 'WhatsApp batch stopped' : 'WhatsApp batch finished!');
  };

  const togglePause = () => {
    const next = !paused;
    pauseRef.current = next;
    setPaused(next);
  };

  const stopBatch = () => {
    stopRef.current = true;
    pauseRef.current = false;
    setPaused(false);
  };

  const insertPlaceholder = (col: string) => {
    setMessageTemplate((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}{${col}}`);
  };

  return (
    <div className="p-4 space-y-4 text-sm">
      {/* Connection Card */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold text-zinc-100">WhatsApp Web Session</span>
          </div>
          {waState === 'ready' && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
              Connected
            </span>
          )}
          {waState === 'qr_needed' && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
              Scan QR
            </span>
          )}
          {(waState === 'disconnected' || waState === 'error') && (
            <span className="px-2 py-0.5 rounded-full bg-zinc-700/60 text-zinc-300 text-[10px] font-bold">
              Disconnected
            </span>
          )}
          {waState === 'offline' && (
            <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold">
              Server Offline
            </span>
          )}
        </div>

        {waState === 'offline' && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px] text-red-200">
            <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>
              Start the studio locally with <code className="font-mono text-red-100">npm run dev</code> on your PC so the local WhatsApp Web automation backend is active.
            </span>
          </div>
        )}

        {(waState === 'qr_needed' || waState === 'loading') && (
          <div className="space-y-2.5 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
            <div className="flex items-start gap-2">
              <QrCode className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                Scan this WhatsApp Web QR code with your phone (WhatsApp → Linked Devices → Link a Device):
              </span>
            </div>
            {qrImageBase64 ? (
              <div className="bg-white p-2 rounded-lg mx-auto w-fit shadow">
                <img
                  src={`data:image/png;base64,${qrImageBase64}`}
                  alt="WhatsApp Web QR Code"
                  className="w-48 h-48 object-contain"
                />
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-4 text-amber-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading WhatsApp QR...</span>
              </div>
            )}
          </div>
        )}

        {waError && (
          <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-2">
            {waError}
          </div>
        )}

        <div className="flex items-center gap-2">
          {waState !== 'ready' ? (
            <button
              disabled={connecting || waState === 'offline'}
              onClick={handleConnect}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold text-xs transition cursor-pointer"
            >
              {connecting || waState === 'launching' || waState === 'loading' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MessageCircle className="w-3.5 h-3.5" />
              )}
              Connect WhatsApp Web
            </button>
          ) : (
            <button
              disabled={running}
              onClick={handleDisconnect}
              className="flex-1 py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              Disconnect
            </button>
          )}
          <button
            disabled={running || waState === 'offline'}
            onClick={handleResetSession}
            title="Clear saved WhatsApp login session"
            className="p-2 rounded-lg bg-white/5 hover:bg-red-500/15 border border-white/10 text-zinc-400 hover:text-red-300 transition cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <label className="flex items-center justify-between text-[11px] text-zinc-400 cursor-pointer pt-1">
          <span>Show Chrome window (off = fast background)</span>
          <input
            type="checkbox"
            disabled={running || waState === 'ready'}
            checked={showWindow}
            onChange={(e) => setShowWindow(e.target.checked)}
            className="accent-emerald-400 w-3.5 h-3.5"
          />
        </label>
      </div>

      {/* Number & Format Config */}
      <div className="space-y-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Phone Column</label>
            <select
              value={phoneCol}
              onChange={(e) => setPhoneCol(e.target.value)}
              className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
            >
              {dataset.headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Default Country Code</label>
            <div className="flex items-center gap-1">
              <span className="text-xs text-zinc-400 font-mono">+</span>
              <input
                type="text"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full bg-zinc-900 border border-white/15 rounded-lg px-2 py-1.5 text-xs font-mono text-zinc-100"
                placeholder="212"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1">
            {[
              { code: '212', label: '+212 MA' },
              { code: '33', label: '+33 FR' },
              { code: '1', label: '+1 US' },
            ].map((c) => (
              <button
                key={c.code}
                onClick={() => setCountryCode(c.code)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                  countryCode === c.code
                    ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                    : 'bg-white/5 border-white/10 text-zinc-400'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-zinc-400">
            {validCount}/{normalizedRows.length} valid
          </span>
        </div>

        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">Attachment Format</label>
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-zinc-900 border border-white/10">
            <button
              onClick={() => setFormat('pdf')}
              className={`py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                format === 'pdf' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              PDF Document
            </button>
            <button
              onClick={() => setFormat('png')}
              className={`py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                format === 'png' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              PNG Image
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">Message Caption</label>
          <textarea
            rows={3}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full bg-zinc-900 border border-white/15 rounded-lg p-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-400 resize-none"
          />
          {dataset.headers.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {dataset.headers.map((h) => (
                <button
                  key={h}
                  onClick={() => insertPlaceholder(h)}
                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-amber-300 cursor-pointer"
                >
                  +{`{${h}}`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Randomized Safety Delay */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              Min Delay ({minDelaySec}s)
            </label>
            <input
              type="range"
              min={3}
              max={20}
              value={minDelaySec}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMinDelaySec(v);
                if (v > maxDelaySec) setMaxDelaySec(v);
              }}
              className="w-full accent-emerald-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              Max Delay ({maxDelaySec}s)
            </label>
            <input
              type="range"
              min={3}
              max={30}
              value={maxDelaySec}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMaxDelaySec(v);
                if (v < minDelaySec) setMinDelaySec(v);
              }}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>
      </div>

      {/* Test Send to 1 Number */}
      <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Test With 1 Number First
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
            placeholder="06 12 34 56 78"
            className="flex-1 bg-zinc-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
          />
          <button
            disabled={testing || running || waState !== 'ready'}
            onClick={handleSendTest}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 cursor-pointer"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-emerald-400" />}
            Test
          </button>
        </div>

        {testSuccess && (
          <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-2 select-text">
            {testSuccess}
          </div>
        )}

        {testError && (
          <div className="space-y-1.5 text-[11px] text-red-200 bg-red-500/10 border border-red-500/25 rounded-lg p-2.5 select-text">
            <div className="flex items-center justify-between gap-2 font-semibold text-red-300">
              <span>Test Send Error</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(testError);
                    onNotify('Error copied');
                  }}
                  className="text-[10px] underline hover:text-red-100 cursor-pointer"
                >
                  Copy
                </button>
                <button
                  onClick={() => setTestError(null)}
                  className="text-[10px] underline hover:text-red-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
            <pre className="whitespace-pre-wrap break-words font-mono text-[10px] text-red-200/90 max-h-32 overflow-y-auto">
              {testError}
            </pre>
          </div>
        )}
      </div>

      {/* Batch Controls */}
      <div className="space-y-2">
        {!running ? (
          <div className="flex gap-2">
            <button
              disabled={waState !== 'ready' || pendingCount === 0}
              onClick={() => startBatch(false)}
              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-45 text-zinc-950 font-bold text-xs shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Send {pendingCount} Unsent {format.toUpperCase()}s
            </button>
            {failedCount > 0 && (
              <button
                disabled={waState !== 'ready'}
                onClick={() => startBatch(true)}
                title="Retry failed & invalid rows"
                className="px-3 py-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 font-semibold text-xs flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry ({failedCount})
              </button>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={togglePause}
              className="flex-1 py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              onClick={stopBatch}
              className="px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop
            </button>
          </div>
        )}

        {countdownSec !== null && (
          <div className="text-[11px] text-center text-emerald-300 font-medium">
            {paused ? 'Paused' : `Waiting ${countdownSec}s before next message...`}
          </div>
        )}
      </div>

      {/* Queue Status List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span className="font-semibold uppercase tracking-wider">
            Delivery Log ({sentCount}/{normalizedRows.length} sent)
          </span>
          {Object.keys(rowStatuses).length > 0 && !running && (
            <button
              onClick={() => setRowStatuses({})}
              className="flex items-center gap-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
          {normalizedRows.map(({ idx, norm, displayName }) => {
            const info = rowStatuses[idx];
            const state: RowDeliveryState = !norm.valid
              ? 'invalid'
              : info?.state ?? 'pending';

            return (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/[0.02] border border-white/5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-zinc-100 truncate">{displayName}</div>
                  <div className="text-[11px] font-mono text-zinc-400 break-words select-text">
                    {norm.display}
                    {info?.detail ? ` · ${info.detail}` : !norm.valid ? ` · ${norm.reason}` : ''}
                  </div>
                </div>

                <span className="shrink-0">
                  {state === 'sent' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> Sent
                    </span>
                  )}
                  {state === 'sending' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                      <Loader2 className="w-3 h-3 animate-spin" /> Sending
                    </span>
                  )}
                  {(state === 'failed' || state === 'invalid') && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 text-[10px] font-semibold">
                      <AlertCircle className="w-3 h-3" />
                      {state === 'invalid' ? 'Invalid' : 'Failed'}
                    </span>
                  )}
                  {state === 'pending' && (
                    <span className="px-2 py-0.5 rounded-full bg-white/5 text-zinc-400 text-[10px] font-semibold">
                      Pending
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
