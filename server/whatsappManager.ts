import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserContext, chromium, Page } from 'playwright-core';

export type WaConnectionState =
  | 'disconnected'
  | 'launching'
  | 'loading'
  | 'qr_needed'
  | 'ready'
  | 'error';

export interface WaStatus {
  connected: boolean;
  state: WaConnectionState;
  error?: string;
  qrImageBase64?: string;
}

export interface SendTicketRequest {
  phone: string;
  message: string;
  fileBase64: string;
  fileName: string;
  mimeType: 'application/pdf' | 'image/png';
}

export interface SendTicketResult {
  ok: boolean;
  invalidNumber?: boolean;
  error?: string;
}

const SESSION_DIR = path.join(os.homedir(), '.ticketforge-studio', 'wa-session');
const TEMP_DIR = path.join(os.tmpdir(), 'ticketforge-wa-uploads');

class WhatsAppManager {
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private launching = false;
  private lastError: string | undefined;
  private sendLock = false;
  private currentHeadless = true;

  private ensureTempDir() {
    if (!fs.existsSync(TEMP_DIR)) {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
    }
  }

  private async launchBrowser(showWindow = false): Promise<void> {
    const wantHeadless = !showWindow;
    if (this.context && this.page && !this.page.isClosed()) {
      if (this.currentHeadless === wantHeadless) {
        if (!wantHeadless) {
          if (!this.currentHeadless) {
        await this.page.bringToFront().catch(() => {});
      }
        }
        return;
      }
      await this.disconnect();
    }

    this.launching = true;
    this.lastError = undefined;
    this.currentHeadless = wantHeadless;

    try {
      if (!fs.existsSync(SESSION_DIR)) {
        fs.mkdirSync(SESSION_DIR, { recursive: true });
      }

      const launchOptions = {
        headless: wantHeadless,
        viewport: { width: 1120, height: 760 },
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        locale: 'en-US',
        args: [
          '--disable-blink-features=AutomationControlled',
          '--no-sandbox',
          ...(wantHeadless ? ['--headless=new'] : ['--window-position=80,60', '--window-size=1120,760']),
        ],
      };

      try {
        this.context = await chromium.launchPersistentContext(SESSION_DIR, {
          ...launchOptions,
          channel: 'chrome',
        });
      } catch {
        try {
          this.context = await chromium.launchPersistentContext(SESSION_DIR, {
            ...launchOptions,
            channel: 'msedge',
          });
        } catch {
          this.context = await chromium.launchPersistentContext(SESSION_DIR, launchOptions);
        }
      }

      const pages = this.context.pages();
      this.page = pages.length > 0 ? pages[0] : await this.context.newPage();

      this.context.on('close', () => {
        this.context = null;
        this.page = null;
      });

      if (!this.currentHeadless) {
        await this.page.bringToFront().catch(() => {});
      }

      const currentUrl = this.page.url();
      if (!currentUrl.startsWith('https://web.whatsapp.com')) {
        await this.page.goto('https://web.whatsapp.com', {
          waitUntil: 'domcontentloaded',
          timeout: 45000,
        });
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      throw err;
    } finally {
      this.launching = false;
    }
  }

  async connect(showWindow = false): Promise<WaStatus> {
    await this.launchBrowser(showWindow);
    return this.getStatus(true);
  }

  async disconnect(): Promise<WaStatus> {
    if (this.context) {
      try {
        await this.context.close();
      } catch {
        // ignore close errors
      }
    }
    this.context = null;
    this.page = null;
    this.lastError = undefined;
    return { connected: false, state: 'disconnected' };
  }

  async resetSession(): Promise<WaStatus> {
    await this.disconnect();
    await new Promise((r) => setTimeout(r, 600));
    if (fs.existsSync(SESSION_DIR)) {
      try {
        fs.rmSync(SESSION_DIR, { recursive: true, force: true });
      } catch {
        // ignore locked cleanup if any
      }
    }
    return { connected: false, state: 'disconnected' };
  }

  async getStatus(includeQr = false): Promise<WaStatus> {
    if (this.launching) {
      return { connected: false, state: 'launching' };
    }
    if (!this.context || !this.page || this.page.isClosed()) {
      return {
        connected: false,
        state: this.lastError ? 'error' : 'disconnected',
        error: this.lastError,
      };
    }

    try {
      const state = await this.page.evaluate(() => {
        const readyEl =
          document.querySelector('#pane-side') ||
          document.querySelector('[data-testid="chat-list"]') ||
          document.querySelector('div[aria-label="Chat list"]') ||
          document.querySelector('div[aria-label="Liste de discussions"]');
        if (readyEl) return 'ready';

        const qrEl =
          document.querySelector('canvas[aria-label*="Scan"]') ||
          document.querySelector('[data-testid="qrcode"]') ||
          document.querySelector('div[data-ref] canvas');
        if (qrEl) return 'qr_needed';

        return 'loading';
      });

      let qrImageBase64: string | undefined;
      if (includeQr && (state === 'qr_needed' || state === 'loading')) {
        try {
          const qrBox = this.page
            .locator('div[data-ref], [data-testid="qrcode"], canvas[aria-label*="Scan"]')
            .first();
          if ((await qrBox.count()) > 0 && (await qrBox.isVisible())) {
            const buf = await qrBox.screenshot({ type: 'png' });
            qrImageBase64 = buf.toString('base64');
          } else {
            const buf = await this.page.screenshot({ type: 'png' });
            qrImageBase64 = buf.toString('base64');
          }
        } catch {
          // ignore screenshot errors during transition
        }
      }

      return {
        connected: state === 'ready',
        state,
        qrImageBase64,
      };
    } catch {
      return { connected: false, state: 'loading' };
    }
  }

  async sendTicket(req: SendTicketRequest): Promise<SendTicketResult> {
    if (this.sendLock) {
      return { ok: false, error: 'Another send is currently in progress' };
    }

    const status = await this.getStatus(false);
    if (!status.connected || !this.page) {
      return {
        ok: false,
        error:
          status.state === 'qr_needed'
            ? 'WhatsApp Web requires QR scan first'
            : 'WhatsApp Web is not connected yet',
      };
    }

    const digits = req.phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      return { ok: false, invalidNumber: true, error: 'Invalid phone number format' };
    }

    this.sendLock = true;
    this.ensureTempDir();
    const safeName = req.fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'ticket.pdf';
    const tempFilePath = path.join(TEMP_DIR, `${Date.now()}_${safeName}`);

    try {
      const buffer = Buffer.from(req.fileBase64, 'base64');
      fs.writeFileSync(tempFilePath, buffer);

      const page = this.page;
      await page.goto(`https://web.whatsapp.com/send?phone=${digits}`, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });

      const composerLocator = page
        .locator('#main footer div[contenteditable="true"], [data-testid="conversation-compose-box-input"]')
        .first();
      const invalidModalLocator = page
        .locator('div[data-animate-modal-popup="true"]')
        .filter({ hasText: /invalid|not on whatsapp|non valide|n'est pas/i })
        .first();

      const raceResult = await Promise.race([
        composerLocator.waitFor({ state: 'visible', timeout: 22000 }).then(() => 'chat' as const),
        invalidModalLocator.waitFor({ state: 'visible', timeout: 22000 }).then(() => 'invalid' as const),
      ]).catch(() => 'timeout' as const);

      if (raceResult === 'invalid') {
        await page
          .locator('div[data-animate-modal-popup="true"] button')
          .first()
          .click({ timeout: 3000 })
          .catch(() => {});
        return {
          ok: false,
          invalidNumber: true,
          error: 'Number is not registered on WhatsApp',
        };
      }

      if (raceResult === 'timeout') {
        const hasPopup = await page
          .locator('div[data-animate-modal-popup="true"]')
          .isVisible()
          .catch(() => false);
        if (hasPopup) {
          await page
            .locator('div[data-animate-modal-popup="true"] button')
            .first()
            .click()
            .catch(() => {});
          return {
            ok: false,
            invalidNumber: true,
            error: 'Invalid or unregistered WhatsApp number',
          };
        }
        return { ok: false, error: 'Timed out waiting for chat to open' };
      }

      await page.waitForTimeout(600);
      const countOutgoing = () =>
        page.evaluate(() => {
          const main = document.querySelector('#main') || document;
          return main.querySelectorAll(
            '[data-icon="msg-time"], [data-icon="msg-check"], [data-icon="msg-dblcheck"], [data-icon="tail-out"], div.message-out'
          ).length;
        });
      const beforeOutCount = await countOutgoing();

      // Click the Attach (+) / Paperclip button
      const attachBtn = page
        .locator(
          '#main footer button[aria-label*="Attach" i], #main footer button[aria-label*="Joindre" i], #main footer [data-testid="clip"], #main footer [data-icon="plus"], #main footer [data-icon="plus-rounded"], #main footer [data-icon="attach-menu-plus"], button[aria-label*="Attach" i], div[role="button"][aria-label*="Attach" i]'
        )
        .locator('visible=true')
        .first();
      await attachBtn.click({ timeout: 8000 });
      await page.waitForTimeout(350);

      // Click "Document" (or "Photos & videos" for PNG) and supply the file via native filechooser
      const menuPattern =
        req.mimeType === 'image/png'
          ? /^(Photos & videos|Photos et vidéos|Images)$/i
          : /^(Document|Documents)$/i;

      const menuItem = page
        .locator('li, button, div[role="button"], span')
        .filter({ hasText: menuPattern })
        .locator('visible=true')
        .first();

      if ((await menuItem.count()) > 0) {
        const [fileChooser] = await Promise.all([
          page.waitForEvent('filechooser', { timeout: 8000 }),
          menuItem.click({ timeout: 5000 }),
        ]);
        await fileChooser.setFiles(tempFilePath);
      } else {
        // Fallback: direct hidden <input type="file">
        const docInput = page.locator('input[type="file"]:not([accept*="image"])').first();
        const mediaInput = page.locator('input[type="file"][accept*="image"]').first();
        let targetInput = docInput;
        if (req.mimeType === 'image/png') {
          if ((await mediaInput.count()) > 0) targetInput = mediaInput;
        } else if ((await docInput.count()) === 0) {
          targetInput = page.locator('input[type="file"]').first();
        }
        await targetInput.setInputFiles(tempFilePath);
      }

      // Wait for preview overlay / Send attachment button ("Send 1 selected" or preview overlay)
      await page.waitForFunction(
        () => {
          const candidates = Array.from(
            document.querySelectorAll(
              '[aria-label*="Send 1" i], [data-testid="media-caption-input-container"], [data-icon="x-viewer"], [aria-label*="Add a caption" i], [aria-label*="caption" i], [aria-label*="légende" i]'
            )
          );
          return candidates.some((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
        },
        null,
        { timeout: 15000 }
      );
      await page.waitForTimeout(550);

      // Type message in preview caption box if one exists (never steal focus into main chat input if modal is separate)
      const trimmedMsg = req.message.trim();
      let typedCaption = false;

      if (trimmedMsg.length > 0) {
        const captionPoint = await page.evaluate(() => {
          const boxes = Array.from(
            document.querySelectorAll('div[contenteditable="true"]')
          ) as HTMLElement[];

          for (let i = boxes.length - 1; i >= 0; i--) {
            const el = boxes[i];
            const r = el.getBoundingClientRect();
            if (r.width < 20 || r.height < 14) continue;
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            if (hit && (el === hit || el.contains(hit) || hit.contains(el))) {
              return { cx, cy };
            }
          }
          return null;
        });

        if (captionPoint) {
          await page.mouse.click(captionPoint.cx, captionPoint.cy);
          await page.waitForTimeout(150);
          const lines = trimmedMsg.split('\n');
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].length > 0) {
              await page.keyboard.insertText(lines[i]);
            }
            if (i < lines.length - 1) {
              await page.keyboard.press('Shift+Enter');
            }
          }
          typedCaption = true;
          await page.waitForTimeout(300);
        }
      }

      // Click the Send button (prefer "Send 1 selected" / preview send, or press Enter if caption focused)
      const sendLocator = page
        .locator(
          '[aria-label*="Send 1" i], [data-testid="send"], [data-testid="compose-btn-send"], div[role="button"][aria-label*="Send" i], button[aria-label*="Send" i], div[aria-label="Send"], div[role="button"][aria-label*="Envoyer" i], button[aria-label*="Envoyer" i]'
        )
        .locator('visible=true')
        .last();

      if ((await sendLocator.count()) > 0) {
        await sendLocator.click({ timeout: 5000 }).catch(async () => {
          await page.keyboard.press('Enter');
        });
      } else {
        await page.keyboard.press('Enter');
      }

      // Wait for outgoing message count (tail-out / check icons) to increase
      const sentConfirmed = await page
        .waitForFunction(
          (prevCount) => {
            const main = document.querySelector('#main') || document;
            const count = main.querySelectorAll(
              '[data-icon="msg-time"], [data-icon="msg-check"], [data-icon="msg-dblcheck"], [data-icon="tail-out"], div.message-out'
            ).length;
            return count > prevCount;
          },
          beforeOutCount,
          { timeout: 12000 }
        )
        .then(() => true)
        .catch(() => false);

      if (!sentConfirmed) {
        // One Enter retry in case focus was inside caption
        await page.keyboard.press('Enter');
        const retryConfirmed = await page
          .waitForFunction(
            (prevCount) => {
              const main = document.querySelector('#main') || document;
              const count = main.querySelectorAll(
                '[data-icon="msg-time"], [data-icon="msg-check"], [data-icon="msg-dblcheck"], [data-icon="tail-out"], div.message-out'
              ).length;
              return count > prevCount;
            },
            beforeOutCount,
            { timeout: 5000 }
          )
          .then(() => true)
          .catch(() => false);

        if (!retryConfirmed) {
          const debugPath = path.join(TEMP_DIR, 'wa-preview-debug.png');
          await page.screenshot({ path: debugPath }).catch(() => {});
          return {
            ok: false,
            error: `Send could not be confirmed (beforeOut=${beforeOutCount}, typedCaption=${typedCaption}). Debug screenshot updated.`,
          };
        }
      }

      await page.waitForTimeout(1000);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      this.sendLock = false;
      try {
        if (fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

export const whatsappManager = new WhatsAppManager();
