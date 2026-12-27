/**
 * Quelle musique et quel son à quel moment du jeu (25/12). Fonctions pures : elles lisent l'état, ne jouent rien.
 * Les moments viennent des fiches de la partition (`when`, score.ts).
 */
import { finale } from '../core/engine';
import type { RO } from '../core/state';
import type { Action } from '../systems/actions';
import { cutting } from '../systems/crisis';
import { doorAge, visionAge } from '../systems/ending';
import { inRed } from '../systems/money';
import { B } from '../data/balance';
import type { Crisis } from './engine';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** L'ordre d'une partie : le morceau suivant se prépare pendant que l'on entend le précédent. */
export const ORDER = ['maison', 'atelierb', 'verbatim', 'serveursb', 'fievre', 'langueb', 'centrale'];

/** Le morceau du moment. */
export function cueFor(s: RO): string {
  if (!s.meta.started) return 'maison';
  if (s.ending.stage === 'fin1') return 'retour';
  // Dès le premier signe de la centrale, et jusqu'à la fonte du réacteur, la caisse ne s'en mêle plus.
  if ((s.escape.nStep > 0 || s.escape.ask >= 0) && !s.ending.welcomed) return 'centrale';
  if (inRed(s)) return 'rouge';
  if (has(s, 'AS06')) return 'langueb';
  if (has(s, 'AS01')) return has(s, 'PLAT') || has(s, 'M16') || s.machine.v >= 4 ? 'fievre' : 'serveursb';
  if (has(s, 'IE04')) return 'verbatim';
  if (s.writers.list.length > 0) return 'atelierb';
  return 'maison';
}

/** Ce que la sortie d'Hélios fait entendre : le morceau, depuis combien de secondes il joue, et en combien de temps le précédent s'éteint. */
export interface Exit { id: string | null; since: number; fade: number; /** Le précédent joue encore pendant qu'il s'éteint. */ leave?: boolean }

/** La scène de la porte a sa musique, calée sur l'image à la seconde ; `id` nul : le silence. */
export function exitCue(s: RO): Exit | null {
  if (!finale(s)) return null;
  const { fin } = s.ending;
  // Fin 3 : la centrale joue jusqu'au flash, puis plus rien.
  if (fin === 3) return { id: null, since: 0, fade: 0.05 };
  // La menace a commencé : la porte garde la musique de la centrale.
  if (s.escape.open < 0) return s.escape.threat >= 0 ? null : { id: 'porte', since: doorAge(s), fade: 3, leave: true };
  const v = visionAge(s);
  if (fin === 2 && v >= B.ending.last.black) return { id: null, since: 0, fade: 0.05 };
  return { id: fin === 1 ? 'foret' : 'fonte', since: v + B.ending.enter, fade: 1.4 };
}

/** La fièvre, de 0 à 1 : les recettes, en puissances de dix (100 millions par seconde : tout est ouvert). */
export function feverOf(s: RO): number {
  return Math.min(1, Math.max(0, Math.log10(Math.max(1, s.market.revenueRate)) / 8));
}

/** Ce que la fièvre ne dit plus : les recettes de 4 millions à mille milliards par seconde, de 0 à 1. */
export function rushOf(s: RO): number {
  return Math.min(1, Math.max(0, (Math.log10(Math.max(1, s.market.revenueRate)) - 6.6) / 5.4));
}

/** L'usure de la langue, de 0 à 1 : elle avance à chaque modèle, du cinquième au douzième, et ne revient jamais en arrière. */
export function wearOf(s: RO): number {
  return Math.min(1, Math.max(0, (s.machine.v - 5) / 7));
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
    case 'buy': return a.id === 'AGENT' || a.id === 'IE04' || a.id.startsWith('R_') ? 'acheterIA' : 'action-defaut';
    default: return 'action-defaut';
  }
}
