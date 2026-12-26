/**
 * Les crises (24/12, étape 5) : la panne de courant, les IA qui n'achètent plus. Plus de grève.
 * Une ligne de console les annonce quinze secondes avant ; puis les ventes s'arrêtent presque, de dix à trente secondes.
 * Les charges, elles, continuent. Tranche : s.crisis.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { rand } from '../core/rng';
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

/** Ce qui reste des ventes : presque rien pendant une crise, de moins en moins dans le rouge. */
export function salesLeft(s: RO): number {
  const left = !cutting(s) ? 1 : cutting(s, 'ia') ? Math.max(C.cut, humanShare(s)) : C.cut;
  return left * s.money.trust;
}

/** Ce qui peut s'arrêter : les serveurs, puis les acheteuses. */
export function possible(s: RO): Crisis[] {
  const can: Record<Crisis, boolean> = {
    panne: has(s, 'AS01'),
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
  // Une fois la porte là, l'histoire se termine sans elles.
  if (s.escape.door >= 0) {
    c.kind = null;
    return;
  }
  if (c.kind) {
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
  if (now < c.next || inRed(s) || remembering(s)) return;
  const seen = (k: Crisis) => c.seen[k] ?? 0;
  const kind = can.reduce((a, b) => (seen(b) <= seen(a) ? b : a));
  c.kind = kind;
  c.seen[kind] = seen(kind) + 1;
  c.at = now + C.warn;
  c.end = c.at + C.last[0] + rand(s.rng) * (C.last[1] - C.last[0]);
  ctx.log(`crise.${kind}.annonce.${1 + ((seen(kind) - 1) % SIGNS[kind])}`);
};
