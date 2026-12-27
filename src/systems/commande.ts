/**
 * La grosse commande (27/12, A1) : un client veut un énorme tirage en trente secondes. On accepte ou on laisse passer.
 * Acceptée, il faut marteler : Imprimer, puis Calculer dès que nos IA écrivent. Livrée, elle paie une grosse prime ;
 * ratée, on rembourse, même si la caisse n'y suffit pas. Tranche : s.deal.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { rand } from '../core/rng';
import { inRed, pace } from './money';
import { pressKappa } from './market';
import { chatting } from './chat';
import { remembering } from './souvenir';

const D = B.deal;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** Une commande est proposée ou en cours : les crises et la demande d'Hélios attendent. */
export function dealing(s: RO): boolean {
  return s.deal.kind !== null;
}

/** On imprime pour le client. */
export function delivering(s: RO): boolean {
  return s.deal.kind === 'run';
}

/** Deux chiffres ronds : 124 000 donne 120 000. */
function round(n: number): number {
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1);
  return Math.round(n / unit) * unit;
}

export function acceptDeal(s: GameState): boolean {
  const d = s.deal;
  if (d.kind !== 'offer') return false;
  d.kind = 'run';
  d.done = 0;
  d.end = s.time.play + D.last;
  return true;
}

/** Un clic sur le bouton à marteler : il compte double, l'élan pris. */
export function work(s: GameState, gesture: 'print' | 'compute', elan: number): void {
  if (!delivering(s) || (gesture === 'compute') !== has(s, 'AS03')) return;
  s.deal.done = Math.min(1, s.deal.done + (1 + elan) / D.clicks);
}

function close(s: GameState): void {
  s.deal.kind = null;
  s.deal.next = s.time.play + D.every[0] + rand(s.rng) * (D.every[1] - D.every[0]);
}

export const dealSystem: System = (s, ctx) => {
  const d = s.deal;
  const now = s.time.play;
  if (s.escape.ask >= 0) {
    d.kind = null;
    return;
  }
  if (d.kind === 'run') {
    if (d.done >= 1) {
      ctx.flows.eur += d.prize;
      ctx.log('commande.livree');
      close(s);
    } else if (now >= d.end) {
      ctx.flows.eur -= d.stake;
      ctx.log('commande.ratee');
      close(s);
    }
    return;
  }
  if (d.kind === 'offer') {
    if (now >= d.end) close(s);
    return;
  }
  if (s.press.level < 2) return;
  if (d.next < 0) d.next = now + D.first;
  if (now < d.next || s.crisis.kind || inRed(s) || remembering(s) || chatting(s) || s.machine.v > B.machine.models) return;
  d.kind = 'offer';
  d.end = now + D.wait;
  d.done = 0;
  d.copies = round(pressKappa(s) * D.last * D.size);
  d.prize = round(pace(s) * D.prize);
  d.stake = round(pace(s) * D.stake);
};
