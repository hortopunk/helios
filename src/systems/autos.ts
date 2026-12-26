/**
 * Automatismes : chaque geste répété se fait d'abord à la main ;
 * son automatisme ne se débloque qu'après le premier geste, et, s'il le faut,
 * quand la personne qui le gère est embauchée.
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';

export type Gesture =
  | 'print' | 'pilon' | 'price' | 'hire' | 'fire'
  | 'baie' | 'agent';

export type AutoId = 'pilon' | 'equip';

/** Contexte des achats faits par les chef·fes : ils ne comptent pas comme gestes du joueur. */
export const actor = { auto: false };

export function did(s: RO, g: Gesture): number {
  return s.manual?.[g] ?? 0;
}

export function count(s: GameState, g: Gesture): void {
  if (actor.auto) return;
  s.manual[g] = (s.manual[g] ?? 0) + 1;
}

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** `gate` : quand l'automatisme s'achète ; il ne marche qu'une fois acheté (21/12, lot C). */
export const AUTOS: { id: AutoId; labelKey: string; gate: (s: RO) => boolean }[] = [
  { id: 'pilon', labelKey: 'ui.auto.pilon', gate: (s) => did(s, 'pilon') >= 1 && s.press.level >= 2 },
  { id: 'equip', labelKey: 'ui.auto.equiper', gate: (s) => did(s, 'baie') + did(s, 'agent') >= 1 && s.staff.info && has(s, 'AS01') && s.machine.v >= B.machine.from.A_equip },
];

export function autoUnlocked(s: RO, id: AutoId): boolean {
  return has(s, `A_${id}`);
}
