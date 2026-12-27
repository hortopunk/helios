/** « Licencier Élias » : seul en bas de la première colonne, à gauche de la console. */
import type { PanelDef } from './types';
import { techList } from '../widgets';
import { techHome } from '../layout';

export const eliasPanel: PanelDef = {
  id: 'elias',
  col: 'production',
  tab: 'maison',
  titleKey: 'tech.IE15.nom',
  hideTitle: true,
  visible: (v) => v.techs.some((x) => x.id === 'IE15'),
  build: (p) => [techList(p, (x) => techHome(x.id, x.group) === 'elias')],
};
