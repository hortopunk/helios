/**
 * Disposition, de gauche à droite : Production (moi, la presse, les humains),
 * Améliorations, Commerce, IA, et depuis le 25/12 Monde (énergie). Chaque bloc a sa colonne fixe et, depuis le 25/12, sa hauteur fixe
 * (styles.css, « Écran unique ») : ce qui arrive se range chez lui sans déplacer le reste.
 */
export type Column = 'production' | 'ameliorations' | 'commerce' | 'ia' | 'monde';

export const COLUMNS: { id: Column }[] = [{ id: 'production' }, { id: 'ameliorations' }, { id: 'commerce' }, { id: 'ia' }, { id: 'monde' }];

/**
 * Bloc que chaque achat ou idée améliore (par identifiant de 03). Le reste va à l'ordinateur.
 * 22/12 : les améliorations s'achètent dans leur section (upgrades.ts) ; ce bloc donne leur thème.
 */
const HOME: Record<string, string> = {
  M03: 'roman', EC1: 'roman', PR1: 'presse', PR2: 'presse', PR3: 'presse', VM1: 'commerce',
  M04: 'atelier', M06: 'atelier', M07: 'atelier', IE01: 'atelier', IE02: 'atelier', IE03: 'atelier', IE17: 'atelier', AGENT: 'atelier',
  M05: 'presse', M11: 'presse', M12: 'presse', IN10: 'presse', IN13: 'presse', IE15: 'elias',
  M10: 'commerce', M13: 'commerce', IE18: 'commerce', IE05: 'commerce', IE06: 'commerce', IE13: 'commerce',
  IN19: 'meteo', ECRAN: 'ecran', CHAT: 'ecran',
  // 21/12 (lot C) : les automatismes s'achètent dans le bloc qu'ils servent.
  A_pilon: 'presse', M14: 'presse', M15: 'presse', M16: 'presse', M17: 'presse', M18: 'presse', M19: 'presse', PLAT: 'commerce',
  A_equip: 'machine', M21: 'machine', M20: 'atelier',
  M08: 'verbatim', IE04: 'verbatim', IAM: 'verbatim',
  LV1: 'machine', LV2: 'machine', LV3: 'machine', LV4: 'machine', LV5: 'machine', LV6: 'machine', MDC: 'machine', IE09: 'machine',
  // 22/12 : l'IA qui remplace un·e chef·fe s'achète dans le bloc du poste.
  R_editrice: 'atelier', R_cheffe: 'atelier', R_presse: 'presse', R_marketing: 'commerce', R_info: 'machine',
};

export function techHome(id: string, group: string): string {
  if (HOME[id]) return HOME[id];
  if (group === 'energie') return 'energie';
  if (id.startsWith('AS')) return 'machine';
  return 'terminal';
}
