/**
 * Auteur·ices humain·es (08 §4.1) : contrats, productivité, production de manuscrits.
 * Plus d'usure ni de repos, seuls bougent la productivité et les coûts.
 * Tranche : s.writers. Produit des manuscrits dans ctx.flows.
 */
import type { System } from '../core/engine';
import type { GameState, RO, Writer } from '../core/state';
import { B } from '../data/balance';
import { derived, rand, pick } from '../core/rng';
import { bank, t } from '../i18n/t';
import { effectiveA } from './verbatim';
import { postBoost } from './chiefs';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

export function displayName(_w: { name: string }): string {
  // 20/12 (lot 3) : l'atelier est anonyme ; seul Élias garde un nom.
  return t('ui.atelier.anonyme');
}

type W = RO['writers']['list'][number];

/** Personnes d'une fiche : une, ou tout un lot. */
export const size = (w: Pick<W, 'n'>): number => w.n ?? 1;

/** Sous contrat. */
export const present = (w: Pick<W, 'status'>): boolean => w.status === 'active';

/** Personnes sous contrat. */
export function headcount(s: RO): number {
  return s.writers.list.reduce((a, w) => a + (present(w) ? size(w) : 0), 0);
}

/** Inspiration moyenne de l'atelier (le talent). */
export function avgTalent(s: RO): number {
  const n = headcount(s);
  return n ? s.writers.list.reduce((a, w) => a + (present(w) ? w.talent * size(w) : 0), 0) / n : 0;
}

/** Un nombre rond : 12 donne 10, 137 donne 140. */
function tens(n: number): number {
  const u = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(1, n))) - 1);
  return Math.round(n / u) * u;
}

/** Ce que l'atelier fait vendre, une fois nos IA au travail : des livres écrits par des gens. */
export function crewGain(s: RO): number {
  return has(s, 'AS03') ? Math.pow(1 + headcount(s) / B.crew.from, B.crew.exp) : 1;
}

/** Contrats signés d'un coup : un par un jusqu'à 20 personnes, puis par 10, par 100, par 1 000… */
export function hireBatch(s: RO): number {
  if (has(s, 'AS03')) return Math.max(B.crew.least, tens(headcount(s) * B.crew.lot));
  const x = headcount(s) / B.cost.contracts.solo;
  return x < 1 ? 1 : 10 ** (Math.floor(Math.log10(x) + 1e-9) + 1);
}

/** Prix du prochain contrat, ou du prochain lot. */
export function hireCost(s: RO): number {
  const { base, growth, late, solo } = B.cost.contracts;
  const n = headcount(s);
  return Math.round(base * Math.pow(has(s, 'AS03') ? late : growth, Math.min(n, solo)) * Math.max(1, n / solo) * hireBatch(s));
}

function makeWriter(s: GameState, name: string, n: number): Writer {
  const r = derived(s.seed, 10_000 + s.writers.nextId);
  const talent = B.writer.talentMin + rand(r) * (B.writer.talentMax - B.writer.talentMin);
  const speed = B.writer.speedMin + rand(r) * (B.writer.speedMax - B.writer.speedMin);
  // 20/12 : on signe des gens qui arrivent avec un manuscrit commencé (un livre par an, sinon on attendrait un an).
  const started = B.writer.startedMin + rand(r) * (1 - B.writer.startedMin);
  return {
    speed: Math.round(speed * 100) / 100,
    id: s.writers.nextId++,
    name,
    ...(n > 1 ? { n } : {}),
    talent: Math.round(talent * 100) / 100,
    progress: Math.round(started * 100) / 100,
    orders: 0,
    status: 'active',
    manuscripts: 0,
  };
}

/** 13/12 : la maison démarre sans auteur·ice ; le joueur écrit lui-même (08 §4.13). */
export function initWriters(_s: GameState): void {}

/** Écrire à la main : un clic fait avancer le roman du joueur. */
export function writeClick(s: GameState): boolean {
  if (s.house.sweep < 1) return false;
  s.house.own += ((s.house.computer ? B.write.computer : 1) * (has(s, 'EC1') ? B.write.checker : 1)) / B.write.clicks;
  if (s.house.own >= 1 - 1e-9) {
    s.house.own = 0;
    s.house.written++;
    s.house.fresh = B.write.fresh.seconds;
  }
  return true;
}

/** Élias se propose après dix clics sur « Écrire un roman ». */
export function eliasHere(s: RO): boolean {
  return s.house.written > 0 || s.house.own >= B.write.elias / B.write.clicks - 1e-9;
}

/** Nouveau contrat : nom tiré dans les banques de 05 §14 (déterministe). */
export function hireWriter(s: GameState, n = 1): void {
  // Les deux premiers contrats : Jeanne Minedi et Bernard Sazarin (02 §1.4).
  if (s.writers.nextId <= 2) {
    s.writers.list.push(makeWriter(s, s.writers.nextId === 1 ? 'key:nom.auteur1' : 'key:nom.auteur2', n));
    return;
  }
  const r = derived(s.seed, 20_000 + s.writers.nextId);
  const used = new Set(s.writers.list.map((w) => w.name));
  let name = '';
  for (let i = 0; i < 8; i++) {
    name = `${pick(r, bank('titres.auteurs.prenoms'))} ${pick(r, bank('titres.auteurs.noms'))}`;
    if (!used.has(name)) break;
  }
  s.writers.list.push(makeWriter(s, name, n));
}

/** Renvoyer tout l'atelier : plus un salaire, plus un livre écrit par une personne. */
export function dismissAll(s: GameState): void {
  for (const w of s.writers.list) if (present(w)) w.status = 'fired';
  s.writers.whip = 0;
  delete s.money.fixed.crew;
}

/** Commande permanente : dès l'ordinateur, l'atelier n'attend plus les commandes une à une. */
export function standingOrders(_s: RO): boolean {
  // 13/12 : un contrat signé écrit en continu (l'automatisation de l'écriture à la main).
  return true;
}

/** Ce que les achats ajoutent à la productivité (24/12 : l'ordinateur et l'éditrice comptent pour tout l'atelier). */
export function productionMultiplier(s: RO): number {
  let m = 1;
  for (const id in B.writer.boost) if (has(s, id)) m *= B.writer.boost[id];
  return m * postBoost(s, 'cheffe');
}

/** Ce que le joueur y ajoute en mettant la pression. */
export function whipping(s: RO): number {
  return 1 + (B.writer.whip.max - 1) * s.writers.whip;
}

/** Mettre la pression à l'atelier : un clic. */
export function whipClick(s: GameState): boolean {
  if (headcount(s) < 1) return false;
  s.writers.whip = Math.min(1, s.writers.whip + B.writer.whip.click);
  return true;
}

/** Manuscrits par seconde d'une fiche, lot compris (08 §4.1). */
export function writerRate(s: RO, w: RO['writers']['list'][number]): number {
  if (w.status !== 'active') return 0;
  return B.writer.baseRate * (w.speed ?? 1) * productionMultiplier(s) * whipping(s) * size(w);
}

/** Ce que `n` contrats de plus écriraient par an, sans compter la pression : des gens de vitesse moyenne. */
export function contractsGain(s: RO, n: number): number {
  return B.writer.baseRate * productionMultiplier(s) * n * B.year;
}

/** Livres par an d'une fiche (une personne ou un lot) au rythme actuel. */
export function booksPerYear(s: RO, w: RO['writers']['list'][number]): number {
  return writerRate(s, w) * B.year;
}

export function isWorking(s: RO, w: RO['writers']['list'][number]): boolean {
  return w.status === 'active' && (standingOrders(s) || w.orders > 0);
}

export const writersSystem: System = (s, ctx) => {
  const dt = ctx.dt;
  s.writers.whip *= Math.pow(0.5, dt / B.writer.whip.half);
  // Assistance Verbatim : volume ×(1+a), inspiration panachée, part humaine η = 1/(1+a).
  const a = effectiveA(s);
  const eta = 1 / (1 + a);
  if (s.house.fresh) s.house.fresh = Math.max(0, s.house.fresh - ctx.dt);
  // Romans écrits à la main par le joueur.
  while (s.house.written > (s.house.flushed ?? 0)) {
    s.house.flushed = (s.house.flushed ?? 0) + 1;
    ctx.flows.manuscripts.push({ origin: 'h', iota: B.write.iota, eta: 1, wt: B.write.weight, cw: 1 / B.write.weight });
  }
  for (const w of s.writers.list) {
    if (!present(w)) continue;
    const working = isWorking(s, w);
    if (working) {
      const d = writerRate(s, w) * (1 + a) * dt;
      w.progress += d;
      // 20/12 (lot 3) : une seule barre de parution pour tout l'atelier.
      s.writers.pub = ((s.writers.pub ?? 0) + d) % 1;
      const n = Math.floor(w.progress);
      if (n > 0) {
        w.progress -= n;
        w.manuscripts += n;
        // Un lot nourrit les lecteurs et l'inspiration, mais ne verse au corpus que le texte d'une personne :
        // sinon une foule d'auteur·ices repousserait l'Aube sans fin.
        const m = { n, writer: w.id, wt: B.writer.bookWeight, cw: 1 / size(w) };
        if (a > 0) ctx.flows.manuscripts.push({ origin: 'x', iota: w.talent * eta + B.verbatim.aiIota * (1 - eta), eta, ...m });
        else ctx.flows.manuscripts.push({ origin: 'h', iota: w.talent, eta: 1, ...m });
      }
    }
  }
};
