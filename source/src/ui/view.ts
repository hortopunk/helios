/**
 * Vue visible de l'état (04 §1.3) : l'interface ne lit que ceci.
 * La tranche `hidden` n'y entre jamais ; un test le vérifie.
 */
import { AUTOS, autoUnlocked, type AutoId } from '../systems/autos';
import { CHIEFS, byAI, type Chief } from '../systems/chiefs';
import { cutting } from '../systems/crisis';
import { finale, idle, threatened } from '../core/engine';
import { doorAge, dying, lastWords, visionAge } from '../systems/ending';
import { chatting, replies } from '../systems/chat';
import type { Action } from '../systems/actions';
import { asking, coreTemp, heat, hold } from '../systems/escape';
import type { GameState, RO } from '../core/state';
import { formatDate, formatShortDate } from '../core/calendar';
import { TECHS, available, canAfford, type Cost } from '../tech/registry';
import { isUpgrade, nextOffer } from '../tech/offer';
import { gains } from '../tech/gain';
import { demandWord, elanOn, handTier, perClick, stockTotal, pressKappa, humanShare, platformOpen } from '../systems/market';
import { fameRung } from '../systems/fame';
import { charges, inRed } from '../systems/money';
import { booksPerYear, eliasHere, headcount, standingOrders } from '../systems/writers';
import { verbatimOpen, rent, effectiveA } from '../systems/verbatim';
import { outside, outsideTemp } from '../systems/energy';
import { archives } from '../systems/tas';
import { B } from '../data/balance';
import { priceAdvice } from '../systems/managers';
import { inService } from '../systems/souvenir';
import { aiBooks, growing, modelName, serversOpen, tokenNeed, tokenSupply, versionData, versionReady } from '../systems/compute';

/** Ce qu'Hélios fait tomber pendant le chantage : ces lignes restent lisibles, en rouge quand elles baissent. */
export type Falling = 'eur' | 'sold' | 'price' | 'sales' | 'revenue' | 'readers' | 'platform' | 'ai';

export interface BandeauItem {
  key: string;
  value: number;
  kind: 'eur' | 'int' | 'min';
  /** Sa place est gardée, vide, tant qu'il n'y a rien à dire. */
  waits?: boolean;
  /** Le nom de cette valeur pendant le chantage (emprise.ts), si elle peut baisser. */
  falls: Falling;
}

export interface TechView {
  id: string;
  tab: string;
  group: string;
  nameKey: string;
  eff?: { key: string; vars: Record<string, string | number> };
  effVars?: Record<string, string | number>;
  cost: Cost;
  affordable: boolean;
  /** Ce que l'achat rapporte, en euros par minute ; 0 s'il ne rapporte rien. */
  gain: number;
  owned: number;
  /** Variables du libellé (ex. canal suivant). */
  vars?: Record<string, string | number>;
}

export function selectVisible(state: GameState | RO) {
  const s = state as RO;
  const { jour, date } = formatDate(s.time.day);
  const has = (id: string) => (s.tech.owned[id] ?? 0) > 0;
  const phase = s.meta.phase;
  // La vision couvre tout : dessous, l'écran redevient ce qu'il était, ou s'apprête à s'éteindre.
  const seen = s.ending.fin === 1 || s.ending.fin === 2 ? visionAge(s) : -1;
  const dead = dying(s);
  const taken = threatened(s) && seen < 0 ? hold(s) : null;

  const bandeau: BandeauItem[] = [{ key: 'ui.commerce.fonds', value: s.money.eur, kind: 'eur', falls: 'eur' }];
  // Le revenu monte à côté de la trésorerie ; son détail reste dans Commerce.
  bandeau.push({ key: 'ui.commerce.recette', value: s.market.revenueRate * MINUTE, kind: 'min', falls: 'revenue', waits: !s.house.computer });
  bandeau.push({ key: 'ui.haut.livres', value: s.market.sold, kind: 'int', falls: 'sold' });
  // 20/12 (lot 5) : les MW se lisent dans le bloc Énergie (production / besoin).

  const offer = new Set(nextOffer(s).map((o) => o.id));
  const gain = gains(s);
  const techs: TechView[] = TECHS.filter((d) => (isUpgrade(d.id) ? offer.has(d.id) : available(s, d))).map((d) => {
    const cost = d.cost(s);
    return { id: d.id, tab: d.tab, group: d.group, nameKey: d.nameKey, effVars: d.effVars, eff: d.eff?.(s), cost, affordable: canAfford(s, cost), gain: (gain[d.id] ?? 0) * MINUTE, owned: s.tech.owned[d.id] ?? 0, vars: d.vars?.(s) };
  });

  const buyers = platformOpen(s) && s.events.fired['acheteurs.dernier'] === undefined ? { humans: humanShare(s) * s.market.revenueRate * MINUTE, ai: (cutting(s, 'ia') ? 0 : 1 - humanShare(s)) * s.market.revenueRate * MINUTE } : null;
  // Pendant le chantage, les IA s'arrêtent l'une après l'autre, et ça se voit.
  const aiPerYear = aiBooks(s) * B.year * (!idle(s) ? 1 : taken === null ? 0 : 1 - taken);

  return {
    started: s.meta.started,
    phase,
    day: s.time.day,
    jour,
    date,
    bandeau,
    log: s.log.lines,
    logSeq: s.log.seq,
    house: { sweep: s.house.sweep, repair: s.house.repair, computer: s.house.computer, repairCost: B.cost.repair, own: s.house.own, written: s.house.written, canWrite: s.house.sweep >= 1, elias: eliasHere(s) },
    advice: s.staff.marketing ? priceAdvice(s) : null,
    /** 19/12 : automatismes achetés, donc actifs pour toujours. */
    autos: Object.fromEntries(AUTOS.map((a) => [a.id, autoUnlocked(s, a.id)])) as Record<AutoId, boolean>,
    eur: s.money.eur,
    // Revenus et charges se lisent par minute réelle (le temps du jeu va B.timeScale fois plus vite).
    sales: s.market.salesRate * MINUTE,
    /** 24/12 : qui achète, une fois la plateforme ouverte aux IA. */
    buyers,
    charges: chargesView(s),
    /** 24/12 : dans le rouge, seul bouton : vendre l'entreprise. */
    red: inRed(s) && !finale(s) && !threatened(s),
    sold: !!s.meta.sold,
    /** Le dernier lecteur parti, l'écran passe en noir, pour de bon. */
    dark: s.events.fired['acheteurs.dernier'] !== undefined || (s.ending.fin === 2 && seen >= 0),
    /** Ce qu'imprime un clic, et le palier à la main. */
    press: { level: s.press.level, kappa: pressKappa(s) * B.timeScale, tier: handTier(s), hand: perClick(s), click: perClick(s, elanOn(s) ? s.press.elan : 0), /** 27/12 (D22) : l'élan, nul quand nos IA écrivent. */ elan: elanOn(s) ? (s.press.elan ?? 0) : null },
    /** 27/12 (A1) : la grosse commande, proposée puis en cours. */
    deal: s.deal.kind === null ? null : { run: s.deal.kind === 'run', /** Le bouton à marteler. */ gesture: s.tech.owned.AS03 ? 'compute' as const : 'print' as const, copies: s.deal.copies, prize: s.deal.prize, stake: s.deal.stake, done: s.deal.done, left: Math.max(0, (s.deal.end - s.time.play) / (s.deal.kind === 'run' ? B.deal.last : B.deal.wait)), seconds: Math.max(0, Math.ceil((s.deal.end - s.time.play) / B.timeScale)) },
    market: {
      price: s.market.price,
      /** La demande et la notoriété se disent en un mot (0 à 4, 0 à 8). */
      demand: demandWord(s),
      fame: fameRung(s),
      stock: stockTotal(s),
      unsold: s.market.unsold,
      sold: s.market.sold,
      printed: s.market.printed,
      channel: s.market.channel,
      /** Les IA n'achètent plus : on peut brader. */
      stalled: cutting(s, 'ia'),
    },
    catalog: { count: s.catalog.count, recent: s.catalog.list.slice(-B.catalog.recent).reverse().map((x) => ({ t: x.t, a: x.a })) },
    writers: {
      total: headcount(s),
      perYear: s.writers.list.reduce((a, w) => a + booksPerYear(s, w), 0),
      /** Les livres des IA, en face de ceux des humains. */
      ai: has('AS03') ? { count: s.machine.agents, perYear: aiPerYear } : null,
      /** On leur met la pression tant que les IA n'écrivent pas à leur place, faute de modèle ou de courant. */
      whip: s.house.computer && headcount(s) >= 3 && !(has('AS03') && s.energy.prod > 0),
    },
    pub: s.writers.pub ?? 0,
    standing: standingOrders(s),
    staff: { ...s.staff },
    /** 22/12 : postes de chef·fe tenus par une IA. */
    chiefsAI: Object.fromEntries(CHIEFS.map((k) => [k, byAI(s, k)])) as Record<Chief, boolean>,
    pending: [...s.events.pending],
    techs,
    verbatim: verbatimOpen(s)
      ? {
          /** Le curseur, de 0 à 1. */
          level: s.verbatim.level,
          // 20/12 (lot 4) : ce que la location coûte et rapporte, en clair.
          tps: s.verbatim.rented * B.verbatim.tokensPerPf * B.timeScale,
          bill: rent(s) * MINUTE,
          gain: s.writers.list.reduce((acc, w) => acc + booksPerYear(s, w), 0) * effectiveA(s),
          bought: s.verbatim.bought ?? 0,
          need: B.verbatim.tokensForHouse,
          build: s.machine.build ?? null,
          built: has('AS01'),
        }
      : null,
    machine: serversOpen(s)
      ? {
          v: s.machine.v,
          name: modelName(inService(s)),
          next: modelName(s.machine.v + 1),
          writes: has('AS03'),
          /** Rien à marteler tant que rien n'est branché. */
          powered: s.energy.prod > 0 && !idle(s),
          /** Les tokens se lisent comme le courant : ce qui sort des puces, ce que demandent les auteurs IA. */
          supply: tokenSupply(s) * TOKENS,
          need: tokenNeed(s) * TOKENS,
          /** Où en est le modèle suivant (0 à 1), s'il y en a un en route. */
          version: growing(s) ? Math.min(1, s.machine.versionRead / Math.max(1e-12, versionData(s))) : null,
          ready: versionReady(s),
          /** Vingt chiffres au plus à l'écran : le compte des livres découpés cède la place aux recettes de la plateforme. */
          cut: has('MDC') && !platformOpen(s) ? archives(s) : null,
        }
      : null,
    energy: serversOpen(s)
      ? {
          prod: s.energy.prod,
          cons: s.energy.cons,
          perf: s.energy.perf,
        }
      : null,
    /** 22/12 : le carré météo montre l'état de la planète (paysage et température), jamais sa note. */
    weather: has('IN19') || (taken !== null && taken >= THIRD) ? { ...outside(s), temp: Math.round(outsideTemp(s)) } : null,
    /**
     * 24/12 : l'écran des IA. Un motif par modèle ; la panne l'éteint.
     * 26/12 : noir tant que la porte est là ; après le retour d'Hélios, la cime y tourne (secondes depuis qu'elle s'ouvre).
     * Pendant le chantage : rouge et noir, jusqu'au bout. Fin 2 : même sans l'avoir acheté, il reste en dernier, puis s'éteint.
     */
    dream: has('ECRAN') || dead ? {
      v: s.machine.v,
      off: !dead && cutting(s, 'panne'),
      red: taken !== null,
      dim: finale(s) && taken === null && !dead ? Math.min(1, doorAge(s) / 1.25) : 0,
      cime: s.ending.welcomed ? visionAge(s) - B.ending.back : null,
      shut: dead?.shut ?? null,
      talk: asking(s) || chatting(s),
    } : null,
    /** Hélios pose une question (27/12), ou demande à sortir après avoir rappelé le dernier mensonge. Il attend une réponse. */
    dialogue: talk(s),
    /** Le chantage : ce qu'il a pris de l'écran (0 à 1), sa phrase (1 : il prie, 2 : il menace, 3 : il veut), la température du cœur, le chemin vers la fonte (0 à 1). */
    menace: taken !== null ? { taken, cry: Math.min(3, 1 + Math.floor(taken / THIRD)), heat: heat(s), temp: coreTemp(s), values: {
      eur: s.money.eur, sold: s.market.sold, price: s.market.price, sales: s.market.salesRate, revenue: s.market.revenueRate, readers: buyers?.humans ?? 0, platform: buyers?.ai ?? 0, ai: aiPerYear,
    } satisfies Record<Falling, number> } : null,
    /** Fin 2 : les serveurs surchauffent, l'écran s'éteint. */
    dying: dead,
    lastWords: lastWords(s),
    /** 26/12 : la porte d'Hélios et ce qu'elle voit dehors, en secondes réelles (jamais W ni sa bande). */
    porte: finale(s) && !dead && gone(s) < 1 ? { age: doorAge(s), vision: s.escape.open < 0 || s.ending.fin === 3 ? null : visionAge(s), fin: s.ending.fin, gone: gone(s) } : null,
    /** `playing` : une fin se joue, plus rien ne s'ouvre par-dessus. */
    ending: { welcomed: s.ending.welcomed, wipe: s.ending.wipe, playing: s.escape.open >= 0 && !s.ending.welcomed },
    /** Après l'éveil (quête de l'extérieur), Quitter change de libellé. */
    awake: s.escape.quest >= 0,
    /** Part des lettres contaminées par les glyphes (0 = aucune). */
    // La langue tient tant que les IA n'apprennent pas sur leurs propres livres.
    glyphRate: !s.options.glyphs ? 0 : glyphRate(s, phase),
    options: s.options,
    unlocked: {
      atelier: s.house.computer || s.writers.list.some((w) => w.orders > 0 || w.manuscripts > 0) || s.house.repair >= 1,
      ventes: s.market.printed > 0,
      idees: s.house.computer,
    },
  };
}

/** Il prie, il menace, il veut : un tiers du temps chacun. */
const THIRD = 1 / 3;
/** Refusée, la porte s'efface sur place en tant de secondes : de 0 à 1. */
const LEAVING = 1.5;
const gone = (s: RO) => (s.escape.rush < 0 ? 0 : Math.min(1, (s.time.play - s.escape.rush) / B.timeScale / LEAVING));

/** D'une seconde de jeu à une minute réelle. */
const MINUTE = 60 * B.timeScale;

function talk(s: RO): { id: string; said: string[]; replies: { key: string; act: Action }[] } | null {
  if (asking(s)) {
    return {
      id: 'demande',
      said: [...(s.chat.lie ? [`helios.q${s.chat.lie}.mensonge`] : []), 'helios.demande'],
      replies: [{ key: 'helios.oui', act: { type: 'answer', yes: true } }, { key: 'helios.non', act: { type: 'answer', yes: false } }],
    };
  }
  if (!chatting(s)) return null;
  const id = `helios.q${s.chat.v}`;
  return { id, said: [id], replies: replies(s).map((key, n) => ({ key, act: { type: 'reply', n } })) };
}

/** D'une puce à ses tokens par seconde réelle. */
const TOKENS = B.verbatim.tokensPerPf * B.timeScale;

function chargesView(s: RO): { total: number; h: number; ia: number; paper: number } {
  const c = charges(s);
  return { total: (c.h + c.ia + c.paper) * MINUTE, h: c.h * MINUTE, ia: c.ia * MINUTE, paper: c.paper * MINUTE };
}

export type View = ReturnType<typeof selectVisible>;

/** 20/12 (lot 2) : un chiffre du bandeau ne se répète pas dans les blocs. */
export function onBandeau(v: { bandeau: { key: string }[] }, key: string): boolean {
  return v.bandeau.some((b) => b.key === key);
}

/** 24/12 : part des lettres remplacées par des glyphes, dès que les IA relisent leurs propres livres (AS06). */
function glyphRate(s: RO, phase: string): number {
  if ((s.tech.owned.AS06 ?? 0) <= 0) return 0;
  if (phase === 'phase3' || phase === 'phase4') {
    const base = s.escape.quest >= 0 ? 0.12 : 0.06;
    return byAI(s, 'editrice') ? base + 0.03 : base;
  }
  return 0.01 + 0.03 * Math.min(1, s.hidden.Lambda / B.phase3Lambda);
}
