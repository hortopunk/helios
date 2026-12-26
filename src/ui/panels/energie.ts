/** Énergie (08 §4.9) : la barre de courant et de quoi la remplir. Jamais E. */
import { techHome } from '../layout';
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import type { View } from '../view';
import { gauge, kv, techList } from '../widgets';

type EV = NonNullable<View['energy']>;
const EMPTY: EV = { prod: 0, cons: 0, perf: 1 };

export const energiePanel: PanelDef = {
  id: 'energie',
  // En haut de la dernière colonne.
  col: 'monde',
  tab: 'monde',
  titleKey: 'ui.panneau.energie',
  visible: (v) => v.energy !== null,
  dark: (v) => v.chiefsAI.info,
  build: (p) => {
    const e = (): EV => p.view().energy ?? EMPTY;
    const powerBar = gauge(p, 'ui.energie.bilan', () => e().prod, () => e().cons);
    return [
      // 20/12 (lot 2) : production et besoin sur une ligne.
      kv(p, 'ui.energie.bilan', () => `${fmt(e().prod, 1)} / ${fmt(e().cons, 1)} ${t('ui.unite.mw')}`),
      powerBar,
      techList(p, (x) => techHome(x.id, x.group) === 'energie'),
    ];
  },
};
