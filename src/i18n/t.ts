/**
 * Catalogues de textes (04 §1.3) : aucun texte en dur, tout passe par t('clé').
 * Les textes sont dans locales/fr.json.
 */
import fr from './locales/fr.json';

export type Vars = Record<string, string | number>;
type Catalog = Record<string, string | string[]>;

const catalogs: Record<string, Catalog> = { fr: fr as Catalog };
let current: Catalog = catalogs.fr;
export const missing = new Set<string>();

export function setLocale(lang: string): void {
  current = catalogs[lang] ?? catalogs.fr;
}

export function has(key: string): boolean {
  return key in current;
}

export function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  // Une valeur « key:… » est elle-même une clé de texte (nom d'automatisme, objectif…).
  return text.replace(/\{([A-Za-zÀ-ÿ0-9_]+)\}/g, (m, k: string) => {
    if (!(k in vars)) return m;
    const x = String(vars[k]);
    return x.startsWith('key:') ? t(x.slice(4)) : x;
  });
}

export function t(key: string, vars?: Vars): string {
  const v = current[key];
  if (v === undefined) {
    missing.add(key);
    return `⟦${key}⟧`;
  }
  return fill(Array.isArray(v) ? v.join(' | ') : v, vars);
}

/** Banque de mots (05 §14) : liste. */
export function bank(key: string): string[] {
  const v = current[key];
  if (v === undefined) {
    missing.add(key);
    return [];
  }
  return Array.isArray(v) ? v : [v];
}

/** Toutes les clés qui commencent par un préfixe (ex. 'journal.g'). */
export function keysWithPrefix(prefix: string): string[] {
  return Object.keys(current).filter((k) => k.startsWith(prefix));
}
