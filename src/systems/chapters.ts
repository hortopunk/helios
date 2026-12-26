/**
 * 21/12 (lot B) : « Chapitre suivant » du mode test. La partie avance jusqu'à la prochaine étape
 * de l'histoire en jouant comme le profil standard du simulateur : ce qui est donné reste cohérent.
 */
import type { GameState } from '../core/state';
import { botStep, STANDARD } from '../sim/bot';
import type { Action } from './actions';

/** Étape courante : phase, Aube passée ou non, porte d'Hélios, fin engagée. */
export function chapterOf(s: GameState): string {
  return `${s.meta.phase}|${s.hidden.aube >= 0 ? "aube" : "-"}|${s.escape.door >= 0 ? 'porte' : '-'}|${s.ending.stage}|${s.ending.welcomed ? 'retour' : '-'}|${s.house.computer ? 'ordi' : '-'}|${(s.tech.owned.IE04 ?? 0) > 0 ? 'ia' : '-'}`;
}

/** Joue jusqu'au prochain chapitre (au plus `maxSteps` pas). Renvoie le nombre de pas joués. */
export function skipChapter(s: GameState, step: () => void, act: (a: Action) => boolean, maxSteps = 15 * 600): number {
  const start = chapterOf(s);
  let n = 0;
  while (n < maxSteps && chapterOf(s) === start) {
    botStep(s, STANDARD, act);
    step();
    n++;
  }
  return n;
}

/** Mode test : joue jusqu'à la porte, puis règle la planète pour que l'une ou l'autre fin attende derrière. Après une fin 1, la porte revient. */
export function skipToDoor(s: GameState, fin: 1 | 2, step: () => void, act: (a: Action) => boolean, maxSteps = 60 * 600): void {
  if (s.ending.welcomed) {
    Object.assign(s.ending, { stage: 'none', welcomed: false });
    Object.assign(s.escape, { door: -1, open: -1 });
  }
  for (let n = 0; n < maxSteps && s.escape.door < 0 && !s.meta.sold; n++) {
    botStep(s, STANDARD, act);
    step();
  }
  if (s.escape.door < 0 || s.escape.open >= 0) return;
  s.hidden.E = fin === 1 ? 100 : 0;
  s.hidden.nappe = 0;
}
