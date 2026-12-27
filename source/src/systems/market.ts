/**
 * Presse, stock, demande et ventes (08 §4.6 à §4.8).
 * Tranches : s.press, s.market. Les euros passent par ctx.flows.eur.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { bookQuality, reach } from './compute';
import { postBoost } from './chiefs';
import { fameGain } from './fame';
import { crewGain } from './writers';
import { cutting, salesLeft } from './crisis';
import { mood } from './chat';
import { work } from './commande';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** L'école rasée (M17) est devenue une usine de papier : la maison n'en achète plus. */
export function paperFree(s: RO): boolean {
  return has(s, 'M17');
}

/** Plus de ramettes ; le papier de chaque exemplaire vendu, en euros, compte dans les charges. */
export function paperCost(s: RO): number {
  if (paperFree(s)) return 0;
  const P = B.paper;
  const p = s.press.level < 2 ? P.base : Math.max(P.base, P.share * (s.market.price - P.from));
  return p * (has(s, 'IN10') ? P.pulp : 1) * (has(s, 'IN13') ? P.lead : 1);
}

export function stockTotal(s: RO): number {
  let n = 0;
  for (const c of s.market.stock) n += c.n;
  return n;
}

/** Le troisième quartier rasé (M14) : comme une usine de plus. */
function quarters(s: RO): number {
  return Math.pow(B.factory.quarter, s.tech.owned.M14 ?? 0);
}

export function platformOpen(s: RO): boolean {
  return has(s, 'PLAT');
}

/** Le public humain : il grandit avec les livres des IA, jusqu'à un point. */
export function humanBuyers(s: RO): number {
  const q = bookQuality(s);
  const r = reach(s) / q;
  return (q * r) / (1 + (r - 1) / B.buyers.humans);
}

/** Les IA des concurrents, sur la plateforme : elles prennent tout ce qui s'écrit, quelle qu'en soit la qualité. */
export function aiBuyers(s: RO): number {
  return platformOpen(s) ? reach(s) : 0;
}

/** Part des humains parmi les acheteurs. */
export function humanShare(s: RO): number {
  const h = humanBuyers(s);
  return h / Math.max(1e-12, h + aiBuyers(s));
}

/** Tout ce qui achète ; l'éditrice et le marketing, remplacés par des IA, en touchent davantage. */
function audience(s: RO): number {
  return (humanBuyers(s) + aiBuyers(s)) * crewGain(s) * postBoost(s, 'editrice') * postBoost(s, 'marketing');
}

export function marketCap(s: RO): number {
  return B.channelCap(s.market.channel) * audience(s);
}

/** Ce que les achats ajoutent à la demande (24/12) : chacun compte dès l'achat. */
export function demandGain(s: RO): number {
  let g = Math.pow(B.channelGain, Math.min(s.market.channel, 4) - 1);
  for (const id in B.demandGain) if (has(s, id)) g *= B.demandGain[id];
  return g;
}

/** L'élan d'Imprimer compte tant que nos IA n'écrivent pas ; Calculer prend ensuite la suite. */
export function elanOn(s: RO): boolean {
  return s.press.level >= 1 && !has(s, 'AS03');
}

/** Ce que l'élan ajoute aux ventes (27/12, D22) : les livres à peine imprimés partent plus vite. */
export function spur(s: RO): number {
  return elanOn(s) ? 1 + (B.press.elan.sell - 1) * (s.press.elan ?? 0) : 1;
}

/** Demande en exemplaires par seconde (08 §4.6). */
export function demand(s: RO): number {
  return demandAt(s, s.market.price) * spur(s);
}

/** Ce que le prix laisse de la demande de référence ; un livre cher fait fuir les humains, tant qu'ils sont seuls à acheter. */
function priceEffect(s: RO, price: number): number {
  const { refPrice, elasticity, dear } = B.demand;
  const e = Math.pow(refPrice / price, elasticity);
  return price > dear.from && !platformOpen(s) ? e * Math.pow(dear.from / price, dear.exp) : e;
}

/** Ce que la maison peut livrer : la presse ou les canaux. */
const room = (s: RO): number => Math.min(pressKappa(s), marketCap(s));

/** Le prix où le public et ce que la maison peut livrer (`most`) s'équilibrent. */
export function fairPrice(s: RO, most = room(s)): number {
  const { refPrice, elasticity, dear } = B.demand;
  const r = wish(s) / Math.max(1e-12, most);
  const p = refPrice * Math.pow(r, 1 / elasticity);
  if (p <= dear.from || platformOpen(s)) return p;
  return dear.from * Math.pow(r * priceEffect(s, dear.from), 1 / (elasticity + dear.exp));
}

/**
 * Trois plafonds (24/12) : les livres écrits par les IA et le public se multiplient ici ; la presse borne les ventes.
 * Demande à un prix donné (le conseil du responsable marketing compare plusieurs prix).
 */
export function demandAt(s: RO, price: number): number {
  return Math.min(wish(s) * priceEffect(s, price), marketCap(s));
}

/**
 * Demande au prix de référence. Le roman que le joueur vient de finir fait courir le public quelques
 * secondes. C'est un nombre de lecteurs, pas un pourcentage : il compte quand on est seul, et se perd dans la foule ensuite.
 */
function wish(s: RO): number {
  const { k, exp } = B.demand;
  const fresh = (s.house.fresh ?? 0) > 0 ? B.write.fresh.readers : 0;
  return fresh + k * Math.pow(Math.max(0, s.catalog.attract), exp) * Math.pow(B.campaign.level, s.market.campaigns) * demandGain(s) * fameGain(s) * audience(s);
}

/**
 * La demande en un mot, de 0 (inexistante) à 4 (vorace) : ce que le public prendrait au prix du jour, rapporté à
 * ce que la maison imprime. Quand l'IA commerciale tient le prix à l'équilibre, c'est l'appétit au prix d'origine qui compte.
 */
export function demandWord(s: RO): 0 | 1 | 2 | 3 | 4 {
  if (cutting(s, 'ia') || s.catalog.count < 1) return 0;
  const W = B.demandWords;
  const price = s.staff.autoPrice ? B.demand.refPrice : s.market.price;
  const r = (wish(s) * s.money.trust * priceEffect(s, price)) / Math.max(W.hand, pressKappa(s));
  const i = W.steps.findIndex((x) => r < x);
  return (i < 0 ? 4 : i) as 0 | 1 | 2 | 3 | 4;
}

/**
 * Recettes possibles une fois le prix ajusté, à un facteur près (24/12) : le prix monte jusqu'à ce que le public et ce que
 * la maison peut livrer (presse ou canaux) s'équilibrent. Sert à mesurer ce qu'un achat rapporte.
 */
export function potential(s: RO, most = room(s)): number {
  return (fairPrice(s, most) / B.demand.refPrice) * most;
}

/** Débit de la presse, ralenti si l'énergie manque (08 §4.9) ; tant qu'aucune source n'est à nous, elle garde le courant de la ville. */
export function pressKappa(s: RO): number {
  return (B.press.kappa[s.press.level] ?? 0) * quarters(s) * postBoost(s, 'presse') * (s.energy.prod > 0 ? Math.max(B.energy.pressFloor, s.energy.perf) : 1);
}

function addStock(s: GameState, n: number): void {
  const day = Math.floor(s.time.day);
  const last = s.market.stock[s.market.stock.length - 1];
  if (last && last.day === day) last.n += n;
  else s.market.stock.push({ day, n });
}

function takeStock(s: GameState, n: number): number {
  let left = n;
  while (left > 1e-12 && s.market.stock.length) {
    const c = s.market.stock[0];
    const k = Math.min(c.n, left);
    c.n -= k;
    left -= k;
    if (c.n <= 1e-9) s.market.stock.shift();
  }
  return n - left;
}

/** Un clic sur le prix : 0,50 € sous 10 €, puis environ un vingtième du prix, arrondi. */
export function priceStep(price: number, dir: number): number {
  const p = dir < 0 ? price - 1e-6 : price;
  if (p < 10) return B.price.step;
  const unit = 10 ** Math.floor(Math.log10(p));
  return p < 5 * unit ? unit / 10 : unit / 2;
}

/** Palier de l'impression à la main (27/12) : 0, la vieille presse ; 3, la presse offset. */
export function handTier(s: RO): number {
  return ['PR1', 'PR2', 'PR3'].filter((id) => has(s, id)).length;
}

/** Livres qu'imprime un clic : il grossit avec la machine. */
export function perClick(s: RO, elan = 0): number {
  return Math.round(B.press.hand[handTier(s)] * (1 + elan));
}

/** Un clic sur Imprimer. */
export function printClick(s: GameState): boolean {
  if (s.press.level < 1 || s.catalog.count < 1) return false;
  const n = perClick(s, elanOn(s) ? s.press.elan : 0);
  addStock(s, n);
  s.market.printed += n;
  work(s, 'print', s.press.elan ?? 0);
  if (elanOn(s)) s.press.elan = Math.min(1, (s.press.elan ?? 0) + B.press.elan.click);
  return true;
}

export const marketSystem: System = (s, ctx) => {
  const dt = ctx.dt;
  const m = s.market;
  if (platformOpen(s) && s.events.fired['acheteurs.dernier'] === undefined && humanShare(s) < B.buyers.last) {
    s.events.fired['acheteurs.dernier'] = s.time.play;
    ctx.log('console.acheteurs.dernier');
  }
  if (s.press.elan) s.press.elan = s.press.elan < 1e-3 ? 0 : s.press.elan * Math.pow(0.5, dt / B.press.elan.half);
  const D = demand(s);
  m.demand = D;

  // Impression automatique (rotative) : garder 30 s de demande en stock.
  // Quand Hélios est content, la presse suit : sans cela, le stock s'épuiserait avant la fin de l'effet.
  const eager = Math.max(1, mood(s));
  const kappa = pressKappa(s) * eager;
  if (kappa > 0) {
    const stock = stockTotal(s);
    const want = Math.max(0, B.press.stockSeconds * Math.max(D, 0.2) * eager - stock);
    const n = Math.min(kappa * dt, want);
    if (n > 0) {
      addStock(s, n);
      m.printed += n;
      ctx.flows.printed += n;
    }
  }

  // Ventes.
  // 24/12 : la fête de l'Aube n'arrête plus les ventes ; seuls une crise ou le rouge le font.
  const sold = takeStock(s, Math.min(D * dt * salesLeft(s), stockTotal(s)));
  if (sold > 0) {
    m.sold += sold;
    m.unsold += sold * B.returns * humanShare(s);
    const revenue = sold * m.price;
    ctx.flows.sold += sold;
    ctx.flows.revenue += revenue;
    ctx.flows.eur += revenue;
  }
  // Moyennes lissées pour l'affichage (constante de 5 s).
  const a = dt / 5;
  m.salesRate += (sold / dt - m.salesRate) * a;
  m.revenueRate += ((sold * m.price) / dt - m.revenueRate) * a;
  m.steadyRate ??= m.revenueRate;
  m.steadyRate += ((sold * m.price) / dt / spur(s) / mood(s) - m.steadyRate) * a;

  // Vieillissement : un exemplaire non vendu après 60 jours passe en invendus.
  while (m.stock.length && s.time.day - m.stock[0].day > B.unsoldDays) {
    m.unsold += m.stock[0].n;
    m.stock.shift();
  }
};

/** Mettre les invendus au pilon : soldés à 20 % du prix. */
export function pilon(s: GameState): number {
  const n = s.market.unsold;
  if (n <= 0) return 0;
  const r = n * s.market.price * B.pilonShare;
  s.market.unsold = 0;
  s.money.eur += r;
  s.money.revenueTotal += r;
  return r;
}
