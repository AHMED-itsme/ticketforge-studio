import http from 'node:http';
import express from 'express';
import { whatsappManager } from './whatsappManager';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '30mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/wa/status', async (req, res) => {
  try {
    const includeQr = req.query.qr === '1';
    const status = await whatsappManager.getStatus(includeQr);
    res.json(status);
  } catch (err) {
    res.status(500).json({
      connected: false,
      state: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post('/api/wa/connect', async (req, res) => {
  try {
    const showWindow = Boolean(req.body?.showWindow);
    const status = await whatsappManager.connect(showWindow);
    res.json(status);
  } catch (err) {
    res.status(500).json({
      connected: false,
      state: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post('/api/wa/disconnect', async (_req, res) => {
  const status = await whatsappManager.disconnect();
  res.json(status);
});

app.post('/api/wa/reset-session', async (_req, res) => {
  const status = await whatsappManager.resetSession();
  res.json(status);
});

app.post('/api/wa/send-one', async (req, res) => {
  const { phone, message, fileBase64, base64, fileName, mimeType } = req.body ?? {};
  const payloadBase64 = fileBase64 ?? base64;
  if (!phone || !payloadBase64 || !fileName) {
    res.status(400).json({ ok: false, error: 'Missing required fields (phone, fileBase64, fileName)' });
    return;
  }

  const result = await whatsappManager.sendTicket({
    phone: String(phone),
    message: String(message ?? ''),
    fileBase64: String(payloadBase64),
    fileName: String(fileName),
    mimeType: mimeType === 'image/png' ? 'image/png' : 'application/pdf',
  });
  res.json(result);
});

const server = http.createServer(app);
server.on('error', (err) => {
  console.error('[TicketForge WA] failed to bind:', err);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[TicketForge WA] listening on http://127.0.0.1:${PORT}`);
});
