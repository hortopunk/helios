/** Écran météo (IN19) : sous les améliorations depuis le 24/12, l'énergie a pris sa place sous le commerce. */
import type { PanelDef } from './types';
import { weatherBox } from '../weather';

export const meteoPanel: PanelDef = {
  id: 'meteo',
  col: 'ameliorations',
  tab: 'monde',
  titleKey: 'ui.meteo.titre',
  hideTitle: true,
  visible: (v) => v.weather !== null,
  build: (p) => [weatherBox(p.bind, p.view)],
};
