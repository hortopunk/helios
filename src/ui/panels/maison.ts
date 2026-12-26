/** L'imprimerie (19/12) : réparer la presse avec Élias, imprimer, les machines. 24/12 : plus de ramettes ; les invendus sont dans Commerce. */
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import { tapButton, holdButton, kv, techList, costText, progressBar } from '../widgets';
import { techHome } from '../layout';

import { member } from './equipe';

export const maisonPanel: PanelDef = {
  id: 'presse',
  col: 'production',
  tab: 'maison',
  titleKey: 'ui.panneau.imprimerie',
  // L'imprimerie apparaît quand Élias propose de réparer la presse, après quelques clics sur Écrire.
  visible: (v) => v.house.elias || v.press.level >= 1,
  dark: (v) => v.chiefsAI.cheffe,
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
    }, 'btn big');
    p.bind.show(fix, () => v().house.repair >= 0 && v().house.repair < 1);
    const repairBar = progressBar(p, 'ui.maison.reparation', () => Math.max(0, v().house.repair), () => v().house.repair >= 0 && v().house.repair < 1);

    const press = holdButton(t('ui.btn.presse'), () => {
      if (p.act({ type: 'print' })) plusOne(press);
      if (v().options.vibrate) navigator.vibrate?.(8);
    }, 'btn big primary');
    press.setAttribute('aria-label', t('ui.btn.presse'));
    press.dataset.libre = '';
    // Imprimer reste toute la partie.
    p.bind.show(press, ready);
    // 21/12 : la presse revient, avec sa vitesse en exemplaires par minute.
    const pressName = kv(p, 'ui.commerce.presse', () => {
      const lv = Math.max(1, v().press.level);
      const k = v().press.kappa;
      return t('ui.presse.ligne', { nom: t(`ui.presse.${lv}`), vitesse: k > 0 ? t('ui.presse.vitesse', { n: fmt(k * 60) }) : t('ui.presse.main') });
    }, () => v().press.level >= 1);

    const elias = member(p, 'nom.elias', () => v().staff.elias && v().house.computer);

    return [pay, fix, repairBar, press, pressName, elias, techList(p, (x) => techHome(x.id, x.group) === 'presse')];
  },
};

/** « +1 » qui monte et s'efface au-dessus du bouton Imprimer (rien si les animations sont coupées). */
export function plusOne(btn: HTMLElement): void {
  if (document.documentElement.classList.contains('no-blink')) return;
  const f = document.createElement('span');
  f.className = 'plus-one';
  f.textContent = '+1';
  f.setAttribute('aria-hidden', 'true');
  f.style.left = `${30 + Math.random() * 40}%`;
  btn.append(f);
  setTimeout(() => f.remove(), 700);
}
