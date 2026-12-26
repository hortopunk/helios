/** Mise en forme des nombres selon la langue (04 §1.3). */
let compact = true;
let locale = 'fr-FR';

export function setNumberFormat(opts: { compact?: boolean; locale?: string }): void {
  if (opts.compact !== undefined) compact = opts.compact;
  if (opts.locale) locale = opts.locale;
}

const cache = new Map<string, Intl.NumberFormat>();
function nf(key: string, o: Intl.NumberFormatOptions): Intl.NumberFormat {
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, o);
    cache.set(key, f);
  }
  return f;
}

/** Nombre entier ou décimal, compact au-delà de 10 000 si l'option est active. */
export function fmt(x: number, decimals = 0): string {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  // « Bn » jusqu'à 100 000 000 Bn, puis « 100 000 000 × 10²⁴ » (le tournis reste).
  if (compact && a > 1e20) {
    let k = 12;
    while (a / 10 ** k > 1e8 * (1 + 1e-9)) k += 3;
    const m = nf(`d0${locale}`, { maximumFractionDigits: 0 }).format(Math.round(x / 10 ** k));
    return `${m} × 10${sup(k)}`;
  }
  if (compact && a >= 10_000) {
    return nf(`c${locale}`, { notation: 'compact', maximumFractionDigits: 1 }).format(x);
  }
  // 20/12 (lot 2) : trois chiffres significatifs au plus (20,29 → 20,3).
  if (decimals > 0 && a > 0) decimals = Math.min(decimals, Math.max(0, 3 - (Math.floor(Math.log10(a)) + 1)));
  return nf(`d${decimals}${locale}`, { maximumFractionDigits: decimals, minimumFractionDigits: 0 }).format(x);
}

export function fmtEur(x: number): string {
  return `${fmt(x, Math.abs(x) < 100 ? 2 : 0)} €`;
}

export function fmtPct(x01: number): string {
  return `${fmt(x01 * 100, 0)} %`;
}

/** Petites grandeurs (Gmots, Md) avec chiffres significatifs. */
export function fmtSig(x: number, digits = 3): string {
  if (x === 0) return '0';
  if (Math.abs(x) >= 1000) return fmt(x);
  return nf(`s${digits}${locale}`, { maximumSignificantDigits: digits }).format(x);
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function sup(n: number): string {
  return String(n).replace(/\d/g, (d) => SUP[Number(d)]);
}
