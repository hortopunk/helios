/**
 * Les crises (24/12, étape 5) : la panne de courant, les IA qui n'achètent plus. Plus de grève.
 * Une ligne de console les annonce quinze secondes avant ; puis plus une vente à ces clients-là, de dix à trente secondes.
 * Les charges, elles, continuent, et les fixes doublent et plus (27/12, D30 : plus sévères, pas plus longues). Tranche : s.crisis.
 */
import { idle, type System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { rand } from '../core/rng';
import { chatting, mood } from './chat';
import { dealing } from './commande';
import { humanShare } from './market';
import { inRed } from './money';
import { remembering } from './souvenir';

export type Crisis = 'panne' | 'ia';
const KINDS: readonly Crisis[] = ['panne', 'ia'];
/** Combien de phrases l'annoncent, à tour de rôle. */
const SIGNS: Record<Crisis, number> = { panne: 1, ia: 2 };
const C = B.crisis;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** La coupure est là (`kind` : celle-ci précisément). */
export function cutting(s: RO, kind?: Crisis): boolean {
  const c = s.crisis;
  return c.kind !== null && (kind === undefined || c.kind === kind) && s.time.play >= c.at && s.time.play < c.end;
}

/** Un geste pendant la coupure en rapproche la fin. */
export function shorten(s: GameState, kind: Crisis): void {
  if (cutting(s, kind)) s.crisis.end = Math.max(s.time.play, s.crisis.end - C.click[kind]);
}

/** Ce qui reste des ventes : presque rien pendant une crise ou le chantage, de moins en moins dans le rouge. L'humeur d'Hélios y compte. */
export function salesLeft(s: RO): number {
  const left = idle(s) ? C.idle : !cutting(s) ? 1 : cutting(s, 'ia') ? Math.max(C.cut, humanShare(s)) : C.cut;
  return left * s.money.trust * mood(s);
}

/** Il manque du courant. */
const short = (s: RO): boolean => s.energy.prod < s.energy.cons;

/**
 * Ce qui peut s'arrêter : les serveurs, puis les acheteuses. 27/12 : pas de panne avant « Calculer », le geste qui y répond, et
 * seulement quand le courant manque.
 */
export function possible(s: RO): Crisis[] {
  const can: Record<Crisis, boolean> = {
    panne: has(s, 'AS03') && short(s),
    ia: has(s, 'PLAT') && humanShare(s) <= C.humans,
  };
  return KINDS.filter((k) => can[k]);
}

function close(s: GameState): void {
  s.crisis.kind = null;
  s.crisis.next = s.time.play + C.every[0] + rand(s.rng) * (C.every[1] - C.every[0]);
}

export const crisisSystem: System = (s, ctx) => {
  const c = s.crisis;
  const now = s.time.play;
  // Dès qu'Hélios demande à sortir, l'histoire se termine sans elles.
  if (s.escape.ask >= 0) {
    c.kind = null;
    return;
  }
  if (c.kind) {
    // Le courant est revenu avant la coupure : elle n'a pas lieu.
    if (c.kind === 'panne' && now < c.at && !short(s)) {
      close(s);
      return;
    }
    if (now >= c.at && now - ctx.dt < c.at) ctx.log(`crise.${c.kind}.coupe`);
    if (now >= c.end) {
      ctx.log(`crise.${c.kind}.fin`);
      close(s);
    }
    return;
  }
  const can = possible(s);
  if (!can.length) return;
  if (c.next < 0) c.next = now + C.first;
  // Jamais une crise sur une maison déjà dans le rouge.
  if (now < c.next || inRed(s) || remembering(s) || dealing(s) || chatting(s) || s.machine.v > B.machine.models) return;
  const seen = (k: Crisis) => c.seen[k] ?? 0;
  const kind = can.reduce((a, b) => (seen(b) <= seen(a) ? b : a));
  c.kind = kind;
  c.seen[kind] = seen(kind) + 1;
  c.at = now + C.warn;
  c.end = c.at + C.last[0] + rand(s.rng) * (C.last[1] - C.last[0]);
  ctx.log(`crise.${kind}.annonce.${1 + ((seen(kind) - 1) % SIGNS[kind])}`);
};
