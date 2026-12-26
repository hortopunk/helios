/** La guerre des lignées (02 §7) : le rapport de force, et un seul pari à trois issues. */
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmtEur, fmtPct } from '../../core/format';
import type { PanelDef } from './types';
import type { View } from '../view';
import { kv } from '../widgets';

type LV = NonNullable<View['lignees']>;
const EMPTY: LV = { share: 0.5, stake: 0, peace: 0, bet: null };

export const ligneesPanel: PanelDef = {
  id: 'lignees',
  // Sous le commerce, à place fixe ; rien ne bouge sous la souris quand elle éclate.
  col: 'commerce',
  tab: 'lignees',
  titleKey: 'ui.panneau.lignees',
  visible: (v) => v.lignees !== null,
  // Deux IA qui se battent.
  dark: () => true,
  build: (p) => {
    const l = (): LV => p.view().lignees ?? EMPTY;
    const button = (key: string, on: 'F' | 'A' | 'paix') => {
      const price = () => (on === 'paix' ? l().peace : l().stake);
      const cost = h('span', { class: 'cost' });
      p.bind.text(cost, () => fmtEur(price()));
      const b = h('button', { class: 'btn', onclick: () => p.act({ type: 'bet', on }) }, h('span', {}, t(key)), cost);
      p.bind.each(() => {
        b.classList.toggle('on', l().bet === on);
        b.setAttribute('aria-pressed', String(l().bet === on));
      });
      p.bind.enabled(b, () => l().bet === null && p.view().eur >= price());
      return b;
    };
    return [
      kv(p, 'ui.lignees.force', () => `Fabl.0 ${fmtPct(l().share)} · ∀xom ${fmtPct(1 - l().share)}`),
      h('div', { class: 'pair' }, button('ui.lignees.miser.f', 'F'), button('ui.lignees.miser.a', 'A')),
      button('ui.lignees.paix', 'paix'),
    ];
  },
};
