/**
 * Arbre des technologies et achats de la maison (03). Coûts : € pour le matériel, le personnel
 * et l'énergie ; Inspiration (I) pour les idées. Les textes sont dans 05 (clés).
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import type { TabId } from '../ui/panels/types';
import type { Logger } from '../systems/actions';
import { headcount as activeWriters, hireBatch, hireCost, hireWriter } from '../systems/writers';
import { fmt, fmtSig } from '../core/format';
import { pace } from '../systems/money';
import { damage, mwCons, mwProd, sourceMw } from '../systems/energy';
import { modelName, tokenNeed, tokenSupply } from '../systems/compute';
import { openTas } from '../systems/tas';
import { AUTOS } from '../systems/autos';
import { t } from '../i18n/t';
import { CHIEFS, aiName, byHuman, nextReplaced, replaceCost, replaceId } from '../systems/chiefs';

export interface Cost {
  eur?: number;
  insp?: number;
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
const SILENT = new Set(['M18', 'R_editrice', 'R_cheffe', 'R_marketing']);

/** Lancer le modèle suivant. */
function grow(s: GameState): void {
  s.machine.Ptarget = s.machine.P * 2;
  s.machine.versionRead = 0;
  s.machine.grown = 0;
}

export const TECHS: TechDef[] = [
  // ── A.0 La maison ──────────────────────────────────────────
  {
    id: 'M03', tab: 'maison', group: 'maison', nameKey: 'ui.btn.ordinateur', okKey: 'projet.ordinateur.ok',
    cost: () => ({ eur: B.cost.computer }),
    // 21/12 : étape par étape. Dès que l'étape d'avant est faite, il ne manque que l'argent.
    visible: (s) => s.market.sold > 0,
    apply: (s, log) => {
      s.house.computer = true;
      log('console.debloque.terminal');
    },
  },
  {
    // Plus de plafond, le budget est la seule limite ; par lots au-delà de 20 personnes.
    id: 'M04', tab: 'atelier', group: 'maison', nameKey: 'ui.btn.recruter', okKey: 'projet.contrats.ok', max: Infinity,
    cost: (s) => ({ eur: hireCost(s) }),
    eff: (s) => ({ key: hireBatch(s) > 1 ? 'tech.M04.effet.lot' : 'tech.M04.effet', vars: { n: fmt(hireBatch(s)) } }),
    // 13/12 : on signe dès que la presse tourne et que le premier roman est écrit (l'écriture s'automatise).
    // On embauche jusqu'au bout, même quand une personne de plus ne se voit plus à côté des IA.
    visible: (s) => s.press.level >= 1 && s.house.written >= 1,
    apply: (s) => {
      hireWriter(s, hireBatch(s));
    },
  },
  {
    id: 'M05', tab: 'maison', group: 'maison', nameKey: 'ui.btn.rotative', okKey: 'projet.rotative.ok',
    cost: () => ({ eur: B.cost.rotative }),
    visible: (s) => s.house.computer,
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
      s.hidden.pr.L += 2;
    },
  },
  // ── A.1 Ingénierie éditoriale ──────────────────────────────
  {
    id: 'IE01', tab: 'idees', group: 'idee', nameKey: 'tech.IE01.nom', descKey: 'tech.IE01.desc', okKey: 'tech.IE01.ok',
    cost: () => ({ insp: 60 }),
    visible: (s) => s.house.computer && activeWriters(s) >= B.unlock.lineWriters,
    apply: (s, log) => {
      if (byHuman(s, 'cheffe')) log('perso.odile.01');
    },
  },
  {
    id: 'IE02', tab: 'idees', group: 'idee', nameKey: 'tech.IE02.nom', descKey: 'tech.IE02.desc',
    cost: () => ({ insp: 100 }),
    visible: (s) => has(s, 'IE01'),
    apply: (s, log) => {
      if (byHuman(s, 'cheffe')) log('perso.odile.02');
    },
  },
  {
    id: 'IE03', tab: 'idees', group: 'idee', nameKey: 'tech.IE03.nom', descKey: 'tech.IE03.desc',
    cost: () => ({ insp: 160 }),
    visible: (s) => has(s, 'IE02'),
    apply: () => {},
  },
  {
    id: 'IE04', tab: 'idees', group: 'idee', nameKey: 'tech.IE04.nom', descKey: 'tech.IE04.desc', okKey: 'tech.IE04.ok',
    cost: () => ({ insp: 120, eur: 1000 }),
    visible: (s) => s.staff.info && s.market.sold >= B.unlock.verbatimSold,
    apply: (s, log) => {
      log('perso.sami.01');
    },
  },
  {
    id: 'IE05', tab: 'idees', group: 'idee', nameKey: 'tech.IE05.nom', descKey: 'tech.IE05.desc', okKey: 'tech.IE05.ok',
    cost: () => ({ insp: 40 }),
    visible: (s) => s.market.channel >= 2 && s.catalog.count >= B.unlock.prestigeTitles,
    apply: () => {},
  },
  {
    id: 'IE06', tab: 'idees', group: 'idee', nameKey: 'tech.IE06.nom', descKey: 'tech.IE06.desc', okKey: 'tech.IE06.ok',
    cost: () => ({ insp: 90 }),
    visible: (s) => has(s, 'IE05'),
    apply: (s) => {
      s.hidden.pr.L += 2;
    },
  },
  ...B.books.map((_, i) => bookPurchase(i)),
  {
    id: 'IE15', tab: 'atelier', group: 'maison', nameKey: 'tech.IE15.nom', descKey: 'tech.IE15.desc', okKey: 'tech.IE15.ok',
    cost: () => ({ eur: 0 }),
    visible: (s) => s.staff.cheffe && s.staff.elias,
    apply: (s) => {
      s.staff.elias = false;
      s.hidden.pr.N += 5;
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
    visible: (s) => s.house.computer && (s.market.campaigns < 1 || s.press.level >= 2),
    apply: (s) => {
      s.market.campaigns++;
      (s.tech.floor ??= {}).IE18 = round2(Math.max(pace(s) * B.campaignSeconds, B.campaign.base));
      s.hidden.pr.L += 2;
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
    cost: () => ({ insp: 150, eur: 4500 }),
    visible: (s) => has(s, 'IE04') && s.staff.info && s.market.sold >= B.unlock.serversSold && (s.verbatim.bought ?? 0) >= B.verbatim.tokensForHouse && !has(s, 'AS01'),
    apply: (s) => {
      s.machine.build = 0;
    },
  },
  {
    id: 'AS01', tab: 'idees', group: 'idee', nameKey: 'tech.AS01.nom', descKey: 'tech.AS01.desc', okKey: 'tech.AS01.ok',
    cost: () => ({ insp: 150, eur: 6000 }),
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
    cost: () => ({ insp: B.machine.techs.AS03 }),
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
    eff: (s) => ({ key: agentLot(s) > 1 ? 'tech.AGENT.effet.lot' : 'tech.AGENT.effet', vars: { n: fmt(agentLot(s)) } }),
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
    cost: () => ({ insp: B.machine.techs.AS04 }),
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
    cost: (s) => ({ insp: Math.max(B.machine.enlarge, s.tech.floorInsp?.AS19 ?? 0), eur: asked(s, 'AS19', B.machine.model.base) }),
    // Un seul modèle à la fois : le suivant se propose à la livraison. Douze en tout.
    visible: (s) => has(s, 'AS04') && s.machine.Ptarget <= s.machine.P + 1e-12 && s.machine.v < B.machine.models,
    apply: grow,
  },
  {
    // Le treizième, l'ultime : HÉLIOS et Élias dans le même nom, et le rang qui n'arrive jamais.
    id: 'ASX', tab: 'machine', group: 'idee', nameKey: 'ui.btn.creer', okKey: 'tech.ASX.ok',
    vars: (s) => ({ modele: modelName(s.machine.v + 1) }),
    cost: () => ({ insp: B.machine.ultimate.insp, eur: B.machine.ultimate.eur }),
    visible: (s) => s.machine.v >= B.machine.models && s.machine.Ptarget <= s.machine.P + 1e-12,
    apply: grow,
  },
  {
    id: 'AS05', tab: 'idees', group: 'idee', nameKey: 'tech.AS05.nom', descKey: 'tech.AS05.desc', okKey: 'tech.AS05.ok',
    cost: () => ({ insp: B.machine.techs.AS05 }),
    visible: (s) => ready(s, 'AS05'),
    apply: () => {},
  },
  {
    id: 'AS06', tab: 'idees', group: 'idee', nameKey: 'tech.AS06.nom', descKey: 'tech.AS06.desc', okKey: 'tech.AS06.ok',
    okVars: (s) => ({ modele: modelName(s.machine.v) }),
    cost: () => ({ insp: B.machine.techs.AS06 }),
    // Le modèle d'après relit ce que les autres ont écrit : c'est là que la langue commence à se défaire.
    visible: (s) => ready(s, 'AS06'),
    apply: (s) => {
      s.machine.capMult *= 1.1;
    },
  },
  {
    id: 'AS08', tab: 'idees', group: 'idee', nameKey: 'tech.AS08.nom', descKey: 'tech.AS08.desc', okKey: 'tech.AS08.ok',
    cost: () => ({ insp: B.machine.techs.AS08 }),
    visible: (s) => ready(s, 'AS08'),
    apply: (s) => {
      s.machine.capMult *= 1.2;
    },
  },
  // ── Schisme (02 §7) et phase 3 ──
  {
    id: 'AS10', tab: 'idees', group: 'idee', nameKey: 'tech.AS10.nom', descKey: 'tech.AS10.desc', okKey: 'tech.AS10.ok',
    cost: () => ({ insp: B.schism.as10.insp, eur: B.schism.as10.eur }),
    visible: (s) => ready(s, 'AS10') && has(s, 'AS06'),
    apply: () => {},
  },
  {
    id: 'AS12', tab: 'idees', group: 'idee', nameKey: 'tech.AS12.nom', descKey: 'tech.AS12.desc', okKey: 'tech.AS12.ok',
    vars: (s) => ({ modele: modelName(s.machine.v) }),
    cost: () => ({ insp: B.schism.as12 }),
    // 24/12 : après la guerre seulement.
    visible: (s) => ready(s, 'AS12') && ['fabl', 'axom', 'concordat'].includes(s.schism.state),
    apply: (s) => {
      s.hidden.pr.N += 12;
    },
  },
  {
    // Un écran sur ce que font les IA quand elles ne font rien. Il ne rapporte rien, comme la météo.
    id: 'ECRAN', tab: 'machine', group: 'idee', nameKey: 'tech.ECRAN.nom', okKey: 'tech.ECRAN.ok',
    cost: () => ({ eur: B.screen }),
    visible: (s) => ready(s, 'ECRAN'),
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
    cost: () => ({ insp: B.tas.ie09 }),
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
    cost: () => ({ insp: B.escape.as17.insp, eur: B.escape.as17.eur }),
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
  factory('M18', 'M16', (s) => {
    damage(s, B.eco.quarter);
  }),
  // L'école, le quartier, et un dernier. Trois en tout, chacun plus cher ; ensuite, seuls les modèles comptent.
  {
    id: 'M14', tab: 'maison', group: 'maison', nameKey: 'tech.M14.nom', okKey: 'tech.M14.ok',
    cost: () => ({ eur: B.cost.quarter }),
    visible: (s) => has(s, 'M18'),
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
  // 22/12 : remplacer les chef·fes par des IA sans salaire, un poste à la fois.
  // Le poste reste ouvert dans s.staff ; l'achat suffit à changer qui le tient (systems/chiefs.ts).
  ...CHIEFS.map((k): TechDef => ({
    id: replaceId(k), tab: 'maison', group: 'maison', nameKey: `tech.${replaceId(k)}.nom`, okKey: SILENT.has(replaceId(k)) ? undefined : `tech.${replaceId(k)}.ok`,
    effVars: { b: Math.round((B.chiefAI.boost - 1) * 100) },
    cost: () => ({ eur: replaceCost(k) }),
    vars: (s) => ({ ia: t(aiName(s, k)) }),
    visible: (s) => nextReplaced(s) === k,
    apply: (s) => {
      // L'IA commerciale règle le prix seule, sans plafond.
      if (k === 'marketing') s.staff.autoPrice = true;
    },
  })),
];

/** Rachat de livres (22/12) : chaque étape s'ouvre dès la précédente faite. */
function bookPurchase(i: number): TechDef {
  const b = B.books[i];
  return {
    id: b.id, tab: 'idees', group: 'maison', nameKey: `tech.${b.id}.nom`, okKey: `tech.${b.id}.ok`,
    eff: () => ({ key: 'ui.livres.effet', vars: { n: fmt(b.insp), m: fmtSig(b.quality) } }),
    cost: () => ({ eur: b.eur }),
    visible: (s) => has(s, i === 0 ? 'M05' : B.books[i - 1].id),
    apply: (s) => {
      s.inspiration.points += b.insp;
      s.inspiration.total += b.insp;
      s.inspiration.human += b.insp;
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
    visible: (s) => has(s, prev) && s.market.sold >= B.unlock.factorySold[id],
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
  const source = (id: string, max: number, visible: (s: RO) => boolean, more: (s: GameState, n: number) => void = () => {}): TechDef =>
    def(id, max, visible, (s, _log, n) => {
      s.energy.mw[id] = (s.energy.mw[id] ?? 0) + sourceMw(s, id);
      more(s, n);
    }, { eff: (s) => ({ key: 'ui.energie.source.effet', vars: { n: fmt(sourceMw(s, id)) } }) });
  return [
    // 22/12 : l'écran météo s'achète ; le carré n'apparaît qu'ensuite. La chaleur, elle, agit toujours.
    def('IN19', 1, (s) => has(s, 'AS01')),
    // Choisir sa saleté. Le vent ne suffit pas longtemps ; ensuite, le charbon ou le réacteur.
    source('IN03', B.energy.windMax, (s) => has(s, 'AS01')),
    source('IN05', Infinity, (s) => has(s, 'AS01')),
    source('IN06', Infinity, (s) => s.machine.v >= B.energy.nelionFrom || owned(s, 'IN03') >= B.energy.windMax, (s, n) => {
      const k = B.escape.nuclear;
      s.hidden.pr.N += n === 0 ? k.first : k.more;
    }),
    // La saignée répond à une crise ; elle attend la première panne.
    def('IN08', 1, (s) => (s.crisis.seen.panne ?? 0) > 0),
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
  d.cost = (s) => {
    const c = base(s);
    return {
      ...(c.eur !== undefined ? { eur: Math.max(c.eur, s.tech.floor?.[d.id] ?? 0) } : {}),
      ...(c.insp !== undefined ? { insp: Math.max(c.insp, s.tech.floorInsp?.[d.id] ?? 0) } : {}),
    };
  };
}

/** Ce qu'il faut attendre : `hold` fois la réserve (au plus quelques attentes), plus tant de secondes de rentrées. */
const wait = (stock: number, rate: number, seconds: number, hold: number, hoard: number = B.asking.hoard) =>
  round2(hold * Math.min(Math.max(0, stock), hoard * seconds * rate) + seconds * rate);

function raise(s: GameState, id: string, seconds: number, hold: number): void {
  const c = TECH_BY_ID[id].cost(s);
  // Une idée se paie en inspiration ; ce qui se paie aussi en euros suit les recettes.
  if (c.eur !== undefined) (s.tech.floor ??= {})[id] = Math.max(s.tech.floor?.[id] ?? 0, wait(s.money.eur, pace(s), seconds, hold));
  else (s.tech.floorInsp ??= {})[id] = Math.max(s.tech.floorInsp?.[id] ?? 0, wait(s.inspiration.points, s.inspiration.rate, seconds, hold));
}

/** Une amélioration s'affiche, `queue` autres attendent déjà d'être payées. `again` : un modèle est sorti, elle suit les recettes. */
export function setFloor(s: GameState, id: string, path: boolean, queue = 0, again = false): void {
  const d = TECH_BY_ID[id];
  if (!s.house.computer || !ASKED(d)) return;
  const A = B.asking;
  raise(s, id, (A.own[id] ?? (path ? A.path : A.seconds)) * (has(s, 'AS04') ? 1 : A.early) * (again ? A.again : 1 + A.queue * queue), again ? 0 : 1);
}

/** Les achats répétés fixent leur prix à l'achat d'avant et à chaque modèle. */
export function setRepeat(s: GameState, id: string): void {
  const E = B.energy;
  const M = B.machine;
  if (id === 'AS19' || id === 'ASX') {
    // Tout le stock, plus une attente : il ne se paie jamais dans la foulée du précédent.
    (s.tech.floorInsp ??= {})[id] = round2(s.inspiration.points + B.asking.own[id] * s.inspiration.rate);
    (s.tech.floor ??= {})[id] = wait(s.money.eur, pace(s), M.model.seconds, 0.5, 1);
  } else if (id in REPEAT) (s.tech.floor ??= {})[id] = wait(s.money.eur, pace(s), REPEAT[id](s), id in E.hold ? E.hold[id] : M.hold, id in E.hold ? E.hoard : B.asking.hoard);
}

/**
 * L'attente de chaque achat répété, en secondes de recettes. Ce qui manque est donné, ce qui est de trop est cher (24/12) :
 * des auteurs IA sans tokens, des puces sans courant ou des centrales au repos se paient jusqu'à deux fois le prix.
 */
const spare = (have: number, need: number) => Math.min(2, Math.max(0.7, have / Math.max(1e-9, need)));
const REPEAT: Record<string, (s: RO) => number> = {
  AS02: (s) => B.machine.baie.seconds * (s.staff.info ? B.machine.baie.infoDiscount : 1) * spare(s.machine.pu, tokenNeed(s)),
  AGENT: (s) => B.machine.agent.seconds * spare(tokenNeed(s), tokenSupply(s)),
  ...Object.fromEntries(Object.entries(B.energy.seconds).map(([id, t]) => [id, (s: RO) => t * spare(mwProd(s), mwCons(s))])),
};

/** Après chaque achat, les prix des achats répétés rattrapent les recettes : rien ne reste payable parce qu'il date d'hier. */
export function catchUp(s: GameState, bought: string): void {
  if (!has(s, 'AS01')) return;
  for (const id in REPEAT) if (id !== bought) (s.tech.floor ??= {})[id] = wait(0, pace(s), REPEAT[id](s), 0);
  if (bought !== 'IE18') raise(s, 'IE18', B.campaignSeconds, 0);
}

/** L'IA maison ouvre, un modèle sort : tout ce qui se répète suit le nouveau train de la maison. */
export function reprice(s: GameState): void {
  for (const id of ['AS19', 'ASX', ...Object.keys(REPEAT)]) setRepeat(s, id);
  for (const o of s.tech.offer ?? []) setFloor(s, o.id, false, 0, true);
}

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECHS.map((x) => [x.id, x]));

export function maxOf(d: TechDef): number {
  return d.max ?? 1;
}

export function canAfford(s: RO, c: Cost): boolean {
  // 24/12 : dans le rouge, plus aucun achat, même une idée.
  return s.money.eur >= 0 && (c.eur ?? 0) <= s.money.eur && (c.insp ?? 0) <= s.inspiration.points;
}

/** Disponible à l'achat (visible, pas épuisé). */
export function available(s: RO, d: TechDef): boolean {
  return d.visible(s) && owned(s, d.id) < maxOf(d);
}
