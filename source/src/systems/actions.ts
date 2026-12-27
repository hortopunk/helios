/**
 * Actions du joueur. Chaque action passe par une garde (décrets à partir de M7)
 * puis par la fonction du système propriétaire.
 */
import { count, type Gesture } from './autos';
import type { GameState } from '../core/state';
import type { LogLine } from '../core/bus';
import { B } from '../data/balance';
import { TECH_BY_ID, available, canAfford, catchUp, reprice, setRepeat } from '../tech/registry';
import { priceStep, printClick, pilon, potential } from './market';
import { engage, inRed, sellHouse } from './money';
import { eliasHere, present, whipClick, writeClick } from './writers';
import { famed } from './fame';
import { buildReady, finishBuild, setLevel } from './verbatim';
import { versionReady, completeVersion, growClick, pushClick } from './compute';
import { theoGuard, type Refusal } from './theology';
import { acceptDeal, work } from './commande';
import { shorten } from './crisis';
import { openDoor, refuse } from './ending';
import { answer } from './escape';
import { reply } from './chat';

export type Action =
  | { type: 'noop' }
  | { type: 'sweep' }
  | { type: 'repair' }
  | { type: 'buildAI' }
  | { type: 'assist'; level: number }
  | { type: 'release' }
  | { type: 'print'; n?: number }
  | { type: 'order'; id: number }
  | { type: 'fire'; id: number }
  | { type: 'buy'; id: string }
  | { type: 'price'; delta: number }
  | { type: 'sellHouse' }
  | { type: 'pilon' }
  | { type: 'answer'; yes: boolean }
  | { type: 'reply'; n: number }
  | { type: 'openDoor' }
  | { type: 'refuse' }
  | { type: 'whip' }
  | { type: 'accept' }
  | { type: 'compute' }
  | { type: 'grow' }
  | { type: 'write' };

/** Achats qui sont des gestes répétés (19/12) : leur premier achat à la main débloque l'automatisme. */
const BUY_GESTURE: Record<string, Gesture> = { M04: 'hire', AS02: 'baie', AGENT: 'agent' };

export type Logger = (key: string, vars?: LogLine['vars'], ch?: LogLine['ch']) => void;

/** Garde des actions (02 §8.2) : fêtes de l'Aube. Renvoie le refus, ou null. */
export function guard(s: GameState, a: Action): Refusal | null {
  return theoGuard(s, a);
}

export function applyAction(s: GameState, a: Action, log: Logger): boolean {
  if (!s.meta.started) return false;
  const refused = guard(s, a);
  if (refused) {
    log(refused.key, refused.vars);
    return false;
  }
  switch (a.type) {
    case 'noop':
      return true;
    case 'sweep':
      // 20/12 : un clic suffit, et Écrire apparaît aussitôt.
      // 20/12 : un clic lance une courte barre de 3 s ; Écrire apparaît à la fin.
      // Chaque clic suivant fait avancer la barre.
      if (s.house.sweep >= 1) return false;
      if (s.house.sweep < 0) {
        s.house.sweep = 0;
        return true;
      }
      s.house.sweep = Math.min(1, s.house.sweep + 1 / B.sweepClicks);
      if (s.house.sweep >= 1) log('projet.balayer.ok');
      return true;
    case 'release':
      // 21/12 (lot D) : sortir le nouveau modèle quand il est entièrement lu.
      if (buildReady(s)) {
        finishBuild(s, log);
        return true;
      }
      if (!versionReady(s)) return false;
      completeVersion(s, log);
      reprice(s);
      return true;
    case 'buildAI':
      // 20/12 (lot 4) : un clic fait avancer la construction de l'IA maison.
      if (s.machine.build === undefined || s.machine.build >= 1 || (s.tech.owned.AS01 ?? 0) > 0) return false;
      s.machine.build = Math.min(1, s.machine.build + 1 / B.build.clicks);
      return true;
    case 'assist':
      return setLevel(s, a.level);
    case 'repair':
      // 19/12 : Élias répare après le premier clic sur Écrire ; 100 € symboliques, puis au clic.
      if (s.house.repair >= 1 || !eliasHere(s)) return false;
      if (s.house.repair < 0) {
        if (s.money.eur < B.cost.repair) return false;
        s.money.eur -= B.cost.repair;
        s.house.repair = 0;
      }
      s.house.repair = Math.min(1, s.house.repair + 1 / B.repairClicks);
      return true;
    case 'print': {
      let ok = false;
      for (let i = 0; i < (a.n ?? 1); i++) ok = printClick(s) || ok;
      if (ok) count(s, 'print');
      return ok;
    }
    case 'order': {
      const w = s.writers.list.find((x) => x.id === a.id);
      if (!w || w.status !== 'active' || w.orders >= B.writer.maxOrders) return false;
      w.orders++;
      return true;
    }
    case 'write': {
      const ok = writeClick(s);
      if (ok) count(s, 'write');
      return ok;
    }
    case 'whip':
      return whipClick(s);
    case 'accept':
      return acceptDeal(s);
    case 'compute':
    case 'grow': {
      // Un seul bouton à l'écran : l'un ou l'autre rapproche le retour du courant.
      const ok = a.type === 'grow' ? growClick(s) : pushClick(s);
      if (ok) {
        shorten(s, 'panne');
        work(s, 'compute', s.machine.push);
      }
      return ok;
    }
    case 'fire': {
      const w = s.writers.list.find((x) => x.id === a.id);
      if (!w || !present(w)) return false;
      w.status = 'fired';
      count(s, 'fire');
      return true;
    }
    case 'buy': {
      const d = TECH_BY_ID[a.id];
      if (!d || !available(s, d)) return false;
      const c = d.cost(s);
      if (!canAfford(s, c)) return false;
      const n = s.tech.owned[d.id] ?? 0;
      const before = potential(s);
      s.money.eur -= c.eur;
      s.tech.owned[d.id] = n + 1;
      const g = BUY_GESTURE[d.id];
      if (g) count(s, g);
      if (n === 0) {
        s.events.novelties.push(s.time.play);
        s.events.fired['buy.' + d.id] = s.time.play;
      }
      d.apply(s, log, n);
      famed(s, d.id);
      engage(s, d.id, before);
      setRepeat(s, d.id);
      catchUp(s, d.id);
      // Un achat répétable n'annonce que le premier exemplaire (sauf les niveaux numérotés).
      const say = d.okWhen ? d.okWhen(n) : n === 0 || d.okKey?.includes('IE18');
      if (d.okKey && say) log(d.okKey, { n: n + 1, ...(d.okVars?.(s, n) ?? {}) });
      return true;
    }
    case 'price':
      s.market.price = Math.min(B.price.max, Math.max(B.price.min, Math.round((s.market.price + Math.sign(a.delta) * priceStep(s.market.price, a.delta)) * 2) / 2));
      count(s, 'price');
      if (a.delta < 0) shorten(s, 'ia');
      return true;
    case 'sellHouse':
      return sellHouse(s);
    case 'pilon': {
      const ok = pilon(s) > 0;
      if (ok) count(s, 'pilon');
      return ok;
    }
    case 'answer':
      return answer(s, a.yes);
    case 'reply':
      return reply(s, a.n);
    case 'openDoor':
      return openDoor(s);
    case 'refuse':
      return refuse(s);
  }
}
