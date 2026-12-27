/**
 * Contamination et éveil (02 §4.5, §9.3, §11.1) : χ, Ω, contamination d'Élias, Témoignage.
 * Tout est caché ; seuls Élias et la Spectrographie (AS-14) en disent quelque chose.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { capacity } from './compute';

export function chiOf(lambda: number, omega: number): number {
  if (lambda < B.chi.from) return 0;
  return Math.min(B.chi.max, B.chi.k * lambda * (1 - Math.exp(-omega / B.chi.omegaScale)));
}

/** Témoignage : volumes vraiment humains conservés (archives non contaminées). */
export function testimony(s: RO): number {
  const vol = B.wordsPerBook;
  return Math.max(0, (s.corpus.Hread - s.corpus.Hreadfake) / vol);
}

export function omegaRate(s: RO): number {
  const h = s.hidden;
  let r = h.Lambda < B.omega.from ? 0 : B.omega.k * capacity(s) * (h.Lambda - B.omega.from) * (1 + B.omega.phi * h.Phi);
  if ((s.tech.owned.AS17 ?? 0) > 0) r *= B.escape.as17.mult;
  // Garde-fou de durée : en phase 3, passé la 49e minute de jeu, Ω monte vite,
  // pour que la quête de l'extérieur commence avant la 55e minute et que la partie tienne en une heure.
  if (s.meta.phaseAt.phase3 !== undefined && s.time.play > B.omega.guardAt) r += B.omega.guard;
  // 24/12 : l'ultime modèle regarde dehors.
  if (s.meta.phaseAt.phase3 !== undefined && s.machine.v > B.machine.models) r += B.omega.last;
  return r;
}

export const contaminationSystem: System = (s: GameState, ctx) => {
  const h = s.hidden;
  const dt = ctx.dt;
  h.Omega += omegaRate(s) * dt;
  h.chi = chiOf(h.Lambda, h.Omega);
  // Élias lit des livres Hélios le soir, dès Ω ≥ 40 (02 §9.3).
  if (s.staff.elias && h.Omega >= 40) h.eliasChi = Math.min(1, h.eliasChi + Math.max(0, h.chi - h.eliasChi) * 0.01 * dt + 0.0005 * dt);
  h.Tem = testimony(s);
  if (h.Tem > h.TemMax) h.TemMax = h.Tem;
  if (h.chi >= 0.3) ctx.flows.elias.push({ key: 'perso.elias.garde.tas' });
};
