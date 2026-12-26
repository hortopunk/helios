/**
 * Les deux fins (02 §12). La porte pousse ; un clic, ou l'attente, l'ouvre.
 * Fin 1 : la forêt, puis Hélios rentre et la partie continue. Fin 2 : le regard, le noir, l'effacement.
 * Aucun texte. Le dessin est dans ui/porte.ts, qui lit les mêmes âges.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';

const F = B.ending;

/** W = E − 0,2·nappe normalisée (02 §12.1). */
export function worldScore(s: RO): number {
  return s.hidden.E - F.nappe * Math.min(100, s.hidden.nappe);
}

export function decideEnding(s: RO): { fin: 1 | 2; band: 'a' | 'gris' | 'b'; W: number } {
  const W = worldScore(s);
  if (W >= F.fin1) return { fin: 1, band: 'a', W };
  if (W < F.fin2) return { fin: 2, band: 'b', W };
  const keep = s.hidden.Tem / Math.max(1, s.hidden.TemMax) >= F.temShare;
  return { fin: keep ? 1 : 2, band: 'gris', W };
}

/** Secondes réelles depuis que la porte pousse. */
export function doorAge(s: RO): number {
  return (s.time.play - s.escape.door) / B.timeScale;
}

/** Secondes réelles depuis que la vision tient l'écran (négatif : elle arrive). */
export function visionAge(s: RO): number {
  return (s.time.play - s.escape.open) / B.timeScale - (s.ending.muet ? F.dark : F.enter);
}

function open(s: GameState, muet: boolean): void {
  const e = s.ending;
  Object.assign(e, decideEnding(s), { muet });
  e.stage = e.fin === 1 ? 'fin1' : 'fin2';
  s.escape.open = s.time.play;
  s.meta.phase = 'phase4';
  s.meta.phaseAt.phase4 = s.time.play;
  s.events.fired['fin.choix'] = e.fin;
}

/** « Laisser sortir Hélios ». */
export function openDoor(s: GameState): boolean {
  if (s.escape.door < 0 || s.escape.open >= 0 || doorAge(s) < F.ready) return false;
  open(s, false);
  return true;
}

export const endingSystem: System = (s) => {
  const e = s.ending;
  if (s.escape.door < 0 || e.welcomed || e.wipe) return;
  if (s.escape.open < 0) {
    if (doorAge(s) >= F.alone) open(s, true);
    return;
  }
  if (visionAge(s) < (e.fin === 1 ? F.back : F.wipe)) return;
  s.events.fired['fin.play'] = s.time.play;
  if (e.fin === 1) {
    e.welcomed = true;
    // Ce qu'elle a vu dehors tourne désormais dans son écran.
    s.tech.owned.ECRAN = 1;
  } else e.wipe = true;
};
