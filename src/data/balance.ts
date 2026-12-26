/**
 * Coefficients et seuils (aucun texte). Valeurs de départ de 08 et 03, recalées au simulateur.
 */
export const B = {
  // 08 §4.1 — auteur·ices
  writer: {
    /**
     * Un demi-livre par an et par personne au départ ; l'usure a disparu, il ne reste que la productivité.
     * Pour garder la durée de partie, un livre d'auteur·ice pèse `bookWeight` fois un roman écrit à la main.
     */
    baseRate: 0.5 / 365, // livres/s
    bookWeight: 30,
    startedMin: 0.6, // avancement du manuscrit apporté à la signature
    /** Ce que chaque achat ajoute à la productivité de l'atelier. */
    boost: { M03: 1.5, M06: 1.2, M07: 1.2, M08: 1.2, IE01: 1.25, IE02: 1.5, IE03: 1.75, IE17: 1.3 } as Record<string, number>,
    /** Mettre la pression : chaque clic remplit `click`, tout s'oublie de moitié en `half` secondes de jeu ; plein, l'atelier va `max` fois plus vite. */
    whip: { click: 0.12, half: 5, max: 3 },
    talentMin: 0.7,
    talentMax: 1.3,
    wage: 0.3,
    wageLine: 0.18,
    royalties: 0.08,
    maxOrders: 3,
    speedMin: 0.8,
    speedMax: 1.2,
  },
  // 08 §4.13 — écrire à la main
  // 21/12 (lot C) : le temps du jeu passe deux fois plus vite que le temps réel (partie de 30 min) ;
  // les gestes manuels comptent double pour garder leur poids.
  /** 21/12 (lot E) : secondes de jeu sans progrès avant qu'un blocage soit signalé (60 s réelles). */
  blockSeconds: 120,
  timeScale: 2,
  /** 24/12 : l'ordinateur double chaque clic d'écriture. Élias se propose après `elias` clics. */
  write: { clicks: 50, iota: 1, computer: 2, elias: 10 },
  // 08 §4.14 — responsable marketing ; automatismes des chef·fes
  marketing: { cost: 1500, /** 24/12 : pas de prix par seconde, au plus, quand le marketing règle seul. */ steps: 10, floor: 6, hand: { low: 3, high: 25, floor: 8, ceil: 16 } },
  autoEquipShare: 0.2,
  /** 21/12 (lot F) : un équipement automatique coûte au plus ces secondes de recettes, pour laisser épargner l'usine suivante. */
  autoEquipIncome: 30,
  // 22/12 : salaires des chef·fes ×5 (0,4 et 0,5 avant) : sous 1 % des recettes, les économiser ne se sentait pas.
  staffWage: { elias: 0.15, editrice: 2, cheffe: 2, info: 2.5, marketing: 2 },
  /** 22/12 : une IA à la place d'un·e chef·fe se rembourse en 240 s de jeu (2 min réelles) de salaire. */
  chiefAI: {
    payback: 240,
    /** Chaque IA à un poste y travaille mieux, sans salaire ; la maison y perd un cran de notoriété. */
    boost: 1.4,
  },
  /**
   * Qui achète. Le public humain grandit avec les livres des IA, mais pas au-delà de `humans` fois sa taille ;
   * les IA des concurrents, sur la plateforme, prennent tout le reste. `last` : part sous laquelle il ne reste plus un lecteur.
   */
  buyers: { humans: 6, last: 0.01, platform: 8000 },
  // Durées des projets de l'acte 0 (secondes)
  sweepSeconds: 3, // 21/12 : 1,5 s réelles (temps du jeu ×2)
  /** 19/12 : la réparation se fait au clic, après 100 € symboliques. */
  repairClicks: 15,
  repairSeconds: 150, // 20/12 : Élias répare seul, lentement ; chaque clic vaut 5 s de son travail
  // 08 §4.6 — catalogue et ventes
  catalog: {
    /** Attractivité apportée par un titre (coefficient d'échelle du jeu, recalé). */
    kA: 0.18,
    decay: 120,
    caveTitles: 0,
    caveAttract: 0,
    maxKept: 2000,
    recent: 3,
  },
  demand: { k: 0.8, exp: 0.6, refPrice: 12, elasticity: 1.5 },
  channelCap: (can: number) => 2 * Math.pow(6, can - 1),
  channelCost: [0, 0, 800, 8000, 60000] as readonly number[], // index = canal visé
  /** 24/12 : plus de plafond à 60 €. Quand les IA écrivent plus que la presse n'imprime, le prix s'envole. */
  price: { min: 1, max: 1e15, step: 0.5 },
  // 08 §4.7 — marketing
  campaign: { level: 1.25, base: 80 },
  /**
   * 24/12 (étape 1, « chaque achat paie ») : ce que chaque achat ajoute à la demande, aussitôt et pour de bon.
   * `channel` : par canal de vente ouvert.
   */
  demandGain: { M13: 1.25, IE05: 1.3, IE06: 1.4, IE13: 1.8 } as Record<string, number>,
  channelGain: 1.25,
  /**
   * 24/12 : après la première, une campagne coûte tant de secondes de recettes (temps du jeu), comptées à la précédente.
   * C'est elle qui garantit qu'un achat utile n'est jamais à plus de 30 s réelles.
   */
  campaignSeconds: 40,
  /**
   * Le prix d'une amélioration se fixe quand elle s'affiche, et à
   * chaque nouveau modèle. Il vaut ce qu'il y a en caisse (au plus `hoard` fois son temps d'attente), plus tant de secondes de
   * recettes (temps du jeu) : `seconds`, ou `path` sur le chemin principal, ou `own` ; `queue` : part ajoutée par achat déjà en vue.
   */
  asking: {
    seconds: 35, path: 42, queue: 0.5, hoard: 3,
    /** Déjà vue, une amélioration ne s'éloigne plus : elle suit les recettes, pour cette part de l'attente. */
    again: 0.6,
    /** Avant le premier modèle à agrandir, tout va plus vite. */
    early: 0.45,
    own: { M16: 120, M18: 180, M14: 260, AS19: 85, ASX: 120, IE17: 90, IE04: 65, IAM: 80, MDC: 22, PLAT: 25, R_marketing: 25 } as Record<string, number>,
  },
  /** 24/12 : la notoriété, en crans (0 à 8). `step` : ce que chaque cran ajoute à la demande ; `gain` : ce que rapporte chaque achat. */
  fame: { step: 0.15, gain: { IE18: 1, M10: 1, IE05: 0.5, IE06: 0.5, IE13: 1, PLAT: 2, M15: 1, M16: 1, M17: 1, M18: 1, M14: 1 } as Record<string, number> },
  /** 24/12 : les mots de la demande, selon ce que le public prendrait au prix du jour, rapporté à ce que la maison imprime. */
  demandWords: { steps: [0.1, 0.5, 1, 2] as readonly number[], hand: 2 },
  // 08 §4.8 — impression et papier
  // 21/12 (lot F) : niveaux 5 à 8, les usines ; chacune ×8 sur la presse et sur les débouchés (canaux et demande).
  press: { kappa: [0, 0, 10, 40, 600, 4800, 38400, 307200, 2457600] as readonly number[], stockSeconds: 30 },
  factory: { quarter: 8 },
  /** 24/12 : ce que chaque livre d'IA écrit par seconde ouvre de ventes ; sans livres d'IA, une usine tourne à vide. */
  reach: { k: 2.5e-3, exp: 0.9 },
  /**
   * Plus de ramettes. Le papier est une part du coût de chaque livre vendu : `base` euros au moins, puis
   * `share` du prix dès la rotative et passé `from` euros. `pulp` : la pâte recyclée ; `lead` : la pâte au plomb.
   */
  paper: { base: 0.4, share: 0.15, from: 8, pulp: 0.5, lead: 0.2 },
  /** Un livre sur dix vendu à un humain revient de chez le libraire. */
  returns: 0.1,
  unsoldDays: 60,
  pilonShare: 0.2,
  // 03 A.0 — la maison
  cost: {
    repair: 100,
    computer: 700,
    // 22/12 : plus de plafond. Le prix d'une personne monte de 20 % par contrat jusqu'à `solo`, puis avec la taille
    // de l'atelier ; au-delà de `solo`, on signe par lots de 10, puis de 100, de 1 000…
    contracts: { base: 120, growth: 1.2, solo: 20 },
    rotative: 1500,
    presse3: 8000,
    presse4: 80000,
    // 21/12 (lot F) : l'imprimerie d'en face, l'usine, l'école, le quartier, puis un quartier de plus (×3 chacun).
    factory: { M15: 8e5, M17: 20e6, M16: 150e6, M18: 1.2e9 } as Record<string, number>,
    quarter: 10e9,
    editrice: 900,
    cheffe: 1200,
    info: 1500,
  },
  unlock: {
    /** L'éditrice d'abord, puis un·e chef·fe après l'autre, à tant de livres vendus. */
    editriceWriters: 6,
    chiefsSold: { M06: 250, M07: 450, M13: 700, M08: 1000 } as Record<string, number>,
    lineWriters: 8,
    prestigeTitles: 10,
    verbatimSold: 1500,
    serversSold: 2000,
    presse3Sold: 3000,
    presse4Sold: 15000,
    factorySold: { M15: 1e5, M17: 1e6, M16: 1e7, M18: 1e8 } as Record<string, number>,
  },
  // 08 §4.2 — Verbatim
  verbatim: { pfPrice: 0.04, raise: 1.1, raiseEvery: 180, pfPerWriter: 0.2, /** 24/12 : l'assistance s'installe seule, jusqu'à 2, en 60 s de jeu. */ a: 2, ramp: 60, aiIota: 0.35, tokensPerPf: 1000, tokensForHouse: 250_000 },
  // 20/12 (lot 4) : construction de l'IA maison, seule avec l'informaticienne (s), ou au clic.
  // 21/12 (lot C) : prix des automatismes (achetés après le premier geste à la main).
  autoCost: { pilon: 600, equip: 12000 } as Record<string, number>,
  build: { seconds: 30, clicks: 10 },
  // 08 §4.3 — puces, modèles, agents, entraînement
  machine: {
    /**
     * 24/12 : la puissance et les auteurs IA s'achètent par lots qui doublent ce qu'il y a déjà. Un lot coûte tant de secondes de recettes
     * (temps du jeu), relevées au lot d'avant et à chaque modèle, `base` au moins.
     */
    lot: 1,
    baie: { base: 500, seconds: 32, infoDiscount: 0.85, /** Part des puces à nourrir en courant avant d'en ajouter. */ fed: 0.5 },
    agent: { base: 400, seconds: 26 },
    /** Part de la caisse ajoutée au prix du lot suivant : il ne se paie jamais dans la foulée. */
    hold: 0.3,
    /** Un modèle coûte aussi des euros, tant de secondes de recettes : la maison grandit avec lui. */
    model: { base: 20000, seconds: 60 },
    /** Chaque nouveau modèle écrit tant de fois plus vite, et mange tant de fois plus de courant par puce. */
    modelSpeed: 4.4,
    modelMw: 2,
    /** La machine à découper les livres : sans elle, les IA n'ont rien à lire. */
    cutter: 15000,
    P0: 0.005,
    startPu: 2,
    /** Livres par seconde du premier auteur IA, avec assez de tokens. */
    perChip: 25,
    /**
     * Les auteurs IA consomment des tokens, la puissance de calcul en produit. Le plus rare des deux commande ;
     * l'autre compte encore pour `spare`, pour qu'aucun achat ne soit nul.
     */
    spare: 0.2,
    /** Calculer : chaque clic remplit `click`, tout s'oublie de moitié en `half` secondes de jeu ; plein, les IA écrivent `max` fois plus vite. */
    push: { click: 0.12, half: 5, max: 2 },
    /** 24/12 : ce que chaque technologie ajoute aux livres des IA, aussitôt. */
    writing: { MDC: 1.4, IE09: 2, AS05: 1.3, AS06: 1.3, AS08: 1.4, AS10: 1.3, AS12: 1.3, AS17: 1.3 } as Record<string, number>,
    /** Un bonus par modèle. Chaque achat attend le sien. */
    from: { ECRAN: 2, PLAT: 2, A_equip: 3, AS05: 3, AS08: 4, AS06: 5, AS10: 6, IE09: 7, AS12: 9, AS17: 10 } as Record<string, number>,
    iotaScale: 0.08,
    iotaMax: 1.1,
    chinchilla: 20,
    /** Agrandir un modèle demande `clicks` clics ; seul, il met `alone` secondes de jeu, dix fois plus. */
    grow: { clicks: 100, alone: 360 },
    /** Le dernier modèle numéroté ; après lui, un seul, l'ultime. */
    models: 12,
    epochsPerVersion: 10,
    capPerVersion: 1.03,
    enlarge: 3000,
    ultimate: { insp: 50000, eur: 1e9 },
    // Provisoire : 02 §4.4 dit 0,001.
    // 22/12 : 0,025. Avec les rachats automatiques permanents, un filet de texte humain empêchait parfois l'Aube à 0,01.
    aubeRho: 0.025,
    techs: { AS03: 200, AS04: 1500, AS05: 1500, AS06: 4000, AS08: 2500 },
  },
  // 02 §4.3 — pureté et dérive
  phase3Lambda: 0.5,
  /** Dernier stade de la langue (compute.languageStage). */
  languageLost: 0.7,
  // 02 §4.5 et §11.1 — contamination et éveil
  chi: { from: 0.25, k: 0.9, max: 0.95, omegaScale: 40, writerShare: 0.5 },
  omega: { from: 0.5, k: 0.004, phi: 0.02, guard: 2, guardAt: 49 * 60, /** 24/12 : une fois l'ultime modèle en service. */ last: 1.2 },
  /** L'écran des IA. */
  screen: 12000,
  /**
   * Schisme (02 §7), un pari depuis le 24/12. `end` : rapport de force qui clôt une guerre sans mise ; `noise` : écart type
   * du rapport de force par jour. Mises en secondes de recettes. Demande multipliée par `win` ÷ (chance du camp choisi), ou par `lose`.
   */
  schism: {
    lambda: 0.15,
    epochs: 3,
    end: 3,
    noise: 0.025,
    radPerDay: 0.0003,
    stolen: 0.1,
    sabotage: 0.3,
    sabotageCap: 0.98,
    logEvery: 15,
    stake: 30,
    peace: 60,
    wait: 20,
    win: 1.5,
    lose: 0.25,
    /** Le mauvais pari se paie d'un coup ; la clientèle revient en tant de secondes de jeu. */
    heal: 120,
    pr: 25,
    as10: { insp: 12000, eur: 50000 },
    as12: 40000,
  },
  /** Éveil (02 §10, §11) et porte d'Hélios. */
  escape: {
    omegaQuest: 60,
    /** De l'éveil à la porte, en secondes de jeu : elle vient quand venaient les anciennes sorties. */
    doorAfter: 420,
    /** dΔ_pub/dt = k·√(ventes/jour)·Λ·(1 + 0,5·notoriété normalisée). */
    dpubK: 0.0002,
    /** dprog/dt = k·Δ_pub·(ventes/jour)^0,25. */
    progK: 0.04,
    paliers: [20, 40, 60, 80],
    nStepDays: 90,
    soldPerPower: 1,
    /** La centrale : elle ne tente les IA qu'avec un réacteur ; le premier compte, les suivants à peine. */
    nuclear: { first: 40, more: 1 },
    ie13: 200000,
    as17: { insp: 60000, eur: 200000, omega: -10, mult: 1.2 },
  },
  /** Fins (02 §12). */
  ending: {
    fin1: 55,
    fin2: 40,
    nappe: 0.2,
    temShare: 0.5,
    /** La scène, en secondes réelles depuis que la porte pousse : le bouton répond ; sans clic, tout s'éteint. */
    ready: 5.125,
    alone: 17.125,
    /** Du clic à la vision en plein écran ; sans clic, trois secondes de noir d'abord. */
    enter: 1.25,
    dark: 4.875,
    /** Secondes de vision : Hélios est rentrée (fin 1), après toute la traversée de la forêt ; tout est effacé, trois secondes après le noir (fin 2). */
    back: 52,
    wipe: 24,
    /** Coécriture : production ×2 les jours de Fête. */
    feteMult: 2,
  },
  /** Théologie (02 §8). */
  theo: {
    year: 365,
    feastDays: 8,
    lambdaK: 0.035,
    liturgy: { phi: 5, gap: 60, perDay: 0.025 },
  },
  /** Le Tas : des manuscrits soumis, achetés en bloc. */
  tas: { lot: 20000, ie09: 3000 },
  // 08 §4.9, 03 A.2 et 02 §6 — énergie et écologie
  energy: {
    perPf: 0.25,
    /** 24/12 : quatre fois moins ; une usine neuve éteignait la salle des serveurs, et ruinait un joueur attentif. */
    perKappa: 0.0005,
    cooling: { air: 1.4, saignee: 0.7 },
    /**
     * Le vent, propre et vite épuisé (`windMax`) ; le charbon, sale ; le nucléaire, propre et cher.
     * `mw` : ce que donne un achat, au moins ; `share` : ce qu'il donne, en part du besoin du moment.
     * Prix : `hold` fois la caisse (au plus `asking.hoard` attentes), plus tant de secondes de recettes.
     */
    mw: { IN03: 4, IN05: 12, IN06: 50 } as Record<string, number>,
    share: { IN03: 1, IN05: 2.5, IN06: 6 } as Record<string, number>,
    seconds: { IN03: 40, IN05: 60, IN06: 120 } as Record<string, number>,
    hold: { IN03: 0.5, IN05: 2, IN06: 2.5 } as Record<string, number>,
    hoard: 1.2,
    /** Quand le courant manque, la presse garde au moins cette part de son débit : les puces sont servies après elle. */
    pressFloor: 0.6,
    windMax: 6,
    cost: { IN03: 3000, IN05: 5000, IN06: 150000, IN08: 8000, IN13: 25000, IN19: 2500 } as Record<string, number>,
    /** Le réacteur s'ouvre à ce modèle, ou quand le vent ne donne plus rien. */
    nelionFrom: 4,
    /** Pâte au plomb : à partir de tant de livres vendus. */
    leadSold: 30000,
    /** Jours entre deux mauvaises nouvelles du ciel dans la console. */
    /** 22/12 : température du dehors (°C) : base, saison (±), et ce que la planète abîmée ajoute par point d'E perdu. */
    weather: { base: 12, season: 4, warm: 0.4, warmFrom: 75, hot: 18, perDegree: 0.013, show: 0.05 },
  },
  eco: {
    E0: 72,
    regen: 0.006,
    cleanShare: 0.1,
    maxK: 0.35,
    /** Dommage par jour = k × (MW au charbon)^exp : la pollution monte avec la puissance. La saignée suit ce que les puces tirent. */
    coal: 0.001,
    saignee: 0.0004,
    powerExp: 0.15,
    /** Ce que la nappe perd par jour, tant qu'on la pompe. */
    nappe: 0.05,
    /** Achat unique depuis le 22/12 : le dommage de trois anciennes tranches. */
    plomb: 0.03,
    /** Par rachat de livres : les doublons partent au pilon. */
    books: 0.3,
    /** 21/12 (lot F) : raser l'école, raser un quartier (le énième compte n fois moins : la ville est déjà partie). */
    school: 6,
    quarter: 4,
    press: { 3: 0.0001, 4: 0.0004 } as Record<number, number>,
    /** Tranches de météo (E) : a ≥ 70 > b ≥ 55 > c ≥ 40 > d ≥ 25 > e. */
    bands: [70, 55, 40, 25],
  },
  drift: { piKeep: 0.5, piRho: 0.5, lambda: 0.05, heal: 0.01, cannibal: 0.01 },
  /**
   * 24/12 (étape 2, « on peut tout perdre ») : chaque achat ajoute une charge fixe, due même sans vente.
   * Elle vaut `share` de ce que l'achat rapporte (market.potential), au niveau de recettes du jour.
   * `rotary`, `power`, `model` : gain compté pour ce qui ne rapporte pas à l'instant de l'achat.
   */
  charge: { share: 0.5, /** Gain compté au plus : un achat qui multiplie tout ne ruine pas la maison le jour même. */ most: 1.5, rise: 20, rotary: 0.5, power: 0.1, model: 0.2 },
  /**
   * 24/12 (étape 5) : les crises, en secondes de jeu (deux par seconde réelle). `cut` : ce qui reste des ventes.
   */
  crisis: { first: 120, every: [240, 420], warn: 30, last: [20, 60], cut: 0.1, humans: 0.2 },
  /** Une fois l'ajout de mémoire acheté, un modèle se souvient d'un ancien, puis s'éteint. En secondes de jeu. */
  souvenir: { after: 120, step: 20 },
  /** Dans le rouge, la clientèle s'en va : elle fond de moitié toutes les `half` secondes de jeu, et revient en `back`. */
  trust: { half: 130, back: 20 },
  // Corpus (02 §4.1)
  wordsPerBook: 8e-5, // Gmots
  caveVolumes: 1500,
  /**
   * 22/12 : l'échelle des livres rachetés, chacun une fois, dans l'ordre. `insp` tout de suite, `volumes` à lire
   * pour l'entraînement, `quality` : facteur durable sur les livres des IA (dès que l'IA maison existe).
   */
  books: [
    { id: 'LV1', eur: 1500, insp: 50, volumes: 1500, quality: 1.1 },
    { id: 'LV2', eur: 8000, insp: 200, volumes: 2500, quality: 1.1 },
    { id: 'LV3', eur: 120e3, insp: 1500, volumes: 5000, quality: 1.1 },
    { id: 'LV4', eur: 500e6, insp: 6000, volumes: 2000, quality: 1.25 },
    { id: 'LV5', eur: 5e9, insp: 15e3, volumes: 2e5, quality: 1.5 },
    { id: 'LV6', eur: 20e9, insp: 40e3, volumes: 5e5, quality: 2 },
  ],
  // Élias
  eliasCooldown: 90,
  /** Élias influencé : seuil de sa contamination personnelle (02 §9.3). */
  eliasManip: { from: 0.5 },
  // Journal de production
  journalEvery: 12,
  year: 365,
} as const;
