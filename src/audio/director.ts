/**
 * Quelle musique et quel son à quel moment du jeu (25/12). Fonctions pures : elles lisent l'état, ne jouent rien.
 * Les moments viennent des fiches de la partition (`when`, score.ts).
 */
import type { RO } from '../core/state';
import type { Action } from '../systems/actions';
import { cutting } from '../systems/crisis';
import { inRed } from '../systems/money';
import { atWar } from '../systems/schism';
import type { Crisis } from './engine';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** L'ordre d'une partie : le morceau suivant se prépare pendant que l'on entend le précédent. */
export const ORDER = ['maison', 'atelier', 'verbatim', 'serveurs', 'fievre', 'langue', 'guerre'];

/** Le morceau du moment. */
export function cueFor(s: RO): string {
  if (!s.meta.started) return 'maison';
  if (s.ending.stage === 'fin1') return 'dehors';
  if (s.ending.stage === 'fin2') return 'fonte';
  if (s.escape.strategy === 'N' && s.escape.nStep > 0) return 'centrale';
  // La porte est là : la caisse ne s'en mêle plus.
  if (inRed(s) && s.escape.door < 0) return 'rouge';
  if (atWar(s)) return 'guerre';
  if (has(s, 'AS06')) return 'langue';
  if (has(s, 'AS01')) return has(s, 'PLAT') || has(s, 'M16') || s.machine.v >= 4 ? 'fievre' : 'serveurs';
  if (has(s, 'IE04')) return 'verbatim';
  if (s.house.computer) return 'atelier';
  return 'maison';
}

/** La fièvre, de 0 à 1 : les recettes, en puissances de dix (100 millions par seconde : tout est ouvert). */
export function feverOf(s: RO): number {
  return Math.min(1, Math.max(0, Math.log10(Math.max(1, s.market.revenueRate)) / 8));
}

/** La crise qui frappe, vue par la musique. */
export function crisisOf(s: RO): Crisis | null {
  return cutting(s, 'panne') ? 'panne' : cutting(s, 'ia') ? 'boycott' : null;
}

/** Le son d'un geste. Rien pour la sortie d'un modèle : HÉLIOS s'annonce lui-même. */
export function soundOf(a: Action): string | null {
  switch (a.type) {
    case 'release': return null;
    case 'compute': return 'calculer';
    case 'grow': return 'agrandir';
    case 'buy': return a.id === 'AGENT' || a.id === 'IE04' || a.id.startsWith('R_') ? 'acheterIA' : 'action-defaut';
    default: return 'action-defaut';
  }
}
