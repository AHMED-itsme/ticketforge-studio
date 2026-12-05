import Papa from 'papaparse';
import { CsvDataset } from '../types';

const HEADER_KEYWORDS = [
  'name',
  'full name',
  'fullname',
  'nom',
  'prenom',
  'prénom',
  'phone',
  'tel',
  'téléphone',
  'telephone',
  'num',
  'numero',
  'numéro',
  'email',
  'mail',
  'id',
  'ticket',
];

function looksLikePhone(val: string): boolean {
  const cleaned = val.replace(/[\s\-().+]/g, '');
  return /^\d{7,15}$/.test(cleaned);
}

export function detectHasHeader(rawRows: string[][]): boolean {
  if (rawRows.length < 2) return true;
  const firstRow = rawRows[0].map((c) => c.trim().toLowerCase());
  // If any cell in row 0 looks like a phone number, it's probably data, not a header
  if (firstRow.some((cell) => looksLikePhone(cell))) {
    return false;
  }
  // If any cell matches common header keywords, treat row 0 as headers
  if (firstRow.some((cell) => HEADER_KEYWORDS.some((kw) => cell === kw || cell.includes(kw)))) {
    return true;
  }
  return true;
}

export function buildDatasetFromRaw(
  rawRows: string[][],
  fileName: string,
  hasHeader: boolean,
  delimiter = ','
): CsvDataset {
  const nonEmpty = rawRows
    .map((r) => r.map((c) => (c ?? '').trim()))
    .filter((r) => r.some((c) => c.length > 0));

  if (nonEmpty.length === 0) {
    return {
      fileName,
      headers: [],
      rows: [],
      rawRows: [],
      hasHeader,
      delimiter,
    };
  }

  const maxCols = Math.max(...nonEmpty.map((r) => r.length));

  const headers: string[] = hasHeader
    ? Array.from({ length: maxCols }, (_, i) => {
        const raw = nonEmpty[0][i]?.trim();
        return raw && raw.length > 0 ? raw : `Column ${i + 1}`;
      })
    : Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);

  // Deduplicate header names if needed
  const seen = new Map<string, number>();
  const uniqueHeaders = headers.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const dataRows = hasHeader ? nonEmpty.slice(1) : nonEmpty;
  const rows: Record<string, string>[] = dataRows.map((arr) => {
    const record: Record<string, string> = {};
    uniqueHeaders.forEach((header, idx) => {
      record[header] = arr[idx] ?? '';
    });
    return record;
  });

  return {
    fileName,
    headers: uniqueHeaders,
    rows,
    rawRows: nonEmpty,
    hasHeader,
    delimiter,
  };
}

export function parseCsvString(text: string, fileName = 'attendees.csv', forceHasHeader?: boolean): CsvDataset {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  const parsed = Papa.parse<string[]>(cleaned, {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t', '|'],
  });

  const rawRows = (parsed.data ?? []) as string[][];
  const delimiter = parsed.meta?.delimiter ?? ',';
  const hasHeader = forceHasHeader !== undefined ? forceHasHeader : detectHasHeader(rawRows);

  return buildDatasetFromRaw(rawRows, fileName, hasHeader, delimiter);
}

export function guessNameColumn(headers: string[]): string {
  const match = headers.find((h) => /name|nom|attendee|participant|prenom/i.test(h));
  return match ?? headers[0] ?? '';
}

export function guessPhoneColumn(headers: string[]): string {
  const match = headers.find((h) => /phone|tel|num|mobile|gsm|whatsapp/i.test(h));
  return match ?? headers[1] ?? headers[0] ?? '';
}

export const SAMPLE_CSV = `Full Name,Phone Number
Alex Rivera,+1 555 010 1001
Maya Chen,+1 555 010 1002
Lucas Bernard,+33 6 00 00 00 03
Sofia Lindqvist,+46 70 000 00 04
Noah Patel,+44 7700 900005
Chloe Moreau,+33 6 00 00 00 06`;
