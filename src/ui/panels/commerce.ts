/** Commerce : prix, demande et notoriété en un mot, ventes, stock, invendus, ce qui rentre et ce qui sort par minute. */
import { techHome } from '../layout';
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt, fmtEur } from '../../core/format';
import type { PanelDef } from './types';
import { kv, techList } from '../widgets';
import { chief } from './equipe';

export const commercePanel: PanelDef = {
  id: 'commerce',
  col: 'commerce',
  tab: 'ventes',
  titleKey: 'ui.panneau.commerce',
  visible: (v) => v.unlocked.ventes,
  dark: (v) => v.chiefsAI.marketing,
  build: (p) => {
    const v = p.view;
    const min = (x: number) => `${fmtEur(x)}${t('ui.unite.min')}`;
    const priceV = h('span', { class: 'v' });
    p.bind.text(priceV, () => fmtEur(v().market.price));
    const price = h('div', { class: 'row price' },
      h('span', { class: 'k' }, t('ui.commerce.prix')),
      h('button', { class: 'btn', onclick: () => p.act({ type: 'price', delta: -0.5 }) }, t('ui.btn.prix.moins')),
      priceV,
      h('button', { class: 'btn', onclick: () => p.act({ type: 'price', delta: 0.5 }) }, t('ui.btn.prix.plus')),
    );
    // Conseil du responsable marketing : flèche verte (monter) ou rouge (baisser).
    const advice = h('p', { class: 'advice' });
    p.bind.each(() => {
      const a = v().advice;
      const cls = a === 1 ? 'advice up' : a === -1 ? 'advice down' : 'advice same';
      if (advice.className !== cls) advice.className = cls;
      const txt = a === 1 ? t('ui.marketing.haut') : a === -1 ? t('ui.marketing.bas') : `= ${t('ui.marketing.garder')}`;
      if (advice.textContent !== txt) advice.textContent = txt;
    });
    p.bind.show(advice, () => v().advice !== null && !v().staff.autoPrice);

    const computer = () => v().house.computer;
    // La plateforme de vente aux IA, seconde source de revenus, sous les ventes aux lecteurs.
    // Quand il ne reste plus un lecteur, il n'y a plus rien à partager : les deux lignes s'en vont.
    const both = () => v().buyers !== null;
    const readers = kv(p, 'ui.commerce.lecteurs', () => min(v().buyers?.humans ?? 0), both);
    const platform = kv(p, 'ui.commerce.plateforme', () => min(v().buyers?.ai ?? 0), both);
    // Ce que les humains, les IA et le papier coûtent.
    const humans = kv(p, 'ui.commerce.charges.humains', () => min(v().charges.h), computer);
    const machines = kv(p, 'ui.commerce.charges.ia', () => min(v().charges.ia), () => computer() && v().charges.ia > 0);
    const paper = kv(p, 'ui.commerce.charges.papier', () => min(v().charges.paper), () => computer() && v().charges.paper > 0);
    for (const row of [readers, platform, humans, machines, paper]) row.classList.add('sub');

    // Les invendus sous les ventes, pour voir si les livres partent.
    const pilon = h('button', { class: 'btn', onclick: () => p.act({ type: 'pilon' }) }, t('ui.btn.pilon'));
    p.bind.show(pilon, () => v().market.unsold >= 1 && !v().autos.pilon);

    return [
      price,
      advice,
      kv(p, 'ui.commerce.demande', () => t(`ui.demande.${v().market.demand}`)),
      kv(p, 'ui.commerce.notoriete', () => t(`ui.notoriete.${v().market.fame}`)),
      kv(p, 'ui.commerce.ventes', () => `${fmt(v().sales)}${t('ui.unite.min')}`, computer),
      // 20/12 (lot 5) : le stock s'efface quand une IA fixe le prix.
      kv(p, 'ui.commerce.exemplaires', () => fmt(v().market.stock), () => !v().staff.autoPrice && v().machine === null),
      kv(p, 'ui.commerce.stock', () => fmt(v().market.unsold), () => v().market.unsold >= 1 && !v().autos.pilon),
      pilon,
      kv(p, 'ui.commerce.recette', () => min(v().revenue), computer),
      readers,
      platform,
      kv(p, 'ui.commerce.charges', () => min(v().charges.total), computer),
      humans,
      machines,
      paper,
      chief(p, 'marketing'),
      techList(p, (x) => techHome(x.id, x.group) === 'commerce'),
    ];
  },
};
