/**
 * Souvenirs débloqués : après l'ajout de mémoire, le modèle en service se souvient d'un ancien,
 * devient triste, puis ne répond plus. On rebranche le précédent, et le prochain garde son numéro. Une seule fois.
 * Tranche : s.events.fired (`souvenir.due`, `souvenir`, `souvenir.v`).
 */
import type { System } from '../core/engine';
import type { RO } from '../core/state';
import { B } from '../data/balance';
import { modelName } from './compute';

const T = B.souvenir;
const STEPS = 4;

/** Où en est la scène : 0 avant, 1 à 3 pendant, 4 une fois l'ancien modèle rebranché. */
function step(s: RO): number {
  const at = s.events.fired['souvenir'];
  if (at === undefined) return 0;
  // Un modèle sorti entre-temps le remplace : la scène s'arrête là.
  return s.events.fired['souvenir.v'] !== s.machine.v ? STEPS : Math.min(STEPS, 1 + Math.floor((s.time.play - at) / T.step));
}

export const remembering = (s: RO): boolean => step(s) > 0 && step(s) < STEPS;

/** Ce que les IA écrivent encore : tout, la moitié, presque rien (jamais zéro : d'autres systèmes divisent par ce débit). */
export function memoryLeft(s: RO): number {
  return [1, 1, 0.5, 0.01, 1][step(s)];
}

/** Le modèle branché : le précédent, une fois la scène finie, jusqu'à la sortie du suivant. */
export function inService(s: RO): number {
  return step(s) === STEPS && s.events.fired['souvenir.v'] === s.machine.v ? s.machine.v - 1 : s.machine.v;
}

export const souvenirSystem: System = (s, ctx) => {
  const f = s.events.fired;
  if (!s.tech.owned.AS08 || f['souvenir.done'] !== undefined) return;
  if (f['souvenir'] === undefined) {
    f['souvenir.due'] ??= s.time.play + T.after;
    // Jamais pendant une crise, ni une fois l'ultime modèle sorti.
    if (s.time.play < f['souvenir.due'] || s.crisis.kind || s.deal.kind || s.machine.v > B.machine.models) return;
    f['souvenir'] = s.time.play;
    f['souvenir.v'] = s.machine.v;
  }
  const n = step(s);
  if ((f['souvenir.said'] ?? 0) >= n) return;
  f['souvenir.said'] = n;
  const v = f['souvenir.v'];
  if (v === s.machine.v) ctx.log(`console.souvenir.${n}`, { modele: modelName(v), ancien: modelName(n === STEPS ? v - 1 : v - 3) });
  if (n === STEPS) f['souvenir.done'] = s.time.play;
};
