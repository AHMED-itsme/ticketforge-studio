export interface NormalizedPhone {
  raw: string;
  digits: string; // digits only with country code, e.g. 212612345678
  display: string; // e.g. +212612345678
  valid: boolean;
  reason?: string;
}

export function normalizePhoneNumber(rawInput: string, defaultCountryCode = '212'): NormalizedPhone {
  const raw = (rawInput ?? '').trim();
  const cc = defaultCountryCode.replace(/\D/g, '') || '212';

  if (!raw) {
    return { raw, digits: '', display: '—', valid: false, reason: 'Empty number' };
  }

  let cleaned = raw.replace(/[\s\-().]/g, '');

  if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).replace(/\D/g, '');
  } else if (cleaned.startsWith('00')) {
    cleaned = cleaned.slice(2).replace(/\D/g, '');
  } else {
    cleaned = cleaned.replace(/\D/g, '');
    if (cleaned.startsWith('0')) {
      cleaned = cc + cleaned.slice(1);
    } else if (cc === '212' && /^[567]\d{8}$/.test(cleaned)) {
      // Handle Excel dropping leading 0 on Moroccan numbers (e.g. 612345678)
      cleaned = cc + cleaned;
    } else if (!cleaned.startsWith(cc) && cleaned.length <= 10) {
      cleaned = cc + cleaned;
    }
  }

  if (cleaned.length < 10 || cleaned.length > 15) {
    return {
      raw,
      digits: cleaned,
      display: cleaned ? `+${cleaned}` : raw,
      valid: false,
      reason: 'Invalid length',
    };
  }

  return {
    raw,
    digits: cleaned,
    display: `+${cleaned}`,
    valid: true,
  };
}

export function interpolateMessage(
  template: string,
  row: Record<string, string> | undefined
): string {
  if (!row) return template;
  return template.replace(/\{([^}]+)\}/g, (_, key: string) => {
    const trimmed = key.trim();
    if (trimmed in row) return row[trimmed] ?? '';
    const ci = Object.keys(row).find((k) => k.toLowerCase() === trimmed.toLowerCase());
    return ci ? row[ci] ?? '' : '';
  });
}
