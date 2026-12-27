/**
 * Sérialisation et migrations du registre (04 §1.2).
 * Chaque migration fait passer un registre de la version n à n+1.
 */
import { B } from '../data/balance';
import { SAVE_VERSION, newState, type GameState } from './state';

type AnyState = Record<string, unknown> & { version?: number };
export type Migration = (s: AnyState) => AnyState;

/** migrations[n] : version n → n+1. La version 0 est le format des premiers prototypes (sans `version`). */
export const migrations: Record<number, Migration> = {
  0: (s) => ({ ...s, version: 1 }),
  1: (s) => ({ ...fewerEnergies(s), version: 2 }),
  2: (s) => ({ ...onlyThePrice(s), version: 3 }),
  3: (s) => ({ ...everyPurchasePays(s), version: 4 }),
  4: (s) => ({ ...everythingCanBeLost(s), version: 5 }),
  5: (s) => ({ ...onlyWork(s), version: 6 }),
  6: (s) => ({ ...fewerWords(s), version: 7 }),
  7: (s) => ({ ...oneDoor(s), version: 8 }),
  8: (s) => ({ ...heliosAsks(s), version: 9 }),
  9: (s) => ({ ...twoSteps(s), version: 10 }),
};

/** 27/12 : raser le quartier et construire la ville-usine se font en deux achats ; qui avait le premier a déjà l'usine. */
function twoSteps(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  const o = (out.tech as { owned?: Record<string, number> } | undefined)?.owned;
  if (o?.M18) o.M19 = 1;
  if (o?.IE04) {
    const ev = out.events as { fired?: Record<string, number> } | undefined;
    if (ev?.fired) ev.fired['verbatim.debut'] = 1;
  }
  return out;
}

/**
 * 26/12 : plus d'inspiration, de lexique public ni de guerre des lignées. Les prix sont refaits en euros.
 * La porte attend la demande du treizième modèle : une partie arrêtée devant la porte ou pendant une fin revient juste avant.
 */
function heliosAsks(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  delete out.inspiration;
  delete out.schism;
  const hidden = out.hidden as Record<string, unknown> | undefined;
  for (const k of ['dpub', 'pr', 'rad']) delete hidden?.[k];
  const tech = out.tech as Record<string, unknown> | undefined;
  delete (tech?.owned as Record<string, number> | undefined)?.AS10;
  for (const k of ['offer', 'offerLeft', 'floor', 'floorInsp']) delete tech?.[k];
  const e = out.escape as Record<string, unknown> | undefined;
  const end = out.ending as Record<string, unknown> | undefined;
  if (!e || !end) return out;
  const back = end.welcomed === true;
  const at = back ? 0 : -1;
  out.escape = { quest: e.quest ?? -1, nStep: e.nStep ?? 0, nNext: e.nNext ?? -1, ask: at, answer: back ? 'oui' : null, threat: -1, door: at, open: at };
  delete end.muet;
  if (!back) {
    Object.assign(end, { stage: 'none', fin: 0, wipe: false });
    const fired = (out.events as { fired?: Record<string, number> } | undefined)?.fired;
    for (const k of ['porte.play', 'fin.choix', 'fin.play']) delete fired?.[k];
    const m = out.meta as { phase?: string } | undefined;
    if (m?.phase === 'phase4') m.phase = 'phase3';
  }
  return out;
}

/**
 * 26/12 : la porte est la seule sortie. Une partie arrêtée en pleine évasion, ou pendant une ancienne fin,
 * revient à l'éveil : la porte poussera un peu plus tard. Une partie finie en bien reste finie.
 */
function oneDoor(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  const e = out.escape as Record<string, unknown> | undefined;
  const pr = (out.hidden as { pr?: Record<string, number> } | undefined)?.pr;
  if (pr) delete pr.A;
  if (!e) return out;
  const old = out.ending as { W?: number; band?: string; welcomed?: boolean } | undefined;
  const back = old?.welcomed === true;
  const play = Number((out.time as { play?: number } | undefined)?.play ?? 0);
  const nuclear = !!(out.tech as { owned?: Record<string, number> } | undefined)?.owned?.IN06 && (pr?.N ?? 0) >= (pr?.L ?? 0);
  out.escape = {
    quest: e.quest ?? -1,
    strategy: Number(e.quest ?? -1) < 0 ? null : e.strategy === 'A' ? (nuclear ? 'N' : 'L') : e.strategy,
    prog: Math.min(80, Number(e.prog ?? 0)),
    palier: Math.min(4, Number(e.palier ?? 0)),
    nStep: e.nStep ?? 0,
    nNext: e.nNext ?? -1,
    door: back ? 0 : -1,
    open: back ? 0 : -1,
  };
  out.ending = { stage: back ? 'fin1' : 'none', W: back ? old!.W : 0, band: back ? old!.band : 'a', fin: back ? 1 : 0, muet: false, welcomed: back, wipe: false };
  const fired = (out.events as { fired?: Record<string, number> } | undefined)?.fired;
  if (!back) {
    if (fired?.['quete.play'] !== undefined) fired['quete.play'] = play;
    for (const k of ['porte.play', 'fin.choix', 'fin.play']) delete fired?.[k];
    const m = out.meta as { phase?: string } | undefined;
    if (m?.phase === 'phase4') m.phase = 'phase3';
  }
  return out;
}

/** 25/12 : plus de grève ; les manuscrits refusés prennent la place et l'effet de la distillation. */
function fewerWords(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  const c = out.crisis as { kind?: string | null } | undefined;
  if (c?.kind === 'greve') c.kind = null;
  delete (out.writers as Record<string, unknown> | undefined)?.slowUntil;
  const o = (out.tech as { owned?: Record<string, number> } | undefined)?.owned;
  if (o?.AS07) o.IE09 = 1;
  delete o?.AS07;
  return out;
}

/** Puissance de départ et grossissement des sources, tels que les registres 1 à 5 les comptaient. */
const OLD = { base: 2, growth: 1.6 };

/** 22/12 : les sources retirées deviennent des MW de celles qui restent, sans perte de puissance. */
function fewerEnergies(s: AnyState): AnyState {
  const tech = s.tech as { owned?: Record<string, number> } | undefined;
  if (!tech?.owned) return s;
  const { IN02 = 0, IN04 = 0, IN09 = 0, IN15: _audit, IN15b: _ami, IN16 = 0, IN17 = 0, ...o } = tech.owned;
  const add = (id: string, n: number) => {
    if (n > 0) o[id] = (o[id] ?? 0) + n;
  };
  add('IN03', Math.ceil((IN02 + IN16) * 0.5 / 2));
  add('IN05', Math.ceil((IN04 * 5) / 12));
  if (IN09 > 0) o.IN07 = 1;
  if (IN17 > 0) delete o.IN08;
  for (const id of ['IN12', 'IN13']) if (o[id] > 1) o[id] = 1;
  return { ...s, tech: { ...tech, owned: o } };
}

/**
 * 24/12 : il ne reste qu'un réglage, le prix. Les anciens curseurs disparaissent ; les sources d'énergie,
 * plus grosses à chaque rachat, sont recomptées sans perte de puissance ; qui entraîne déjà a sa machine à découper.
 */
function onlyThePrice(s: AnyState): AnyState {
  const { editorial: _line, ...rest } = s;
  const out = structuredClone(rest) as AnyState;
  const drop = (part: string, keys: string[]) => {
    const o = out[part] as Record<string, unknown> | undefined;
    if (o) for (const k of keys) delete o[k];
  };
  drop('writers', ['policy', 'goal', 'autoEffort']);
  drop('machine', ['sigma']);
  const o = (out.tech as { owned?: Record<string, number> } | undefined)?.owned;
  if (o) {
    delete o.A_effort;
    if (o.AS04) o.MDC = 1;
    // Avant, le besoin ne montait pas avec les modèles : la salle repart sans manquer de courant.
    const v = Number((out.machine as { v?: number } | undefined)?.v ?? 1);
    const g = OLD.growth;
    const count = (x: number) => Math.ceil(Math.log(1 + x * B.machine.modelMw ** (v - 1) * (g - 1)) / Math.log(g));
    for (const id of ['IN03', 'IN05', 'IN06']) if (o[id]) o[id] = count(o[id]);
  }
  return out;
}

/** 24/12 : les achats sans effet sont retirés, et un agent occupe une puce. */
function everyPurchasePays(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  const w = out.writers as Record<string, unknown> | undefined;
  if (w) for (const k of ['cutAt', 'cutAuto']) delete w[k];
  const c = out.catalog as Record<string, unknown> | undefined;
  if (c) delete c.prestige;
  const k = out.market as Record<string, unknown> | undefined;
  if (k) delete k.fatigue;
  const o = (out.tech as { owned?: Record<string, number> } | undefined)?.owned;
  if (o) for (const id of ['IE10', 'IE14', 'IE19', 'IN11', 'IN12']) delete o[id];
  const m = out.machine as { pu?: number; agents?: number } | undefined;
  if (m && o?.AS03) m.agents = Math.max(1, Math.min(Math.floor(m.pu ?? 1), m.agents ?? 1));
  return out;
}

/** 24/12 : l'avance disparaît, les charges fixes arrivent ; une ancienne partie les prend au niveau de ses recettes. */
function everythingCanBeLost(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  const m = out.money as Record<string, unknown> | undefined;
  if (m) {
    for (const k of ['loanDebt', 'loans', 'lastSaleDay']) delete m[k];
    const scale = Number((out.market as { revenueRate?: number } | undefined)?.revenueRate ?? 0);
    m.scale = scale;
    m.fixed = { h: scale * B.charge.share * 0.3, ia: scale * B.charge.share * 0.4 };
  }
  // Le marché noir ferme ; ce qui était au reliquaire retourne aux archives. Le Tas garde ses comptes.
  const r = out.relics as { vault?: number; tasAuto?: boolean; tasBought?: number; tasStock?: number } | undefined;
  if (r) {
    const c = out.corpus as { Hread?: number } | undefined;
    if (c) c.Hread = (c.Hread ?? 0) + (r.vault ?? 0) * B.wordsPerBook;
    out.tas = { auto: !!r.tasAuto, bought: r.tasBought ?? 0, stock: r.tasStock ?? 0 };
    delete out.relics;
  }
  // Le prix ne se règle seul qu'avec l'IA commerciale.
  const o = (out.tech as { owned?: Record<string, number> } | undefined)?.owned;
  if (o) for (const id of ['IE12', 'A_price', 'AS11', 'AS13', 'AS15', 'AS16', 'AS18']) delete o[id];
  if (o) lessPower(o);
  const st = out.staff as { autoPrice?: boolean } | undefined;
  if (st) st.autoPrice = !!o?.R_marketing;
  const ev = out.events as { pending?: string[] } | undefined;
  if (ev?.pending) ev.pending = ev.pending.filter((x) => x !== 'r06' && x !== 'r15');
  const e = out.energy as Record<string, unknown> | undefined;
  if (e) for (const k of ['opex', 'fuel', 'shortDays']) delete e[k];
  // La guerre devient un pari : plus de diètes, d'arbitrage, de joutes ni d'Exégèse.
  const sc = out.schism as Record<string, unknown> | undefined;
  if (sc) for (const k of ['f', 'fabl', 'X', 'fund', 'lastVol', 'lastJoute', 'joutes', 'jouteAuto']) delete sc[k];
  // Les six décrets laissent la place à la grève.
  const th = out.theo as Record<string, unknown> | undefined;
  if (th) for (const k of ['decrees', 'revealed', 'force', 'lastRefused']) delete th[k];
  if (ev?.pending) ev.pending = ev.pending.filter((x) => x !== 'greve');
  const pa = out.paper as Record<string, unknown> | undefined;
  if (pa) delete pa.base;
  return out;
}

/** Le groupe, l'immersion et l'incinérateur disparaissent ; le vent au-delà de sa limite devient du nucléaire, sans perte de puissance. */
function lessPower(o: Record<string, number>): void {
  const E = B.energy;
  if (o.IN01) o.IN03 = (o.IN03 ?? 0) + 1;
  for (const id of ['IN01', 'IN07', 'IN14']) delete o[id];
  if ((o.IN03 ?? 0) > E.windMax) {
    const mw = E.mw.IN03 * (OLD.growth ** o.IN03 - OLD.growth ** E.windMax);
    const n0 = E.mw.IN06 * OLD.growth ** (o.IN06 ?? 0);
    o.IN06 = Math.ceil(Math.log((mw + n0) / E.mw.IN06) / Math.log(OLD.growth));
    o.IN03 = E.windMax;
  }
}

/** 24/12 : plus de ramettes, d'usure ni de prime ; notoriété en crans, sources comptées en MW, douze modèles et l'ultime. */
function onlyWork(s: AnyState): AnyState {
  const out = structuredClone(s) as AnyState;
  delete out.paper;
  delete out.tas;
  const w = out.writers as { list?: Record<string, unknown>[] } | undefined;
  for (const x of w?.list ?? []) {
    if (x.status === 'resting' || x.status === 'collapsed') x.status = 'active';
    delete x.wear;
    delete x.warned;
  }
  const o = (out.tech as { owned?: Record<string, number> } | undefined)?.owned ?? {};
  for (const id of ['IE07', 'A_paper', 'A_tas']) delete o[id];
  if (o.M14 > 1) o.M14 = 1;
  const v = Number((out.machine as { v?: number } | undefined)?.v ?? 1);
  if (v > B.machine.models) o.ASX = 1;
  const k = out.market as Record<string, unknown> | undefined;
  if (k) {
    delete k.readers;
    delete k.notoriety;
    k.fame = Math.min(o.AS01 ? 4 : 2, Number(k.campaigns ?? 0) * 0.5 + Number(k.channel ?? 1) - 1);
  }
  const e = out.energy as Record<string, unknown> | undefined;
  if (e && o.AS01) {
    const mw: Record<string, number> = { base: OLD.base };
    for (const id of ['IN03', 'IN05', 'IN06']) if (o[id]) mw[id] = (B.energy.mw[id] * (OLD.growth ** o[id] - 1)) / (OLD.growth - 1);
    e.mw = mw;
  }
  const ev = out.events as { pending?: string[] } | undefined;
  if (ev?.pending) ev.pending = ev.pending.filter((x) => x !== 'noel');
  return out;
}

export class SaveError extends Error {}

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

/** Complète récursivement un objet avec les valeurs par défaut (champs ajoutés depuis). */
function fillDefaults(target: Record<string, unknown>, defaults: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(defaults)) {
    if (!(k in target)) target[k] = structuredClone(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
      fillDefaults(target[k] as Record<string, unknown>, v as Record<string, unknown>);
    }
  }
}

export function deserialize(text: string): { state: GameState; migrated: boolean } {
  let raw: AnyState;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SaveError('json');
  }
  if (!raw || typeof raw !== 'object' || typeof raw.seed !== 'number') throw new SaveError('forme');
  let v = typeof raw.version === 'number' ? raw.version : 0;
  if (v > SAVE_VERSION) throw new SaveError('futur');
  const migrated = v < SAVE_VERSION;
  while (v < SAVE_VERSION) {
    const m = migrations[v];
    if (!m) throw new SaveError(`migration ${v}`);
    raw = m(raw);
    v++;
  }
  fillDefaults(raw, newState(raw.seed as number) as unknown as Record<string, unknown>);
  return { state: raw as unknown as GameState, migrated };
}

/** Export texte du registre (copiable). */
export function exportText(s: GameState): string {
  const json = serialize(s);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return 'HELIOS1:' + btoa(bin);
}

export function importText(text: string): { state: GameState; migrated: boolean } {
  const t = text.trim();
  if (!t.startsWith('HELIOS1:')) throw new SaveError('entête');
  let json: string;
  try {
    const bin = atob(t.slice(8));
    json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    throw new SaveError('base64');
  }
  return deserialize(json);
}
