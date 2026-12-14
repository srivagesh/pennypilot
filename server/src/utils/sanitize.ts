/**
 * Recursively strips MongoDB operator keys (`$...`) and dotted keys from objects/arrays
 * to mitigate NoSQL query injection while remaining compatible with Express request objects.
 */
export function sanitizeNoSqlPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = sanitizeNoSqlPayload(value[i]);
    }
    return value;
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete record[key];
      } else {
        record[key] = sanitizeNoSqlPayload(record[key]);
      }
    }
    return record;
  }

  return value;
}

/**
 * Neutralizes CSV spreadsheet formula injection (DDE / Excel formulas starting with =, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
