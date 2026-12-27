/**
 * Automatismes : chaque geste répété se fait d'abord à la main ;
 * son automatisme se débloque au dixième geste (27/12), ou une minute réelle après le premier (26/12) quand le geste
 * est un achat ou un prix, et, s'il le faut,
 * quand la personne qui le gère est embauchée.
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';

export type Gesture =
  | 'write' | 'print' | 'pilon' | 'price' | 'hire' | 'fire'
  | 'baie' | 'agent';

export type AutoId = 'pilon' | 'equip';

/** Contexte des achats faits par les chef·fes : ils ne comptent pas comme gestes du joueur. */
export const actor = { auto: false };

export function did(s: RO, g: Gesture): number {
  return s.manual?.[g] ?? 0;
}

export function count(s: GameState, g: Gesture): void {
  if (actor.auto) return;
  if (!did(s, g)) s.events.fired['geste.' + g] = s.time.play;
  s.manual[g] = did(s, g) + 1;
}

/** Le geste a été fait à la main, et depuis assez longtemps. Une ancienne partie, sans date, a déjà attendu. */
export function waited(s: RO, g: Gesture): boolean {
  return did(s, g) >= 1 && s.time.play - (s.events.fired['geste.' + g] ?? -Infinity) >= B.autoDelay;
}

/** Dix clics sur ce geste depuis l'étape précédente (`mark`). Une ancienne partie les a déjà faits. */
export function spammed(s: RO, g: Gesture): boolean {
  return did(s, g) - (s.events.fired['clics.' + g] ?? 0) >= B.spam;
}

/** Une étape vient d'être achetée : on recompte dix clics avant la suivante. */
export function mark(s: GameState, ...gestures: Gesture[]): void {
  for (const g of gestures) s.events.fired['clics.' + g] = did(s, g);
}

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** `gate` : quand l'automatisme s'achète ; il ne marche qu'une fois acheté (21/12, lot C). */
export const AUTOS: { id: AutoId; labelKey: string; gate: (s: RO) => boolean }[] = [
  { id: 'pilon', labelKey: 'ui.auto.pilon', gate: (s) => spammed(s, 'pilon') && s.press.level >= 2 },
  { id: 'equip', labelKey: 'ui.auto.equiper', gate: (s) => (waited(s, 'baie') || waited(s, 'agent')) && s.staff.info && has(s, 'AS01') && s.machine.v >= B.machine.from.A_equip },
];

export function autoUnlocked(s: RO, id: AutoId): boolean {
  return has(s, `A_${id}`);
}
