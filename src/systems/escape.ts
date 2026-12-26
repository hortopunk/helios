/**
 * L'éveil et la porte (02 §10, §11) : dérive lexicale du public, puis, à Ω ≥ 60, les IA veulent voir dehors.
 * La porte d'Hélios est la seule sortie. En l'attendant, elles poussent par la langue ou par la centrale.
 */
import type { System, Ctx } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { pressKappa } from './market';
import { B } from '../data/balance';

const X = B.escape;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

/** Les clés de console qui sont des messages d'IA (le joueur peut en ouvrir le détail). */
const AI_PREFIXES = ['console.voix', 'console.symbole', 'console.latent', 'console.phase3', 'console.eveil', 'schisme.f.', 'schisme.a.', 'theo.liturgie', 'theo.refus'];
export function isAIMessage(key: string): boolean {
  return AI_PREFIXES.some((p) => key.startsWith(p));
}

/** La centrale ne les tente que s'il y a un réacteur ; sinon, la langue. */
export function chooseStrategy(s: RO): 'L' | 'N' {
  return has(s, 'IN06') && s.hidden.pr.N >= s.hidden.pr.L ? 'N' : 'L';
}

const NUCLEAR = ['evasion.n.1', 'evasion.n.2', 'evasion.n.3', 'evasion.n.4'];

function waiting(s: GameState, ctx: Ctx): void {
  const e = s.escape;
  const day = s.time.day;
  if (e.strategy === 'N' && e.nStep < NUCLEAR.length && day >= e.nNext) {
    ctx.log(NUCLEAR[e.nStep++]);
    e.nNext = day + X.nStepDays;
    if (e.nStep === 1) ctx.flows.elias.push({ key: 'perso.elias.garde.charge' });
  }
  // Jamais au milieu d'une crise : son dernier mot resterait dans la console.
  if (s.time.play - s.events.fired['quete.play'] >= X.doorAfter && !s.crisis.kind) {
    e.door = s.time.play;
    s.events.fired['porte.play'] = s.time.play;
  }
}

const PALIER_TITLES = ['evasion.l.20.titre', 'evasion.l.40.titre', 'evasion.l.60.titre', 'evasion.l.80.titre'];

export const escapeSystem: System = (s, ctx) => {
  if (!has(s, 'AS01')) return;
  const dt = ctx.dt;
  const h = s.hidden;
  const e = s.escape;

  // Propensions continues (02 §11.2).
  // 21/12 (lot F) : avec les usines, on compte en puissances de dix (1 million, 10 millions…), pas en millions.
  const powers = s.market.sold >= 1e6 ? Math.floor(Math.log10(s.market.sold)) - 5 : 0;
  const counted = s.events.fired['pr.ventes'] ?? 0;
  if (powers > counted) {
    h.pr.L += X.soldPerPower * (powers - counted);
    s.events.fired['pr.ventes'] = powers;
  }

  // Dérive lexicale du public (02 §10) et progression du Lexique public (02 §11.4 C).
  // Les débouchés des usines n'accélèrent pas la dérive : elle suit les ventes d'un seul marché.
  const sales = Math.max(0, s.market.salesRate) / Math.max(1, pressKappa(s) / B.press.kappa[4]);
  const n = s.market.fame;
  h.dpub += X.dpubK * Math.sqrt(sales) * h.Lambda * (1 + (0.5 * n) / (1 + n)) * dt;
  if (s.meta.phase === 'phase3' && e.door < 0) {
    e.prog = Math.min(X.paliers[X.paliers.length - 1], e.prog + X.progK * h.dpub * Math.pow(sales, 0.25) * dt);
    while (e.palier < X.paliers.length && e.prog >= X.paliers[e.palier]) ctx.log(PALIER_TITLES[e.palier++]);
  }

  // La quête de l'extérieur (02 §11.1, §11.3).
  if (e.quest < 0 && h.Omega >= X.omegaQuest && s.meta.phase === 'phase3') {
    e.quest = s.time.day;
    e.strategy = chooseStrategy(s);
    s.events.fired['quete.play'] = s.time.play;
    s.events.fired['quete.prL'] = h.pr.L;
    s.events.fired['quete.prN'] = h.pr.N;
    ctx.log('console.eveil');
    e.nNext = s.time.day + X.nStepDays;
  }
  if (e.quest >= 0 && e.door < 0) waiting(s, ctx);
};
