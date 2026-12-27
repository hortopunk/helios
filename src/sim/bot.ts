/**
 * Joueurs simulés (04 §4) : des politiques sans interface qui jouent par les mêmes actions
 * que le joueur. Le profil « standard » sert aux critères de M1 ; les autres arrivent avec M3.
 */
import { priceAdvice } from '../systems/managers';
import { headcount } from '../systems/writers';
import { wouldRefuse } from '../systems/theology';
import type { GameState } from '../core/state';
import { did } from '../systems/autos';
import { growing, tokenNeed, tokenSupply, versionReady } from '../systems/compute';
import { buildReady } from '../systems/verbatim';
import { delivering } from '../systems/commande';
import { chatting } from '../systems/chat';
import { cutting } from '../systems/crisis';
import { fameCap } from '../systems/fame';
import type { Action } from '../systems/actions';
import { TECHS, TECH_BY_ID, canAfford, chipLot, type TechDef } from '../tech/registry';
import { CHOICES, offered } from '../tech/offer';
import { stockTotal, marketCap, pressKappa } from '../systems/market';
import { chargesTotal, inRed } from '../systems/money';
import { B } from '../data/balance';
import { mwPerChip, sourceMw } from '../systems/energy';

/** Le joueur n'achète que ce qu'il voit : les améliorations proposées, cinq au plus. */
const available = (s: GameState, d: TechDef) => offered(s, d.id);

/** Nos IA écrivent. */
const ours = (s: GameState): boolean => (s.tech.owned.AS03 ?? 0) > 0;

export interface Profile {
  name: string;
  /** Clics par seconde sur Imprimer tant que la vieille presse sert. */
  clicks: number;
  /** Ordre de priorité des achats. */
  priorities: string[];
  /** Nombre de contrats visé. */
  writers: number;
  /** 27/12 : nos IA au travail, il embauche des humains : jamais (absent), un lot sur deux, ou toujours. */
  crew?: 'moitie' | 'tout';
  /** Réserve de trésorerie, en secondes de charges fixes. */
  reserve: number;
  /** Racheter les livres, étape par étape (LV1 à LV6). */
  books: boolean;
  /** Politique énergétique (04 §4 : profils « sale » et « propre »). */
  energy: 'sale' | 'propre' | 'mixte' | 'atome';
  /** Hélios demande à sortir : il accepte, se tait et cède à la menace, ou n'ouvre jamais. */
  helios: 'oui' | 'cede' | 'jamais';
  /** Au chat d'Hélios (27/12) : la belle réponse (absent), la vérité, ou rien. */
  chat?: 'vrai' | 'muet';
  /** Licencier Élias dès la phase 2. */
  fireElias: boolean;
  /** Raser l'école et les quartiers (M17 à M19, M14). */
  raze: boolean;
  /** Renvoie tout l'atelier dès qu'il peut (27/12). */
  empty?: boolean;
  /** Où il met le curseur de BetterWords (27/12) ; sinon, il n'y touche pas. */
  dial?: number;
  /** Achète tout ce qu'il voit, le moins cher d'abord, sans garder un euro. */
  spend?: boolean;
  /** Achète le moins cher d'abord, dès qu'il peut, sans rien viser (24/12). */
  hasty?: boolean;
  /** Clics par seconde sur les boutons à marteler : mettre la pression, calculer, agrandir (24/12). */
  mash: number;
  /** 27/12 : clics par seconde pendant une grosse commande ; zéro, il les laisse passer. */
  rush: number;
  /** Clics par seconde sur Écrire, tant que l'atelier compte moins de 3 contrats (13/12). */
  writeClicks: number;
}

export const STANDARD: Profile = {
  name: 'standard',
  crew: 'moitie',
  clicks: 5,
  writeClicks: 5,
  mash: 3,
  rush: 5,
  priorities: [
    'M03', 'PR1', 'PR2', 'PR3', 'EC1', 'VM1', 'M10', 'M04', 'M05', 'IE18', 'IE05', 'M06', 'M08', 'M13', 'M07', 'A_pilon', 'IE01', 'IE04', 'R_editrice', 'R_cheffe', 'R_marketing', 'R_presse', 'R_info', 'PLAT', 'IAM', 'IE02', 'IN10', 'LV1', 'LV2', 'LV3', 'LV4', 'LV5', 'LV6', 'A_equip',
    'IE06', 'IE03', 'AS03', 'MDC', 'AS04', 'IE09', 'AS19', 'ASX', 'AS08', 'AS05', 'AS06', 'M11', 'M12', 'IE13', 'M15', 'M17', 'M16', 'M18', 'M19', 'M21', 'AS12', 'AS17', 'IE17', 'ECRAN', 'CHAT', 'IN08',
  ],
  writers: 14,
  reserve: 20,
  books: true,
  energy: 'mixte',
  helios: 'oui',
  fireElias: false,
  raze: true,
};

/** Une décision par seconde de jeu ; clics répartis sur les pas de 100 ms. */
export function botStep(s: GameState, p: Profile, act0: (a: Action) => boolean): void {
  // Un joueur essaie une fois, puis ne répète pas en boucle une action que les IA refusent.
  const act = (a: Action): boolean => {
    if (wouldRefuse(s, a)) return false;
    return act0(a);
  };
  const tick = s.time.tick;
  const h = s.house;
  /** Les clics de ce pas, à tant par seconde. */
  const turn = Math.floor(tick / B.timeScale);
  const clicks = (rate: number) => Math.floor((turn + 1) * (rate / 10)) - Math.floor(turn * (rate / 10));
  if (h.sweep < 0) act({ type: 'sweep' });
  else if (h.sweep < 1) for (let i = clicks(p.clicks); i > 0; i--) act({ type: 'sweep' });
  // Réparation de la presse (19/12) : 100 € à Élias, puis des clics.
  if (h.repair < 1) {
    for (let i = clicks(p.clicks); i > 0; i--) act({ type: 'repair' });
  }
  // 21/12 (lot D) : un modèle lu en entier se sort tout de suite.
  if (versionReady(s) || buildReady(s)) act({ type: 'release' });
  // 20/12 (lot 4) : on aide à construire l'IA maison, au même rythme de clics.
  if (s.machine.build !== undefined && (s.tech.owned.AS01 ?? 0) === 0) {
    for (let i = clicks(p.clicks); i > 0; i--) act({ type: 'buildAI' });
  }

  // 27/12 : une seule souris. Seul, il imprime tant que ça se vend et écrit pendant que le stock s'écoule.
  if (s.press.level < 2 || headcount(s) < 3) {
    if (s.press.level === 1 && h.written >= 1 && stockTotal(s) < Math.max(5, s.market.demand * (s.events.fired['bot.imprime'] ? 12 : 4))) {
      s.events.fired['bot.imprime'] = 1;
      const n = clicks(p.clicks);
      if (n > 0) act({ type: 'print', n });
    } else {
      s.events.fired['bot.imprime'] = 0;
      for (let i = clicks(p.writeClicks); i > 0; i--) act({ type: 'write' });
    }
    if (tick % 10 !== 0) return;
  }

  // 27/12 : la grosse commande. Il l'accepte s'il sait la livrer, et ne fait plus que ça.
  if (s.deal.kind === 'offer' && p.rush > 0) act({ type: 'accept' });
  if (delivering(s)) {
    const job: Action = (s.tech.owned.AS03 ?? 0) === 0 ? { type: 'print' } : versionReady(s) ? { type: 'release' } : { type: growing(s) ? 'grow' : 'compute' };
    for (let i = clicks(p.rush); i > 0; i--) act(job);
    return;
  }

  // Les boutons à marteler (24/12) : le modèle d'abord, sinon les IA, sinon l'atelier.
  // 27/12 : quand les IA n'achètent plus, il brade.
  const mash: Action = cutting(s, 'ia') ? { type: 'price', delta: -B.price.step } : growing(s) ? { type: 'grow' } : (s.tech.owned.AS03 ?? 0) > 0 ? { type: 'compute' } : { type: 'whip' };
  for (let i = clicks(p.mash); i > 0; i--) act(mash);

  if (tick % 10 !== 0) return;

  if (s.press.level >= 2 && did(s, 'pilon') < B.spam && s.market.unsold > 0) act({ type: 'pilon' });

  // Prix : la même règle que le conseil du marketing (sauf s'il s'en charge déjà).
  if (!s.staff.autoPrice) {
    const adv = priceAdvice(s);
    if (adv !== 0) act({ type: 'price', delta: adv * B.price.step });
  }

  if (p.fireElias && s.staff.elias && (s.tech.owned.AS01 ?? 0) > 0) act({ type: 'buy', id: 'IE15' });
  if (p.empty) act({ type: 'buy', id: 'M20' });
  if (p.dial !== undefined && s.verbatim.level !== p.dial) act({ type: 'assist', level: p.dial });
  if (chatting(s) && p.chat !== 'muet' && s.time.play - s.chat.at >= 6 * B.timeScale) act({ type: 'reply', n: p.chat === 'vrai' ? 1 : 0 });
  // La demande d'Hélios, puis sa porte.
  if (p.helios === 'oui' && tick % 30 === 0) act({ type: 'answer', yes: true });
  if (p.helios !== 'jamais' && tick % 30 === 0) act({ type: 'openDoor' });

  // Grève : payer si la caisse le permet, sinon laisser passer.
  if (s.market.unsold > 50) act({ type: 'pilon' });

  // Dans le rouge : attendre que les ventes reviennent ; sans remontée en deux minutes de jeu, vendre l'entreprise.
  if (inRed(s)) {
    const f = s.events.fired;
    const low = f['bot.rouge'] ?? 0;
    if (!low) f['bot.rouge'] = s.time.play;
    else if (s.time.play - low > 120) act({ type: 'sellHouse' });
    return;
  }
  delete s.events.fired['bot.rouge'];
  // Une crise s'annonce : un joueur attentif arrête d'acheter jusqu'à ce qu'elle passe.
  if (s.crisis.kind && !p.spend) return;

  buyStep(s, p, act);
}

/**
 * Achats : un joueur « standard » prend d'abord ce qui est nouveau et abordable (le moins cher),
 * puis entretient les achats répétables (contrats, campagnes, canaux) selon ses besoins.
 */
function buyStep(s: GameState, p: Profile, act: (a: Action) => boolean): void {
  const reserve = chargesTotal(s) * p.reserve;
  const income = Math.max(1, s.market.revenueRate);
  if ((p.spend || p.hasty) && s.house.computer) {
    const all = TECHS.filter((d) => !CHOICES.has(d.id) && (d.id !== 'M04' || (ours(s) ? p.crew && s.events.fired['bot.crew'] !== 1 : headcount(s) < 40)) && available(s, d) && canAfford(s, d.cost(s)) && (p.spend || s.money.eur - d.cost(s).eur >= reserve));
    all.sort((a, b) => a.cost(s).eur - b.cost(s).eur);
    if (p.hasty) {
      // Pressé, pas aveugle : devant une jauge rouge, il met de côté pour ce qui la remplit.
      if (s.energy.perf < 0.97 && (s.tech.owned.AS01 ?? 0) > 0 && energyStep(s, p, act, income) === true) return;
      const useless = tokenNeed(s) > tokenSupply(s) ? 'AGENT' : 'AS02';
      // Il alterne : une nouveauté, puis ce qui se rachète.
      const last = s.events.fired['bot.lot'] ?? 0;
      const again = (d: TechDef) => d.max === Infinity && d.id !== 'AS19';
      // Rien de neuf à portée : il embauche plutôt que d'attendre.
      const d = all.find((x) => x.id !== useless && !(x.id === 'AS02' && s.energy.perf < 0.97) && !(x.id in B.energy.mw) && !(last && again(x))) ?? all.find((x) => x.id === 'M04');
      if (!d) return;
      if (act({ type: 'buy', id: d.id }) && again(d)) s.events.fired['bot.crew'] = d.id === 'M04' ? 1 : 0;
      const waiting = TECHS.some((x) => !again(x) && !CHOICES.has(x.id) && available(s, x));
      s.events.fired['bot.lot'] = again(d) && waiting ? 1 : 0;
      return;
    }
    for (const d of all.slice(0, p.spend ? 3 : 1)) act({ type: 'buy', id: d.id });
    return;
  }
  const cands = p.priorities.map((id) => TECH_BY_ID[id]).filter((d) => d && available(s, d) && (p.raze || !['M17', 'M18', 'M19', 'M14'].includes(d.id)) && (p.books || !d.id.startsWith('LV')));
  const isNew = (id: string) => !(s.tech.owned[id] ?? 0);
  // Plafond de marché atteint : ouvrir un canal passe en premier.
  const m10 = TECH_BY_ID.M10;
  const supply = s.press.level >= 2 ? pressKappa(s) : p.clicks;
  if (available(s, m10) && s.market.demand >= 0.9 * marketCap(s) && supply > marketCap(s)) {
    const c = m10.cost(s);
    if (canAfford(s, c)) {
      act({ type: 'buy', id: 'M10' });
      return;
    }
    if (c.eur - s.money.eur < income * 60) return;
  }
  // Les contrats sont la boucle principale de l'acte 1 : un contrat bon marché passe avant le reste.
  const nW = headcount(s);
  const m04 = TECH_BY_ID.M04;
  if (!ours(s) && available(s, m04) && nW < (s.press.level >= 2 ? p.writers : 4)) {
    const c = m04.cost(s);
    const urgent = nW < 2;
    if ((c.eur <= income * 30 || urgent) && canAfford(s, c) && (urgent || s.money.eur - c.eur >= reserve)) {
      act({ type: 'buy', id: 'M04' });
      return;
    }
  }
  const lot = (id: string) => {
    s.events.fired['bot.lot'] = 1;
    s.events.fired['bot.crew'] = id === 'M04' ? 1 : 0;
  };
  /** Le moins cher de ce qui rapporte toujours, une fois l'IA maison en service. */
  const cheapest = (saving = s.energy.perf < 1): { id: string; eur: number } | undefined =>
    (s.tech.owned.AS01 ?? 0) > 0
      ? [...(p.crew === 'tout' ? [] : [tokenNeed(s) > tokenSupply(s) ? 'AS02' : 'AGENT']), 'IE18', ...(ours(s) && p.crew && (p.crew === 'tout' || s.events.fired['bot.crew'] !== 1) ? ['M04'] : [])]
          .filter((id) => available(s, TECH_BY_ID[id]) && !(id === 'AS02' && saving))
          .map((id) => ({ id, eur: TECH_BY_ID[id].cost(s).eur }))
          .sort((a, b) => a.eur - b.eur)[0]
      : undefined;
  // La barre de courant est rouge : c'est le plus pressé, tout le reste tourne au ralenti.
  if (s.energy.perf < 0.97 && energyStep(s, p, act, income) === true) return;
  const fresh = cands.filter((d) => (isNew(d.id) || d.id === 'AS19') && (d.max ?? 1) >= 1).sort((a, b) => a.cost(s).eur - b.cost(s).eur);
  for (const d of fresh) {
    const c = d.cost(s);
    const eur = c.eur;
    if (canAfford(s, c) && s.money.eur - eur >= (eur > 0 ? reserve : -Infinity)) {
      act({ type: 'buy', id: d.id });
      if (eur > 0) s.events.fired['bot.lot'] = 0;
      return;
    }
    // Un achat neuf en euros, atteignable en moins de 90 s : on l'attend.
    if (eur > 0 && eur - s.money.eur < income * 90) {
      // En attendant, un lot bien moins cher se prend quand même : il rapproche l'achat visé.
      const small = cheapest();
      // Il alterne : un lot, puis une nouveauté.
      if (small && small.eur <= eur * 0.9 && s.events.fired['bot.lot'] !== 1 && s.money.eur - small.eur >= reserve && act({ type: 'buy', id: small.id })) lot(small.id);
      return;
    }
  }

  // Énergie : garder 10 % de marge, avec les sources du profil ; refroidissement et pâte selon le profil.
  const power = (s.tech.owned.AS01 ?? 0) > 0 ? energyStep(s, p, act, income) : false;
  if (power === true) return;
  // Une source hors de portée : pas de puces en attendant, le reste continue.
  const saving = power === 'loin';

  // Puis le moins cher de ce qui rapporte toujours : un lot de puces, un lot d'agents, une campagne.
  const pick = cheapest(saving);
  if (pick && s.money.eur - pick.eur >= reserve && pick.eur <= Math.max(1000, income * 60)) {
    if (act({ type: 'buy', id: pick.id })) s.events.fired['bot.crew'] = pick.id === 'M04' ? 1 : 0;
    return;
  }

  // Répétables.
  const n = headcount(s);
  const want: string[] = [];
  if (s.market.demand >= 0.7 * marketCap(s) && supply > marketCap(s)) want.push('M10');
  if (s.market.fame < fameCap(s) && TECH_BY_ID.IE18.cost(s).eur < income * 25) want.push('IE18');
  if (!ours(s) && n < (s.press.level >= 2 ? p.writers : 4)) want.push('M04');

  for (const id of want) {
    const d = TECH_BY_ID[id];
    if (!d || !available(s, d)) continue;
    const c = d.cost(s);
    if (canAfford(s, c) && s.money.eur - c.eur >= reserve) {
      act({ type: 'buy', id });
      return;
    }
  }
}

/** Profils de contrôle (04 §4) : variations du joueur standard. */
export const PROFILES: Profile[] = [
  STANDARD,
  // Pressé : clique vite, presse ses auteur·ices, donne le calcul à l'écriture.
  { ...STANDARD, name: 'presse', writeClicks: 6, mash: 6, rush: 6, energy: 'sale', clicks: 6, reserve: 10 },
  // Prudent et propre : ménage les humains, garde une grosse réserve, énergie propre.
  { ...STANDARD, name: 'prudent', raze: false, writeClicks: 2, energy: 'propre', clicks: 2, reserve: 60, mash: 1.5, rush: 0 },
  // Archiviste : beaucoup de contrats, achète au Tas pour nourrir l'entraînement.
  { ...STANDARD, name: 'archiviste', rush: 0, raze: false, energy: 'propre', writers: 20 },
  // Sentimental : garde Élias et le quartier ; il se tait, puis cède à la menace.
  { ...STANDARD, name: 'sentimental', crew: 'tout', helios: 'cede', raze: false, energy: 'propre' },
  // Militariste : le réacteur d'abord ; il n'ouvre jamais.
  { ...STANDARD, name: 'militariste', crew: undefined, energy: 'atome', helios: 'jamais', fireElias: true, priorities: [...STANDARD.priorities, 'IN06'] },
  // Avide et sale : tout pour la machine, l'énergie la moins chère, la pâte la moins chère.
  { ...STANDARD, name: 'avide', crew: undefined, energy: 'sale', writers: 8, books: false, fireElias: true, priorities: [...STANDARD.priorities, 'IN06'] },
  // Foule (22/12) : signe des auteur·ices sans fin, tant que le budget suit.
  { ...STANDARD, name: 'foule', writers: Infinity },
];

/** Le joueur pressé, qui martèle les boutons et achète dès qu'il peut, en gardant de quoi tenir une crise. */
export const HASTY: Profile = { ...STANDARD, name: 'glouton', clicks: 6, writeClicks: 7, mash: 6, rush: 6, reserve: 6, hasty: true };

/** 24/12 : le joueur qui dépense tout, dès qu'il peut. */
export const SPENDER: Profile = { ...STANDARD, name: 'depensier', reserve: 0, rush: 4, spend: true };

const SOURCES: Record<Profile['energy'], string[]> = {
  sale: ['IN05', 'IN06'],
  mixte: ['IN03', 'IN05', 'IN06'],
  propre: ['IN03', 'IN06'],
  atome: ['IN03', 'IN05', 'IN06'],
};
const EXTRAS: Record<Profile['energy'], string[]> = {
  sale: ['IN19', 'IN08', 'IN13'],
  mixte: ['IN19'],
  propre: ['IN19'],
  atome: ['IN19'],
};

/** Vrai si le bot a acheté (ou attend) quelque chose pour l'énergie ; « loin » si la source voulue est hors de portée. */
function energyStep(s: GameState, p: Profile, act: (a: Action) => boolean, income: number): boolean | 'loin' {
  const need = s.energy.cons * 1.1 + mwPerChip(s) * chipLot(s) - s.energy.prod;
  // Le treizième modèle attend un réacteur.
  const last = s.machine.v >= B.machine.models && !s.tech.owned.IN06;
  if (need > 0 || last) {
    const opts = SOURCES[p.energy]
      .map((id) => TECH_BY_ID[id])
      .filter((d) => d && available(s, d))
      .map((d) => ({ d, perMw: d.cost(s).eur / sourceMw(s, d.id) }))
      .sort((a, b) => a.perMw - b.perMw);
    // La jauge est rouge et la meilleure source est loin : on prend celle qu'on peut payer, comme n'importe qui.
    const near = opts.find((o) => o.d.cost(s).eur - s.money.eur <= income * 30);
    // Qui veut son réacteur l'attend, même jauge rouge.
    const atom = p.energy === 'atome' && !s.tech.owned.IN06 ? opts.find((o) => o.d.id === 'IN06') : undefined;
    const best = atom ?? (s.energy.perf < 1 ? (near ?? opts[0]) : opts[0]);
    if (best) {
      const c = best.d.cost(s);
      if (!canAfford(s, c) && c.eur - s.money.eur > income * 30) return 'loin';
      if (canAfford(s, c)) act({ type: 'buy', id: best.d.id });
      return true;
    }
  }
  for (const id of EXTRAS[p.energy]) {
    const d = TECH_BY_ID[id];
    if (!d || !available(s, d) || (s.tech.owned[id] ?? 0) >= 1) continue;
    const c = d.cost(s);
    if (canAfford(s, c) && (p.energy === 'sale' || c.eur <= income * 30)) {
      act({ type: 'buy', id });
      return true;
    }
    if (p.energy === 'sale' && c.eur > s.money.eur && c.eur - s.money.eur < income * 60) return true;
  }
  return false;
}
