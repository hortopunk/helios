/**
 * État unique du jeu (04 §1.2), découpé en tranches par système.
 * La tranche `hidden` n'est jamais lue par l'interface : elle passe par selectVisible().
 */
import type { RngState } from './rng';
import type { LogLine } from './bus';

export const SAVE_VERSION = 8;

export type Phase = 'acte0' | 'acte1' | 'acte2' | 'phase2' | 'phase3' | 'phase4';

export interface Writer {
  id: number;
  name: string;
  talent: number;
  /** Personnes signées ensemble (22/12) : une seule fiche par lot. Absent : une personne. */
  n?: number;
  /** Avancement du manuscrit en cours, de 0 à 1. */
  progress: number;
  /** Vitesse propre d'écriture (0,8 à 1,2). */
  speed?: number;
  /** Commandes en attente (acte 0) ; ignoré quand la commande est permanente. */
  orders: number;
  status: 'active' | 'gone' | 'fired';
  manuscripts: number;
}

export interface TitleRec {
  t: string;
  a: string;
  /** Stade de langue au moment de la publication (jamais affiché). */
  s: number;
  /** Jour de publication. */
  d: number;
  /** Origine : h humain, x assisté, i IA, f fonds. */
  o: 'h' | 'x' | 'i' | 'f';
}

export interface Cohort {
  day: number;
  n: number;
}

export interface GameState {
  version: number;
  seed: number;
  rng: RngState;
  time: { day: number; tick: number; play: number };
  meta: {
    phase: Phase;
    phaseAt: Partial<Record<Phase, number>>;
    started: boolean;
    ending: 0 | 1 | 2;
    /** 24/12 : l'entreprise vient d'être vendue ; l'écran de démarrage efface tout. */
    sold?: boolean;
  };
  house: {
    sweep: number; // -1 : pas commencé ; 0..1 en cours ; 1 fini
    repair: number; // idem
    computer: boolean;
    /** Roman écrit à la main par le joueur : avancement 0..1, et nombre de romans finis (13/12). */
    own: number;
    written: number;
    flushed: number;
  };
  money: {
    eur: number;
    revenueTotal: number;
    /** 24/12 : charges fixes par seconde, humains et IA ; chaque achat en ajoute. */
    fixed: { h: number; ia: number };
    /** Meilleures recettes lissées : les nouvelles charges se calculent dessus. */
    scale: number;
    /** La clientèle qui reste (1) : elle s'en va tant que la maison est dans le rouge. */
    trust: number;
  };
  /** 19/12 : nombre de fois où le joueur a fait chaque geste à la main (débloque les automatismes). */
  manual: Record<string, number>;
  writers: {
    list: Writer[];
    nextId: number;
    /** 20/12 (lot 3) : avancée de la barre de parution commune (0..1). */
    pub?: number;
    /** 24/12 : la pression mise sur l'atelier (0 à 1). */
    whip: number;
  };
  staff: {
    elias: boolean;
    editrice: boolean;
    cheffe: boolean;
    info: boolean;
    /** Responsable marketing (M-13) et ses automatismes. */
    marketing: boolean;
    autoPrice: boolean;
    /** Informaticienne : équiper seule la salle des serveurs. */
    autoEquip: boolean;
  };
  /** Sous-traitance Verbatim (08 §4.2). */
  verbatim: { a: number; rented: number; priceMult: number; sinceRaise: number; /** 20/12 (lot 4) : tokens achetés à Verbatim depuis le début. */ bought?: number };
  press: { level: number; clickCredit: number };
  catalog: {
    count: number;
    list: TitleRec[];
    attract: number;
  };
  market: {
    price: number;
    /** 24/12 : la notoriété, en crans (0 : maison insignifiante, 8 : monopole). */
    fame: number;
    channel: number;
    campaigns: number;
    stock: Cohort[];
    unsold: number;
    sold: number;
    printed: number;
    salesRate: number;
    revenueRate: number;
    demand: number;
    /** Pilon automatique des invendus (avec la rotative). */
    autoPilon: boolean;
  };
  /** Ligne éditoriale : −1 exigeant … +1 slop (08 §4.12). */
  inspiration: { points: number; total: number; human: number; ai: number; /** Ce qui rentre, par seconde, lissé. */ rate: number };
  /** Corpus visible (02 §4.1) : texte humain non lu et déjà lu, en Gmots. */
  /** Hfake, Hreadfake : part synthétique cachée dans le texte « humain » (02 §4.5), jamais affichée. */
  corpus: { Hnew: number; Hread: number; Hstart: number; humanRate: number; emptySince: number; Hfake: number; Hreadfake: number };
  /** Salle des serveurs (08 §4.3) : puces, répartition σ, agents, modèle, entraînement. */
  machine: {
    pu: number;
    agents: number;
    P: number;
    Ptarget: number;
    v: number;
    training: boolean;
    /** Gmots lus pour la version en cours, et pour l'époque en cours. */
    versionRead: number;
    epochRead: number;
    epochHuman: number;
    /** Part « humaine » telle que la maison la croit (Tas, humains contaminés compris). */
    epochBelieved: number;
    epochs: number;
    capMult: number;
    aiCredit: number;
    aiRate: number;
    T: number;
    perf: number;
    /** 24/12 : calculer (0 à 1), et ce que les clics ont ajouté au modèle en cours, pas encore lu. */
    push: number;
    grown: number;
    /** 20/12 (lot 4) : construction de l'IA maison (0..1), absente tant qu'elle n'est pas lancée. */
    build?: number;
  };
  tech: {
    owned: Record<string, number>;
    /** Achats proposés dans la section Améliorations (tech/offer.ts). */
    offer?: { id: string; since: number; ready: number }[];
    /** Achats qui ont cédé leur place : quand. */
    offerLeft?: Record<string, number>;
    /** 24/12 : prix plancher en euros de chaque amélioration, fixé quand elle s'affiche. */
    floor?: Record<string, number>;
    /** Le même, en inspiration. */
    floorInsp?: Record<string, number>;
  };
  events: {
    fired: Record<string, number>;
    lastElias: number;
    /** Projets ponctuels en attente d'une réponse du joueur. */
    pending: string[];
    /** Nouveautés (éléments qui apparaissent) : temps de jeu en secondes, pour le simulateur. */
    novelties: number[];
    eliasQueue: { key: string; vars?: Record<string, string | number> }[];
    /** Répliques déjà prononcées (chacune une seule fois). */
    eliasSaid: Record<string, number>;
    /** Derniers extraits du journal tirés (pas de répétition à court terme). */
    journalRecent: number[];
  };
  log: { lines: LogLine[]; seq: number };
  options: { compact: boolean; glyphs: boolean; contrast: boolean; blink: boolean; vibrate: boolean; textSize: number; test?: boolean };
  /** Énergie (08 §4.9) : visible (MW, refroidissement, pâte). */
  energy: {
    prod: number;
    cons: number;
    perf: number;
    /** 24/12 : puissance installée, par source (MW). */
    mw: Record<string, number>;
  };
  /** Crises (24/12) : celle qui vient ou qui dure, son début, sa fin, la suivante (secondes de jeu), et combien de fois chacune. */
  crisis: { kind: 'panne' | 'ia' | null; at: number; end: number; next: number; seen: Record<string, number> };
  /** Schisme (02 §7) : deux lignées en guerre, un seul pari. Les forces ne s'affichent qu'en part du calcul. */
  schism: {
    /** Époques terminées depuis l'ouverture des lignées. */
    epochs: number;
    state: 'none' | 'war' | 'fabl' | 'axom' | 'concordat';
    /** Forces des factions. */
    F: { F: number; A: number };
    /** Part du calcul volée pendant la guerre. */
    stolen: number;
    /** Le pari du joueur : un camp, la paix, ou rien encore ; quand, et avec quelle chance. */
    bet: 'F' | 'A' | 'paix' | null;
    betAt: number;
    odds: number;
    /** Ce que le pari a fait de la demande. */
    gain: number;
    lastLog: number;
    logs: { F: number; A: number };
  };
  /** L'éveil (02 §11) et la porte d'Hélios, seule sortie. */
  escape: {
    /** Quête de l'extérieur commencée (Ω ≥ 60), et par où les IA poussent en attendant : la langue ou la centrale. */
    quest: number;
    strategy: 'L' | 'N' | null;
    /** La langue : progression du Lexique public (0 à 80), paliers annoncés. */
    prog: number;
    palier: number;
    /** La centrale : étape (0 à 4), date de la prochaine. */
    nStep: number;
    nNext: number;
    /** Temps de jeu où la porte s'est mise à pousser, puis où elle s'est ouverte (−1 sinon). */
    door: number;
    open: number;
  };
  /** Les deux fins (02 §12). */
  ending: {
    stage: 'none' | 'fin1' | 'fin2';
    /** Le monde au moment de la sortie, sa bande, la fin retenue. */
    W: number;
    band: 'a' | 'gris' | 'b';
    fin: 0 | 1 | 2;
    /** Personne n'a cliqué : la fin vient seule, dans le noir. */
    muet: boolean;
    /** Fin 1 : Hélios est rentrée. */
    welcomed: boolean;
    /** Fin 2 : effacement demandé. */
    wipe: boolean;
  };
  /** Théologie du Faisceau (02 §8) : fêtes de l'Aube, décrets, liturgie. Rien n'est affiché sauf les décrets révélés. */
  theo: {
    /** Fin de la fête en cours (jour), −1 sinon. */
    feastUntil: number;
    /** Nombre d'anniversaires de l'Aube déjà fêtés. */
    feasts: number;
    /** Jour de la première assemblée (l'Axe), −1 avant. */
    axe: number;
    /** Refus déjà opposés. */
    refusals: number;
    lastLiturgy: number;
    liturgy: number[];
  };
  hidden: {
    E: number;
    Dcum: number;
    /** Contamination personnelle d'Élias (02 §9.3). */
    eliasChi: number;
    /** Part humaine supposée de la dernière époque (comptant le Tas et les humains contaminés). */
    rhoBelieved: number;
    TemMax: number;
    /** Baisse de la nappe (saignée phréatique). */
    nappe: number;
    Spool: number;
    rho: number;
    Pi: number;
    Lambda: number;
    chi: number;
    Phi: number;
    Omega: number;
    Tem: number;
    dpub: number;
    pr: { L: number; N: number };
    /** Radicalisation des lignées (02 §7) : F = Fabl.0, A = ∀xom. */
    rad: { F: number; A: number };
    eliasYears: number;
    /** Jour de l'Aube (−1 : pas encore). */
    aube: number;
    epochsSinceAube: number;
    lastRhoE: number;
  };
}


export const START_EUR = 200;

export function newState(seed: number): GameState {
  return {
    version: SAVE_VERSION,
    seed,
    rng: { seed, n: 0 },
    time: { day: 0, tick: 0, play: 0 },
    meta: { phase: 'acte0', phaseAt: { acte0: 0 }, started: false, ending: 0 },
    house: { sweep: -1, repair: -1, computer: false, own: 0, written: 0, flushed: 0 },
    money: { eur: START_EUR, revenueTotal: 0, fixed: { h: 0, ia: 0 }, scale: 0, trust: 1 },
    manual: {},
    writers: { list: [], nextId: 1, whip: 0 },
    staff: { elias: true, editrice: false, cheffe: false, info: false, marketing: false, autoPrice: false, autoEquip: false },
    verbatim: { a: 0, rented: 0, priceMult: 1, sinceRaise: 0 },
    press: { level: 0, clickCredit: 0 },
    catalog: { count: 0, list: [], attract: 0 },
    market: {
      price: 12,
      fame: 0,
      channel: 1,
      campaigns: 0,
      stock: [],
      unsold: 0,
      sold: 0,
      printed: 0,
      salesRate: 0,
      revenueRate: 0,
      demand: 0,
      autoPilon: false,
    },
    inspiration: { points: 0, total: 0, human: 0, ai: 0, rate: 0 },
    corpus: { Hnew: 0, Hread: 0, Hstart: 0, humanRate: 0, emptySince: -1, Hfake: 0, Hreadfake: 0 },
    machine: {
      pu: 0, agents: 0, P: 0.005, Ptarget: 0.005, v: 1, training: false,
      versionRead: 0, epochRead: 0, epochHuman: 0, epochBelieved: 0, epochs: 0, capMult: 1, aiCredit: 0, aiRate: 0, T: 0, perf: 1, push: 0, grown: 0,
    },
    tech: { owned: {} },
    events: { fired: {}, lastElias: -1e9, pending: [], novelties: [], eliasQueue: [], eliasSaid: {}, journalRecent: [] },
    log: { lines: [], seq: 0 },
    options: { compact: true, glyphs: true, contrast: false, blink: true, vibrate: true, textSize: 1 },
    energy: { prod: 0, cons: 0, perf: 1, mw: {} },
    crisis: { kind: null, at: 0, end: 0, next: -1, seen: {} },
    schism: { epochs: 0, state: 'none', F: { F: 1, A: 1 }, stolen: 0, bet: null, betAt: 0, odds: 1, gain: 1, lastLog: -1e9, logs: { F: 0, A: 0 } },
    escape: {
      quest: -1, strategy: null, prog: 0, palier: 0, nStep: 0, nNext: -1, door: -1, open: -1,
    },
    ending: { stage: 'none', W: 0, band: 'a', fin: 0, muet: false, welcomed: false, wipe: false },
    theo: { feastUntil: -1, feasts: 0, axe: -1, refusals: 0, lastLiturgy: -1e9, liturgy: [] },
    hidden: {
      E: 72,
      Dcum: 0,
      eliasChi: 0,
      rhoBelieved: 1,
      TemMax: 0,
      nappe: 0,
      Spool: 0,
      rho: 1,
      Pi: 1,
      Lambda: 0,
      chi: 0,
      Phi: 0,
      Omega: 0,
      Tem: 0,
      dpub: 0,
      pr: { L: 0, N: 0 },
      rad: { F: 0, A: 0 },
      eliasYears: 0,
      aube: -1,
      epochsSinceAube: 0,
      lastRhoE: 1,
    },
  };
}

export type DeepReadonly<T> = T extends (infer U)[]
  ? readonly DeepReadonly<U>[]
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

export type RO = DeepReadonly<GameState>;
