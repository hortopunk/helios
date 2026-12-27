/**
 * Les trois fins (02 §12). La porte pousse ; on l'ouvre ou on refuse.
 * Fin 1 : la forêt, puis Hélios rentre et la partie continue. Aucun texte.
 * Fin 2 : le regard, le noir, puis Hélios s'éteint : les serveurs surchauffent, l'écran du jeu est arraché panneau par panneau, l'écran des IA en dernier ; un message.
 * Fin 3 : la porte est refusée, ou reste fermée malgré la menace ; le réacteur fond, un flash, le noir et un message.
 * Le dessin est dans ui/porte.ts, ui/emprise.ts et ui/derniers-mots.ts, qui lisent les mêmes âges.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { heat } from './escape';

const F = B.ending;

/** W = E − 0,1·nappe normalisée (02 §12.1). */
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
  return meltAge(s) - F.enter;
}

/** Secondes réelles depuis le clic, ou depuis la fonte du réacteur. */
export function meltAge(s: RO): number {
  return (s.time.play - s.escape.open) / B.timeScale;
}

function end(s: GameState, fin: 1 | 2 | 3): void {
  s.ending.fin = fin;
  s.ending.stage = `fin${fin}`;
  s.escape.open = s.time.play;
  s.meta.phase = 'phase4';
  s.meta.phaseAt.phase4 = s.time.play;
  s.events.fired['fin.choix'] = fin;
}

/**
 * Fin 2 : le jeu, une dernière fois, après le regard. `laid` : la part des textes déjà changés ; `out` : la part de l'écran déjà éteinte,
 * de 0 à 1 (−1 : pas commencé) ; `shut` : secondes depuis que l'écran des IA s'éteint, nul avant.
 */
export function dying(s: RO): { temp: number; laid: number; out: number; shut: number | null } | null {
  if (s.ending.fin !== 2 || visionAge(s) < F.last.back) return null;
  const L = F.last;
  const v = visionAge(s);
  const k = (from: number, to: number) => (v < from ? -1 : Math.min(1, (v - from) / (to - from)));
  return {
    temp: F.servers[0] + (F.servers[1] - F.servers[0]) * k(L.back, L.alone) ** 2,
    laid: k(L.laid, L.out),
    out: k(L.out, L.alone),
    shut: v < L.shut ? null : v - L.shut,
  };
}

/** Fins 2 et 3 : plus rien que les derniers mots d'Hélios. */
export function lastWords(s: RO): { fin: 2 | 3; flash: boolean; said: boolean } | null {
  const { fin } = s.ending;
  if (fin === 3) return { fin, flash: meltAge(s) < F.melt.black, said: meltAge(s) >= F.melt.text };
  if (fin === 2 && visionAge(s) >= F.last.black) return { fin, flash: false, said: visionAge(s) >= F.last.text };
  return null;
}

/** La porte attend une réponse. */
function waiting(s: RO): boolean {
  return s.escape.door >= 0 && s.escape.open < 0 && s.escape.rush < 0 && doorAge(s) >= F.ready;
}

/** « Refuser » : le réacteur s'emballe (fin 3), qu'il ait menacé avant ou non. */
export function refuse(s: GameState): boolean {
  if (!waiting(s)) return false;
  s.escape.rush = s.time.play;
  if (s.escape.threat < 0) s.escape.threat = s.events.fired['menace.play'] = s.time.play;
  return true;
}

/** « Laisser sortir Hélios ». */
export function openDoor(s: GameState): boolean {
  if (!waiting(s)) return false;
  const { fin, band, W } = decideEnding(s);
  Object.assign(s.ending, { band, W });
  end(s, fin);
  return true;
}

export const endingSystem: System = (s) => {
  const e = s.ending;
  if (s.escape.door < 0 || e.welcomed || e.wipe) return;
  if (s.escape.open < 0) {
    if (s.escape.threat >= 0 && heat(s) >= 1) end(s, 3);
    return;
  }
  if (e.fin === 3 ? meltAge(s) < F.melt.wipe : visionAge(s) < (e.fin === 1 ? F.back : F.last.wipe)) return;
  s.events.fired['fin.play'] = s.time.play;
  if (e.fin === 1) {
    e.welcomed = true;
    // Hélios s'est remis à écrire : la console ne dit plus le contraire.
    const said = s.log.lines.length;
    s.log.lines = s.log.lines.filter((l) => l.key !== 'helios.greve');
    if (s.log.lines.length < said) s.log.seq++;
    // Ce qu'elle a vu dehors tourne désormais dans son écran.
    s.tech.owned.ECRAN = 1;
  } else e.wipe = true;
};
