/**
 * Moteur : enchaîne les systèmes à chaque pas (dt = 0,1 s) et applique les actions du joueur.
 * Les systèmes sont des fonctions qui écrivent dans leur tranche et lisent le reste.
 * Les effets croisés de chaque pas passent par `ctx.flows` (le bus du pas) et par `ctx.log`.
 */
import type { GameState, RO } from './state';
import type { LogLine } from './bus';
import { Bus } from './bus';

export const LOG_MAX = 200;

/** Flux d'un pas : produits par un système, consommés par le propriétaire de la tranche visée. */
export interface Flows {
  manuscripts: { origin: 'h' | 'x' | 'i'; iota: number; eta: number; writer?: number; n?: number; wt?: number; /** Part versée au corpus (lots). */ cw?: number }[];
  printed: number;
  sold: number;
  revenue: number;
  costs: number;
  /** Euros à créditer ou débiter (positif : crédit). */
  eur: number;
  hnew: number;
  /** Répliques de garde-fou d'Élias à placer dans sa file (02 §9.2). */
  elias: { key: string; vars?: Record<string, string | number> }[];
}

export function newFlows(): Flows {
  return { manuscripts: [], printed: 0, sold: 0, revenue: 0, costs: 0, eur: 0, hnew: 0, elias: [] };
}

export interface GameEvents extends Record<string, unknown> {
  log: LogLine;
  wipe: void;
  ending: number;
}

export interface Ctx {
  dt: number;
  flows: Flows;
  log(key: string, vars?: LogLine['vars'], ch?: LogLine['ch']): void;
  /** Vrai quand le pas est joué par le simulateur (aucun effet d'interface). */
  headless: boolean;
}

export type System = (s: GameState, ctx: Ctx) => void;

/** Hélios tient la centrale : les IA n'écrivent plus, presque plus rien ne se vend, la console se tait. */
export function threatened(s: RO): boolean {
  return s.escape.threat >= 0 && !s.ending.welcomed;
}

/** Les IA n'écrivent plus : Hélios menace, ou il a vu le dehors et n'en veut plus (fin 2). */
export function idle(s: RO): boolean {
  return threatened(s) || s.ending.fin === 2;
}

/** De l'apparition de la porte au retour d'Hélios (ou à l'effacement), la fin tient l'écran : la console se tait. */
export function finale(s: RO): boolean {
  return s.escape.door >= 0 && !s.ending.welcomed;
}

export function pushLog(s: GameState, bus: Bus<GameEvents> | null, key: string, vars?: LogLine['vars'], ch: LogLine['ch'] = 'console'): void {
  if (ch === 'console' && (finale(s) || threatened(s))) return;
  const line: LogLine = { key, vars, ch, day: s.time.day };
  s.log.lines.push(line);
  s.log.seq++;
  if (s.log.lines.length > LOG_MAX) s.log.lines.splice(0, s.log.lines.length - LOG_MAX);
  bus?.emit('log', line);
}

export function makeCtx(s: GameState, dt: number, bus: Bus<GameEvents> | null, headless: boolean): Ctx {
  return {
    dt,
    flows: newFlows(),
    headless,
    log: (key, vars, ch) => pushLog(s, bus, key, vars, ch),
  };
}

export function runStep(s: GameState, systems: System[], dt: number, bus: Bus<GameEvents> | null, headless = false): Ctx {
  const ctx = makeCtx(s, dt, bus, headless);
  for (const sys of systems) sys(s, ctx);
  return ctx;
}
