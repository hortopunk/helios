/**
 * Énergie (08 §4.9) et écologie cachée E (02 §6) : sources, refroidissement, performance,
 * dommages, régénération, nouvelles du ciel.
 * Tranches : s.energy (visible), s.hidden.E / Dcum / nappe (caché).
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { cutting } from './crisis';
import { B } from '../data/balance';

const N = B.energy;
const owned = (s: RO, id: string) => s.tech.owned[id] ?? 0;
const has = (s: RO, id: string) => owned(s, id) > 0;

/** Un dommage écologique : E baisse, D_cum monte (compté double pour le plomb). */
export function damage(s: GameState, x: number, weight = 1): void {
  if (x <= 0) return;
  s.hidden.E -= x;
  s.hidden.Dcum += x * weight;
}

export function eMax(s: RO): number {
  return 100 - B.eco.maxK * s.hidden.Dcum;
}


export type Cooling = keyof typeof N.cooling;

/** L'air, ou la nappe phréatique. */
export function cooling(s: RO): Cooling {
  return has(s, 'IN08') ? 'saignee' : 'air';
}

/** Ce que donnerait un rachat maintenant (24/12) : de quoi couvrir une part du besoin, et jamais moins que la première fois. */
export function sourceMw(s: RO, id: string): number {
  const x = Math.max(N.mw[id], N.share[id] * mwCons(s));
  const u = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1);
  return Math.round(x / u) * u;
}

/** Puissance par source (MW). Rien au départ, il faut acheter la première. */
export function sources(s: RO): Readonly<Record<string, number>> {
  return s.energy.mw;
}

export function mwProd(s: RO): number {
  return Object.values(sources(s)).reduce((a, b) => a + b, 0);
}

/** Température du dehors, en °C : la saison, plus ce que la planète abîmée garde de chaleur. */
export function outsideTemp(s: RO): number {
  const W = N.weather;
  // Le minimum tombe fin janvier, le maximum fin juillet (la partie commence le 6 janvier).
  const season = -Math.cos((2 * Math.PI * (s.time.day - 20)) / B.year);
  return W.base + W.season * season + W.warm * Math.max(0, W.warmFrom - s.hidden.E);
}

/** Tranche du ciel, de a (préservé) à e (cendres). */
export function skyBand(s: RO): 'a' | 'b' | 'c' | 'd' | 'e' {
  const i = B.eco.bands.findIndex((x) => s.hidden.E >= x);
  return (['a', 'b', 'c', 'd', 'e'] as const)[i < 0 ? 4 : i];
}

/** Plus il fait chaud dehors, plus il faut de courant pour refroidir les puces. */
export function heatMult(s: RO): number {
  return 1 + N.weather.perDegree * Math.max(0, outsideTemp(s) - N.weather.hot);
}

/** Courant d'une puce, refroidissement compris : chaque modèle en demande plus (24/12). */
export function mwPerChip(s: RO): number {
  return N.perPf * Math.pow(B.machine.modelMw, s.machine.v - 1) * N.cooling[cooling(s)] * heatMult(s);
}

export function mwCons(s: RO): number {
  // 24/12 : les usines tirent sur le même réseau que les puces. Seules les machines qui impriment consomment :
  // une usine trop grande pour le public ne coûte rien de plus.
  const kappa = Math.min((B.press.kappa[s.press.level] ?? 0) * Math.pow(B.factory.quarter, owned(s, 'M14')), s.market.demand);
  return mwPerChip(s) * s.machine.pu + N.perKappa * kappa;
}

/** Part du charbon dans la production. */
export function dirtyShare(s: RO): number {
  const src = sources(s);
  return (src.IN05 ?? 0) / Math.max(1e-9, mwProd(s));
}

/** Dommage par jour : le charbon selon sa puissance, la saignée selon ce qu'elle refroidit. */
export function pollution(s: RO): number {
  const E = B.eco;
  const coal = E.coal * Math.pow(sources(s).IN05 ?? 0, E.powerExp);
  const water = cooling(s) === 'saignee' ? E.saignee * Math.pow(mwCons(s), E.powerExp) : 0;
  return coal + water + (E.press[Math.min(s.press.level, 4)] ?? 0);
}

export const energySystem: System = (s, ctx) => {
  if (!has(s, 'AS01')) return;
  const dt = ctx.dt;
  const e = s.energy;
  const h = s.hidden;
  e.prod = mwProd(s);
  e.cons = mwCons(s);
  e.perf = e.cons > 0 ? Math.min(1, e.prod / Math.max(e.cons, 1e-9)) : 1;
  // Panne : le quartier est dans le noir.
  if (cutting(s, 'panne')) {
    e.prod *= B.crisis.cut;
    e.perf = Math.min(e.perf, B.crisis.cut);
  }
  // Pendant le Schisme, les factions se volent du calcul : une baisse que rien n'explique.
  s.machine.perf = e.perf * (1 - s.schism.stolen);

  // Dommages par jour (1 jour = 1 s).
  const E = B.eco;
  damage(s, pollution(s) * dt);
  if (cooling(s) === 'saignee') h.nappe += E.nappe * dt;
  if (has(s, 'IN13')) damage(s, E.plomb * dt, 2);
  // Régénération, sous le plafond qui baisse avec les dommages cumulés.
  if (dirtyShare(s) < E.cleanShare && cooling(s) !== 'saignee') h.E += E.regen * dt;
  h.E = Math.max(0, Math.min(eMax(s), h.E));
};
