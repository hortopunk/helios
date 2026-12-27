/**
 * Salle des serveurs (08 §4.3) et corpus (02 §4) : puces, agents, écriture des IA,
 * entraînement avec la règle des 20 mots par paramètre, époques, pureté Π, dérive Λ, l'Aube.
 * Tranches : s.machine, s.corpus, s.hidden (ρ, Π, Λ, l'Aube).
 */
import { idle, type System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { t } from '../i18n/t';
import { feasting, festival } from './theology';
import { memoryLeft } from './souvenir';
import { B } from '../data/balance';
import { growth } from './chat';
import { postBoost, postTokens } from './chiefs';

const M = B.machine;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

export function serversOpen(s: RO): boolean {
  return has(s, 'AS01');
}

/** Inspiration intrinsèque d'un modèle de P Md de paramètres. */
export function iotaA(P: number): number {
  return M.iotaMax * (1 - Math.exp(-P / M.iotaScale));
}

/** Facteur durable des livres rachetés (22/12) sur la qualité de ce qu'écrivent les IA maison. */
export function bookQuality(s: RO): number {
  return B.books.reduce((q, b) => (has(s, b.id) ? q * b.quality : q), 1);
}

/** Les tokens, comme le courant. Ce que la puissance de calcul produit, ce que les auteurs IA demandent (en puces), et les postes qu'HÉLIOS tient (27/12). */
export function tokenSupply(s: RO): number {
  return Math.max(0, s.machine.pu * s.machine.perf);
}
export function tokenNeed(s: RO): number {
  return Math.max(0, s.machine.agents) * (1 + postTokens(s));
}

/** Manuscrits par seconde écrits par les IA : le plus rare des deux commande, l'autre compte encore un peu. */
export function aiRate(s: RO): number {
  if (!has(s, 'AS03')) return 0;
  // Les postes se servent comme les auteurs : il reste à ceux-ci leur part des tokens.
  const a = tokenSupply(s) / (1 + postTokens(s));
  const b = Math.max(0, s.machine.agents);
  const both = Math.pow(Math.min(a, b), 1 - M.spare) * Math.pow(Math.max(a, b), M.spare);
  return M.perChip * both * (1 + (M.push.max - 1) * s.machine.push) * (festival(s) ? B.ending.feteMult : 1);
}

/** Calculer : un clic, et les IA écrivent plus vite un instant. */
export function pushClick(s: GameState): boolean {
  if (!has(s, 'AS03')) return false;
  s.machine.push = Math.min(1, s.machine.push + M.push.click);
  return true;
}

/** Un modèle est en train de grandir. */
export function growing(s: RO): boolean {
  return s.machine.training && s.machine.Ptarget > s.machine.P + 1e-12;
}

/** Agrandir le modèle : un clic, un centième du travail. */
export function growClick(s: GameState): boolean {
  if (!growing(s) || versionReady(s)) return false;
  s.machine.grown += growth(s) / M.grow.clicks;
  // 27/12 (A25) : l'élan continue, le joueur ne choisit pas quand le modèle grandit.
  s.machine.push = Math.min(1, s.machine.push + M.push.click);
  return true;
}

/** Le nom d'un modèle : HÉLIOS et son numéro, puis l'ultime. */
export function modelName(v: number): string {
  return v > M.models ? t('nom.modele.ultime') : t('nom.modele', { v });
}

/** Ce que les technologies ajoutent aux livres des IA (24/12 : chacune, dès l'achat). */
export function writingGain(s: RO): number {
  let g = 1;
  for (const id in M.writing) if (has(s, id)) g *= M.writing[id];
  return g;
}

/** Chaque modèle écrit bien plus vite que le précédent (24/12). `aiRate` règle le corpus ; ceci, ce qui se vend. */
export function aiSpeed(s: RO): number {
  return Math.pow(M.modelSpeed, s.machine.v - 1) * writingGain(s) * postBoost(s, 'cheffe') * postBoost(s, 'info') * memoryLeft(s);
}

export function aiBooks(s: RO): number {
  return aiRate(s) * aiSpeed(s);
}

/**
 * L'argent suit l'IA (24/12) : le public et ses canaux grandissent avec les livres des IA.
 * Les livres rachetés valent aussi avant elles : chaque rachat ouvre des ventes dès l'achat.
 */
export function reach(s: RO): number {
  return (1 + B.reach.k * Math.pow(aiBooks(s), B.reach.exp)) * bookQuality(s);
}

/** Lecture du modèle en cours, en Gmots/s : seul, il lui faut `grow.alone` secondes de jeu ; les clics font le reste. */
export function trainingRate(s: RO): number {
  if (!growing(s) || versionReady(s)) return 0;
  return (versionData(s) / M.grow.alone) * growth(s) * Math.min(1, s.machine.perf);
}

export function versionData(s: RO): number {
  return M.chinchilla * s.machine.Ptarget;
}

export function epochSize(s: RO): number {
  return versionData(s) / M.epochsPerVersion;
}

/** Capacité affichée (indice : 100 % = HÉLIOS-1). */
export function capacity(s: RO): number {
  return (iotaA(s.machine.P) / iotaA(M.P0)) * s.machine.capMult;
}

/** Stade de langue de la maison (journal, titres) : 02 §4.3. */
export function languageStage(lambda: number): 1 | 2 | 3 | 4 {
  return lambda < 0.15 ? 1 : lambda < 0.35 ? 2 : lambda < B.languageLost ? 3 : 4;
}

/** Fin d'époque : ρ_e, Π, Λ (02 §4.3). Fonction pure, testée. */
export function epochUpdate(Pi: number, Lambda: number, rhoE: number, cannibal: boolean): { Pi: number; Lambda: number } {
  const d = B.drift;
  const Pi2 = d.piKeep * Pi + d.piRho * rhoE;
  let L = Lambda + d.lambda * (1 - Pi2) ** 2 * (1 - Lambda) - d.heal * rhoE * Lambda;
  if (cannibal) L += d.cannibal;
  return { Pi: Pi2, Lambda: Math.min(1, Math.max(0, L)) };
}

function completeEpoch(s: GameState, ctx: Parameters<System>[1]): void {
  const m = s.machine;
  const h = s.hidden;
  const rhoE = m.epochRead > 0 ? m.epochHuman / m.epochRead : 1;
  const r = epochUpdate(h.Pi, h.Lambda, rhoE, has(s, 'AS06'));
  h.Pi = r.Pi;
  h.Lambda = r.Lambda;
  h.lastRhoE = rhoE;
  h.rhoBelieved = m.epochRead > 0 ? m.epochBelieved / m.epochRead : 1;
  // Écart entre la part humaine supposée et la vraie (critère de M6, simulateur).
  if (s.meta.phase === 'phase3') s.events.fired['ecart.max'] = Math.max(s.events.fired['ecart.max'] ?? 0, h.rhoBelieved - rhoE);
  m.epochs++;
  m.epochRead = 0;
  m.epochHuman = 0;
  m.epochBelieved = 0;
  if (h.aube >= 0) h.epochsSinceAube++;
  // Premier passage à chaque stade de langue (simulateur, journal de bord).
  const st = languageStage(h.Lambda);
  const f = s.events.fired;
  if (!f['stade.' + st]) {
    f['stade.' + st] = s.time.play;
    f['stade.' + st + '.epoque'] = m.epochs;
  }
  // Première époque presque sans humain (repère du simulateur : 02 §4.3, « sans humain »).
  if (rhoE < 0.05 && s.events.fired['sevrage.epoque'] === undefined) {
    s.events.fired['sevrage.epoque'] = m.epochs;
    s.events.fired['sevrage.play'] = s.time.play;
  }
  if (h.aube < 0 && rhoE < M.aubeRho) {
    h.aube = s.time.day;
    s.events.fired['aube.play'] = s.time.play;
    s.events.fired['aube.epoque'] = m.epochs;
    // Rien de visible ce jour-là (02 §4.4), sauf la ligne banale de compilation.
  }
}

/** 21/12 (lot D) : le modèle est lu en entier et attend d'être sorti. */
export function versionReady(s: RO): boolean {
  return serversOpen(s) && s.machine.Ptarget > s.machine.P + 1e-12 && s.machine.versionRead >= versionData(s);
}

export function completeVersion(s: GameState, log: (key: string, vars?: Record<string, string | number>) => void): void {
  const m = s.machine;
  const before = capacity(s);
  m.P = m.Ptarget;
  m.v++;
  m.capMult *= M.capPerVersion;
  m.versionRead = 0;
  m.grown = 0;
  const n = Math.max(0, Math.round((capacity(s) / before - 1) * 100));
  const st = languageStage(s.hidden.Lambda);
  log(st >= 4 ? 'console.epoque.stade4' : st >= 3 ? 'console.epoque.stade3' : 'console.epoque', { modele: modelName(m.v), n });
  speak(s, log);
}

/** Phrase du catalogue que le modèle réécrit d'abord, puis les suivantes (extraits journal.gNN). */
const VOICES = ['01', '04', '09', '07', '10', '08', '02', '05', '03', '06'];

/**
 * 22/12 : chaque nouveau modèle dit une phrase. La même revient, abîmée, à chaque stade de la langue ;
 * dans un même stade, le modèle passe à la suivante.
 */
function speak(s: GameState, log: (key: string, vars?: Record<string, string | number>) => void): void {
  const stage = s.ending.welcomed ? 5 : Math.max(2, languageStage(s.hidden.Lambda));
  const f = s.events.fired;
  const n = f['voix.' + stage] ?? 0;
  f['voix.' + stage] = n + 1;
  log('console.voix', { modele: modelName(s.machine.v), texte: `key:journal.g${VOICES[n % VOICES.length]}.s${stage}` });
}

export const computeSystem: System = (s, ctx) => {
  if (!serversOpen(s)) return;
  const m = s.machine;
  const dt = ctx.dt;
  m.push *= Math.pow(0.5, dt / M.push.half);
  // Fête de l'Aube, ou grève du chantage : ni écriture des IA ni entraînement (02 §4.4).
  if (feasting(s) || idle(s)) {
    m.aiRate = 0;
    m.T = 0;
    return;
  }

  // Écriture des IA (agents déployés).
  const rate = aiRate(s);
  const speed = aiSpeed(s);
  m.aiRate = rate * speed;
  m.aiCredit += rate * dt;
  const n = Math.floor(m.aiCredit);
  if (n > 0) {
    m.aiCredit -= n;
    ctx.flows.manuscripts.push({ origin: 'i', iota: iotaA(m.P) * bookQuality(s), eta: 0, n: Math.round(n * speed), wt: 1 / speed });
  }

  // Entraînement : le prélèvement lit d'abord l'humain (02 §4.2).
  const T = trainingRate(s);
  m.T = T;
  // Les clics comptent même une fête ou une panne : c'est le joueur qui pousse.
  let want = growing(s) ? Math.min(T * dt + m.grown * versionData(s), Math.max(0, versionData(s) - m.versionRead)) : 0;
  m.grown = 0;
  if (want <= 0) return;
  const xH = Math.min(want, s.corpus.Hnew);
  // Le texte « humain » contient une part synthétique cachée (Tas, humains contaminés : 02 §4.5).
  const fakeShare = s.corpus.Hnew > 0 ? Math.min(1, s.corpus.Hfake / s.corpus.Hnew) : 0;
  const xFake = xH * fakeShare;
  s.corpus.Hnew -= xH;
  s.corpus.Hfake = Math.max(0, s.corpus.Hfake - xFake);
  s.corpus.Hread += xH;
  s.corpus.Hreadfake += xFake;
  want -= xH;
  let xS = 0;
  let again = 0;
  // Tant que les IA ne lisent pas leurs propres livres, elles relisent ceux des humains ; la langue tient.
  if (want > 0) {
    if (has(s, 'AS06')) xS = want;
    else again = want;
  }
  const c = s.corpus;
  if (c.Hnew <= 1e-9) {
    if (c.emptySince < 0) c.emptySince = s.time.day;
  } else if (c.Hnew > 1e-6) c.emptySince = -1;
  const read = xH + xS + again;
  if (read <= 0) return;
  m.versionRead += read;
  m.epochRead += read;
  m.epochHuman += xH - xFake + again;
  m.epochBelieved += xH + again;
  const ep = epochSize(s);
  while (m.epochRead >= ep && ep > 0) {
    // L'excédent passe à l'époque suivante, avec la même part humaine.
    const extra = m.epochRead - ep;
    const share = m.epochRead > 0 ? m.epochHuman / m.epochRead : 0;
    const shareB = m.epochRead > 0 ? m.epochBelieved / m.epochRead : 0;
    m.epochRead = ep;
    m.epochHuman = Math.min(m.epochHuman, ep);
    m.epochBelieved = Math.min(m.epochBelieved, ep);
    completeEpoch(s, ctx);
    m.epochRead = extra;
    m.epochHuman = extra * share;
    m.epochBelieved = extra * shareB;
  }
  // 21/12 (lot D) : plus de sortie automatique ; le joueur sort le modèle.
};
