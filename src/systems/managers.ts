/**
 * Les chef·fes gèrent leur domaine (13/12, règle « tout geste répété s'automatise ») :
 * - le ou la responsable marketing conseille le prix (flèche) ; l'IA commerciale qui prend sa place le règle seule (24/12) ; les campagnes se lancent toujours à la main ;
 * - l'informaticienne équipe la salle des serveurs ;
 * - avec la rotative, les invendus partent au pilon tout seuls.
 * Chaque achat automatique passe par applyAction : il obéit aux fêtes.
 */
import { idle, type System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { TECH_BY_ID, available, canAfford, chipLot, installAutos } from '../tech/registry';
import { applyAction, type Action } from './actions';
import { wouldRefuse } from './theology';
import { mwPerChip } from './energy';
import { tokenNeed, tokenSupply } from './compute';
import { rand, derived } from '../core/rng';
import { demandAt, fairPrice, handTier, marketCap, pressKappa, priceStep, stockTotal, pilon } from './market';
import { cutting } from './crisis';
import { actor } from './autos';

/**
 * Conseil du responsable marketing : +1 monter, −1 baisser, 0 garder (08 §4.14).
 * 24/12 : dès la rotative, le prix cherche l'équilibre entre le public et la presse. Trop demandé, il monte sans limite ;
 * presse à moitié vide, il baisse.
 */
export function priceAdvice(s: RO): -1 | 0 | 1 {
  const M = B.marketing;
  const p = s.market.price;
  // Pendant une crise, personne ne regarde les prix.
  if (s.press.level < 1 || cutting(s)) return 0;
  if (s.press.level < 2) {
    const st = stockTotal(s);
    // 27/12 : le stock se juge à ce qu'imprime un clic.
    const c = B.press.hand[handTier(s)];
    if (st > M.hand.high * c && p > M.hand.floor) return -1;
    return st < M.hand.low * c && p < M.hand.ceil ? 1 : 0;
  }
  const k = pressKappa(s);
  const cap = marketCap(s) - 1e-6;
  const d = demandAt(s, p);
  if (d >= cap || d > k * 1.05) return p < B.price.max ? 1 : 0;
  // Baisser ne sert à rien si les canaux de vente sont déjà pleins au prix d'en dessous.
  return d < k * 0.9 && p > M.floor && demandAt(s, p - priceStep(p, -1)) < cap ? -1 : 0;
}

const PRICE: Action = { type: 'price', delta: 1 };

/**
 * Le prix de l'IA commerciale, à l'euro près : il court vers l'équilibre et tremble
 * d'une seconde à l'autre. Le tremblement est tiré du temps de la partie : la même partie donne les mêmes prix.
 */
function livePrice(s: RO): number {
  const M = B.marketing;
  const p = s.market.price;
  const to = Math.min(p * M.pace, Math.max(p / M.pace, fairPrice(s), M.floor));
  const shake = 1 + M.shake * (2 * rand(derived(s.seed, 30_000 + s.time.tick)) - 1);
  const x = Math.min(B.price.max, Math.max(M.floor, to * shake));
  return x < 100 ? Math.round(x * 100) / 100 : Math.round(x);
}

/** Assez de courant pour le prochain lot de puces, avec un peu de marge. */
function powerRoom(s: RO): boolean {
  return s.energy.prod >= s.energy.cons * 1.02 + mwPerChip(s) * chipLot(s);
}

function tryBuy(s: GameState, id: string, share: number, log: Parameters<typeof applyAction>[2]): boolean {
  const d = TECH_BY_ID[id];
  if (!d || !available(s, d)) return false;
  const c = d.cost(s);
  if (!canAfford(s, c) || (c.eur ?? 0) > s.money.eur * share) return false;
  const a: Action = { type: 'buy', id };
  if (wouldRefuse(s, a)) return false;
  return applyAction(s, a, log);
}

export const managersSystem: System = (s, ctx) => {
  if (s.time.tick % 10 !== 0) return; // une décision par seconde suffit
  // Les achats des chef·fes ne comptent pas comme gestes du joueur (19/12).
  installAutos(s);
  actor.auto = true;
  try {
    run(s, ctx);
  } finally {
    actor.auto = false;
  }
};

function run(s: GameState, ctx: Parameters<System>[1]): void {
  const log = ctx.log as Parameters<typeof applyAction>[2];

  // IA commerciale : le prix juste, chaque seconde (24/12 : un pas toutes les 5 s avant, il courait derrière la demande).
  if (s.staff.marketing && s.staff.autoPrice) {
    if (s.press.level >= 2 && !cutting(s) && !idle(s) && !wouldRefuse(s, PRICE)) s.market.price = livePrice(s);
  }

  // Informaticienne : équiper la salle des serveurs, un lot à la fois. Des tokens s'ils manquent, sinon des auteurs IA.
  if (s.staff.info && s.staff.autoEquip && (s.tech.owned.AS01 ?? 0) > 0) {
    const id = tokenNeed(s) > tokenSupply(s) ? 'AS02' : 'AGENT';
    // Elle n'achète de la puissance que si le courant suit.
    if ((id === 'AGENT' || powerRoom(s)) && (TECH_BY_ID[id].cost(s).eur ?? 0) <= s.market.revenueRate * B.autoEquipIncome) tryBuy(s, id, B.autoEquipShare, log);
  }

  // Les invendus partent au pilon tout seuls.
  if (s.market.autoPilon && s.press.level >= 2 && s.market.unsold >= 1) pilon(s);
}
