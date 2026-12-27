/**
 * Ce qu'un achat rapporte, en euros par seconde : la même unité pour tous, pour choisir où mettre son argent.
 * On fait l'achat sur une copie de la partie et on compare les recettes possibles, une fois le prix du livre ajusté et les
 * livres en librairie ; s'y ajoutent les charges qui disparaissent (salaires, papier, droits d'auteur, facture de BetterWords).
 * Les nouvelles charges sont déduites : c'est ce qui reste.
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { TECHS, TECH_BY_ID, available, type TechDef } from './registry';
import { nextOffer, isUpgrade } from './offer';
import { aiRate, bookQuality, iotaA } from '../systems/compute';
import { marketCap, paperCost, perClick, potential, pressKappa } from '../systems/market';
import { mwCons, mwProd } from '../systems/energy';
import { burden, pace, payroll } from '../systems/money';
import { famed } from '../systems/fame';
import { productionMultiplier, present, size } from '../systems/writers';
import { effectiveA, rent, rentedNeed } from '../systems/verbatim';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** Une copie qu'on peut abîmer : sans l'historique, qui ne change rien aux recettes. */
function copy(s: RO): GameState {
  const light = { ...s, log: { lines: [], seq: 0 }, catalog: { ...s.catalog, list: [] }, market: { ...s.market, stock: [] } };
  const c = structuredClone(light) as unknown as GameState;
  // Les clics retombent : on compte ce qui reste sans eux.
  c.writers.whip = 0;
  c.machine.push = 0;
  c.press.elan = 0;
  c.house.fresh = 0;
  return c;
}

/** Le courant tel qu'il se partagera, hors panne. */
function power(s: GameState): void {
  if (!has(s, 'AS01')) return;
  const e = s.energy;
  e.prod = mwProd(s);
  e.cons = mwCons(s);
  e.perf = e.cons > 0 ? Math.min(1, e.prod / e.cons) : 1;
  s.machine.perf = e.perf;
}

/** L'attrait du catalogue quand il ne bouge plus : ce que l'atelier et les IA publient, tant que ça se vend. */
function steady(s: RO): number {
  const rate = B.writer.baseRate * productionMultiplier(s) * (1 + effectiveA(s)) * B.writer.bookWeight;
  const people = s.writers.list.reduce((a, w) => a + (present(w) ? (w.speed ?? 1) * w.talent * size(w) : 0), 0);
  return (rate * people + aiRate(s) * iotaA(s.machine.P) * bookQuality(s)) * B.catalog.kA * B.catalog.decay;
}

/** À la main, on imprime deux fois par seconde de jeu, soit quatre clics par seconde réelle. */
const HAND = 2;
/** Ce que la maison peut livrer ; sans rotative, ce qu'on imprime à la main. */
const room = (s: RO): number => Math.min(s.press.level < 2 ? HAND * perClick(s) : pressKappa(s), marketCap(s));

/** Les recettes possibles, à un facteur près (market.potential). */
const able = (s: RO): number => potential(s, room(s));

/** L'achat, et ce qui en découle tout seul : BetterWords à l'œuvre, la construction finie, le modèle sorti. */
function buy(s: GameState, d: TechDef): void {
  const n = s.tech.owned[d.id] ?? 0;
  s.tech.owned[d.id] = n + 1;
  d.apply(s, () => {}, n);
  famed(s, d.id);
  if (d.id === 'IE04') {
    s.verbatim.a = B.verbatim.a * B.verbatim.start;
    s.verbatim.rented = rentedNeed(s);
  }
  if (d.id === 'IAM') s.tech.owned.AS01 = 1;
  if (d.id === 'AS04' || d.id === 'AS19' || d.id === 'ASX') {
    s.machine.P = s.machine.Ptarget;
    s.machine.v++;
  }
}

/** Ce qu'il ne faut plus payer : jamais une charge de plus. */
function saved(before: RO, after: RO): number {
  const royalties = has(before, 'IE01') ? 0 : has(after, 'IE01') ? before.market.revenueRate * B.writer.royalties : 0;
  const paper = before.market.salesRate * (paperCost(before) - paperCost(after));
  return Math.max(0, payroll(before) - payroll(after)) + Math.max(0, paper) + Math.max(0, rent(before) - rent(after)) + royalties;
}

/** Ce que l'achat rapporterait, en euros par seconde ; 0 s'il ne rapporte rien. */
export function gain(s: RO, id: string): number {
  const now = copy(s);
  power(now);
  const next = copy(s);
  const was = steady(now);
  const before = potential(s);
  buy(next, TECH_BY_ID[id]);
  const cost = burden(next, id, before);
  // Une presse plus grande tire plus de courant.
  next.market.demand *= room(next) / Math.max(1e-12, room(now));
  power(next);
  now.catalog.attract = Math.max(s.catalog.attract, was);
  next.catalog.attract = Math.max(0, now.catalog.attract + steady(next) - was);
  const more = pace(s) * (able(next) / Math.max(1e-12, able(now)) - 1);
  const all = more + saved(now, next) - cost;
  // Une seconde de jeu, une minute : moins d'un euro ou d'un millième des recettes ne se remarque pas.
  return all * MINUTE >= 1 && all >= pace(s) * 1e-3 ? all : 0;
}

const MINUTE = 60 * B.timeScale;
const kept = new WeakMap<object, { at: string; gains: Record<string, number> }>();

/** Ce que rapporte chaque achat proposé, recompté une fois par seconde réelle et à chaque achat. */
export function gains(s: RO): Record<string, number> {
  const offer = new Set(nextOffer(s).map((o) => o.id));
  const ids = TECHS.filter((d) => (isUpgrade(d.id) ? offer.has(d.id) : available(s, d))).map((d) => d.id);
  const bought = Object.values(s.tech.owned).reduce((a, n) => a + n, 0);
  const at = `${Math.floor(s.time.play / B.timeScale)}|${bought}|${s.machine.v}|${ids.join()}`;
  const old = kept.get(s);
  if (old?.at === at) return old.gains;
  const out = Object.fromEntries(ids.map((id) => [id, gain(s, id)]));
  kept.set(s, { at, gains: out });
  return out;
}
