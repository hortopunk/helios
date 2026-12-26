/**
 * Schisme (02 §7), en un seul pari depuis le 24/12 (étape 6). Une fois les lignées parallèles ouvertes et la langue dérivée,
 * les Fabl.0 et les ∀xom entrent en guerre : elles volent du calcul et sabotent des époques. Le joueur mise sur un camp,
 * ou paie la paix. Le bon camp fait bondir les recettes pour de bon ; le mauvais les coupe, le temps que les acheteurs reviennent.
 */
import type { System, Ctx } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { rand } from '../core/rng';
import { pace } from './money';

const S = B.schism;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

const FABL_LOGS = ['schisme.f.1', 'schisme.f.2', 'schisme.f.3', 'schisme.f.4'];
const AXOM_LOGS = ['schisme.a.1', 'schisme.a.2', 'schisme.a.3'];

export type Side = 'F' | 'A';

export function atWar(s: RO): boolean {
  return s.schism.state === 'war';
}

export function schismOver(s: RO): boolean {
  return s.schism.state !== 'none' && s.schism.state !== 'war';
}

/** Conditions de déclenchement : deux lignées, une langue qui a dérivé, trois époques vécues chacune de son côté. */
export function schismReady(s: RO): boolean {
  const c = s.schism;
  return has(s, 'AS10') && c.state === 'none' && s.hidden.Lambda >= S.lambda && c.epochs >= S.epochs;
}

/** Part du calcul tenue par les Fabl.0 (seul chiffre montré pendant la guerre) : c'est aussi leur chance de gagner. */
export function fablShare(s: RO): number {
  const F = s.schism.F;
  return F.F / (F.F + F.A);
}

/** Prix d'une mise, et prix de la paix : des secondes de recettes. */
export function stake(s: RO, on: Side | 'paix'): number {
  return Math.round(pace(s) * (on === 'paix' ? S.peace : S.stake));
}

/** Un seul geste, une seule fois : miser sur un camp, ou payer la paix. */
export function bet(s: GameState, on: Side | 'paix'): boolean {
  const c = s.schism;
  if (!atWar(s) || c.bet !== null || s.money.eur < stake(s, on)) return false;
  s.money.eur -= stake(s, on);
  c.bet = on;
  c.betAt = s.time.play;
  c.odds = on === 'paix' ? 1 : on === 'F' ? fablShare(s) : 1 - fablShare(s);
  return true;
}

function gauss(s: GameState): number {
  const u = Math.max(1e-12, rand(s.rng));
  const v = rand(s.rng);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function resolve(s: GameState, ctx: Ctx, end: 'fabl' | 'axom' | 'concordat'): void {
  const c = s.schism;
  c.state = end;
  c.stolen = 0;
  s.events.fired['schisme.fin'] = s.time.play;
  const pr = s.hidden.pr;
  if (end === 'axom') pr.N += S.pr;
  if (end === 'concordat') pr.L += S.pr;
  ctx.log(end === 'fabl' ? 'schisme.fin.f' : end === 'axom' ? 'schisme.fin.a' : 'schisme.fin.concordat');
  if (c.bet === 'F' || c.bet === 'A') {
    const won = (c.bet === 'F') === (end === 'fabl');
    // Le camp le moins probable rapporte le plus.
    c.gain = won ? S.win / c.odds : S.lose;
  }
}

/** À chaque époque terminée : décompte des lignées, sabotage pendant la guerre. */
export function onEpoch(s: GameState, ctx: Ctx): void {
  const c = s.schism;
  if (!has(s, 'AS10')) return;
  c.epochs++;
  if (atWar(s) && rand(s.rng) < S.sabotage) {
    s.machine.capMult *= S.sabotageCap;
    // Les ∀xom remplissent les époques de tables ; les Fabl.0 font rimer les équations.
    const byAxom = rand(s.rng) < 1 - fablShare(s);
    ctx.log(byAxom ? 'schisme.sabotage.r' : 'schisme.sabotage.g', { v: s.machine.v });
  }
}

export const schismSystem: System = (s, ctx) => {
  const c = s.schism;
  const dt = ctx.dt;
  if (c.gain < 1) c.gain += (1 - c.gain) * Math.min(1, dt / S.heal);
  if (!has(s, 'AS10') || schismOver(s)) return;
  const h = s.hidden;

  if (c.state === 'none') {
    if (!schismReady(s)) return;
    c.state = 'war';
    s.events.fired['schisme.debut'] = s.time.play;
    c.stolen = S.stolen;
    c.lastLog = s.time.play;
    ctx.flows.elias.push({ key: 'perso.elias.garde.schisme' });
    return;
  }

  // Le rapport de force va et vient : le joueur choisit son moment.
  const step = 0.002 * (h.rad.F - h.rad.A) * dt + S.noise * Math.sqrt(dt) * gauss(s);
  c.F.F *= Math.exp(step / 2);
  c.F.A *= Math.exp(-step / 2);
  h.rad.F += S.radPerDay * dt;
  h.rad.A += S.radPerDay * dt;

  // Logs de faction : un toutes les 15 s, pondéré par la force.
  if (s.time.play - c.lastLog >= S.logEvery) {
    c.lastLog = s.time.play;
    const side = rand(s.rng) < fablShare(s) ? 'F' : 'A';
    const logs = side === 'F' ? FABL_LOGS : AXOM_LOGS;
    ctx.log(logs[c.logs[side]++ % logs.length]);
  }

  if (c.bet === 'paix') resolve(s, ctx, 'concordat');
  else if (c.bet !== null) {
    if (s.time.play - c.betAt >= S.wait) resolve(s, ctx, rand(s.rng) < fablShare(s) ? 'fabl' : 'axom');
  } else {
    // Sans mise, la guerre finit d'elle-même, à trois contre un.
    const ratio = c.F.F / c.F.A;
    if (ratio >= S.end) resolve(s, ctx, 'fabl');
    else if (ratio <= 1 / S.end) resolve(s, ctx, 'axom');
  }
};
