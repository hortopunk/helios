/**
 * Chapitres de la partie, dans les mots du guide (« Une partie aujourd'hui »). Outil d'essai (26/12) :
 * l'en-tête affiche le chapitre en cours et permet d'avancer ou de reculer d'un chapitre.
 * Avancer : le profil standard du simulateur joue la suite, sur une copie ; ce qui est donné reste cohérent.
 * Reculer : la partie revient à l'instant où ce chapitre a commencé. Si on ne l'a pas vu commencer (partie rechargée),
 * le même simulateur rejoue une partie neuve jusque-là.
 */
import { newState, type GameState, type RO } from '../core/state';
import { DT } from '../core/clock';
import { pushLog, runStep } from '../core/engine';
import { deserialize, serialize } from '../core/save';
import { B } from '../data/balance';
import { botStep, STANDARD } from '../sim/bot';
import { applyAction, type Action } from './actions';
import { SYSTEMS } from './index';
import { initGame } from './init';
import { platformOpen } from './market';

/** Dans l'ordre, et ce qui ouvre chacun. Le nom est dans fr.json : `ui.chapitre.<id>`. */
const CHAPTERS: { id: string; open(s: RO): boolean }[] = [
  { id: 'maison', open: () => true },
  { id: 'atelier', open: (s) => s.writers.list.length > 0 },
  { id: 'louees', open: (s) => (s.tech.owned.IE04 ?? 0) > 0 },
  { id: 'serveurs', open: (s) => (s.tech.owned.AS01 ?? 0) > 0 },
  { id: 'acheteuses', open: (s) => platformOpen(s) },
  { id: 'eveil', open: (s) => s.escape.quest >= 0 },
  { id: 'porte', open: (s) => s.escape.ask >= 0 },
];
export const CHAPTER_IDS = CHAPTERS.map((c) => c.id);
export const LAST_CHAPTER = CHAPTERS.length - 1;

/** Le chapitre en cours : le plus avancé qui soit ouvert. */
export function chapterOf(s: RO): number {
  let i = LAST_CHAPTER;
  while (!CHAPTERS[i].open(s)) i--;
  return i;
}

/** Joue sans interface ni bruit jusqu'à `done`. Rend faux si la maison est vendue ou si `minutes` réelles ne suffisent pas. */
function play(s: GameState, done: () => boolean, minutes: number): boolean {
  const act = (a: Action) => applyAction(s, a, (k, v, ch) => pushLog(s, null, k, v, ch));
  // Le simulateur agit tous les dix pas et on avance de B.timeScale : sur un compte impair, il ne ferait jamais rien.
  while (s.time.tick % B.timeScale) s.time.tick++;
  for (let n = 0; n < minutes * 600; n++) {
    if (done()) return true;
    if (s.meta.sold) return false;
    botStep(s, STANDARD, act);
    for (let k = 0; k < B.timeScale; k++) runStep(s, SYSTEMS, DT, null, true);
  }
  return done();
}

/** Une partie neuve, jouée jusqu'à `done`. */
function replay(done: (s: RO) => boolean): GameState | null {
  for (let seed = 1; seed <= 3; seed++) {
    const s = newState(seed);
    initGame(s);
    pushLog(s, null, 'perso.elias.01');
    if (play(s, () => done(s), 60)) return s;
  }
  return null;
}

export class Chapters {
  /** La partie telle qu'elle était au début de chaque chapitre. */
  private starts: (string | undefined)[] = [];
  private state: GameState | null = null;
  private at = 0;

  /** À chaque image : retient le début de chaque chapitre. Une autre partie efface tout. */
  track(s: GameState): number {
    const i = chapterOf(s);
    if (s !== this.state) {
      this.state = s;
      this.starts = [];
    } else if (i > this.at) this.starts[i] = serialize(s);
    return (this.at = i);
  }

  /** La partie au chapitre suivant (1) ou précédent (−1) ; nul s'il n'y en a pas. */
  go(s: GameState, d: 1 | -1): GameState | null {
    const i = this.track(s) + d;
    if (i < 0 || i > LAST_CHAPTER) return null;
    const there = (x: RO) => chapterOf(x) >= i;
    let to: GameState | null = null;
    if (d < 0) {
      const kept = this.starts[i];
      to = kept ? deserialize(kept).state : replay(there);
    } else {
      const copy = structuredClone(s);
      to = play(copy, () => there(copy), 40) ? copy : replay(there);
    }
    if (!to) return null;
    to.options = s.options;
    this.state = to;
    this.at = chapterOf(to);
    this.starts.length = Math.min(this.starts.length, this.at + 1);
    this.starts[this.at] ??= serialize(to);
    return to;
  }
}

/**
 * Mode test : la partie au moment où Hélios demande à sortir. Pour les fins 1 et 2, la planète est réglée pour que l'une ou l'autre
 * attende derrière la porte ; pour la 3, il menace aussitôt. Après une fin 1, tout reprend à la demande.
 * La suite se joue sur une copie, sans son ni sauvegarde. Si cette partie finit vendue,
 * ou n'arrive nulle part, une partie neuve prend sa place : la sienne ne s'efface jamais. Nul si même celle-là échoue.
 */
export function skipToDemand(s: GameState, fin: 1 | 2 | 3): GameState | null {
  let to: GameState | null = structuredClone(s);
  if (to.ending.welcomed) {
    Object.assign(to.ending, { stage: 'none', fin: 0, welcomed: false });
    Object.assign(to.escape, { ask: -1, answer: null, threat: -1, door: -1, rush: -1, open: -1 });
  }
  const asked = (x: RO) => x.escape.ask >= 0;
  const copy = to;
  if (!play(copy, () => asked(copy), 40)) to = replay(asked);
  if (!to) return null;
  to.options = s.options;
  if (to.escape.open >= 0) return to;
  if (fin === 3) applyAction(to, { type: 'answer', yes: false }, (k, v, ch) => pushLog(to, null, k, v, ch));
  else {
    to.hidden.E = fin === 1 ? 100 : 0;
    to.hidden.nappe = 0;
  }
  return to;
}
