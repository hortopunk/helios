/**
 * Chef·fes (19/12) : chacun·e est affiché·e dans la colonne qu'il ou elle gère.
 * 22/12 : un automatisme acheté travaille pour toujours, sans interrupteur ni ligne à l'écran.
 */
import { h } from '../dom';
import { t } from '../../i18n/t';
import type { PanelCtx } from './types';
import type { Paid } from '../../systems/chiefs';

/** Poste de chef·fe, sous le titre du bloc : la fonction, puis le nom de l'IA quand elle a remplacé la personne (22/12). */
export function chief(p: PanelCtx, k: Paid, ...extra: HTMLElement[]): HTMLElement {
  const box = member(p, `ui.fonction.${k}`, () => p.view().staff[k], ...extra);
  const name = box.querySelector<HTMLElement>('.member-name')!;
  p.bind.text(name, () => (p.view().chiefsAI[k] ? t('ui.fonction.ia', { fonction: t(`ui.fonction.${k}`), nom: t('nom.ia.helios') }) : t(`ui.fonction.${k}`)));
  return box;
}

export function member(p: PanelCtx, nameKey: string, show: () => boolean, ...extra: HTMLElement[]): HTMLElement {
  const box = h('div', { class: 'member' },
    // 20/12 (lot 3) : les chef·fes sont nommé·es par leur fonction ; seul Élias garde son nom.
    h('p', { class: 'member-name' }, t(nameKey)),
    ...extra);
  p.bind.show(box, show);
  return box;
}
