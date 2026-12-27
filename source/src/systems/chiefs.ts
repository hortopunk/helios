/**
 * Remplacer les chef·fes salarié·es par une IA sans salaire.
 * Une seule IA, HÉLIOS. On la déploie poste par poste, imprimerie comprise ; chaque poste consomme des tokens.
 * Le poste reste tenu (`s.staff.*` reste vrai) : le salaire, la voix et les réactions humaines disparaissent.
 * 24/12 : l'IA y fait 40 % de mieux, et la maison perd un cran de notoriété (fame.ts).
 */
import type { RO } from '../core/state';
import { B } from '../data/balance';

/** Les postes payés. */
export type Paid = 'editrice' | 'marketing' | 'cheffe' | 'info';
export type Chief = Paid | 'presse';

/** Dans l'ordre où leur remplacement se propose. L'informaticienne passe la dernière : elle installe les autres. */
export const CHIEFS: readonly Chief[] = ['editrice', 'cheffe', 'marketing', 'presse', 'info'];

export const replaceId = (k: Chief): string => `R_${k}`;

/** Quelqu'un tient le poste. L'imprimerie n'a pas de chef·fe : il suffit qu'une machine tourne. */
function held(s: RO, k: Chief): boolean {
  return k === 'presse' ? s.press.level >= 2 : s.staff[k];
}

/** Le poste est tenu par une IA. */
export function byAI(s: RO, k: Chief): boolean {
  return held(s, k) && (s.tech.owned[replaceId(k)] ?? 0) > 0;
}

/** Le poste est tenu par une personne, donc payé. */
export function byHuman(s: RO, k: Chief): boolean {
  return held(s, k) && !byAI(s, k);
}

/**
 * Le prochain poste proposé : un seul à la fois, une fois notre IA au travail. Le marketing, l'imprimerie et l'informaticienne
 * attendent son deuxième modèle ; le marketing passe alors devant (lui seul règle le prix).
 */
export function nextReplaced(s: RO): Chief | null {
  if (!(s.tech.owned.AS03 ?? 0)) return null;
  const second = s.machine.v >= 2;
  if (second && byHuman(s, 'marketing')) return 'marketing';
  return CHIEFS.find((c) => byHuman(s, c) && (second || c === 'editrice' || c === 'cheffe')) ?? null;
}

/** Ce que les postes tenus par HÉLIOS consomment de tokens, en part de ce que demandent les auteurs IA. */
export function postTokens(s: RO): number {
  return CHIEFS.reduce((n, k) => n + (byAI(s, k) ? B.chiefAI.tokens : 0), 0);
}

/** +40 % d'efficacité au poste qu'une IA a pris. */
export function postBoost(s: RO, k: Chief): number {
  return byAI(s, k) ? B.chiefAI.boost : 1;
}

/** Prix du remplacement : les salaires économisés pendant B.chiefAI.payback secondes de jeu. */
export function replaceCost(k: Chief): number {
  return (B.staffWage[k] || B.staffWage.cheffe) * B.chiefAI.payback;
}
