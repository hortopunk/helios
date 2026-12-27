/**
 * La notoriété : neuf crans, dits en un mot à l'écran, de « Maison insignifiante » à « Monopole ».
 * Les campagnes, les canaux, la plateforme et les usines la font monter ; une IA à la place d'une personne la fait descendre d'un cran.
 * Chaque époque de la maison a son plafond : on n'est pas multinationale avec une vieille presse. Tranche : s.market.fame.
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';

export const RUNGS = 9;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** Le plus haut cran que la maison peut tenir aujourd'hui. */
export function fameCap(s: RO): number {
  if (s.machine.v > B.machine.models) return 8;
  if (s.machine.v >= 7) return 7;
  if (has(s, 'PLAT') && s.machine.v >= 4) return 6;
  if (s.machine.v >= 3) return 5;
  if (has(s, 'AS01')) return 4;
  if (has(s, 'M06')) return 3;
  return s.press.level >= 2 ? 2 : 1;
}

/** Le cran affiché, de 0 à 8. */
export function fameRung(s: RO): number {
  return Math.min(RUNGS - 1, Math.max(0, Math.floor(s.market.fame + 1e-9)));
}

/** Ce que la notoriété ajoute à la demande. */
export function fameGain(s: RO): number {
  return 1 + B.fame.step * s.market.fame;
}

/** Un achat vient d'être fait : il fait connaître la maison, ou l'abîme. */
export function famed(s: GameState, id: string): void {
  // 27/12 : à l'imprimerie, HÉLIOS ne remplace personne ; la maison n'y perd rien.
  const d = id.startsWith('R_') && id !== 'R_presse' ? -1 : (B.fame.gain[id] ?? 0);
  if (d) s.market.fame = Math.max(0, Math.min(Math.max(fameCap(s), s.market.fame), s.market.fame + d));
}
