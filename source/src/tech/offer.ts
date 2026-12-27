/**
 * Ce que la section Améliorations propose : la liste entière est toujours à l'écran,
 * et elle ne compte jamais plus de cinq achats, payables ou grisés. Les autres attendent leur tour.
 */
import type { RO, GameState } from '../core/state';
import { TECHS, TECH_BY_ID, available, canAfford, maxOf, setFloor, type Cost } from './registry';

export const MAX_OFFER = 5;
/** Hélios rentrée, le générique prend le bas de la colonne (27/12). */
const AFTER_OFFER = 3;
/** Un achat facultatif laisse sa place s'il est payable et ignoré, ou trop longtemps hors de portée (secondes de jeu). */
const IGNORED = 120;
const STALE = 480;
/** Une fois cédée, la place ne se redemande pas tout de suite : la liste ne clignote pas. */
const REST = 600;

/** Achetés plusieurs fois, mais chacun est une étape : les canaux de vente. */
const STEPS = new Set(['M10']);
/** Le prochain modèle et la deuxième salle (27/12) se trouvent dans la salle des serveurs, pas dans la liste. */
const ELSEWHERE = new Set(['ASX', 'M21']);
/** Uniques, mais facultatifs et moraux : ils ne font pas avancer le jeu. */
export const CHOICES = new Set(['IE15', 'M20']);
/** Chemin principal : ces achats en ouvrent d'autres et passent avant le reste. */
export const PATH = new Set([
  'M03', 'PR1', 'PR2', 'PR3', 'EC1', 'VM1', 'M05', 'M06', 'M07', 'M08', 'M10', 'M11', 'M12', 'M13', 'M14', 'M15', 'M16', 'M17', 'M18', 'M19',
  'IE01', 'IE02', 'IE03', 'IE04', 'IE13', 'IAM', 'AS03', 'MDC', 'AS04', 'PLAT', 'R_marketing',
  'LV1', 'LV2', 'LV3', 'LV4', 'LV5', 'LV6',
]);

export function isUpgrade(id: string): boolean {
  if (STEPS.has(id)) return true;
  const d = TECH_BY_ID[id];
  return !!d && maxOf(d) === 1 && !CHOICES.has(id) && !ELSEWHERE.has(id);
}

export const priceRank = (c: Cost) => c.eur;

/** Une place de la liste : depuis quand elle est prise, et depuis quand l'achat est payable (-1 : pas encore). */
export interface Offer { id: string; since: number; ready: number }

/** La liste du moment. Un achat affiché garde sa place ; le chemin principal n'attend jamais derrière un facultatif. */
export function nextOffer(s: RO): Offer[] {
  const now = s.time.play;
  const open = TECHS.filter((d) => isUpgrade(d.id) && available(s, d));
  const ids = new Set(open.map((d) => d.id));
  const list: Offer[] = (s.tech.offer ?? [])
    .filter((o) => ids.has(o.id))
    .map((o) => ({ id: o.id, since: o.since, ready: !canAfford(s, TECH_BY_ID[o.id].cost(s)) ? -1 : o.ready >= 0 ? o.ready : now }));
  const room = s.ending.welcomed ? AFTER_OFFER : MAX_OFFER;
  list.splice(room);
  const shown = new Set(list.map((o) => o.id));
  const left = s.tech.offerLeft ?? {};
  const waiting = open
    .filter((d) => !shown.has(d.id))
    .sort((a, b) =>
      Number(PATH.has(b.id)) - Number(PATH.has(a.id)) || (left[a.id] ?? -1) - (left[b.id] ?? -1) || priceRank(a.cost(s)) - priceRank(b.cost(s)));
  for (const d of waiting) {
    if (list.length >= room) {
      const path = PATH.has(d.id);
      if (!path && now - (left[d.id] ?? -1e9) < REST) continue;
      const tired = (o: Offer) => (o.ready >= 0 && now - o.ready >= IGNORED) || now - o.since >= STALE;
      let out: Offer | undefined = list.filter((o) => (path && !PATH.has(o.id)) || tired(o)).sort((a, b) => Number(PATH.has(a.id)) - Number(PATH.has(b.id)) || a.since - b.since)[0];
      // Cinq étapes hors de portée ne bouchent pas une étape bien moins chère : la plus chère attend.
      if (!out && path) {
        const rank = (o: Offer) => priceRank(TECH_BY_ID[o.id].cost(s));
        const top = list.filter((o) => o.ready < 0).sort((a, b) => rank(b) - rank(a))[0];
        if (top && rank(top) > 2 * priceRank(d.cost(s))) out = top;
      }
      if (!out) continue;
      list.splice(list.indexOf(out), 1);
    }
    list.push({ id: d.id, since: now, ready: canAfford(s, d.cost(s)) ? now : -1 });
  }
  return list;
}

/** Une fois par seconde de jeu : la liste avance, et on retient qui a cédé sa place pour le remettre en fin de file. */
export function refreshOffer(s: GameState): void {
  const next = nextOffer(s);
  const ids = new Set(next.map((o) => o.id));
  for (const o of s.tech.offer ?? []) if (!ids.has(o.id)) (s.tech.offerLeft ??= {})[o.id] = s.time.play;
  // Le prix se fixe quand l'achat entre dans la liste ; s'il en sort et revient, il a suivi les recettes.
  const was = new Set((s.tech.offer ?? []).map((o) => o.id));
  let queue = next.filter((o) => was.has(o.id) && !canAfford(s, TECH_BY_ID[o.id].cost(s))).length;
  for (const o of next) if (!was.has(o.id)) setFloor(s, o.id, PATH.has(o.id), queue++, s.tech.offerLeft?.[o.id] !== undefined);
  s.tech.offer = next;
}

/** Proposé au joueur : les achats répétés et les choix de conscience le sont dès qu'ils sont ouverts. */
export function offered(s: RO, id: string): boolean {
  if (!isUpgrade(id)) return available(s, TECH_BY_ID[id]);
  return (s.tech.offer ?? nextOffer(s)).some((o) => o.id === id) && available(s, TECH_BY_ID[id]);
}
