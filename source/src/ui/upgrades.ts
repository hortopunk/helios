/**
 * Section unique « Améliorations » : tous les achats uniques qui font
 * avancer le jeu, au même endroit. Les gestes répétés (contrats, campagnes, puces, énergie) et les
 * choix de conscience (licencier Élias) restent dans leur bloc.
 */
import { isUpgrade, priceRank } from '../tech/offer';
import { techHome } from './layout';
import type { TechView } from './view';

/** Thèmes, dans l'ordre d'affichage : la liste suit l'ordre des colonnes. */
export const THEMES = ['atelier', 'presse', 'vente', 'energie', 'ia'] as const;
export type Theme = (typeof THEMES)[number];

const HOME_THEME: Record<string, Theme> = {
  roman: 'atelier', atelier: 'atelier', presse: 'presse', commerce: 'vente', energie: 'energie',
};
/** Achats dont le thème n'est pas celui de leur bloc. */
const THEME: Record<string, Theme> = { LV1: 'atelier', LV2: 'atelier', LV3: 'atelier', LV4: 'atelier', LV5: 'atelier', LV6: 'atelier', M08: 'atelier', IN19: 'energie' };

export function themeOf(x: Pick<TechView, 'id' | 'group'>): Theme {
  // Les IA qui remplacent les chef·fes (R_*) : dans la couleur de l'IA, pas dans celle du bloc.
  if (x.id.startsWith('R_')) return 'ia';
  return THEME[x.id] ?? HOME_THEME[techHome(x.id, x.group)] ?? 'ia';
}

/** La section, dans l'ordre d'affichage : par thème, puis du moins cher au plus cher. Le nombre est limité par tech/offer.ts. */
export function upgrades(techs: TechView[]): TechView[] {
  return techs
    .filter((x) => isUpgrade(x.id))
    .sort((a, b) => THEMES.indexOf(themeOf(a)) - THEMES.indexOf(themeOf(b)) || priceRank(a.cost) - priceRank(b.cost));
}
