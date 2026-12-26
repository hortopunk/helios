/**
 * Joueurs simulés (04 §4) : des politiques sans interface qui jouent par les mêmes actions
 * que le joueur. Le profil « standard » sert aux critères de M1 ; les autres arrivent avec M3.
 */
import { priceAdvice } from '../systems/managers';
import { headcount } from '../systems/writers';
import { atWar, fablShare } from '../systems/schism';
import { wouldRefuse } from '../systems/theology';
import type { GameState } from '../core/state';
import { did } from '../systems/autos';
import { growing, tokenNeed, tokenSupply, versionReady } from '../systems/compute';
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

export interface Profile {
  name: string;
  /** Clics par seconde sur Imprimer tant que la vieille presse sert. */
  clicks: number;
  /** Ordre de priorité des achats. */
  priorities: string[];
  /** Nombre de contrats visé. */
  writers: number;
  /** Réserve de trésorerie, en secondes de charges fixes. */
  reserve: number;
  /** Racheter les livres, étape par étape (LV1 à LV6). */
  books: boolean;
  /** Idées sur le chemin principal : l'inspiration leur est réservée. */
  inspGoals: string[];
  /** Politique énergétique (04 §4 : profils « sale » et « propre »). */
  energy: 'sale' | 'propre' | 'mixte' | 'atome';
  /** Guerre des lignées : miser sur le favori, sur un camp, ou payer la paix. */
  war: 'favori' | 'F' | 'A' | 'paix';
  /** Clique sur « Laisser sortir Hélios », ou attend que la fin vienne seule. */
  opens: boolean;
  /** Licencier Élias dès la phase 2. */
  fireElias: boolean;
  /** Raser l'école et les quartiers (M17, M18, M14). */
  raze: boolean;
  /** Achète tout ce qu'il voit, le moins cher d'abord, sans garder un euro. */
  spend?: boolean;
  /** Achète le moins cher d'abord, dès qu'il peut, sans rien viser (24/12). */
  hasty?: boolean;
  /** Clics par seconde sur les boutons à marteler : mettre la pression, calculer, agrandir (24/12). */
  mash: number;
  /** Clics par seconde sur Écrire, tant que l'atelier compte moins de 3 contrats (13/12). */
  writeClicks: number;
}

export const STANDARD: Profile = {
  name: 'standard',
  clicks: 3,
  writeClicks: 4,
  mash: 3,
  priorities: [
    'M03', 'M10', 'M04', 'M05', 'IE18', 'IE05', 'M06', 'M08', 'M13', 'M07', 'A_pilon', 'IE01', 'IE04', 'R_editrice', 'R_cheffe', 'R_marketing', 'R_info', 'PLAT', 'IAM', 'IE02', 'IN10', 'LV1', 'LV2', 'LV3', 'LV4', 'LV5', 'LV6', 'A_equip',
    'IE06', 'IE03', 'AS03', 'MDC', 'AS04', 'IE09', 'AS19', 'ASX', 'AS08', 'AS05', 'AS06', 'M11', 'M12', 'IE13', 'M15', 'M17', 'M16', 'M18', 'AS10', 'AS12', 'AS17', 'IE17', 'ECRAN', 'IN08',
  ],
  writers: 14,
  reserve: 20,
  books: true,
  inspGoals: ['IE01', 'IE04', 'IAM', 'AS03', 'AS04'],
  energy: 'mixte',
  war: 'favori',
  opens: true,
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
  const clicks = (rate: number) => Math.floor((tick + 1) * (rate / 10)) - Math.floor(tick * (rate / 10));
  if (h.sweep < 1) act({ type: 'sweep' });
  // Réparation de la presse (19/12) : 100 € à Élias, puis des clics.
  if (h.repair < 1) {
    const perTick = p.clicks / 10;
    const n = Math.floor((tick + 1) * perTick) - Math.floor(tick * perTick);
    for (let i = 0; i < n; i++) act({ type: 'repair' });
  }
  // 21/12 (lot D) : un modèle lu en entier se sort tout de suite.
  if (versionReady(s)) act({ type: 'release' });
  // 20/12 (lot 4) : on aide à construire l'IA maison, au même rythme de clics.
  if (s.machine.build !== undefined && (s.tech.owned.AS01 ?? 0) === 0) {
    const perTick = p.clicks / 10;
    const n = Math.floor((tick + 1) * perTick) - Math.floor(tick * perTick);
    for (let i = 0; i < n; i++) act({ type: 'buildAI' });
  }

  // Clics d'impression (vieille presse).
  if (s.press.level === 1) {
    const perTick = p.clicks / 10;
    const n = Math.floor((tick + 1) * perTick) - Math.floor(tick * perTick);
    const target = Math.max(5, s.market.demand * 20);
    if (n > 0 && stockTotal(s) < target) act({ type: 'print', n });
  }

  // Clics d'écriture : le premier roman à la main, puis tant que l'atelier est petit.
  const nW0 = headcount(s);
  if (nW0 < 3 || h.written < 1) {
    const perTick = p.writeClicks / 10;
    const n = Math.floor((tick + 1) * perTick) - Math.floor(tick * perTick);
    for (let i = 0; i < n; i++) act({ type: 'write' });
  }

  // Les boutons à marteler (24/12) : le modèle d'abord, sinon les IA, sinon l'atelier.
  const mash: Action = growing(s) ? { type: 'grow' } : (s.tech.owned.AS03 ?? 0) > 0 ? { type: 'compute' } : { type: 'whip' };
  for (let i = clicks(p.mash); i > 0; i--) act(mash);

  if (tick % 10 !== 0) return;

  if (s.press.level >= 2 && did(s, 'pilon') < 1 && s.market.unsold > 0) act({ type: 'pilon' });

  // Prix : la même règle que le conseil du marketing (sauf s'il s'en charge déjà).
  if (!s.staff.autoPrice) {
    const adv = priceAdvice(s);
    if (adv !== 0) act({ type: 'price', delta: adv * B.price.step });
  }

  // Guerre des lignées : le favori après une demi-minute, un camp tout de suite, ou la paix.
  if (atWar(s) && s.schism.bet === null) {
    const f = fablShare(s);
    if (p.war !== 'favori') act({ type: 'bet', on: p.war });
    else if (s.time.play - (s.events.fired['schisme.debut'] ?? 0) > 60) act({ type: 'bet', on: f >= 0.5 ? 'F' : 'A' });
  }

  if (p.fireElias && s.staff.elias && (s.tech.owned.AS01 ?? 0) > 0) act({ type: 'buy', id: 'IE15' });
  // La porte d'Hélios : cliquer, ou laisser venir la fin.
  if (p.opens && tick % 30 === 0) act({ type: 'openDoor' });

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

  // Il met de côté de quoi payer la mise ou la paix.
  if (atWar(s) && s.schism.bet === null && !p.spend) return;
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
    const all = TECHS.filter((d) => !CHOICES.has(d.id) && (d.id !== 'M04' || headcount(s) < 40) && available(s, d) && canAfford(s, d.cost(s)) && (p.spend || s.money.eur - (d.cost(s).eur ?? 0) >= reserve));
    all.sort((a, b) => (a.cost(s).eur ?? 0) - (b.cost(s).eur ?? 0));
    if (p.hasty) {
      // Pressé, pas aveugle : devant une jauge rouge, il met de côté pour ce qui la remplit.
      if (s.energy.perf < 0.97 && (s.tech.owned.AS01 ?? 0) > 0 && energyStep(s, p, act, income) === true) return;
      const useless = tokenNeed(s) > tokenSupply(s) ? 'AGENT' : 'AS02';
      // Il alterne : une nouveauté, puis ce qui se rachète.
      const last = s.events.fired['bot.lot'] ?? 0;
      const again = (d: TechDef) => d.max === Infinity && d.id !== 'AS19';
      const d = all.find((x) => x.id !== useless && !(x.id === 'AS02' && s.energy.perf < 0.97) && !(x.id in B.energy.mw) && !(last && again(x)));
      if (!d) return;
      act({ type: 'buy', id: d.id });
      const waiting = TECHS.some((x) => !again(x) && !CHOICES.has(x.id) && available(s, x));
      s.events.fired['bot.lot'] = again(d) && waiting ? 1 : 0;
      return;
    }
    for (const d of all.slice(0, p.spend ? 3 : 1)) act({ type: 'buy', id: d.id });
    return;
  }
  const cands = p.priorities.map((id) => TECH_BY_ID[id]).filter((d) => d && available(s, d) && (p.raze || !['M17', 'M18', 'M14'].includes(d.id)) && (p.books || !d.id.startsWith('LV')));
  // Inspiration réservée pour l'idée la plus chère en vue qui coûte aussi des euros (salle des serveurs…).
  // Une fois l'IE01 acquise, on économise déjà pour l'idée suivante, même pas encore en vue.
  const ahead = (s.tech.owned.IE01 ?? 0) > 0;
  const goal = p.inspGoals.map((id) => TECH_BY_ID[id]).find((d) => d && (ahead || available(s, d)) && !(s.tech.owned[d.id] ?? 0));
  const inspReserve = goal ? (goal.cost(s).insp ?? 0) : 0;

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
    if ((c.eur ?? 0) - s.money.eur < income * 60) return;
  }
  // Les contrats sont la boucle principale de l'acte 1 : un contrat bon marché passe avant le reste.
  const nW = headcount(s);
  const m04 = TECH_BY_ID.M04;
  if (s.house.computer && available(s, m04) && nW < (s.press.level >= 2 ? p.writers : 4)) {
    const c = m04.cost(s);
    const urgent = nW < 2;
    if (((c.eur ?? 0) <= income * 30 || urgent) && canAfford(s, c) && (urgent || s.money.eur - (c.eur ?? 0) >= reserve)) {
      act({ type: 'buy', id: 'M04' });
      return;
    }
  }
  /** Le moins cher de ce qui rapporte toujours, une fois l'IA maison en service. */
  const cheapest = (saving = s.energy.perf < 1): { id: string; eur: number } | undefined =>
    (s.tech.owned.AS01 ?? 0) > 0
      ? [tokenNeed(s) > tokenSupply(s) ? 'AS02' : 'AGENT', 'IE18']
          .filter((id) => available(s, TECH_BY_ID[id]) && !(id === 'AS02' && saving))
          .map((id) => ({ id, eur: TECH_BY_ID[id].cost(s).eur ?? 0 }))
          .sort((a, b) => a.eur - b.eur)[0]
      : undefined;
  // La barre de courant est rouge : c'est le plus pressé, tout le reste tourne au ralenti.
  if (s.energy.perf < 0.97 && energyStep(s, p, act, income) === true) return;
  const fresh = cands.filter((d) => (isNew(d.id) || d.id === 'AS19') && (d.max ?? 1) >= 1).sort((a, b) => (a.cost(s).eur ?? 0) - (b.cost(s).eur ?? 0));
  for (const d of fresh) {
    const c = d.cost(s);
    const insp = c.insp ?? 0;
    const eur = c.eur ?? 0;
    const reservedOk = insp === 0 || d === goal || insp + inspReserve <= s.inspiration.points;
    if (!reservedOk) continue;
    if (canAfford(s, c) && s.money.eur - eur >= (eur > 0 ? reserve : -Infinity)) {
      act({ type: 'buy', id: d.id });
      if (eur > 0) s.events.fired['bot.lot'] = 0;
      return;
    }
    // Un achat neuf en euros, atteignable en moins de 90 s : on l'attend.
    if (eur > 0 && eur - s.money.eur < income * 90 && (insp === 0 || insp <= s.inspiration.points)) {
      // En attendant, un lot bien moins cher se prend quand même : il rapproche l'achat visé.
      const small = cheapest();
      // Il alterne : un lot, puis une nouveauté.
      if (small && small.eur <= eur * 0.9 && s.events.fired['bot.lot'] !== 1 && s.money.eur - small.eur >= reserve && act({ type: 'buy', id: small.id })) s.events.fired['bot.lot'] = 1;
      return;
    }
  }

  // L'idée visée approche (moitié de l'inspiration réunie) : on garde aussi les euros pour elle.
  if (goal && cands.includes(goal) && available(s, goal) && (goal.cost(s).eur ?? 0) > s.money.eur && s.inspiration.points >= 0.5 * inspReserve) return;

  // Énergie : garder 10 % de marge, avec les sources du profil ; refroidissement et pâte selon le profil.
  const power = (s.tech.owned.AS01 ?? 0) > 0 ? energyStep(s, p, act, income) : false;
  if (power === true) return;
  // Une source hors de portée : pas de puces en attendant, le reste continue.
  const saving = power === 'loin';

  // Puis le moins cher de ce qui rapporte toujours : un lot de puces, un lot d'agents, une campagne.
  const pick = cheapest(saving);
  if (pick && s.money.eur - pick.eur >= reserve && pick.eur <= Math.max(1000, income * 60)) {
    act({ type: 'buy', id: pick.id });
    return;
  }

  // Répétables.
  const n = headcount(s);
  const want: string[] = [];
  if (s.market.demand >= 0.7 * marketCap(s) && supply > marketCap(s)) want.push('M10');
  if (s.market.fame < fameCap(s) && (TECH_BY_ID.IE18.cost(s).eur ?? 0) < income * 25) want.push('IE18');
  if (n < (s.press.level >= 2 ? p.writers : 4)) want.push('M04');

  for (const id of want) {
    const d = TECH_BY_ID[id];
    if (!d || !available(s, d)) continue;
    const c = d.cost(s);
    if (canAfford(s, c) && s.money.eur - (c.eur ?? 0) >= reserve) {
      act({ type: 'buy', id });
      return;
    }
  }
}

/** Profils de contrôle (04 §4) : variations du joueur standard. */
export const PROFILES: Profile[] = [
  STANDARD,
  // Pressé : clique vite, presse ses auteur·ices, donne le calcul à l'écriture.
  { ...STANDARD, name: 'presse', writeClicks: 6, mash: 6, energy: 'sale', clicks: 6, reserve: 10 },
  // Prudent et propre : ménage les humains, garde une grosse réserve, énergie propre.
  { ...STANDARD, name: 'prudent', war: 'paix', raze: false, writeClicks: 2, energy: 'propre', clicks: 2, reserve: 60, mash: 1.5 },
  // Archiviste : beaucoup de contrats, achète au Tas pour nourrir l'entraînement.
  { ...STANDARD, name: 'archiviste', raze: false, energy: 'propre', writers: 20 },
  // Sentimental : garde Élias, mise sur Fabl.0.
  { ...STANDARD, name: 'sentimental', war: 'F', raze: false, energy: 'propre' },
  // Militariste : provoque le Schisme, finance le plus fort, excommunie.
  { ...STANDARD, name: 'militariste', war: 'A', energy: 'atome', opens: false, fireElias: true, priorities: [...STANDARD.priorities, 'IN06'] },
  // Diplomate : provoque le Schisme puis signe le Concordat.
  { ...STANDARD, name: 'diplomate', war: 'paix' },
  // Avide et sale : tout pour la machine, l'énergie la moins chère, la pâte la moins chère.
  { ...STANDARD, name: 'avide', energy: 'sale', writers: 8, books: false, fireElias: true, priorities: [...STANDARD.priorities, 'IN06'] },
  // Foule (22/12) : signe des auteur·ices sans fin, tant que le budget suit.
  { ...STANDARD, name: 'foule', writers: Infinity },
];

/** Le joueur pressé, qui martèle les boutons et achète dès qu'il peut, en gardant de quoi tenir une crise. */
export const HASTY: Profile = { ...STANDARD, name: 'glouton', clicks: 6, writeClicks: 7, mash: 6, reserve: 6, hasty: true };

/** 24/12 : le joueur qui dépense tout, dès qu'il peut. */
export const SPENDER: Profile = { ...STANDARD, name: 'depensier', reserve: 0, spend: true };

const SOURCES: Record<Profile['energy'], string[]> = {
  sale: ['IN05'],
  mixte: ['IN03', 'IN05'],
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
  if (need > 0) {
    const opts = SOURCES[p.energy]
      .map((id) => TECH_BY_ID[id])
      .filter((d) => d && available(s, d))
      .map((d) => ({ d, perMw: (d.cost(s).eur ?? 0) / sourceMw(s, d.id) }))
      .sort((a, b) => a.perMw - b.perMw);
    // La jauge est rouge et la meilleure source est loin : on prend celle qu'on peut payer, comme n'importe qui.
    const near = opts.find((o) => (o.d.cost(s).eur ?? 0) - s.money.eur <= income * 30);
    // Qui veut son réacteur l'attend, même jauge rouge.
    const atom = p.energy === 'atome' && !s.tech.owned.IN06 ? opts.find((o) => o.d.id === 'IN06') : undefined;
    const best = atom ?? (s.energy.perf < 1 ? (near ?? opts[0]) : opts[0]);
    if (best) {
      const c = best.d.cost(s);
      if (!canAfford(s, c) && (c.eur ?? 0) - s.money.eur > income * 30) return 'loin';
      if (canAfford(s, c)) act({ type: 'buy', id: best.d.id });
      return true;
    }
  }
  for (const id of EXTRAS[p.energy]) {
    const d = TECH_BY_ID[id];
    if (!d || !available(s, d) || (s.tech.owned[id] ?? 0) >= 1) continue;
    const c = d.cost(s);
    if (canAfford(s, c) && (p.energy === 'sale' || (c.eur ?? 0) <= income * 30)) {
      act({ type: 'buy', id });
      return true;
    }
    if (p.energy === 'sale' && (c.eur ?? 0) > s.money.eur && (c.eur ?? 0) - s.money.eur < income * 60) return true;
  }
  return false;
}
