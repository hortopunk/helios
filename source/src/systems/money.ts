/**
 * Trésorerie (08 §0, §2) : recettes, salaires, droits d'auteur, charges fixes, le rouge.
 * Tranche : s.money. Consomme ctx.flows.eur.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { CHIEFS, byHuman } from './chiefs';
import { headcount } from './writers';
import { cutting } from './crisis';
import { rent } from './verbatim';
import { paperCost, potential } from './market';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

export function writerWage(s: RO): number {
  let w = has(s, 'IE01') ? B.writer.wageLine : B.writer.wage;
  if (has(s, 'IE02')) w *= 0.9;
  return w;
}

/** Masse salariale par seconde. */
export function payroll(s: RO): number {
  let p = headcount(s) * writerWage(s) + (s.money.fixed.crew ?? 0);
  if (s.staff.elias) p += B.staffWage.elias;
  // 22/12 : une IA à la place d'un·e chef·fe ne touche pas de salaire.
  for (const k of CHIEFS) if (byHuman(s, k)) p += B.staffWage[k];
  return p;
}

/** Ce que les achats sans effet immédiat rapporteront : le courant avant qu'il manque, un modèle avant qu'il ait lu. */
function later(id: string): number {
  const C = B.charge;
  if (id === 'M05') return C.rotary;
  if (id === 'AS04' || id === 'AS19' || id === 'ASX') return C.model;
  if (id === 'IN06') return C.reactor;
  return id in B.energy.mw ? C.power : 0;
}

/** À qui va la charge : les machines qui pensent et leur courant, ou les gens (ouvriers, vendeurs, libraires). */
export const forAI = (id: string): boolean => /^(AS|AGENT|IN0|MDC|IE09|PLAT|R_|M21)/.test(id);

/**
 * Un achat vient d'être fait : ce qu'il ajoute aux charges, pour toujours. `before` : le potentiel de recettes juste avant
 * (market.potential). Un achat qui rapporte plus coûte plus à entretenir.
 */
export function engage(s: GameState, id: string, before: number): void {
  const more = burden(s, id, before);
  if (id === 'M04' && has(s, 'AS03')) s.money.fixed.crew = (s.money.fixed.crew ?? 0) + more;
  else s.money.fixed[forAI(id) ? 'ia' : 'h'] += more;
}

/** La charge qu'ajoute un achat, en €/s, d'après la maison d'après l'achat. Les salaires pèsent plus que les machines (27/12). */
export function burden(after: RO, id: string, before: number): number {
  const now = before > 0 ? potential(after) / before - 1 : 0;
  const share = id === 'M04' && has(after, 'AS03') ? B.crew.share : B.charge.share;
  return share * Math.min(B.charge.most, Math.max(now, later(id))) * after.money.scale;
}

/** Charges fixes par seconde, ventes ou pas. */
export function charges(s: RO): { h: number; ia: number; paper: number } {
  const k = cutting(s) ? B.crisis.charge : 1;
  return { h: payroll(s) + s.money.fixed.h * k, ia: s.money.fixed.ia * k + rent(s), paper: s.market.salesRate * paperCost(s) };
}

export function chargesTotal(s: RO): number {
  const c = charges(s);
  return c.h + c.ia + c.paper;
}

/** Dans le rouge : plus aucun achat, il ne reste qu'à vendre l'entreprise ou attendre que les ventes reviennent. */
export function inRed(s: RO): boolean {
  return s.money.eur < 0;
}

/** Les recettes sans l'élan des clics (27/12). */
const steady = (s: RO): number => s.market.steadyRate ?? s.market.revenueRate;

/** Le train de la maison : ses recettes, sans tenir compte d'une crise. Les prix qui les suivent s'y règlent. */
export function pace(s: RO): number {
  return Math.max(steady(s), s.money.scale);
}

/** Vendre l'entreprise : la partie s'arrête là, l'écran de démarrage revient. À tout moment, par Échap, sauf pendant une fin. */
export function sellHouse(s: GameState): boolean {
  if (s.escape.open >= 0 && !s.ending.welcomed) return false;
  s.meta.sold = true;
  return true;
}

export const moneySystem: System = (s, ctx) => {
  const m = s.money;
  let income = ctx.flows.eur;
  if (ctx.flows.revenue > 0) {
    m.revenueTotal += ctx.flows.revenue;
    // Droits d'auteur : 8 % du prix, jusqu'au contrat à la ligne.
    if (!has(s, 'IE01')) income -= ctx.flows.revenue * B.writer.royalties;
  }
  // Le niveau de vie de la maison : le meilleur de ses recettes, sans les à-coups. Il ne redescend jamais.
  if (steady(s) > m.scale) m.scale += (steady(s) - m.scale) * Math.min(1, ctx.dt / B.charge.rise);
  const red = inRed(s);
  m.eur += income - chargesTotal(s) * ctx.dt;
  const T = B.trust;
  m.trust = inRed(s) ? m.trust * Math.pow(0.5, ctx.dt / T.half) : m.trust + (1 - m.trust) * Math.min(1, ctx.dt / T.back);
  if (red && !inRed(s)) ctx.log('console.rouge.fin');
};
