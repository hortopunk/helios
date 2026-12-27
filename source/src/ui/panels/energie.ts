/**
 * Énergie (08 §4.9) : la barre de courant et de quoi la remplir. Jamais E.
 * Quand Hélios tient la centrale, le bloc est à lui : la température du cœur et sa menace.
 */
import { h } from '../dom';
import { techHome } from '../layout';
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import type { View } from '../view';
import { degrees, gauge, kv, techList } from '../widgets';

type EV = NonNullable<View['energy']>;
const EMPTY: EV = { prod: 0, cons: 0, perf: 1 };

export const energiePanel: PanelDef = {
  id: 'energie',
  // En haut de la dernière colonne.
  col: 'monde',
  tab: 'monde',
  titleKey: 'ui.panneau.energie',
  visible: (v) => v.energy !== null || (v.menace?.cry ?? 0) > 1,
  dark: (v) => v.chiefsAI.info,
  build: (p) => {
    const e = (): EV => p.view().energy ?? EMPTY;
    const powerBar = gauge(p, 'ui.energie.bilan', () => e().prod, () => e().cons);
    // D'abord il prie ; la menace vient ensuite.
    const threat = () => ((p.view().menace?.cry ?? 0) > 1 ? p.view().menace : null);
    const calm = h('div', {},
      // 20/12 (lot 2) : production et besoin sur une ligne.
      kv(p, 'ui.energie.bilan', () => `${fmt(e().prod, 1)} / ${fmt(e().cons, 1)} ${t('ui.unite.mw')}`),
      powerBar,
      techList(p, (x) => techHome(x.id, x.group) === 'energie'));
    const fill = h('div', { class: 'bar-fill' });
    p.bind.each(() => {
      const w = `${((threat()?.heat ?? 0) * 100).toFixed(1)}%`;
      if (fill.style.width !== w) fill.style.width = w;
    });
    const held = h('div', { class: 'menace', role: 'alert' },
      degrees(p, 'ui.energie.coeur', () => threat()?.temp ?? 0),
      h('div', { class: 'bar power short', 'aria-hidden': 'true' }, fill),
      h('p', { class: 'menace-dit' }, t('helios.menace.2')));
    p.bind.show(calm, () => threat() === null);
    p.bind.show(held, () => threat() !== null);
    return [calm, held];
  },
};
