/**
 * Événements de la maison : tutoriel, jalons, déblocages, projets ponctuels (03 A.4),
 * voix humaines (05 §5), file des répliques d'Élias (02 §9.2), passage des phases.
 * Tranches : s.house, s.events, s.meta.
 */
import { AUTOS, autoUnlocked } from './autos';
import type { System } from '../core/engine';
import type { GameState, Phase, RO } from '../core/state';
import { B } from '../data/balance';
import { byHuman } from './chiefs';
import { TECHS } from '../tech/registry';
import { offered, refreshOffer } from '../tech/offer';
import { formatDuration, formatShortDate } from '../core/calendar';
import { pick, rand } from '../core/rng';
import { eliasHere } from './writers';
import { languageStage, modelName, versionReady, serversOpen } from './compute';
import type { Ctx } from '../core/engine';

const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;
const MILESTONES = [10, 50, 100, 250, 1000, 10_000, 100_000, 1_000_000, 10_000_000];

function once(s: GameState, id: string): boolean {
  if (s.events.fired[id]) return false;
  s.events.fired[id] = Math.max(1e-6, s.time.play);
  return true;
}

function novelty(s: GameState, id: string): boolean {
  if (!once(s, 'nv.' + id)) return false;
  s.events.novelties.push(s.time.play);
  return true;
}

function setPhase(s: GameState, p: Phase): void {
  if (s.meta.phase === p) return;
  s.meta.phase = p;
  s.meta.phaseAt[p] = s.time.play;
  s.events.novelties.push(s.time.play);
}

const MANIP = ['perso.elias.manip.1', 'perso.elias.manip.2', 'perso.elias.manip.3'];

/** Répliques d'Élias liées à ce que font les IA à l'instant : dites plus tard, elles n'auraient plus de sens. */
const URGENT = ['perso.elias.garde.charge'];

export const eventsSystem: System = (s, ctx) => {
  const dt = ctx.dt;
  const h = s.house;

  // ── Tutoriel de l'acte 0 ──
  // 20/12 : le balayage dure 3 s ; la réparation avance seule, lentement, et chaque clic l'accélère.
  if (h.sweep >= 0 && h.sweep < 1) {
    h.sweep = Math.min(1, h.sweep + dt / B.sweepSeconds);
    if (h.sweep >= 1) ctx.log('projet.balayer.ok');
  }
  if (h.repair >= 0 && h.repair < 1) h.repair = Math.min(1, h.repair + dt / B.repairSeconds);
  // 24/12 : au dixième clic sur Écrire, Élias propose de réparer la presse.
  if (eliasHere(s) && once(s, 'elias.arrive')) {
    novelty(s, 'reparer');
  }
  if (h.repair >= 1 && s.press.level < 1) {
    s.press.level = 1;
    ctx.log('projet.reparer.ok');
    novelty(s, 'presse');
  }
  if (s.market.printed >= 1 && once(s, 'premier.livre')) {
    ctx.log('perso.elias.02');
    novelty(s, 'livre');
  }
  // Révélation progressive de l'acte 0 : chaque commande ouvre un réglage de plus.
  if (s.writers.list.some((w) => w.orders > 0 || w.manuscripts > 0)) novelty(s, 'commande');
  if (s.writers.list.some((w) => w.manuscripts > 0)) novelty(s, 'pression');
  if (s.market.sold >= 1) novelty(s, 'prix');
  if (s.catalog.count >= B.catalog.caveTitles + 3) novelty(s, 'catalogue');

  // ── Jalons de livres imprimés ──
  for (const n of MILESTONES) {
    if (s.market.printed >= n && once(s, 'jalon.' + n)) ctx.log(`console.jalon.${n}`, { temps: formatDuration(s.time.play) });
  }

  // ── Nouveautés : un élément qui apparaît ──
  if (!s.tech.offer || s.time.tick % 10 === 0) refreshOffer(s);
  for (const d of TECHS) {
    if (offered(s, d.id) && novelty(s, d.id)) {
      if (d.id === 'M04') ctx.log('console.debloque.embauche');
      if (d.id === 'IE18') ctx.log('console.debloque.matraquage');
    }
  }
  if (s.house.computer && once(s, 'insp.msg')) ctx.log('console.debloque.inspiration');
  // 19/12 : chaque automatisme s'annonce le jour où il se débloque.
  for (const au of AUTOS) {
    if (autoUnlocked(s, au.id) && (has(s, `A_${au.id}`) || offered(s, `A_${au.id}`)) && once(s, "auto." + au.id)) {
      ctx.log('console.auto.debloque', { nom: `key:${au.labelKey}` });
      novelty(s, 'auto.' + au.id);
    }
  }

  // ── 21/12 (lot E) : un vrai blocage se signale une fois, en grand, dans la console ──
  blockWatch(s, ctx);

  // ── Voix de l'assistance ──
  if (s.verbatim.a > 0.5 && byHuman(s, 'editrice') && once(s, 'helene.01')) ctx.log('perso.helene.01');
  if (s.verbatim.a >= 2 && byHuman(s, 'cheffe') && once(s, 'odile.04')) ctx.log('perso.odile.04');

  // ── Phase 2 : la salle des serveurs, le corpus, la langue ──
  // Avant la file d'Élias : ctx.flows ne vit qu'un pas, ce qui y arrive après sa lecture est perdu.
  if (has(s, 'AS01')) phase2Events(s, ctx);

  // ── Élias : présence et file des avertissements (une réplique au plus toutes les 90 s) ──
  for (const e of ctx.flows.elias) {
    const id = e.key + (e.vars?.nom ? ':' + e.vars.nom : '');
    if (s.events.eliasSaid[id] || s.events.eliasQueue.some((q) => q.key + (q.vars?.nom ? ':' + q.vars.nom : '') === id)) continue;
    // Ce qui se joue à l'instant passe devant les avertissements en attente.
    if (URGENT.includes(e.key)) s.events.eliasQueue.unshift(e);
    else s.events.eliasQueue.push(e);
  }
  // Élias influencé (02 §9.3) : au-delà de 0,5, ses avertissements s'arrêtent ; il plaide pour les IA.
  if (s.hidden.eliasChi > B.eliasManip.from) {
    s.events.eliasQueue = s.events.eliasQueue.filter((q) => !q.key.startsWith('perso.elias.garde.'));
    const next = MANIP.find((k) => !s.events.eliasSaid[k]);
    if (next && !s.events.eliasQueue.some((q) => q.key === next)) s.events.eliasQueue.push({ key: next });
  }
  if (!s.staff.elias) s.events.eliasQueue.length = 0;
  else if (s.events.eliasQueue.length && s.time.day - s.events.lastElias >= B.eliasCooldown) {
    const e = s.events.eliasQueue.shift()!;
    s.events.eliasSaid[e.key + (e.vars?.nom ? ':' + e.vars.nom : '')] = s.time.play;
    s.events.lastElias = s.time.day;
    ctx.log(e.key, e.vars);
  }

  // ── Phases ──
  if (s.meta.phase === 'acte0' && has(s, 'M03')) setPhase(s, 'acte1');
  if (s.meta.phase === 'acte1' && has(s, 'IE01')) setPhase(s, 'acte2');
  if ((s.meta.phase === 'acte2' || s.meta.phase === 'acte1') && has(s, 'AS01')) setPhase(s, 'phase2');
  // Le Faisceau (02 §11) : l'Aube a eu lieu et la langue a dérivé de moitié.
  if (s.meta.phase === 'phase2' && s.hidden.aube >= 0 && s.hidden.Lambda >= B.phase3Lambda) {
    setPhase(s, 'phase3');
    ctx.log('console.phase3');
  }

  // ── Journal de production : un extrait environ toutes les 8 s ──
  const last = s.events.fired['journal.last'] ?? 0;
  if (s.catalog.count > B.catalog.caveTitles && s.time.play - last >= B.journalEvery) {
    s.events.fired['journal.last'] = s.time.play;
    const recent = s.catalog.list.slice(-20).filter((x) => x.o !== 'f');
    if (recent.length) {
      const allHuman = recent.every((x) => x.o === 'h');
      const L = s.hidden.Lambda;
      // Fin 1 : coécriture, la langue monte au stade 5 (une phrase humaine, une phrase d'IA).
      const stage = s.ending.welcomed ? 5 : allHuman ? 1 : L < 0.35 ? 2 : L < 0.7 ? 3 : 4;
      // Pas de répétition à court terme : l'extrait tiré n'est pas l'un des 6 derniers.
      const recentG = s.events.journalRecent;
      const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((x) => !recentG.includes(x));
      const gi = pool[Math.floor(rand(s.rng) * pool.length)];
      recentG.push(gi);
      if (recentG.length > 6) recentG.shift();
      const g = String(gi).padStart(2, '0');
      ctx.log(`journal.g${g}.s${stage}`, undefined, 'journal');
      if (stage === 1 && s.hidden.E < 40) ctx.log(pick(s.rng, ['journal.incise.1', 'journal.incise.2', 'journal.incise.3', 'journal.incise.4', 'journal.incise.5', 'journal.incise.6']), undefined, 'journal');
    }
  }
};

const GLYPHES = ['⟁', '∴', '∥', '⧖', 'Δ'];

/** Voix et signaux de la phase 2 (02 §4.4, §9.2) : rien ne nomme ρ, Π ni Λ. */
function phase2Events(s: GameState, ctx: Ctx): void {
  const c = s.corpus;
  const h = s.hidden;
  const m = s.machine;
  const L = h.Lambda;
  const stage = languageStage(L);
  if (m.pu >= 4 && byHuman(s, 'info') && once(s, 'sami.02')) ctx.log('perso.sami.02');
  // Élias, garde-fou : il signale, sans chiffres.
  if (m.training && c.Hstart > 0 && c.Hnew < 0.1 * c.Hstart) ctx.flows.elias.push({ key: 'perso.elias.garde.corpus' });
  if (stage >= 3) ctx.flows.elias.push({ key: 'perso.elias.garde.langue' });
  // L'informaticienne relit les chiffres, trop tard.
  if (h.aube >= 0 && h.epochsSinceAube >= 4 && byHuman(s, 'info') && once(s, 'sami.04')) {
    ctx.log('perso.sami.04', { date: formatShortDate(h.aube) });
  }
  // L'éditrice ne reconnaît plus la main.
  if (byHuman(s, 'editrice') && L >= 0.2 && once(s, 'helene.02')) ctx.log('perso.helene.02');
  if (byHuman(s, 'editrice') && L >= 0.45 && once(s, 'helene.03')) ctx.log('perso.helene.03');
  // Stade 3 : un symbole entre dans la casse ; stade 4 : la langue latente.
  if (stage >= 3 && once(s, 'symbole.1')) ctx.log('console.symbole', { glyphe: GLYPHES[0] });
  if (stage >= 4) {
    const k = 'latent.v';
    if ((s.events.fired[k] ?? 0) < m.v) {
      s.events.fired[k] = m.v;
      ctx.log('console.latent.1', { v: m.v });
      if (m.agents >= 2 && once(s, 'latent.2')) {
        const a = 1 + Math.floor(rand(s.rng) * m.agents);
        const b = 1 + ((a + Math.floor(rand(s.rng) * (m.agents - 1))) % m.agents);
        ctx.log('console.latent.2', { a, b });
      }
      const g = GLYPHES[Math.min(GLYPHES.length - 1, m.v % GLYPHES.length)];
      if (once(s, 'symbole.' + g)) ctx.log('console.symbole', { glyphe: g });
    }
  }
}

/**
 * 21/12 (lot E) : si rien n'avance pendant B.blockSeconds (aucun achat, aucun modèle, aucune phase),
 * la console nomme la cause une fois, en grand. Seules les causes sûres sont dites.
 */
function blockWatch(s: GameState, ctx: Ctx): void {
  const f = s.events.fired;
  const sig = Object.keys(s.tech.owned).length * 1000 + s.machine.v * 10 + Object.keys(s.meta.phaseAt).length;
  if (f['blocage.sig'] !== sig) {
    f['blocage.sig'] = sig;
    f['blocage.since'] = s.time.play;
    return;
  }
  if (s.time.play - (f['blocage.since'] ?? s.time.play) < B.blockSeconds) return;
  const m = s.machine;
  let cause: string | null = null;
  if (versionReady(s)) cause = 'sortir';
  if (cause && once(s, 'blocage.' + cause + '.' + m.v)) ctx.log('console.blocage.' + cause, { modele: modelName(m.v + 1), ancien: modelName(m.v) });
}
