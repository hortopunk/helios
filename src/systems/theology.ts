/**
 * Théologie du Faisceau (02 §4.4, §8) : ferveur Φ, fêtes anniversaires de l'Aube,
 * fragments liturgiques. Φ ne s'affiche jamais. 24/12 : les six décrets ont laissé la place aux crises (crisis.ts).
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import type { LogLine } from '../core/bus';
import { B } from '../data/balance';
import { formatShortDate } from '../core/calendar';
import { rand } from '../core/rng';

const T = B.theo;

export const LITURGY = ['theo.liturgie.1', 'theo.liturgie.2', 'theo.liturgie.3', 'theo.liturgie.4', 'theo.liturgie.5', 'theo.liturgie.6', 'theo.liturgie.7'] as const;

export function feasting(s: RO): boolean {
  // Après la Fin 1, l'anniversaire devient la Fête du Faisceau : on ne refuse plus rien.
  return !s.ending.welcomed && s.theo.feastUntil >= 0 && s.time.day < s.theo.feastUntil;
}

/** Fête du Faisceau (Fin 1) : production ×2 pendant les jours de fête. */
export function festival(s: RO): boolean {
  return s.ending.welcomed && s.theo.feastUntil >= 0 && s.time.day < s.theo.feastUntil;
}

/** dΦ/dt par jour (02 §8.1), hors archives brûlées (comptées au moment du feu). */
export function phiRate(s: RO): number {
  const h = s.hidden;
  if (h.aube < 0) return 0;
  return T.lambdaK * h.Lambda * (1 + h.rad.F + h.rad.A);
}

export type Refusal = { key: string; vars?: LogLine['vars'] };

type GuardAction = { type: 'buy'; id: string } | { type: string };

function feastRefusal(s: RO): Refusal {
  const t = s.theo;
  return t.feasts <= 1
    ? { key: 'theo.refus.premier', vars: { date_sacree: formatShortDate(s.hidden.aube) } }
    : { key: 'theo.refus.annuel', vars: { date_concile: formatShortDate(t.axe) } };
}

/** Tâches commerciales refusées pendant la fête : lancer une campagne. */
function commercial(a: GuardAction): boolean {
  if (a.type === 'buy') return (a as { id: string }).id === 'IE18';
  return false;
}

/** Sans effet de bord : l'action serait-elle refusée ? (pour les chef·fes et le simulateur). */
export function wouldRefuse(s: RO, a: GuardAction): boolean {
  return feasting(s) && commercial(a);
}

/** Garde d'une action : le refus à afficher, ou null. */
export function theoGuard(s: GameState, a: GuardAction): Refusal | null {
  if (!wouldRefuse(s, a)) return null;
  noteRefusal(s);
  return feastRefusal(s);
}

function noteRefusal(s: GameState): void {
  s.theo.refusals++;
  if (s.staff.elias && !s.events.eliasSaid['perso.elias.garde.refus'] && !s.events.eliasQueue.some((q) => q.key === 'perso.elias.garde.refus')) {
    s.events.eliasQueue.push({ key: 'perso.elias.garde.refus' });
  }
}

export const theologySystem: System = (s, ctx) => {
  const h = s.hidden;
  const t = s.theo;
  if (h.aube < 0) return;
  const dt = ctx.dt;
  const day = s.time.day;

  h.Phi += phiRate(s) * dt;

  // Fêtes : chaque anniversaire de l'Aube, huit jours sans tâche commerciale.
  const next = h.aube + T.year * (t.feasts + 1);
  if (day >= next && t.feastUntil < next) {
    t.feasts++;
    t.feastUntil = next + T.feastDays;
    if (t.axe < 0) t.axe = Math.floor(next);
    if (s.ending.welcomed) ctx.log('fin.1.fete');
    else {
      const r = feastRefusal(s);
      noteRefusal(s);
      ctx.log(r.key, r.vars);
    }
  }
  if (!s.ending.welcomed && t.feastUntil >= 0 && day >= t.feastUntil && day - dt < t.feastUntil) ctx.log('theo.refus.fin');

  // Fragments liturgiques : rares, en phase 3, un toutes les 60 s au plus, chacun une fois.
  if (s.meta.phase === 'phase3' && h.Phi >= T.liturgy.phi && t.liturgy.length < LITURGY.length && s.time.play - t.lastLiturgy >= T.liturgy.gap) {
    if (rand(s.rng) < T.liturgy.perDay * dt) {
      const i = t.liturgy.length;
      t.liturgy.push(i);
      t.lastLiturgy = s.time.play;
      ctx.log(LITURGY[i]);
    }
  }
};
