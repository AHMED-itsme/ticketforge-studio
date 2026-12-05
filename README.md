# TicketForge Studio

A modern, responsive visual ticket generator that lets you drop in any blank ticket image, visually place **CSV-mapped fields**, **static event details**, and **QR codes** with drag-and-drop, export print-ready **PDFs / PNGs**, and optionally deliver each attendee's personalized ticket over **WhatsApp Web**.

![TicketForge Studio Preview](docs/preview.png)

---

## Features

### Visual Drag-and-Drop Template Studio
- **Bring Any Blank Template**: Upload any PNG, JPG, or WebP ticket design with empty slots—or start immediately with the built-in `1600×640` sunset event pass template (`public/templates/default-blank-ticket.png`).
- **Mouse & Mobile Touch Ready**: Drag slots anywhere on the canvas and resize from 8 handles with smart center/edge snap guides, keyboard arrow nudging, and a **Clean Preview** toggle.
- **Three Flexible Slot Types**:
  - **CSV Column**: Bind any box to a column in your CSV (with auto-shrink for long names, prefix/fallback text, font family, weight, alignment, shadow, and backdrop tint).
  - **Static Text**: Enter repeating event details once (e.g., Date, Check-in Time, Venue) and apply across every ticket.
  - **QR Code**: Generate crisp QR codes from any target URL (event page, social post, check-in link) with customizable colors, quiet margin, and transparent or solid background.
- **Local Layout Presets**: Auto-saves your workspace and lets you save/reload named layouts in `localStorage`.

### Smart CSV Loader
- Drag-and-drop `.csv` / `.txt` upload or paste CSV text directly.
- Automatic delimiter detection (`,`, `;`, tab, `|`) and smart column-header detection with a one-click toggle.
- Interactive attendee stepper (`< Prev` / `Next >`) and clickable list to preview every ticket live.

### Multi-Format Batch & Single Export
- **Printable Multi-Page PDF**: Arrange multiple tickets per A4 or US Letter page with a live sheet-layout preview, **Auto-Fit**, configurable columns/rows/margins/gaps, and optional dashed cut guides.
- **ZIP of Individual PDFs**: One separate PDF file per attendee named from your chosen CSV column.
- **ZIP of Individual PNGs**: High-resolution PNG images (`1x Fast`, `2x HD`, or `3x Ultra`).
- **Single-Ticket Quick Download**: Export the currently previewed ticket as PNG or PDF in one click.

### Local WhatsApp Web Delivery *(Optional)*
- **In-UI QR Pairing**: Launches a persistent local Chrome/Edge Playwright session (`~/.ticketforge-studio/wa-session`) and renders the WhatsApp Web QR code right inside the Studio panel so you scan once and stay logged in.
- **Smart Phone Normalization**: Configurable default country code (auto-formats local `0...` numbers and preserves international `+...` numbers) with live validation counts.
- **Personalized Captions & Guardrails**: Supports `{Column}` placeholders (e.g., `Hi {Full Name}, here is your event ticket!`), PDF Document or PNG Image attachments, **Test With 1 Number First**, randomized delays between sends, **Pause / Resume / Stop**, and per-row delivery status tracking with **Retry Failed**.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons
- **Rendering & Export**: HTML5 Canvas, `qrcode`, `jspdf`, `jszip`, `papaparse`
- **Local Automation Backend**: Node.js, Express 5, `playwright-core`

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) v20+ (tested on Node v24)
- Google Chrome or Microsoft Edge installed locally *(only needed if using the WhatsApp Web sender)*

### Installation

```bash
git clone https://github.com/AHMED-itsme/ticketforge-studio.git
cd ticketforge-studio
npm install
```

### Running Locally

Start both the **Studio UI** (`http://localhost:5173`) and the **local WhatsApp Web server** (`http://127.0.0.1:3001`):

```bash
npm run dev
```

On Windows, you can also double-click `start-studio.bat`.

> **Frontend-only mode:** If you only want ticket design, CSV mapping, and PDF/PNG exports (without the WhatsApp automation server), run:
> ```bash
> npm run client
> ```
> You can also build static files (`npm run build`) and host `dist/` on Vercel, Netlify, or GitHub Pages.

---

## Usage Guide

1. **Template**: Start with the included blank pass or click **Upload Blank Image** to load your own design.
2. **CSV Data**: Open the **CSV** tab to drop your file (or click **Load Sample** / **Paste CSV**).
3. **Fields & Quick Fill**: Use **Event Quick Fill** in **Fields & Setup** to set your QR URL, Date, and Check-in Time once for all tickets, or add extra **CSV**, **Static**, or **QR Code** boxes.
4. **Style & Align**: Drag/resize slots directly on the ticket and customize typography or QR colors in the **Style** tab.
5. **Export**: Open the **Export** tab, pick **Printable Multi-Page PDF**, **ZIP of Individual PDFs**, or **ZIP of Individual PNGs**, and click **Export**.
6. **Send via WhatsApp Web *(optional)***:
   - Open **WA Send**, click **Connect WhatsApp Web**, and scan the QR code shown inside the panel (runs silently in the background without popping up a separate browser window unless you enable *Show Chrome window*).
   - Verify the **Phone Column**, **Default Country Code**, and **Message Caption**.
   - Test with your own number first using **Test With 1 Number First**, then click **Send Unsent PDFs**.

---

## Project Structure

```text
ticketforge-studio/
├── public/templates/
│   └── default-blank-ticket.png   # Built-in 1600x640 starter blank ticket
├── server/
│   ├── index.ts                   # Express API (/api/wa/*)
│   └── whatsappManager.ts         # Persistent Playwright WhatsApp Web controller
├── src/
│   ├── components/
│   │   ├── BoxInspector.tsx       # Slot binding & typography/QR inspector
│   │   ├── CsvPanel.tsx           # CSV uploader, paste modal & attendee list
│   │   ├── ExportPanel.tsx        # Printable PDF grid & ZIP export controls
│   │   ├── TicketCanvasEditor.tsx # Interactive mouse/touch canvas with snap guides
│   │   └── WhatsAppPanel.tsx      # QR pairing, phone validation & delivery queue
│   ├── utils/
│   │   ├── csv.ts                 # PapaParse CSV loader & column heuristics
│   │   ├── exportTickets.ts       # High-DPI PNG/PDF & multi-page grid generator
│   │   ├── phone.ts               # International phone normalizer & templating
│   │   └── renderTicket.ts        # Shared WYSIWYG canvas + auto-shrink renderer
│   ├── App.tsx
│   ├── defaults.ts
│   └── types.ts
├── start-studio.bat
└── vite.config.ts
```

---

## Disclaimer

The optional WhatsApp Web sender automates your own local browser session for transactional delivery of event tickets to registered attendees. Always use conservative send delays, test on a single number first, and comply with WhatsApp's Terms of Service and applicable messaging regulations.

## License

[MIT](LICENSE)
