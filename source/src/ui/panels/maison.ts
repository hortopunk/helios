/** L'imprimerie (19/12) : réparer la presse avec Élias, imprimer, les machines. La barre de la grosse commande, le stock et les invendus sont ici. */
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import { tapButton, holdButton, kv, techList, costText, progressBar } from '../widgets';
import { dealBar } from './commande';
import { techHome } from '../layout';

import { member } from './equipe';

export const maisonPanel: PanelDef = {
  id: 'presse',
  col: 'production',
  tab: 'maison',
  titleKey: 'ui.panneau.imprimerie',
  // L'imprimerie apparaît quand Élias propose de réparer la presse, après quelques clics sur Écrire.
  visible: (v) => v.house.elias || v.press.level >= 1,
  dark: (v) => v.chiefsAI.presse,
  build: (p) => {
    const v = p.view;
    const ready = () => v().press.level >= 1 && v().catalog.count >= 1;

    // Réparer la presse : 100 € symboliques à Élias, puis au clic.
    const repairCost = h('span', { class: 'cost' });
    p.bind.text(repairCost, () => costText({ eur: v().house.repairCost }));
    const pay = h('button', { class: 'btn primary', onclick: () => p.act({ type: 'repair' }) }, h('span', {}, t('ui.btn.reparer.elias')), repairCost);
    p.bind.show(pay, () => v().house.repair < 0);
    p.bind.enabled(pay, () => v().eur >= v().house.repairCost);
    const fix = tapButton(t('ui.btn.reparer.clic'), (b) => {
      if (p.act({ type: 'repair' })) plusOne(b);
    }, 'btn big primary');
    p.bind.show(fix, () => v().house.repair >= 0 && v().house.repair < 1);
    const repairBar = progressBar(p, 'ui.maison.reparation', () => Math.max(0, v().house.repair), () => v().house.repair >= 0 && v().house.repair < 1);

    const press = holdButton(t('ui.btn.presse'), () => {
      const { click, elan } = v().press;
      if (p.act({ type: 'print' })) plusOne(press, click, elan ?? 0);
      if (v().options.vibrate) navigator.vibrate?.(8);
    }, 'btn big primary');
    press.setAttribute('aria-label', t('ui.btn.presse'));
    // Imprimer reste toute la partie.
    p.bind.show(press, ready);
    // 21/12 : la presse revient, avec sa vitesse en exemplaires par minute.
    const pressName = kv(p, 'ui.commerce.presse', () => {
      const lv = Math.max(1, v().press.level);
      const k = v().press.kappa;
      return t('ui.presse.ligne', { nom: t(lv === 1 && v().press.tier > 0 ? `ui.presse.main.${v().press.tier}` : `ui.presse.${lv}`), vitesse: k > 0 ? t('ui.presse.vitesse', { n: fmt(k * 60) }) : t('ui.presse.clic', { n: fmt(v().press.hand) }) });
    }, () => v().press.level >= 1);

    // L'atelier remonte quand nos IA écrivent : l'imprimerie est alors plus courte (styles.css).
    p.bind.each(() => press.toggleAttribute('data-elan', v().press.elan !== null));

    const elias = member(p, 'nom.elias', () => v().staff.elias && v().house.computer);

    // 20/12 (lot 5) : le stock s'efface quand une IA fixe le prix.
    const stock = kv(p, 'ui.commerce.exemplaires', () => fmt(v().market.stock), () => v().unlocked.ventes && !v().staff.autoPrice && v().machine === null);
    const pilon = h('button', { class: 'btn', onclick: () => p.act({ type: 'pilon' }) }, t('ui.btn.pilon'));
    const count = h('span', { class: 'v' });
    p.bind.text(count, () => fmt(v().market.unsold));
    const unsold = h('div', { class: 'row price' }, h('span', { class: 'k' }, t('ui.commerce.stock')), count, pilon);
    p.bind.show(unsold, () => v().market.unsold >= 1 && !v().autos.pilon);

    return [elias, pay, fix, repairBar, press, dealBar(p, 'print'), pressName, stock, unsold, techList(p, (x) => techHome(x.id, x.group) === 'presse')];
  },
};

/**
 * « +1 », ou plus, qui monte et s'efface au-dessus d'un bouton à marteler (rien si les animations sont coupées).
 * Le chiffre grossit avec l'élan (0 à 1) : c'est lui qui montre le bonus, sans barre.
 */
export function plusOne(btn: HTMLElement, n = 1, elan = 0): void {
  if (document.documentElement.classList.contains('no-blink')) return;
  const f = document.createElement('span');
  f.className = 'plus-one';
  f.textContent = `+${fmt(n)}`;
  f.setAttribute('aria-hidden', 'true');
  f.style.fontSize = `${0.8 + elan}em`;
  f.style.left = `${30 + Math.random() * 40}%`;
  btn.append(f);
  setTimeout(() => f.remove(), 700);
}
