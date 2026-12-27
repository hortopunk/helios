/** Commerce : prix, demande et notoriété en un mot, ventes, ce qui rentre et ce qui sort par minute. */
import { techHome } from '../layout';
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt, fmtEur } from '../../core/format';
import type { PanelDef } from './types';
import type { Falling } from '../view';
import { falls, kv, techList } from '../widgets';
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
    const less = h('button', { class: 'btn', onclick: () => p.act({ type: 'price', delta: -0.5 }) }, t('ui.btn.prix.moins'));
    const more = h('button', { class: 'btn', onclick: () => p.act({ type: 'price', delta: 0.5 }) }, t('ui.btn.prix.plus'));
    // L'IA commerciale tient le prix, il n'y a plus rien à régler.
    // « Brader » revient le temps d'une crise des acheteuses : chaque clic les rapproche.
    p.bind.show(less, () => !v().staff.autoPrice || v().market.stalled);
    p.bind.show(more, () => !v().staff.autoPrice);
    const price = h('div', { class: 'row price', 'data-chute': 'price' satisfies Falling },
      h('span', { class: 'k' }, t('ui.commerce.prix')),
      less,
      priceV,
      more,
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
    // Leur total est dans l'en-tête.
    // Quand il ne reste plus un lecteur, il n'y a plus rien à partager : les deux lignes s'en vont.
    const both = () => v().buyers !== null;
    const readers = falls(kv(p, 'ui.commerce.lecteurs', () => min(v().buyers?.humans ?? 0), both), 'readers');
    const platform = falls(kv(p, 'ui.commerce.plateforme', () => min(v().buyers?.ai ?? 0), both), 'platform');
    // Ce que les humains, les IA et le papier coûtent.
    const humans = kv(p, 'ui.commerce.charges.humains', () => min(v().charges.h), computer);
    const machines = kv(p, 'ui.commerce.charges.ia', () => min(v().charges.ia), () => computer() && v().charges.ia > 0);
    const paper = kv(p, 'ui.commerce.charges.papier', () => min(v().charges.paper), () => computer() && v().charges.paper > 0);
    for (const row of [readers, platform, humans, machines, paper]) row.classList.add('sub');

    return [
      chief(p, 'marketing'),
      price,
      advice,
      kv(p, 'ui.commerce.demande', () => t(`ui.demande.${v().market.demand}`)),
      kv(p, 'ui.commerce.notoriete', () => t(`ui.notoriete.${v().market.fame}`)),
      falls(kv(p, 'ui.commerce.ventes', () => `${fmt(v().sales)}${t('ui.unite.min')}`, computer), 'sales'),
      readers,
      platform,
      kv(p, 'ui.commerce.charges', () => min(v().charges.total), computer),
      humans,
      machines,
      paper,
      techList(p, (x) => techHome(x.id, x.group) === 'commerce'),
    ];
  },
};
