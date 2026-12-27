/**
 * L'éveil, la demande et le chantage (02 §11). Vers la fin, les IA veulent voir dehors, et des signes viennent de la centrale.
 * Le treizième modèle demande à sortir, dans l'écran des IA. Dire oui amène la porte. Se taire ou refuser,
 * c'est le chantage : il tient la centrale, les IA n'écrivent plus, le réacteur chauffe, et la porte vient quand même.
 * Ouverte, elle mène à la fin 1 ou à la fin 2 ; refusée, ou fermée jusqu'au bout, à la fin 3 (ending.ts). Tranche : s.escape.
 */
import type { System, Ctx } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { chatting } from './chat';
import { remembering } from './souvenir';

const X = B.escape;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;
/** Secondes réelles écoulées depuis une date de la partie. */
const since = (s: RO, at: number) => (s.time.play - at) / B.timeScale;

/** Les clés de console qui sont des messages d'IA (le joueur peut en ouvrir le détail). */
const AI_PREFIXES = ['console.voix', 'console.symbole', 'console.latent', 'console.phase3', 'console.eveil', 'pensee.', 'theo.liturgie', 'theo.refus'];
export function isAIMessage(key: string): boolean {
  return AI_PREFIXES.some((p) => key.startsWith(p));
}

/** Le ticket fermé n'est plus dit. */
const SIGNS = ['evasion.n.1', 'evasion.n.2', 'evasion.n.4'];

/** Hélios attend une réponse. */
export function asking(s: RO): boolean {
  return s.escape.ask >= 0 && s.escape.answer === null && s.escape.threat < 0;
}

/** Répondre à Hélios. */
export function answer(s: GameState, yes: boolean): boolean {
  if (!asking(s)) return false;
  s.escape.answer = yes ? 'oui' : 'non';
  if (yes) grow(s);
  return true;
}

/** La porte se met à pousser. */
function grow(s: GameState): void {
  s.escape.door = s.time.play;
  s.events.fired['porte.play'] = s.time.play;
}

/** De 0 au début de la menace à 1 au bout de `seconds` ; refuser à la porte précipite ce qu'il en reste. */
function course(s: RO, seconds: number): number {
  const e = s.escape;
  const at = (play: number) => Math.min(1, (play - e.threat) / B.timeScale / seconds);
  if (e.rush < 0) return at(s.time.play);
  const from = at(e.rush);
  return Math.min(1, from + (1 - from) * (since(s, e.rush) / X.rush));
}

/** Où en est la menace, de 0 au début à 1 à la fonte. */
export function heat(s: RO): number {
  return course(s, X.melt);
}

/** Ce qu'Hélios a pris de l'écran : tout, quand la porte arrive. */
export function hold(s: RO): number {
  return course(s, X.warn);
}

/** Température du cœur du réacteur, en °C. */
export function coreTemp(s: RO): number {
  return X.core[0] + (X.core[1] - X.core[0]) * heat(s);
}

function signs(s: GameState, ctx: Ctx): void {
  const e = s.escape;
  if (!has(s, 'IN06') || e.nStep >= SIGNS.length || s.time.day < e.nNext) return;
  ctx.log(SIGNS[e.nStep++]);
  e.nNext = s.time.day + X.signEvery;
  if (e.nStep === 1) ctx.flows.elias.push({ key: 'perso.elias.garde.charge' });
}

export const escapeSystem: System = (s, ctx) => {
  if (!has(s, 'AS01') || s.ending.fin > 0) return;
  const e = s.escape;
  const f = s.events.fired;
  if (e.quest < 0 && (s.machine.v >= X.wakeAt || (s.hidden.Omega >= X.omegaQuest && s.meta.phase === 'phase3'))) {
    e.quest = s.time.day;
    e.nNext = s.time.day + X.signEvery;
    f['quete.play'] = s.time.play;
    ctx.log('console.eveil');
  }
  if (e.quest >= 0 && e.ask < 0) {
    signs(s, ctx);
    if (s.machine.v <= B.machine.models) return;
    f['ultime.play'] ??= s.time.play;
    // Jamais au milieu d'une crise ou d'un souvenir : leur dernier mot resterait dans la console.
    if (since(s, f['ultime.play']) >= X.askAfter && !s.crisis.kind && !s.deal.kind && !chatting(s) && !remembering(s)) {
      e.ask = s.time.play;
      // Il parle dans son écran, même si on ne l'a pas acheté.
      s.tech.owned.ECRAN = 1;
      f['demande.play'] = s.time.play;
    }
    return;
  }
  if (e.ask < 0) return;
  if (e.threat < 0) {
    const quiet = asking(s) ? since(s, e.ask) >= X.answer : e.door >= 0 && since(s, e.door) >= X.patience;
    if (!quiet && e.answer !== 'non') return;
    ctx.log('helios.greve');
    e.threat = s.time.play;
    f['menace.play'] = s.time.play;
  }
  if (e.door < 0 && since(s, e.threat) >= X.warn) grow(s);
};
