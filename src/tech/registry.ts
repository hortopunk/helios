/**
 * Arbre des technologies et achats de la maison (03). Plus d'inspiration, tout se paie en euros.
 * Les textes sont dans 05 (clés).
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import type { TabId } from '../ui/panels/types';
import type { Logger } from '../systems/actions';
import { contractsGain, dismissAll, headcount as activeWriters, hireBatch, hireCost, hireWriter } from '../systems/writers';
import { fmt, fmtOf, fmtSig } from '../core/format';
import { burden, pace } from '../systems/money';
import { damage, mwCons, mwProd, sourceMw, spent } from '../systems/energy';
import { growing, modelName, tokenNeed, tokenSupply, versionReady } from '../systems/compute';
import { handTier, potential } from '../systems/market';
import { openTas } from '../systems/tas';
import { AUTOS, did, mark, spammed, waited } from '../systems/autos';
import { t } from '../i18n/t';
import { CHIEFS, byHuman, nextReplaced, replaceCost, replaceId } from '../systems/chiefs';

export interface Cost {
  eur: number;
}

export interface TechDef {
  id: string;
  tab: TabId;
  /** Groupe d'affichage : achat de la maison ou idée. */
  group: 'maison' | 'idee' | 'energie' | 'machine';
  nameKey: string;
  descKey?: string;
  /** Variables de l'effet court `tech.<id>.effet`. */
  effVars?: Record<string, string | number>;
  okKey?: string;
  /** Variables du nom (le modèle à créer). */
  vars?(s: RO): Record<string, string | number>;
  /** Effet court calculé (par défaut : le texte fixe `tech.<id>.effet`). */
  eff?(s: RO): { key: string; vars: Record<string, string | number> };
  /** Répétable : nombre maximum d'achats (1 par défaut ; Infinity sans plafond). */
  max?: number;
  cost(s: RO): Cost;
  /** « Apparaît quand » (03). */
  visible(s: RO): boolean;
  /** Quand annoncer okKey pour un achat répétable (par défaut : le premier seulement). */
  okWhen?(n: number): boolean;
  /** Variables du message okKey (lu après l'effet). */
  okVars?(s: RO, n: number): Record<string, string | number>;
  /** Effet de l'achat (n : rang de cet achat, à partir de 0). */
  apply(s: GameState, log: Logger, n: number): void;
}

const owned = (s: RO, id: string) => s.tech.owned[id] ?? 0;
export const has = (s: RO, id: string) => owned(s, id) > 0;
/** Un prix lisible : deux chiffres, puis des zéros. Toujours au-dessus, pour ne jamais retomber sous ce qu'il y a en caisse. */
export function round2(x: number): number {
  if (x < 100) return Math.ceil(x);
  const u = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.ceil(x / u - 1e-9) * u;
}
const lotOf = (n: number) => Math.max(1, Math.round(n * B.machine.lot));
/** Puces du prochain lot. */
export const chipLot = (s: RO) => lotOf(s.machine.pu);
/** Auteurs IA du prochain lot. */
export const agentLot = (s: RO) => lotOf(s.machine.agents);
/** Le prix du moment, ou le prix de départ. */
const asked = (s: RO, id: string, base: number) => Math.max(base, s.tech.floor?.[id] ?? 0);

/** Une charge, en euros par minute, à deux chiffres près pour qu'elle ne tremble pas. */
function perMin(eur: number): string {
  const x = Math.max(0, eur * 60 * B.timeScale);
  const u = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, x))) - 1);
  return fmt(Math.round(x / u) * u);
}
/** La maison avec `n` contrats de plus. */
const crowd = (s: RO, n: number): RO => ({ ...s, writers: { ...s.writers, list: [...s.writers.list, { ...s.writers.list[0], n, status: 'active' }] } }) as RO;

/** Un automatisme acheté se met en marche aussitôt, et pour toujours (22/12 : plus d'interrupteur). */
const AUTO_ON: Record<string, (s: GameState) => void> = {
  pilon: (s) => { s.market.autoPilon = true; },
  equip: (s) => { s.staff.autoEquip = true; },
};

/** Une partie sauvegardée avec un automatisme acheté puis coupé : il se remet en marche. */
export function installAutos(s: GameState): void {
  for (const a of AUTOS) if (has(s, `A_${a.id}`)) AUTO_ON[a.id](s);
  // 22/12 : l'éditrice ne quitte plus la maison ; une ancienne partie où elle était partie la retrouve.
  if (has(s, 'M06')) s.staff.editrice = true;
  if (has(s, 'R_marketing')) s.staff.autoPrice = true;
}

/** Un bonus par modèle : chaque achat attend le sien (B.machine.from). */
const ready = (s: RO, id: string) => has(s, 'AS04') && s.machine.v >= B.machine.from[id];

/** Ces achats ne disent plus rien dans la console. */
const SILENT = new Set(['M19', 'R_editrice', 'R_cheffe', 'R_marketing', 'R_presse']);

/** Lancer le modèle suivant. */
function grow(s: GameState): void {
  s.machine.Ptarget = s.machine.P * 2;
  s.machine.versionRead = 0;
  // Les carnets de l'atelier attendaient un modèle à nourrir : celui-ci les lit d'un coup.
  s.machine.grown = s.machine.notebooks ? 1 : 0;
  delete s.machine.notebooks;
}

/** L'atelier a été vidé ; plus personne à embaucher ni à presser. */
export const emptied = (s: RO) => has(s, 'M20');

export const TECHS: TechDef[] = [
  // ── A.0 La maison ──────────────────────────────────────────
  {
    id: 'M03', tab: 'maison', group: 'maison', nameKey: 'ui.btn.ordinateur', okKey: 'projet.ordinateur.ok',
    cost: () => ({ eur: B.cost.computer }),
    // 21/12 : étape par étape. Dès que l'étape d'avant est faite, il ne manque que l'argent.
    // Au dixième clic sur Imprimer, pas au premier.
    visible: (s) => s.press.level >= 1 && spammed(s, 'print'),
    apply: (s, log) => {
      s.house.computer = true;
      mark(s, 'print', 'write');
      log('console.debloque.terminal');
    },
  },
  // L'auteur seul s'équipe. Trois presses de plus à la main, un correcteur, une place sur les marchés.
  handPress('PR1', B.cost.press1, 'M03'),
  handPress('PR2', B.cost.press2, 'PR1'),
  handPress('PR3', B.cost.press3, 'PR2'),
  {
    id: 'EC1', tab: 'maison', group: 'maison', nameKey: 'tech.EC1.nom',
    cost: () => ({ eur: B.cost.checker }),
    visible: (s) => has(s, 'PR1') && activeWriters(s) < 1 && spammed(s, 'write'),
    apply: (s) => mark(s, 'write'),
  },
  {
    id: 'VM1', tab: 'ventes', group: 'maison', nameKey: 'tech.VM1.nom',
    cost: () => ({ eur: B.cost.market }),
    visible: (s) => has(s, 'PR1') && (has(s, 'PR2') || spammed(s, 'print')),
    apply: () => {},
  },
  {
    // Plus de plafond, le budget est la seule limite ; par lots au-delà de 20 personnes.
    id: 'M04', tab: 'atelier', group: 'maison', nameKey: 'ui.btn.recruter', okKey: 'projet.contrats.ok', max: Infinity,
    // Nos IA au travail, un lot d'humains se paie en temps de recettes, comme un lot d'IA ; il faut choisir.
    cost: (s) => ({ eur: has(s, 'AS03') ? asked(s, 'M04', hireCost(s)) : hireCost(s) }),
    eff: (s): { key: string; vars: Record<string, string> } => {
      const n = hireBatch(s);
      if (has(s, 'AS03')) return { key: 'tech.M04.effet.charges', vars: { n: fmt(n), c: perMin(burden(crowd(s, n), 'M04', potential(s))) } };
      return { key: n > 1 ? 'tech.M04.effet.lot' : 'tech.M04.effet', vars: { n: fmt(n), l: fmtOf(contractsGain(s, n)) } };
    },
    // 13/12 : on signe dès que la presse tourne et que le premier roman est écrit (l'écriture s'automatise).
    // On embauche tant qu'on n'a pas renvoyé tout l'atelier (M20).
    // On reste seul environ quatre minutes ; la dernière presse à la main d'abord, puis dix clics sur Écrire.
    visible: (s) => s.house.written >= 1 && (s.writers.list.length > 0 || s.press.level >= 2 || (has(s, 'PR3') && spammed(s, 'write'))) && !emptied(s),
    apply: (s) => {
      hireWriter(s, hireBatch(s));
    },
  },
  {
    id: 'M05', tab: 'maison', group: 'maison', nameKey: 'ui.btn.rotative', okKey: 'projet.rotative.ok',
    cost: () => ({ eur: B.cost.rotative }),
    visible: (s) => has(s, 'PR3') && spammed(s, 'print'),
    apply: (s, log) => {
      s.press.level = 2;
      log('perso.elias.03');
    },
  },
  {
    id: 'M06', tab: 'atelier', group: 'maison', nameKey: 'ui.btn.engager.editrice', okKey: 'perso.helene.00',
    cost: () => ({ eur: B.cost.editrice }),
    // C'est elle qui ouvre la porte aux autres chef·fes ; ils arrivent l'un après l'autre.
    visible: (s) => has(s, 'M05') && activeWriters(s) >= B.unlock.editriceWriters && s.market.sold >= B.unlock.chiefsSold.M06,
    apply: (s) => {
      s.staff.editrice = true;
    },
  },
  {
    id: 'M07', tab: 'atelier', group: 'maison', nameKey: 'ui.btn.engager.cheffe', okKey: 'perso.odile.00',
    cost: () => ({ eur: B.cost.cheffe }),
    visible: (s) => has(s, 'M06') && s.market.sold >= B.unlock.chiefsSold.M07,
    apply: (s) => {
      s.staff.cheffe = true;
    },
  },
  {
    id: 'M08', tab: 'atelier', group: 'maison', nameKey: 'ui.btn.engager.info', okKey: 'perso.sami.00',
    cost: () => ({ eur: B.cost.info }),
    visible: (s) => has(s, 'M13') && s.market.sold >= B.unlock.chiefsSold.M08,
    apply: (s) => {
      s.staff.info = true;
    },
  },
  {
    id: 'M10', tab: 'ventes', group: 'maison', nameKey: 'ui.btn.canal', max: 3,
    cost: (s) => ({ eur: B.channelCost[s.market.channel + 1] ?? 0 }),
    // 21/12 (lot F) : un par un après l'ordinateur : campagne, puis canal, puis prestige.
    visible: (s) => s.house.computer && (s.market.campaigns >= 1 || s.market.channel >= 2),
    apply: (s) => {
      s.market.channel++;
    },
  },
  // ── A.1 Ingénierie éditoriale ──────────────────────────────
  {
    id: 'IE01', tab: 'idees', group: 'idee', nameKey: 'tech.IE01.nom', descKey: 'tech.IE01.desc', okKey: 'tech.IE01.ok',
    cost: () => ({ eur: 900 }),
    visible: (s) => s.house.computer && activeWriters(s) >= B.unlock.lineWriters && !emptied(s),
    apply: (s, log) => {
      if (byHuman(s, 'cheffe')) log('perso.odile.01');
    },
  },
  {
    id: 'IE02', tab: 'idees', group: 'idee', nameKey: 'tech.IE02.nom', descKey: 'tech.IE02.desc',
    cost: () => ({ eur: 1500 }),
    visible: (s) => has(s, 'IE01') && !emptied(s),
    apply: (s, log) => {
      if (byHuman(s, 'cheffe')) log('perso.odile.02');
    },
  },
  {
    id: 'IE03', tab: 'idees', group: 'idee', nameKey: 'tech.IE03.nom', descKey: 'tech.IE03.desc',
    cost: () => ({ eur: 2400 }),
    visible: (s) => has(s, 'IE02') && !emptied(s),
    apply: () => {},
  },
  {
    id: 'IE04', tab: 'idees', group: 'idee', nameKey: 'tech.IE04.nom', descKey: 'tech.IE04.desc', okKey: 'tech.IE04.ok',
    cost: () => ({ eur: 2500 }),
    visible: (s) => s.staff.info && s.market.sold >= B.unlock.verbatimSold,
    apply: (s, log) => {
      log('perso.sami.01');
    },
  },
  {
    id: 'IE05', tab: 'idees', group: 'idee', nameKey: 'tech.IE05.nom', descKey: 'tech.IE05.desc', okKey: 'tech.IE05.ok',
    cost: () => ({ eur: 600 }),
    visible: (s) => s.market.channel >= 2 && s.catalog.count >= B.unlock.prestigeTitles,
    apply: () => {},
  },
  {
    id: 'IE06', tab: 'idees', group: 'idee', nameKey: 'tech.IE06.nom', descKey: 'tech.IE06.desc', okKey: 'tech.IE06.ok',
    cost: () => ({ eur: 1300 }),
    visible: (s) => has(s, 'IE05'),
    apply: () => {},
  },
  ...B.books.map((_, i) => bookPurchase(i)),
  {
    id: 'IE15', tab: 'atelier', group: 'maison', nameKey: 'tech.IE15.nom', descKey: 'tech.IE15.desc', okKey: 'tech.IE15.ok',
    cost: () => ({ eur: 0 }),
    visible: (s) => s.staff.cheffe && s.staff.elias,
    apply: (s) => {
      s.staff.elias = false;
    },
  },
  {
    // Renvoyer tout l'atelier, pour de bon. Les carnets nourrissent le modèle en cours, ou le prochain.
    id: 'M20', tab: 'atelier', group: 'maison', nameKey: 'tech.M20.nom', okKey: 'tech.M20.ok',
    cost: () => ({ eur: 0 }),
    visible: (s) => has(s, 'AS04') && s.energy.prod > 0 && activeWriters(s) > 0,
    apply: (s) => {
      dismissAll(s);
      s.corpus.Hnew += B.notebooks * B.wordsPerBook;
      if (growing(s) && !versionReady(s)) s.machine.grown = 1;
      else s.machine.notebooks = true;
      // La place est libre tout de suite : la deuxième salle s'affiche aussitôt, à son prix du jour.
      setFloor(s, 'M21', true);
    },
  },
  {
    // Là où étaient les bureaux de l'atelier.
    id: 'M21', tab: 'machine', group: 'machine', nameKey: 'tech.M21.nom', okKey: 'tech.M21.ok',
    effVars: { n: B.machine.room.mult },
    cost: () => ({ eur: B.machine.room.eur }),
    visible: (s) => emptied(s) && s.energy.prod > 0,
    apply: (s) => {
      s.machine.pu *= B.machine.room.mult;
      s.machine.agents *= B.machine.room.mult;
    },
  },
  {
    id: 'M13', tab: 'ventes', group: 'maison', nameKey: 'ui.btn.engager.marketing', okKey: 'perso.marketing.00',
    cost: () => ({ eur: B.marketing.cost }),
    visible: (s) => has(s, 'M07') && s.market.sold >= B.unlock.chiefsSold.M13,
    apply: (s) => {
      s.staff.marketing = true;
    },
  },
  {
    id: 'IE17', tab: 'idees', group: 'maison', nameKey: 'tech.IE17.nom', descKey: 'tech.IE17.desc', okKey: 'tech.IE17.ok',
    // De la productivité, contre de gros travaux.
    cost: () => ({ eur: 15000 }),
    visible: (s) => has(s, 'IE02') && !has(s, 'AS04'),
    apply: () => {},
  },
  {
    id: 'IE18', tab: 'ventes', group: 'maison', nameKey: 'ui.btn.campagne', okKey: 'tech.IE18.ok', descKey: 'tech.IE18.desc', max: Infinity,
    cost: (s) => ({ eur: s.tech.floor?.IE18 ?? B.campaign.base }),
    // 24/12 : sur la presse à bras, une seule campagne ; les suivantes attendent la rotative, sinon elles ne rapportent rien.
    // La première arrive peu après Commerce, ouvert au premier livre imprimé ; grisée tant qu'elle est trop chère.
    visible: (s) => s.market.printed > 0 && (s.press.level >= 2 || (s.market.campaigns < 1 && s.time.play - (s.events.fired['premier.livre'] ?? s.time.play) >= B.campaign.wait)),
    apply: (s) => {
      s.market.campaigns++;
      (s.tech.floor ??= {}).IE18 = round2(Math.max(pace(s) * B.campaignSeconds, B.campaign.base));
    },
  },
  // ── A.2 Infrastructure (phase 1) ───────────────────────────
  {
    id: 'IN10', tab: 'ventes', group: 'energie', nameKey: 'tech.IN10.nom', descKey: 'tech.IN10.desc', okKey: 'tech.IN10.ok',
    cost: () => ({ eur: 2000 }),
    visible: (s) => has(s, 'M06') && !has(s, 'M17'),
    apply: () => {},
  },
  // ── A.3 Architectures sémantiques (fin de phase 1) ─────────
  {
    // 20/12 (lot 4) : l'IA maison se construit, après un temps de tokens loués à Verbatim.
    id: 'IAM', tab: 'idees', group: 'idee', nameKey: 'tech.IAM.nom',
    cost: () => ({ eur: 5000 }),
    visible: (s) => has(s, 'IE04') && s.staff.info && s.market.sold >= B.unlock.serversSold && (s.verbatim.bought ?? 0) >= B.verbatim.tokensForHouse && !has(s, 'AS01'),
    apply: (s) => {
      s.machine.build = 0;
    },
  },
  {
    id: 'AS01', tab: 'idees', group: 'idee', nameKey: 'tech.AS01.nom', descKey: 'tech.AS01.desc', okKey: 'tech.AS01.ok',
    cost: () => ({ eur: 0 }),
    // 20/12 (lot 4) : jamais achetée directement ; accordée au bout de la construction (IAM).
    visible: () => false,
    apply: (s, log) => {
      s.corpus.Hstart = s.corpus.Hnew;
      s.machine.pu = B.machine.startPu;
      if (s.staff.elias) s.events.eliasQueue.push({ key: 'perso.elias.04' });
    },
  },
  {
    id: 'AS02', tab: 'machine', group: 'machine', nameKey: 'ui.btn.puces', descKey: 'tech.AS02.desc', okKey: 'tech.AS02.ok', max: Infinity,
    okWhen: (n) => n < 3 || (n + 1) % 10 === 0,
    cost: (s) => ({ eur: asked(s, 'AS02', B.machine.baie.base) }),
    eff: (s) => ({ key: 'tech.AS02.effet', vars: { n: fmt(chipLot(s) * B.verbatim.tokensPerPf * B.timeScale) } }),
    // Tout part de zéro mégawatt ; une source d'abord, le reste ensuite. Des puces sans courant ne calculent
    // rien : tant que la moitié s'éteint, il n'y en a plus à ajouter.
    visible: (s) => has(s, 'AS01') && mwProd(s) > 0 && mwProd(s) >= mwCons(s) * B.machine.baie.fed,
    apply: (s) => {
      s.machine.pu += chipLot(s);
    },
  },
  {
    id: 'AS03', tab: 'idees', group: 'idee', nameKey: 'tech.AS03.nom', descKey: 'tech.AS03.desc', okKey: 'tech.AS03.ok',
    cost: () => ({ eur: B.machine.techs.AS03 }),
    visible: (s) => has(s, 'AS01'),
    apply: (s) => {
      s.machine.P = B.machine.P0;
      s.machine.Ptarget = B.machine.P0;
      // 24/12 : un premier agent est compris, l'IA écrit aussitôt.
      s.machine.agents = Math.max(1, s.machine.agents);
    },
  },
  {
    id: 'AGENT', tab: 'atelier', group: 'machine', nameKey: 'ui.btn.deployer', max: Infinity,
    cost: (s) => ({ eur: asked(s, 'AGENT', B.machine.agent.base) }),
    eff: (s) => ({ key: agentLot(s) > 1 ? 'tech.AGENT.effet.lot' : 'tech.AGENT.effet', vars: { n: fmt(agentLot(s)), c: perMin(burden({ ...s, machine: { ...s.machine, agents: s.machine.agents + agentLot(s) } } as RO, 'AGENT', potential(s))) } }),
    // Un agent est un auteur ; il se recrute dans l'atelier, sous les humains.
    visible: (s) => has(s, 'AS03') && s.energy.prod > 0,
    apply: (s) => {
      s.machine.agents += agentLot(s);
    },
  },
  {
    // Les livres rachetés passent au massicot ; c'est ce qui permet aux IA d'apprendre.
    id: 'MDC', tab: 'machine', group: 'maison', nameKey: 'tech.MDC.nom', okKey: 'tech.MDC.ok',
    cost: () => ({ eur: B.machine.cutter }),
    visible: (s) => has(s, 'AS03'),
    apply: () => {},
  },
  {
    id: 'AS04', tab: 'idees', group: 'idee', nameKey: 'tech.AS04.nom', descKey: 'tech.AS04.desc', okKey: 'tech.AS04.ok',
    cost: () => ({ eur: B.machine.techs.AS04 }),
    visible: (s) => has(s, 'MDC'),
    apply: (s) => {
      // Le premier agrandissement est compris : HÉLIOS-1 lit pour devenir HÉLIOS-2.
      s.machine.training = true;
      grow(s);
    },
  },
  {
    id: 'AS19', tab: 'machine', group: 'idee', nameKey: 'ui.btn.creer', okKey: 'tech.AS19.ok', max: Infinity,
    vars: (s) => ({ modele: modelName(s.machine.v + 1) }),
    okWhen: () => true,
    okVars: (s) => ({ modele: modelName(s.machine.v + 1), d: fmtSig(20 * s.machine.Ptarget) }),
    cost: (s) => ({ eur: asked(s, 'AS19', B.machine.enlarge) }),
    // Un seul modèle à la fois : le suivant se propose à la livraison. Douze en tout.
    visible: (s) => has(s, 'AS04') && s.machine.Ptarget <= s.machine.P + 1e-12 && s.machine.v < B.machine.models,
    apply: grow,
  },
  {
    // Le treizième, l'ultime : HÉLIOS et Élias dans le même nom, et l'infini. Vent et charbon ne le portent pas : il lui faut le réacteur.
    id: 'ASX', tab: 'machine', group: 'idee', nameKey: 'ui.btn.creer', okKey: 'tech.ASX.ok',
    vars: (s) => ({ modele: modelName(s.machine.v + 1) }),
    cost: () => ({ eur: B.machine.ultimate }),
    visible: (s) => s.machine.v >= B.machine.models && has(s, 'IN06') && s.machine.Ptarget <= s.machine.P + 1e-12,
    apply: grow,
  },
  {
    id: 'AS05', tab: 'idees', group: 'idee', nameKey: 'tech.AS05.nom', descKey: 'tech.AS05.desc', okKey: 'tech.AS05.ok',
    cost: () => ({ eur: B.machine.techs.AS05 }),
    visible: (s) => ready(s, 'AS05'),
    apply: () => {},
  },
  {
    id: 'AS06', tab: 'idees', group: 'idee', nameKey: 'tech.AS06.nom', descKey: 'tech.AS06.desc', okKey: 'tech.AS06.ok',
    okVars: (s) => ({ modele: modelName(s.machine.v) }),
    cost: () => ({ eur: B.machine.techs.AS06 }),
    // Le modèle d'après relit ce que les autres ont écrit : c'est là que la langue commence à se défaire.
    visible: (s) => ready(s, 'AS06'),
    apply: (s) => {
      s.machine.capMult *= 1.1;
    },
  },
  {
    id: 'AS08', tab: 'idees', group: 'idee', nameKey: 'tech.AS08.nom', descKey: 'tech.AS08.desc', okKey: 'tech.AS08.ok',
    cost: () => ({ eur: B.machine.techs.AS08 }),
    visible: (s) => ready(s, 'AS08'),
    apply: (s) => {
      s.machine.capMult *= 1.2;
    },
  },
  {
    id: 'AS12', tab: 'idees', group: 'idee', nameKey: 'tech.AS12.nom', descKey: 'tech.AS12.desc', okKey: 'tech.AS12.ok',
    vars: (s) => ({ modele: modelName(s.machine.v) }),
    cost: () => ({ eur: B.machine.techs.AS12 }),
    visible: (s) => ready(s, 'AS12'),
    apply: () => {},
  },
  {
    // Un écran sur ce que font les IA quand elles ne font rien. Il ne rapporte rien, comme la météo.
    id: 'ECRAN', tab: 'machine', group: 'idee', nameKey: 'tech.ECRAN.nom', okKey: 'tech.ECRAN.ok',
    cost: () => ({ eur: B.screen }),
    visible: (s) => ready(s, 'ECRAN'),
    apply: () => {},
  },
  {
    // Il pose une question à chaque nouveau modèle, dans son écran (systems/chat.ts) ; les suivants grandissent plus vite.
    id: 'CHAT', tab: 'machine', group: 'idee', nameKey: 'tech.CHAT.nom',
    cost: () => ({ eur: B.chat.cost }),
    visible: (s) => ready(s, 'CHAT') && has(s, 'ECRAN') && s.machine.v <= B.machine.models,
    apply: () => {},
  },
  {
    // Les IA des concurrents achètent nos livres pour fabriquer d'autres IA.
    id: 'PLAT', tab: 'ventes', group: 'maison', nameKey: 'tech.PLAT.nom', okKey: 'tech.PLAT.ok',
    cost: () => ({ eur: B.buyers.platform }),
    visible: (s) => ready(s, 'PLAT'),
    apply: () => {},
  },
  // ── Le Tas (03 A.1) ────────────────────────────────────────
  {
    id: 'IE09', tab: 'idees', group: 'idee', nameKey: 'tech.IE09.nom', descKey: 'tech.IE09.desc', okKey: 'tech.IE09.ok',
    cost: () => ({ eur: B.tas.ie09 }),
    visible: (s) => ready(s, 'IE09'),
    apply: openTas,
  },
  {
    id: 'IE13', tab: 'ventes', group: 'maison', nameKey: 'tech.IE13.nom', descKey: 'tech.IE13.desc', okKey: 'tech.IE13.ok',
    cost: () => ({ eur: B.escape.ie13 }),
    visible: (s) => s.market.channel >= 4,
    apply: (s) => {
      // 21/12 (lot F) : sur le chemin de tout le monde, ce canal ne pèse plus sur l'évasion des IA.
      s.market.channel = 5;
    },
  },
  {
    id: 'AS17', tab: 'machine', group: 'idee', nameKey: 'tech.AS17.nom', descKey: 'tech.AS17.desc', okKey: 'tech.AS17.ok',
    cost: () => ({ eur: B.escape.as17.eur }),
    visible: (s) => ready(s, 'AS17'),
    apply: (s) => {
      s.hidden.Omega = Math.max(0, s.hidden.Omega + B.escape.as17.omega);
    },
  },
  // ── A.2 Infrastructure énergétique (phase 2) ───────────────
  ...energyTechs(),
  // ── Presses de la phase 2 ──────────────────────────────────
  {
    id: 'M11', tab: 'maison', group: 'maison', nameKey: 'ui.presse.3',
    cost: () => ({ eur: B.cost.presse3 }),
    // 21/12 (lot F) : l'imprimerie ne dépend plus que des livres vendus.
    visible: (s) => has(s, 'M05') && s.market.sold >= B.unlock.presse3Sold,
    apply: (s) => {
      s.press.level = 3;
    },
  },
  {
    id: 'M12', tab: 'maison', group: 'maison', nameKey: 'ui.presse.4',
    cost: () => ({ eur: B.cost.presse4 }),
    visible: (s) => has(s, 'M11') && s.market.sold >= B.unlock.presse4Sold,
    apply: (s) => {
      s.press.level = 4;
    },
  },
  // 21/12 (lot F) : les usines, ×8 chacune, presse et débouchés compris.
  factory('M15', 'M12'),
  // L'école d'abord, la seconde usine ensuite.
  factory('M17', 'M15', (s) => {
    damage(s, B.eco.school);
  }),
  factory('M16', 'M17'),
  // Raser d'abord, ce qui libère la place ; construire ensuite.
  {
    id: 'M18', tab: 'maison', group: 'maison', nameKey: 'tech.M18.nom',
    cost: () => ({ eur: B.cost.factory.M18 }),
    visible: (s) => has(s, 'M16') && s.market.sold >= B.unlock.factorySold.M18,
    apply: (s) => {
      damage(s, B.eco.quarter);
    },
  },
  factory('M19', 'M18'),
  // L'école, le quartier, et un dernier. Trois en tout, chacun plus cher ; ensuite, seuls les modèles comptent.
  {
    id: 'M14', tab: 'maison', group: 'maison', nameKey: 'tech.M14.nom', okKey: 'tech.M14.ok',
    cost: () => ({ eur: B.cost.quarter }),
    visible: (s) => has(s, 'M19'),
    apply: (s) => {
      damage(s, B.eco.quarter);
    },
  },
  // 21/12 (lot C) : chaque automatisme s'achète, après le premier geste fait à la main.
  ...AUTOS.map((a): TechDef => ({
    id: `A_${a.id}`, tab: 'maison', group: 'maison', nameKey: a.labelKey,
    cost: () => ({ eur: B.autoCost[a.id] }),
    visible: (s) => a.gate(s),
    apply: (s) => AUTO_ON[a.id](s),
  })),
  // 22/12 : remplacer les chef·fes par une IA sans salaire, un poste à la fois ; HÉLIOS, et elle seule.
  // Le poste reste ouvert dans s.staff ; l'achat suffit à changer qui le tient (systems/chiefs.ts).
  ...CHIEFS.map((k): TechDef => ({
    id: replaceId(k), tab: 'maison', group: 'maison', nameKey: `tech.${replaceId(k)}.nom`, okKey: SILENT.has(replaceId(k)) ? undefined : `tech.${replaceId(k)}.ok`,
    effVars: { b: Math.round((B.chiefAI.boost - 1) * 100), k: Math.round(B.chiefAI.tokens * 100) },
    cost: () => ({ eur: replaceCost(k) }),
    vars: () => ({ ia: t('nom.ia.helios') }),
    visible: (s) => nextReplaced(s) === k && (k !== 'marketing' || did(s, 'price') < 1 || waited(s, 'price')),
    apply: (s) => {
      // L'IA commerciale règle le prix seule, sans plafond.
      if (k === 'marketing') s.staff.autoPrice = true;
    },
  })),
];

/** Une presse de plus à la main (27/12) : dix clics sur la précédente la font apparaître ; la rotative les remplace toutes. */
function handPress(id: string, eur: number, prev: string): TechDef {
  return {
    id, tab: 'maison', group: 'maison', nameKey: `tech.${id}.nom`,
    cost: () => ({ eur }),
    eff: (s) => ({ key: 'tech.PR.effet', vars: { n: fmt(B.press.hand[handTier(s) + 1] ?? 0) } }),
    visible: (s) => s.press.level === 1 && has(s, prev) && spammed(s, 'print'),
    apply: (s) => mark(s, 'print', 'write'),
  };
}

/** Rachat de livres (22/12) : chaque étape s'ouvre dès la précédente faite. La première attend notre IA. */
function bookPurchase(i: number): TechDef {
  const b = B.books[i];
  return {
    id: b.id, tab: 'idees', group: 'maison', nameKey: `tech.${b.id}.nom`, okKey: `tech.${b.id}.ok`,
    eff: () => ({ key: 'ui.livres.effet', vars: { m: fmtSig(b.quality) } }),
    cost: () => ({ eur: b.eur }),
    visible: (s) => has(s, i === 0 ? 'AS01' : B.books[i - 1].id),
    apply: (s) => {
      // Une part des livres rachetés vient déjà des IA (02 §4.5), sans que personne le sache.
      const w = b.volumes * B.wordsPerBook;
      s.corpus.Hnew += w;
      s.corpus.Hfake += w * s.hidden.chi;
      damage(s, B.eco.books);
    },
  };
}

/** Une usine : elle suit la précédente et s'ouvre au nombre de livres vendus. */
function factory(id: string, prev: string, effect: (s: GameState) => void = () => {}): TechDef {
  return {
    id, tab: 'maison', group: 'maison', nameKey: `tech.${id}.nom`, okKey: SILENT.has(id) ? undefined : `tech.${id}.ok`,
    cost: () => ({ eur: B.cost.factory[id] }),
    visible: (s) => has(s, prev) && s.market.sold >= (B.unlock.factorySold[id] ?? 0),
    apply: (s) => {
      s.press.level++;
      effect(s);
    },
  };
}

function energyTechs(): TechDef[] {
  const C = B.energy.cost;
  const def = (
    id: string,
    max: number,
    visible: (s: RO) => boolean,
    apply: (s: GameState, log: Logger, n: number) => void = () => {},
    extra: Partial<TechDef> = {},
  ): TechDef => ({
    id, tab: 'monde', group: 'energie', nameKey: `tech.${id}.nom`, descKey: `tech.${id}.desc`, okKey: `tech.${id}.ok`, max,
    cost: (s) => ({ eur: asked(s, id, C[id]) }),
    visible, apply, ...extra,
  });
  // 24/12 : le bouton annonce la puissance de ce rachat-là, et elle s'installe.
  const source = (id: string, visible: (s: RO) => boolean): TechDef =>
    def(id, Infinity, visible, (s) => {
      s.energy.mw[id] = (s.energy.mw[id] ?? 0) + sourceMw(s, id);
    }, { eff: (s) => ({ key: 'ui.energie.source.effet', vars: { n: fmt(sourceMw(s, id)) } }) });
  return [
    // 22/12 : l'écran météo s'achète ; le carré n'apparaît qu'ensuite. La chaleur, elle, agit toujours.
    def('IN19', 1, (s) => has(s, 'AS01')),
    // Choisir sa saleté. 26/12 : ni le vent ni le charbon ne suffisent longtemps ; ensuite, il faut le réacteur.
    // Épuisés, ils restent à l'écran, grisés par un prix exorbitant (energy.spent).
    source('IN03', (s) => has(s, 'AS01')),
    source('IN05', (s) => has(s, 'AS01')),
    source('IN06', (s) => s.machine.v >= B.energy.nelionFrom || owned(s, 'IN03') >= B.energy.windMax),
    // La saignée répond à une crise. 27/12 : les pannes ne viennent plus que si le courant manque ; dès qu'il a manqué, elle s'offre.
    def('IN08', 1, (s) => (s.crisis.seen.panne ?? 0) > 0 || s.events.fired['courant.manque'] !== undefined),
    def('IN13', 1, (s) => has(s, 'AS01') && !has(s, 'M17') && s.market.sold >= B.energy.leadSold),
  ];
}

/**
 * Les prix suivent la caisse. Une amélioration fixe le sien quand elle
 * s'affiche : ce qu'il y a en caisse, plus une attente. Élias garde le sien.
 */
const ASKED = (d: TechDef) => (maxOf(d) === 1 || d.id === 'M10') && d.id !== 'IE15';
for (const d of TECHS) {
  if (!ASKED(d)) continue;
  const base = d.cost;
  d.cost = (s) => ({ eur: asked(s, d.id, base(s).eur) });
}

/** Ce qu'il faut attendre : `hold` fois la réserve (au plus quelques attentes), plus tant de secondes de rentrées. */
const wait = (stock: number, rate: number, seconds: number, hold: number, hoard: number = B.asking.hoard) =>
  round2(hold * Math.min(Math.max(0, stock), hoard * seconds * rate) + seconds * rate);

function raise(s: GameState, id: string, seconds: number, hold: number): void {
  (s.tech.floor ??= {})[id] = Math.max(s.tech.floor?.[id] ?? 0, wait(s.money.eur, pace(s), seconds, hold));
}

/** Une amélioration s'affiche, `queue` autres attendent déjà d'être payées. `again` : un modèle est sorti, elle suit les recettes. */
export function setFloor(s: GameState, id: string, path: boolean, queue = 0, again = false): void {
  const d = TECH_BY_ID[id];
  if (!s.house.computer || !ASKED(d)) return;
  const A = B.asking;
  raise(s, id, (A.own[id] ?? (path ? A.path : A.seconds)) * (has(s, 'AS04') ? 1 : A.early) * (again ? A.again : 1 + A.queue * queue), again ? 0 : 1);
}

const NEXT_MODEL = ['AS19', 'ASX'];
const nextModel = (s: GameState, id: string) => wait(s.money.eur, pace(s), B.asking.own[id], 0);

/** Les achats répétés fixent leur prix à l'achat d'avant et à chaque modèle. */
export function setRepeat(s: GameState, id: string): void {
  const E = B.energy;
  if (NEXT_MODEL.includes(id)) {
    // 27/12 (A26) : la caisse ne compte plus, épargner rapproche du modèle.
    (s.tech.floor ??= {})[id] = nextModel(s, id);
  } else if (id in REPEAT) {
    const [hold, hoard] = spent(s, id) ? [1, Infinity] : id in E.hold ? [E.hold[id], E.hoard] : [B.machine.hold, B.asking.hoard];
    (s.tech.floor ??= {})[id] = wait(s.money.eur, pace(s), REPEAT[id](s), hold, hoard);
  }
}

/**
 * L'attente de chaque achat répété, en secondes de recettes. Ce qui manque est donné, ce qui est de trop est cher (24/12) :
 * des auteurs IA sans tokens, des puces sans courant ou des centrales au repos se paient jusqu'à deux fois le prix.
 */
const spare = (have: number, need: number) => Math.min(2, Math.max(0.7, have / Math.max(1e-9, need)));
const REPEAT: Record<string, (s: RO) => number> = {
  AS02: (s) => B.machine.baie.seconds * (s.staff.info ? B.machine.baie.infoDiscount : 1) * spare(s.machine.pu, tokenNeed(s)),
  M04: (s) => B.crew.seconds * Math.sqrt(1 + activeWriters(s) / B.crew.rare),
  AGENT: (s) => B.machine.agent.seconds * spare(tokenNeed(s), tokenSupply(s)),
  ...Object.fromEntries(Object.entries(B.energy.seconds).map(([id, t]) => [id, (s: RO) => (spent(s, id) ? B.energy.spent : t * spare(mwProd(s), mwCons(s)))])),
};

/** Après chaque achat, les prix des achats répétés rattrapent les recettes : rien ne reste payable parce qu'il date d'hier. */
export function catchUp(s: GameState, bought: string): void {
  if (!has(s, 'AS01')) return;
  for (const id in REPEAT) if (id !== bought) (s.tech.floor ??= {})[id] = wait(0, pace(s), REPEAT[id](s), 0);
  // L'argent parti ailleurs n'éloigne pas le modèle suivant.
  if (!NEXT_MODEL.includes(bought)) for (const id of NEXT_MODEL) if (s.tech.floor?.[id]) s.tech.floor[id] = Math.min(s.tech.floor[id], nextModel(s, id));
  if (bought !== 'IE18') raise(s, 'IE18', B.campaignSeconds, 0);
}

/** L'IA maison ouvre, un modèle sort : tout ce qui se répète suit le nouveau train de la maison. */
export function reprice(s: GameState): void {
  for (const id of [...NEXT_MODEL, ...Object.keys(REPEAT)]) setRepeat(s, id);
  for (const o of s.tech.offer ?? []) setFloor(s, o.id, false, 0, true);
}

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECHS.map((x) => [x.id, x]));

export function maxOf(d: TechDef): number {
  return d.max ?? 1;
}

export function canAfford(s: RO, c: Cost): boolean {
  // 24/12 : dans le rouge, plus aucun achat, même gratuit.
  return s.money.eur >= 0 && c.eur <= s.money.eur;
}

/** Disponible à l'achat (visible, pas épuisé). */
export function available(s: RO, d: TechDef): boolean {
  return d.visible(s) && owned(s, d.id) < maxOf(d);
}
