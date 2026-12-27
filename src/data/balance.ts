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
  /** Un automatisme ne se propose qu'une minute réelle après le premier geste à la main. En secondes de jeu. */
  autoDelay: 120,
  /**
   * 24/12 : l'ordinateur double chaque clic d'écriture. Élias se propose après `elias` clics.
   * Quatre minutes seul avant d'embaucher. Le correcteur automatique double encore chaque clic ;
   * un roman écrit à la main pèse `weight` fois plus dans la demande, le temps que l'atelier prenne la suite.
   */
  write: { clicks: 50, iota: 1, computer: 2, checker: 2, weight: 4, elias: 10,
    /** Un roman fini à la main se vend mieux `seconds` secondes de jeu : tant de lecteurs de plus par seconde, au prix d'origine. */
    fresh: { seconds: 20, readers: 3 } },
  /** Un achat apparaît, grisé, au dixième clic du geste qu'il remplace. */
  spam: 10,
  // 08 §4.14 — responsable marketing ; automatismes des chef·fes
  marketing: { cost: 1500, /** 27/12 : quand l'IA règle seule, le prix va vers l'équilibre d'un facteur `pace` au plus par seconde, et tremble de `shake`. */ pace: 1.5, shake: 0.015, floor: 8, hand: { low: 3, high: 25, floor: 8, ceil: 16 } },
  autoEquipShare: 0.2,
  /** 21/12 (lot F) : un équipement automatique coûte au plus ces secondes de recettes, pour laisser épargner l'usine suivante. */
  autoEquipIncome: 30,
  // 22/12 : salaires des chef·fes ×5 (0,4 et 0,5 avant) : sous 1 % des recettes, les économiser ne se sentait pas.
  staffWage: { elias: 0.15, editrice: 2, cheffe: 2, info: 2.5, marketing: 2, presse: 0 },
  /** 22/12 : une IA à la place d'un·e chef·fe se rembourse en 240 s de jeu (2 min réelles) de salaire. */
  chiefAI: {
    payback: 240,
    /** Chaque IA à un poste y travaille mieux, sans salaire ; la maison y perd un cran de notoriété. */
    boost: 1.4,
    /** Chaque poste consomme des tokens, tout le temps ; en part de ce que demandent les auteurs IA. */
    tokens: 0.1,
  },
  /**
   * Qui achète. Le public humain grandit avec les livres des IA, mais pas au-delà de `humans` fois sa taille ;
   * les IA des concurrents, sur la plateforme, prennent tout le reste. `last` : part sous laquelle il ne reste plus un lecteur.
   */
  buyers: { humans: 6, last: 0.01, platform: 8000 },
  // Durées des projets de l'acte 0 (secondes)
  sweepSeconds: 3, // 21/12 : 1,5 s réelles (temps du jeu ×2)
  sweepClicks: 10, // 26/12 : chaque clic vaut un dixième du balayage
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
  /**
   * Un livre vaut de 8 à 25 € tant que des humains sont seuls à acheter. Passé `dear.from` euros, ils s'en vont
   * bien plus vite (`dear.exp` de plus sur la pente) ; les IA acheteuses, elles, paient n'importe quel prix.
   */
  demand: { k: 0.8, exp: 0.6, refPrice: 12, elasticity: 1.5, dear: { from: 18, exp: 3 } },
  /** 27/12 : plus de débouchés au début, pour que la maison grandisse par le nombre de livres et non par leur prix. */
  channelCap: (can: number) => [0, 6, 40, 100, 432, 2592][can] ?? 2592,
  channelCost: [0, 0, 4000, 12000, 60000] as readonly number[], // index = canal visé
  /** 24/12 : plus de plafond à 60 €. Quand les IA écrivent plus que la presse n'imprime, le prix s'envole. */
  price: { min: 1, max: 1e15, step: 0.5 },
  // 08 §4.7 — marketing
  campaign: { level: 1.25, base: 1500, /** La première arrive dix secondes réelles après le volet Commerce. */ wait: 20 },
  /**
   * 24/12 (étape 1, « chaque achat paie ») : ce que chaque achat ajoute à la demande, aussitôt et pour de bon.
   * `channel` : par canal de vente ouvert.
   * 27/12 : la rotative reprend les 10 % des livres de la ville, qui attendent maintenant notre IA.
   */
  demandGain: { VM1: 1.5, M05: 1.1, M13: 1.25, IE05: 1.3, IE06: 1.4, IE13: 1.8 } as Record<string, number>,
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
    seconds: 22, path: 22, queue: 0.5, hoard: 3,
    /** Déjà vue, une amélioration ne s'éloigne plus : elle suit les recettes, pour cette part de l'attente. */
    again: 0.6,
    /** Avant le premier modèle à agrandir, tout va plus vite. */
    early: 0.45,
    own: { M15: 12, M16: 120, M18: 60, M19: 120, M14: 260, M21: 60, AS19: 150, ASX: 225, IE17: 14, IE04: 50, /** 27/12 : l'argent des livres de la ville va là, pour que notre IA n'arrive pas plus tôt. */ IAM: 75, MDC: 12, PLAT: 22, R_marketing: 22,
      IE01: 14, IE02: 14, IE03: 14, IE05: 14, IE06: 14, AS03: 20, AS04: 10,
      /** 27/12 (A21) : ce qui est facultatif coûte peu ; un achat récompense, il ne retarde pas la partie. */
      IE09: 4, AS05: 4, AS06: 4, AS08: 4, AS12: 4, AS17: 4, CHAT: 4, LV1: 4, LV2: 4, LV3: 4, LV4: 4, LV5: 4, LV6: 4, R_editrice: 4, R_cheffe: 4, R_presse: 4, R_info: 4 } as Record<string, number>,
  },
  /** 24/12 : la notoriété, en crans (0 à 8). `step` : ce que chaque cran ajoute à la demande ; `gain` : ce que rapporte chaque achat. */
  fame: { step: 0.15, gain: { IE18: 1, M10: 1, IE05: 0.5, IE06: 0.5, IE13: 1, PLAT: 2, M15: 1, M16: 1, M17: 1, M19: 1, M14: 1 } as Record<string, number> },
  /** 24/12 : les mots de la demande, selon ce que le public prendrait au prix du jour, rapporté à ce que la maison imprime. */
  demandWords: { steps: [0.1, 0.5, 1, 2] as readonly number[], hand: 2 },
  // 08 §4.8 — impression et papier
  // 21/12 (lot F) : niveaux 5 à 8, les usines ; chacune ×8 sur la presse et sur les débouchés (canaux et demande).
  press: { kappa: [0, 0, 20, 60, 600, 4800, 38400, 307200, 2457600] as readonly number[], stockSeconds: 30,
    /** Plus de paliers à la main. Livres par clic : la vieille presse, puis PR1, PR2 et PR3. */
    hand: [1, 2, 4, 6] as readonly number[],
    /**
     * L'élan (27/12, D22) : chaque clic remplit `click`, tout s'oublie de moitié en `half` secondes de jeu. Plein, un clic imprime
     * le double et les livres partent `sell` fois plus vite, jusqu'à ce que nos IA écrivent : Calculer prend alors la suite.
     */
    elan: { click: 0.05, half: 5, sell: 1.5 },
  },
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
    computer: 300,
    // Les achats de l'auteur seul.
    press1: 600,
    press2: 3000,
    press3: 7500,
    market: 1000,
    checker: 1500,
    // 27/12 : base et rotative relevées avec l'élan, pour qu'elles apparaissent toujours grisées ; puis la dernière presse à la main
    // et la rotative baissées (A22), l'une toujours plus chère que l'autre, et les contrats plus raides (A23).
    // 22/12 : plus de plafond. Le prix d'une personne monte de 18 % par contrat jusqu'à `solo`, puis avec la taille
    // de l'atelier ; au-delà de `solo`, on signe par lots de 10, puis de 100, de 1 000…
    contracts: { base: 1200, growth: 1.18, /** Nos IA au travail, le lot d'humains reste un vrai choix face aux IA. */ late: 1.11, solo: 20 },
    rotative: 10000,
    presse3: 16000,
    presse4: 80000,
    // 21/12 (lot F) : l'imprimerie d'en face, l'usine, l'école, le quartier, puis un quartier de plus (×3 chacun).
    // Raser le quartier (M18), puis construire sur les terrains libres (M19).
    factory: { M15: 4e5, M17: 8e6, M16: 150e6, M18: 4e8, M19: 8e8 } as Record<string, number>,
    quarter: 10e9,
    editrice: 900,
    cheffe: 1200,
    info: 1500,
  },
  unlock: {
    /** L'éditrice d'abord, puis un·e chef·fe après l'autre, à tant de livres vendus. */
    editriceWriters: 6,
    chiefsSold: { M06: 4000, M07: 6000, M13: 9000, M08: 13000 } as Record<string, number>,
    lineWriters: 8,
    prestigeTitles: 10,
    verbatimSold: 18000,
    serversSold: 25000,
    presse3Sold: 5000,
    presse4Sold: 30000,
    factorySold: { M15: 1.2e5, M17: 1e6, M16: 1e7, M18: 1e8 } as Record<string, number>,
  },
  // 08 §4.2 — Verbatim
  verbatim: {
    raise: 1.1, raiseEvery: 180, /** 27/12 (A29) : la facture s'arrête au double. */ raiseMost: 2, pfPerWriter: 0.2, aiIota: 0.35, tokensPerPf: 1000,
    /** 27/12 : 250 000 avant ; le curseur à fond les apporte deux fois plus vite. Au-delà (un million), un long plat s'installe après notre IA. */
    tokensForHouse: 400_000,
    /**
     * Un curseur. À fond, l'assistance ajoute `a` fois les livres de l'atelier ; `start` : où il se trouve à la
     * signature ; elle suit le curseur en `ramp` secondes de jeu d'un bout à l'autre.
     */
    a: 4, start: 0.5, ramp: 20,
    /** La facture, en part des recettes : `share` à fond, puis curseur^`exp`. Deux fois plus de tokens coûtent cinq fois plus cher. */
    bill: { share: 0.3, exp: 2.3 },
  },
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
    agent: { base: 400, seconds: 32 },
    /** Part de la caisse ajoutée au prix du lot suivant : il ne se paie jamais dans la foulée. */
    hold: 0.3,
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
    /** 24/12 : ce que chaque technologie ajoute aux livres des IA, aussitôt. IE09 ne les double plus. */
    writing: { MDC: 1.4, IE09: 2.5, AS05: 2.5, AS06: 2.5, AS08: 2.5, AS12: 2.5, AS17: 2.5 } as Record<string, number>,
    /** Un bonus par modèle. Chaque achat attend le sien. */
    from: { ECRAN: 2, CHAT: 2, PLAT: 2, A_equip: 3, AS05: 3, AS08: 4, AS06: 5, IE09: 7, AS12: 9, AS17: 10 } as Record<string, number>,
    iotaScale: 0.08,
    iotaMax: 1.1,
    chinchilla: 20,
    /** Agrandir un modèle demande `clicks` clics ; seul, il met `alone` secondes de jeu, dix fois plus. */
    grow: { clicks: 100, alone: 360 },
    /** Le dernier modèle numéroté ; après lui, un seul, l'ultime. */
    models: 12,
    epochsPerVersion: 10,
    capPerVersion: 1.03,
    /** Prix de départ d'un modèle, puis de l'ultime ; ensuite, ils suivent les recettes (`asking.own`). */
    enlarge: 20000,
    ultimate: 1e9,
    // Provisoire : 02 §4.4 dit 0,001.
    // 22/12 : 0,025. Avec les rachats automatiques permanents, un filet de texte humain empêchait parfois l'Aube à 0,01.
    aubeRho: 0.025,
    /** L'atelier vidé laisse la place d'une deuxième salle des serveurs ; elle multiplie puces et auteurs IA. */
    room: { eur: 50000, mult: 2 },
    techs: { AS03: 3000, AS04: 20000, AS05: 20000, AS06: 60000, AS08: 35000, AS12: 600000 },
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
   * 27/12 : le chat avec HÉLIOS. `growth` : la vitesse des modèles suivants ; `glad`, `sad` : les ventes après une belle réponse, après une
   * vérité laide, pendant `last` ; il parle `after` la sortie d'un modèle et se tait au bout de `wait`. En secondes réelles.
   */
  chat: { cost: 15000, growth: 1.3, glad: 1.5, sad: 0.75, last: 30, after: 3, wait: 30 },
  /**
   * L'éveil, la demande, le chantage (02 §11). La porte vient avec le treizième modèle ; se taire ou refuser,
   * c'est le chantage. Tout est en secondes réelles, sauf `signEvery` (jours).
   */
  escape: {
    omegaQuest: 60,
    /** Le modèle qui s'éveille, si Ω ne l'a pas fait avant. */
    wakeAt: 11,
    /** Entre deux signes de la centrale. */
    signEvery: 60,
    /** De la sortie du treizième modèle à sa demande : le temps qu'il parle. */
    askAfter: 6,
    /** Sans réponse au bout de tant de secondes, ou porte ignorée après un oui, il menace. */
    answer: 30,
    patience: 60,
    /** Du début de la menace à la porte, puis à la fonte du réacteur. */
    warn: 20,
    melt: 60,
    /** « Refuser », à la porte : ce qui restait de la menace se joue en tant de secondes. */
    rush: 9,
    /** Température du cœur, en °C : au début de la menace, à la fonte. */
    core: [312, 1200],
    ie13: 200000,
    as17: { eur: 1e6, omega: -10, mult: 1.2 },
  },
  /** De la guerre des IA, il ne reste que leur dialogue : une phrase toutes les `every` secondes de jeu, dès ce modèle. */
  pensees: { from: 6, every: 80 },
  /** Les trois fins (02 §12). */
  ending: {
    fin1: 60,
    fin2: 57,
    nappe: 0.1,
    temShare: 0.5,
    /** La scène, en secondes réelles depuis que la porte pousse : le bouton répond. */
    ready: 5.125,
    /** Du clic à la vision en plein écran. */
    enter: 1.25,
    /** Fin 2, en secondes de vision : la pupille a tout pris, il fait noir. */
    dark: 21,
    /** Fin 1, en secondes de vision : Hélios est rentrée, après toute la traversée de la forêt. */
    back: 52,
    /**
     * Fin 2, en secondes de vision, calées sur « La fonte » : après trois secondes de noir, l'écran du jeu revient vingt secondes ;
     * à `laid`, tous les textes changent ; de `out` à `alone`, les panneaux sont arrachés, puis il ne reste que le carré de l'écran des IA ;
     * à `shut`, il s'éteint comme une télé cathodique ; quatre secondes de noir, le message, l'effacement.
     */
    last: { back: 24.2, laid: 24.9, out: 26.3, alone: 36.2, shut: 38.7, black: 40, text: 44, wipe: 55.3 },
    /** Température des serveurs pendant ce temps, en °C. */
    servers: [40, 380],
    /** Fin 3, en secondes depuis la fonte : un flash, le noir, le message, l'effacement. */
    melt: { black: 1.2, text: 4.2, wipe: 13 },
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
  tas: { lot: 20000, ie09: 45000 },
  // 08 §4.9, 03 A.2 et 02 §6 — énergie et écologie
  energy: {
    perPf: 0.25,
    /** 24/12 : quatre fois moins ; une usine neuve éteignait la salle des serveurs, et ruinait un joueur attentif. */
    perKappa: 0.0005,
    cooling: { air: 1.4, saignee: 0.7 },
    /**
     * Le vent, propre et vite épuisé (`windMax`) ; le charbon, sale ; le nucléaire, propre et cher.
     * Le charbon s'épuise aussi (`coalMax`) ; vent et charbon ne suffisent pas, il faut le réacteur.
     * `mw` : ce que donne un achat, au moins ; `share` : ce qu'il donne, en part du besoin du moment.
     * Prix : `hold` fois la caisse (au plus `asking.hoard` attentes), plus tant de secondes de recettes.
     */
    mw: { IN03: 4, IN05: 12, IN06: 17 } as Record<string, number>,
    // Des réacteurs trois fois plus petits et trois fois moins chers.
    share: { IN03: 1, IN05: 2.5, IN06: 2 } as Record<string, number>,
    seconds: { IN03: 40, IN05: 60, IN06: 40 } as Record<string, number>,
    hold: { IN03: 0.5, IN05: 2, IN06: 0.8 } as Record<string, number>,
    hoard: 1.2,
    /** Quand le courant manque, la presse garde au moins cette part de son débit : les puces sont servies après elle. */
    pressFloor: 0.6,
    windMax: 6,
    coalMax: 4,
    /** À partir de ce modèle, le vent et le charbon sont épuisés : le treizième modèle demande un réacteur, et personne ne doit le découvrir à la fin. */
    smallUntil: 8,
    /** Épuisés, ils restent à l'écran, à un prix exorbitant : tant de secondes de recettes. */
    spent: 1800,
    cost: { IN03: 3000, IN05: 5000, IN06: 50000, IN08: 8000, IN13: 25000, IN19: 2500 } as Record<string, number>,
    /** Le réacteur s'ouvre à ce modèle, ou quand le vent ne donne plus rien. */
    nelionFrom: 4,
    /** Pâte au plomb : à partir de tant de livres vendus. */
    leadSold: 100000,
    /** Jours entre deux mauvaises nouvelles du ciel dans la console. */
    /** 22/12 : température du dehors (°C) : base, saison (±), et ce que la planète abîmée ajoute par point d'E perdu. */
    weather: { base: 12, season: 4, warm: 0.4, warmFrom: 75, hot: 18, perDegree: 0.013, show: 0.05 },
    /**
     * 27/12 : ce que l'écran météo dessine. Chaque centrale à charbon épaissit la brume (`coal`, part de l'air encore pur) ;
     * la saignée vide une part de l'eau tout de suite (`pump`), puis le reste quand la nappe a perdu `nappe` ; le plomb abîme la terre.
     * `lost` : points d'E perdus pour une terre morte ; `lostHaze`, `lostWater` : leur part dans la brume et dans l'eau.
     */
    look: { coal: 0.45, pump: 0.4, nappe: 40, lead: 0.15, lost: 45, lostHaze: 0.6, lostWater: 0.3 },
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
  /**
   * Une fois nos IA au travail, embaucher des humains ou des IA est un vrai choix. Un lot de plus, c'est
   * `lot` fois l'atelier, au prix de `seconds` secondes de recettes ; les ventes suivent sa taille, à la puissance `exp` au-delà de
   * `from` personnes. Moins cher que l'IA à l'achat, de moins en moins passé `rare` personnes ; et les salaires (`share`) pèsent plus que les machines (charge.share).
   */
  crew: { lot: 0.5, least: 10, seconds: 12, rare: 150, from: 20, exp: 0.3, share: 0.9 },
  charge: { share: 0.5, /** Gain compté au plus : un achat qui multiplie tout ne ruine pas la maison le jour même. */ most: 1.5, rise: 20, rotary: 0.5, power: 0.1, /** 27/12 : trois fois plus petit, il s'entretient pour trois fois moins. */ reactor: 0.035, model: 0.2 },
  /**
   * 24/12 (étape 5) : les crises, en secondes de jeu (deux par seconde réelle). `cut` : ce qui reste des ventes.
   * `click`, ce qu'un clic leur enlève : Calculer pendant une panne, Brader quand les IA n'achètent plus.
   */
  crisis: { first: 120, every: [240, 420], warn: 30, last: [20, 60], cut: 0, /** Plus sévères, pas plus longues : plus une vente, et les charges fixes sont multipliées. */ charge: 2.25, /** Ce qui reste des ventes pendant le chantage. */ idle: 0.1, humans: 0.2, click: { panne: 0.6, ia: 1.5 } },
  /**
   * 27/12 (A1) : la grosse commande, en secondes de jeu. `wait` : le temps de répondre, quinze secondes réelles avant que l'offre s'en aille ; `last` : celui de livrer ; `clicks` : ce qu'il
   * faut de clics, un clic en plein élan comptant double ; `size` : le tirage, en fois ce que la presse sort dans ce temps ;
   * `prize` et `stake` : la prime et le remboursement, en secondes de recettes.
   */
  deal: { first: 120, every: [420, 540], wait: 30, last: 60, clicks: 120, size: 3, prize: 60, stake: 45 },
  /** Une fois l'ajout de mémoire acheté, un modèle se souvient d'un ancien, puis s'éteint. En secondes de jeu. */
  souvenir: { after: 120, step: 20 },
  /** Dans le rouge, la clientèle s'en va : elle fond de moitié toutes les `half` secondes de jeu, et revient en `back`. */
  trust: { half: 130, back: 20 },
  // Corpus (02 §4.1)
  wordsPerBook: 8e-5, // Gmots
  caveVolumes: 1500,
  /** Les carnets de tout l'atelier, donnés à lire aux IA, en volumes. */
  notebooks: 3000,
  /**
   * 22/12 : l'échelle des livres rachetés, chacun une fois, dans l'ordre. `volumes` à lire
   * pour l'entraînement, `quality` : facteur durable sur les livres des IA (dès que l'IA maison existe).
   */
  books: [
    { id: 'LV1', eur: 1500, volumes: 1500, quality: 1.1 },
    { id: 'LV2', eur: 8000, volumes: 2500, quality: 1.1 },
    { id: 'LV3', eur: 120e3, volumes: 5000, quality: 1.1 },
    { id: 'LV4', eur: 125e6, volumes: 2000, quality: 1.25 },
    { id: 'LV5', eur: 1.25e9, volumes: 2e5, quality: 1.5 },
    { id: 'LV6', eur: 5e9, volumes: 5e5, quality: 2 },
  ],
  // Élias
  eliasCooldown: 90,
  /** Élias influencé : seuil de sa contamination personnelle (02 §9.3). */
  eliasManip: { from: 0.5 },
  // Journal de production
  journalEvery: 12,
  year: 365,
} as const;
