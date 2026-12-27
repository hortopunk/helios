/** Le générique de la fin heureuse : Hélios rentrée, il reste au-dessus de la météo, sur la largeur de deux colonnes. */
import type { PanelDef } from './types';
import { credits } from '../generique';

export const generiquePanel: PanelDef = {
  id: 'generique',
  col: 'ameliorations',
  tab: 'monde',
  titleKey: 'ui.panneau.generique',
  hideTitle: true,
  visible: (v) => v.ending.welcomed,
  build: () => credits(),
};
