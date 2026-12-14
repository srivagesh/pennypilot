/**
 * Decimal-safe money helpers.
 * All persisted and aggregated monetary values use integer minor units (paise: 1 INR = 100 paise).
 */

const DECIMAL_PATTERN = /^[+-]?\d+(\.\d{1,2})?$/;

export function rupeesToPaise(input: number | string): number {
  const normalized =
    typeof input === 'number' ? input.toFixed(2) : input.trim().replace(/,/g, '');

  if (!DECIMAL_PATTERN.test(normalized)) {
    throw new Error(`Invalid monetary amount: "${input}"`);
  }

  const negative = normalized.startsWith('-');
  const unsigned = normalized.replace(/^[+-]/, '');
  const [wholePart, fracPart = ''] = unsigned.split('.');
  const paise = Number(wholePart) * 100 + Number(fracPart.padEnd(2, '0'));

  if (!Number.isSafeInteger(paise)) {
    throw new Error('Monetary amount exceeds safe integer bounds');
  }

  return negative ? -paise : paise;
}

export function parseCsvAmountToPaise(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  return rupeesToPaise(cleaned);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function paiseToDecimalString(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(Math.round(paise));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(paiseToRupees(paise));
}

export function calculateRatePercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 10000) / 100;
}
