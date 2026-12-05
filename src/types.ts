export type FieldKind = 'csv' | 'static' | 'qr';

export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';

export interface TicketBox {
  id: string;
  label: string;
  kind: FieldKind;
  /** Normalized 0..1 coordinates relative to template natural dimensions */
  x: number;
  y: number;
  width: number;
  height: number;

  // CSV binding
  csvColumn: string;
  prefix: string;
  suffix: string;
  fallbackText: string;

  // Static text
  staticText: string;

  // QR settings
  qrUrl: string;
  qrFgColor: string;
  qrBgColor: string;
  qrTransparentBg: boolean;
  qrMargin: number;

  // Typography & box appearance (for csv + static)
  fontFamily: string;
  fontSize: number; // px relative to template natural height (at 640px ref or natural px)
  fontWeight: '400' | '500' | '600' | '700' | '800';
  italic: boolean;
  color: string;
  textAlign: TextAlign;
  verticalAlign: VerticalAlign;
  uppercase: boolean;
  autoShrink: boolean;
  letterSpacing: number;
  shadow: boolean;

  // Optional background fill for the box itself
  boxBgColor: string;
  boxBgOpacity: number; // 0..1
  boxBorderRadius: number;
}

export interface CsvDataset {
  fileName: string;
  headers: string[];
  rows: Record<string, string>[];
  rawRows: string[][];
  hasHeader: boolean;
  delimiter: string;
}

export type ExportMode = 'pdf-grid' | 'pdf-zip' | 'png-zip';

export interface ExportSettings {
  mode: ExportMode;
  scale: 1 | 2 | 3;
  // Grid PDF options
  pageSize: 'a4' | 'letter';
  pageOrientation: 'portrait' | 'landscape';
  columns: number;
  rowsPerPage: number;
  marginMm: number;
  gapMm: number;
  showCutGuides: boolean;
  // Naming
  nameColumn: string;
}

export interface SavedPreset {
  id: string;
  name: string;
  createdAt: string;
  boxes: TicketBox[];
  templateDataUrl?: string;
  templateWidth?: number;
  templateHeight?: number;
}
