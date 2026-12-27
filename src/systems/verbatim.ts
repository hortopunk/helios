/**
 * Sous-traitance Verbatim SA (08 §4.2) : calcul loué à la seconde ; l'assistance `a` suit le curseur.
 * Tranche : s.verbatim. Le loyer compte dans les charges (money.ts).
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { TECHS, reprice } from '../tech/registry';
import { headcount } from './writers';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

export function verbatimOpen(s: RO): boolean {
  return has(s, 'IE04');
}

/** Le contrat court jusqu'à ce que notre propre IA soit prête. */
export function renting(s: RO): boolean {
  return verbatimOpen(s) && !has(s, 'AS01');
}

/**
 * La facture, en €/s : plus de tokens, beaucoup plus cher. Elle suit les recettes de la maison, et Verbatim la
 * renégocie à la hausse. Notre IA prête, le contrat s'arrête et la facture avec lui.
 */
export function rent(s: RO): number {
  if (!renting(s)) return 0;
  const { bill, a } = B.verbatim;
  return Math.max(s.market.revenueRate, s.money.scale) * bill.share * Math.pow(s.verbatim.a / a, bill.exp) * s.verbatim.priceMult;
}

/** Le curseur : de 0 (à l'arrêt) à 1 (à fond). */
export function setLevel(s: GameState, level: number): boolean {
  if (!renting(s) || !Number.isFinite(level)) return false;
  s.verbatim.level = Math.min(1, Math.max(0, level));
  return true;
}

/** Puces louées nécessaires : 0,2·a PF par auteur·ice au travail. */
export function rentedNeed(s: RO): number {
  return B.verbatim.pfPerWriter * s.verbatim.a * headcount(s);
}

/** Taux d'assistance effectif (réduit si la location est impayée). */
export function effectiveA(s: RO): number {
  if (!verbatimOpen(s) || s.verbatim.a <= 0) return 0;
  const need = rentedNeed(s);
  if (need <= 0) return 0;
  return s.verbatim.a * Math.min(1, s.verbatim.rented / need);
}

export const verbatimSystem: System = (s, ctx) => {
  const v = s.verbatim;
  if (!verbatimOpen(s)) return;
  // 24/12 : l'assistance s'installe d'elle-même, et la facture avec elle. 27/12 : le curseur la règle ; nos IA prennent la suite au même rythme.
  if (s.events.fired['verbatim.debut'] === undefined) {
    s.events.fired['verbatim.debut'] = Math.max(1e-6, s.time.play);
    ctx.log('console.pp.assistance');
  }
  const goal = B.verbatim.a * (renting(s) ? v.level : B.verbatim.start);
  const step = (B.verbatim.a * ctx.dt) / B.verbatim.ramp;
  v.a = v.a < goal ? Math.min(goal, v.a + step) : Math.max(goal, v.a - step);
  v.sinceRaise += ctx.dt;
  if (renting(s) && v.priceMult < B.verbatim.raiseMost && v.sinceRaise >= B.verbatim.raiseEvery) {
    v.sinceRaise = 0;
    v.priceMult = Math.min(B.verbatim.raiseMost, v.priceMult * B.verbatim.raise);
    ctx.log('console.omni.facture');
  }
  // La location suit le besoin.
  const need = rentedNeed(s);
  v.rented = need;
  v.bought = (v.bought ?? 0) + v.rented * B.verbatim.tokensPerPf * ctx.dt;
  // 20/12 (lot 4) : l'informaticienne construit l'IA maison. Finie, elle attend qu'on la sorte, comme les autres.
  const m = s.machine;
  if (m.build === undefined || has(s, 'AS01')) return;
  if (s.staff.info) m.build = Math.min(1, m.build + ctx.dt / B.build.seconds);
};

/** HÉLIOS-1 est construite et attend « Sortir HÉLIOS-1 ». */
export function buildReady(s: RO): boolean {
  return (s.machine.build ?? 0) >= 1 && !has(s, 'AS01');
}

/** Sortir HÉLIOS-1 : la salle des serveurs ouvre. */
export function finishBuild(s: GameState, log: (key: string, vars?: Record<string, string | number>) => void): void {
  const as01 = TECHS.find((x) => x.id === 'AS01')!;
  s.tech.owned.AS01 = 1;
  s.events.novelties.push(s.time.play);
  s.events.fired['buy.AS01'] = s.time.play;
  as01.apply(s, log, 0);
  reprice(s);
  if (as01.okKey) log(as01.okKey);
}

/** Tokens par seconde que représente une puissance en PF (unité interne). */
export function tokens(pf: number): number {
  return pf * B.verbatim.tokensPerPf;
}
