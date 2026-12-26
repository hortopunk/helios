/**
 * Remplacer les chef·fes salarié·es par des IA sans salaire.
 * Le poste reste tenu (`s.staff.*` reste vrai) : le salaire, la voix et les réactions humaines disparaissent.
 * 24/12 : l'IA y fait 40 % de mieux, et la maison perd un cran de notoriété (fame.ts).
 */
import type { RO } from '../core/state';
import { B } from '../data/balance';

export type Chief = 'editrice' | 'marketing' | 'cheffe' | 'info';

/** Dans l'ordre où leur remplacement se propose. L'informaticienne passe la dernière : elle installe les autres. */
export const CHIEFS: readonly Chief[] = ['editrice', 'cheffe', 'marketing', 'info'];

export const replaceId = (k: Chief): string => `R_${k}`;

/** Le poste est tenu par une IA. */
export function byAI(s: RO, k: Chief): boolean {
  return s.staff[k] && (s.tech.owned[replaceId(k)] ?? 0) > 0;
}

/**
 * Le nom affiché de l'IA qui tient le poste : louée à Verbatim, puis la nôtre.
 * Fabl.0 succède à BetterWords avec AS03, ∀xom à AutoMarket AI avec R_info.
 */
export function aiName(s: RO, k: Chief): string {
  if (k === 'info' || (k === 'marketing' && byAI(s, 'info'))) return 'nom.ia.axom';
  if (k === 'marketing') return 'nom.ia.automarket';
  return (s.tech.owned.AS03 ?? 0) > 0 ? 'nom.ia.fabl0' : 'nom.ia.betterwords';
}

/** Le poste est tenu par une personne, donc payé. */
export function byHuman(s: RO, k: Chief): boolean {
  return s.staff[k] && !byAI(s, k);
}

/**
 * Le prochain remplacement proposé : un seul à la fois, dès le contrat Verbatim. Le marketing et l'informaticienne
 * attendent notre propre IA et son deuxième modèle ; l'IA commerciale passe alors devant (elle seule règle le prix).
 */
export function nextReplaced(s: RO): Chief | null {
  if (!(s.tech.owned.IE04 ?? 0)) return null;
  const ours = (s.tech.owned.AS03 ?? 0) > 0 && s.machine.v >= 2;
  if (ours && byHuman(s, 'marketing')) return 'marketing';
  return CHIEFS.find((c) => byHuman(s, c) && (ours || c === 'editrice' || c === 'cheffe')) ?? null;
}

/** +40 % d'efficacité au poste qu'une IA a pris. */
export function postBoost(s: RO, k: Chief): number {
  return byAI(s, k) ? B.chiefAI.boost : 1;
}

/** Prix du remplacement : les salaires économisés pendant B.chiefAI.payback secondes de jeu. */
export function replaceCost(k: Chief): number {
  return B.staffWage[k] * B.chiefAI.payback;
}
