<div align="center">

# 🎟️ TicketForge Studio

**A visual drag-and-drop event ticket generator with CSV mapping, dynamic QR codes, print-ready PDF/PNG batch export, and local WhatsApp Web delivery.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-Automation-2EAD33?logo=playwright&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-10b981)](LICENSE)

[**Quick Start**](#-getting-started) · [**Features**](#-key-features) · [**Usage Guide**](#-usage-workflow) · [**Report an Issue**](https://github.com/AHMED-itsme/ticketforge-studio/issues)

<br />

![TicketForge Studio Preview](docs/preview.png)

</div>

---

## Overview

**TicketForge Studio** turns any blank ticket artwork into a personalized batch pass studio. Drop in a PNG, JPG, or WebP template (or start with the built-in `1600×640` event pass), visually position **CSV-bound attendee fields**, **static event labels**, and **custom QR codes** on an interactive snap-guided canvas, export **multi-up printable PDF sheets** or **individual PDF/PNG ZIP archives**, and optionally send each attendee their personalized ticket over **WhatsApp Web**.

---

## ✨ Key Features

| Capability | What It Does |
| :--- | :--- |
| **Visual Drag & Drop Canvas** | Mouse & mobile-touch placement with 8-handle resizing, smart center/edge snap guides, keyboard arrow nudging, and a **Clean Preview** toggle. |
| **Three Dynamic Slot Types** | **CSV Column** (auto-shrinking typography, prefix/fallback, shadow & tint), **Static Text** (shared venue/date/time), and **QR Code** (custom foreground/background colors & quiet margin). |
| **Smart CSV Loader** | Drag-and-drop `.csv` / `.txt` files or paste raw CSV text with automatic delimiter (`,`, `;`, tab, `\|`) and header-row detection, plus live per-attendee stepping. |
| **Print & Digital Batch Export** | Export **Printable Multi-Page PDFs** (A4 / US Letter multi-up grid with Auto-Fit & dashed cut guides), **ZIP of Individual PDFs**, **ZIP of High-DPI PNGs** (`1x` / `2x HD` / `3x Ultra`), or single-ticket previews. |
| **Local WhatsApp Web Sender** | Optional Express + Playwright controller renders the WhatsApp Web pairing QR right inside the UI, normalizes international phone numbers, supports `{Column}` message captions, and tracks send/retry status with conservative rate delays. |
| **Persistent Workspace** | Automatically saves your active design and lets you store/reload named layout presets in `localStorage`. |

---

## 🛠️ Tech Stack

- **Frontend Studio**: React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, Lucide Icons
- **Rendering & Batch Packaging**: HTML5 Canvas, `qrcode`, `jspdf`, `jszip`, `papaparse`
- **Local Delivery Backend *(Optional)***: Node.js, Express 5, `playwright-core`

---

## 🚀 Getting Started

### Prerequisites

- [**Node.js**](https://nodejs.org/) v20+
- **Google Chrome** or **Microsoft Edge** installed locally *(only required if using the optional WhatsApp Web sender)*

### Installation

```bash
git clone https://github.com/AHMED-itsme/ticketforge-studio.git
cd ticketforge-studio
npm install
```

### Run Modes

**Full Studio (Frontend UI + Local WhatsApp Web Server):**

```bash
npm run dev
```

Opens the Studio UI at `http://localhost:5173` alongside the local automation API at `http://127.0.0.1:3001` *(Windows users can also double-click `start-studio.bat`)*.

**Frontend-Only Mode (Design, CSV Mapping & PDF/PNG Exports):**

```bash
npm run client
```

> **Static Hosting:** Run `npm run build` to compile a standalone static bundle in `dist/` ready for Vercel, Netlify, or GitHub Pages.

---

## 📋 Usage Workflow

1. **Choose a Template** — Start with the built-in blank event pass or click **Upload Blank Image** to use your own ticket artwork.
2. **Load Attendee Data** — Open the **CSV** tab to drop a spreadsheet, paste raw rows, or click **Load Sample**.
3. **Map Fields & QR Codes** — Use **Event Quick Fill** in **Fields & Setup** to configure your QR URL, Date, and Check-in Time across all passes, or add custom **CSV**, **Static**, and **QR Code** boxes.
4. **Style & Align** — Drag and resize slots directly on the canvas and fine-tune fonts, colors, shadows, and alignment in the **Style** inspector.
5. **Batch Export** — Open **Export** to generate a **Printable Multi-Page PDF** (with cut guides) or a **ZIP** of individual attendee PDFs/PNGs.
6. **Deliver via WhatsApp Web *(Optional)***:
   - Open **WA Send**, click **Connect WhatsApp Web**, and scan the in-app QR code once (session persists locally in `~/.ticketforge-studio/wa-session`).
   - Select the **Phone Column**, set your **Default Country Code**, and customize the caption with `{Column}` placeholders.
   - Click **Test With 1 Number First** to verify on your own phone, then click **Send Unsent PDFs**.

---

## 🗂️ Project Structure

```text
ticketforge-studio/
├── docs/
│   └── preview.png                # Studio UI screenshot
├── public/templates/
│   └── default-blank-ticket.png   # Built-in 1600×640 starter blank ticket
├── server/
│   ├── index.ts                   # Express 5 API (/api/wa/*)
│   └── whatsappManager.ts         # Persistent Playwright WhatsApp Web controller
├── src/
│   ├── components/
│   │   ├── BoxInspector.tsx       # Slot binding & typography/QR inspector
│   │   ├── CsvPanel.tsx           # CSV uploader, paste modal & attendee stepper
│   │   ├── ExportPanel.tsx        # Printable PDF sheet layout & ZIP export controls
│   │   ├── TicketCanvasEditor.tsx # Interactive mouse/touch canvas with snap guides
│   │   └── WhatsAppPanel.tsx      # In-UI QR pairing, phone validation & send queue
│   ├── utils/
│   │   ├── csv.ts                 # PapaParse loader & column/delimiter heuristics
│   │   ├── exportTickets.ts       # High-DPI PNG/PDF & multi-up sheet generator
│   │   ├── phone.ts               # International phone normalizer & caption templating
│   │   └── renderTicket.ts        # Shared WYSIWYG canvas + auto-shrink renderer
│   ├── App.tsx
│   ├── defaults.ts
│   └── types.ts
├── start-studio.bat               # One-click Windows launcher
└── vite.config.ts
```

---

## ⚖️ Disclaimer & License

The optional WhatsApp Web module automates your own local browser session for transactional delivery of tickets to registered event attendees. Always use conservative send intervals, test with a single number first, and comply with WhatsApp's Terms of Service and applicable messaging regulations.

Created by [**AHMED-itsme**](https://github.com/AHMED-itsme) · Distributed under the [MIT License](LICENSE).
