/**
 * Mise en forme des nombres (04 §1.3). De grands nombres partout, pour donner le tournis. Tout en chiffres,
 * un point entre les milliers ; à partir du milliard, on compte en millions (« 30.000 millions »).
 */
const cache = new Map<string, Intl.NumberFormat>();
function nf(key: string, o: Intl.NumberFormatOptions): Intl.NumberFormat {
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat('fr-FR', o);
    cache.set(key, f);
  }
  return f;
}
const write = (f: Intl.NumberFormat, x: number) => f.format(x).replace(/[\u202f\u00a0]/g, '.');
const whole = (x: number) => write(nf('d0', { maximumFractionDigits: 0 }), Math.round(x) || 0);

const MILLION = 1e6;
/** À partir d'ici, on compte en millions. */
const LONG = 1e9 - 0.5;
/** Hors de portée d'une partie (mode test) : des puissances de dix, pour que la ligne tienne. */
const HUGE = 1e20;

/** Tous les chiffres, jusqu'à l'unité : les compteurs de l'en-tête. */
export function fmtFull(x: number): string {
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) <= HUGE) return whole(x);
  let k = 12;
  while (Math.abs(x) / 10 ** k > 1e8 * (1 + 1e-9)) k += 3;
  return `${whole(x / 10 ** k)} × 10${sup(k)}`;
}

/** Nombre entier ou décimal ; en millions à partir du milliard. */
export function fmt(x: number, decimals = 0): string {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a > HUGE) return fmtFull(x);
  if (a >= LONG) return `${whole(x / MILLION)} millions`;
  // 20/12 (lot 2) : trois chiffres significatifs au plus (20,29 → 20,3).
  if (decimals > 0 && a > 0) decimals = Math.min(decimals, Math.max(0, 3 - (Math.floor(Math.log10(a)) + 1)));
  return decimals ? write(nf(`d${decimals}`, { maximumFractionDigits: decimals }), x) : whole(x);
}

/** Le même, devant un nom : « 30.000 millions de livres ». */
export function fmtOf(x: number): string {
  const n = fmt(x);
  return n.endsWith('millions') ? `${n} de` : n;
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
  return write(nf(`s${digits}`, { maximumSignificantDigits: digits }), x);
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function sup(n: number): string {
  return String(n).replace(/\d/g, (d) => SUP[Number(d)]);
}
