/**
 * Sous-traitance Verbatim SA (08 §4.2) : calcul loué à la seconde ; l'assistance `a` monte seule.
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

/** Prix du PF loué, en €/s (renégocié à la hausse tous les 3 min). */
export function pfPrice(s: RO): number {
  return B.verbatim.pfPrice * s.verbatim.priceMult;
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
  // 24/12 : l'assistance s'installe d'elle-même, et la facture avec elle.
  if (v.a === 0) ctx.log('console.pp.assistance');
  v.a = Math.max(v.a, Math.min(B.verbatim.a, v.a + (B.verbatim.a * ctx.dt) / B.verbatim.ramp));
  v.sinceRaise += ctx.dt;
  if (v.sinceRaise >= B.verbatim.raiseEvery) {
    v.sinceRaise = 0;
    v.priceMult *= B.verbatim.raise;
    ctx.log('console.omni.facture');
  }
  // La location suit le besoin.
  const need = rentedNeed(s);
  v.rented = need;
  v.bought = (v.bought ?? 0) + v.rented * B.verbatim.tokensPerPf * ctx.dt;
  // 20/12 (lot 4) : l'informaticienne construit l'IA maison ; à la fin, la salle des serveurs ouvre.
  const m = s.machine;
  if (m.build === undefined || has(s, 'AS01')) return;
  if (s.staff.info) m.build = Math.min(1, m.build + ctx.dt / B.build.seconds);
  if (m.build >= 1) finishBuild(s, ctx.log);
};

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
