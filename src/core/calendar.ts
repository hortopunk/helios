/**
 * Calendrier interne : 1 jour = 1 seconde réelle. La partie commence le lundi 6 janvier 2031.
 */
export const START_UTC = Date.UTC(2031, 0, 6);
const DAY_MS = 86_400_000;

export function dateOf(day: number): Date {
  return new Date(START_UTC + Math.floor(day) * DAY_MS);
}

export function formatDate(day: number, locale = 'fr-FR'): { jour: string; date: string } {
  const d = dateOf(day);
  const jour = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(d);
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  return { jour, date };
}

export function formatShortDate(day: number, locale = 'fr-FR'): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(dateOf(day));
}

/** Vrai si `day` (entier) est le 25 décembre. */
export function isChristmas(day: number): boolean {
  const d = dateOf(day);
  return d.getUTCMonth() === 11 && d.getUTCDate() === 25;
}

/** Durée réelle lisible (« 3 min 12 s ») pour les jalons. */
export function formatDuration(seconds: number): string {
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m} min ${r} s` : `${r} s`;
}
