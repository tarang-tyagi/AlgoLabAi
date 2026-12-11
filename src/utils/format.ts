let activeLocale = 'en-US';

export function setNumberLocale(locale: string): void {
  activeLocale = locale;
}

export const NOT_AVAILABLE = 'Not available';

const isNum = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function formatNumber(v: number | null | undefined, digits = 2): string {
  if (!isNum(v)) return NOT_AVAILABLE;
  return new Intl.NumberFormat(activeLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

export function formatInteger(v: number | null | undefined): string {
  return formatNumber(v, 0);
}

/** Formats money with an ISO currency code. Without a code the plain number is shown, never a guessed symbol. */
export function formatCurrency(v: number | null | undefined, currency?: string | null): string {
  if (!isNum(v)) return NOT_AVAILABLE;
  if (currency) {
    try {
      return new Intl.NumberFormat(activeLocale, { style: 'currency', currency }).format(v);
    } catch {
      /* unknown currency code, fall through */
    }
  }
  return formatNumber(v, 2);
}

export function formatSignedCurrency(v: number | null | undefined, currency?: string | null): string {
  if (!isNum(v)) return NOT_AVAILABLE;
  const text = formatCurrency(Math.abs(v), currency);
  if (v > 0) return `+${text}`;
  if (v < 0) return `-${text}`;
  return text;
}

/** Percentages always carry an explicit sign when non-zero, for example +12.34% or -5.00%. */
export function formatPercent(v: number | null | undefined, signed = true): string {
  if (!isNum(v)) return NOT_AVAILABLE;
  const text = `${formatNumber(Math.abs(v), 2)}%`;
  if (!signed) return v < 0 ? `-${text}` : text;
  if (v > 0) return `+${text}`;
  if (v < 0) return `-${text}`;
  return text;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return NOT_AVAILABLE;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return NOT_AVAILABLE;
  return d.toISOString().slice(0, 10);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return NOT_AVAILABLE;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return NOT_AVAILABLE;
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return NOT_AVAILABLE;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return NOT_AVAILABLE;
  const ist = new Date(d.getTime() + 330 * 60_000);
  return `${ist.toISOString().slice(0, 16).replace('T', ' ')} IST`;
}

export type Tone = 'pos' | 'neg' | 'neutral';

export function toneOf(v: number | null | undefined): Tone {
  if (!isNum(v) || v === 0) return 'neutral';
  return v > 0 ? 'pos' : 'neg';
}

export const TONE_CLASS: Record<Tone, string> = {
  pos: 'text-pos',
  neg: 'text-neg',
  neutral: 'text-ink',
};
