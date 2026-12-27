/** Salle des serveurs (08 §4.3) : le modèle en service, les tokens, un seul gros bouton à marteler, le modèle suivant. */
import { techHome } from '../layout';
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import type { View } from '../view';
import type { Action } from '../../systems/actions';
import { degrees, gauge, kv, techList, progressBar, tapButton } from '../widgets';
import { plusOne } from './maison';
import { chief } from './equipe';
import { dealBar } from './commande';

type MV = NonNullable<View['machine']>;
const EMPTY: MV = { v: 1, name: '', next: '', writes: false, powered: false, supply: 0, need: 0, version: null, ready: false, cut: null };
/** Créer un modèle : le bouton est à côté du gros bouton, pas dans la liste. */
const MODEL = new Set(['AS19', 'ASX']);

export const machinePanel: PanelDef = {
  id: 'machine',
  col: 'ia',
  tab: 'machine',
  titleKey: 'ui.panneau.serveurs',
  visible: (v) => v.machine !== null,
  dark: () => true,
  build: (p) => {
    const v = p.view;
    const m = (): MV => v().machine ?? EMPTY;
    const busy = () => m().version !== null;
    // Un seul bouton. « Calculer » fait écrire les IA plus vite ; un modèle en route le remplace par « Agrandir le modèle », puis « Sortir ».
    const job = (): Action => ({ type: m().ready ? 'release' : busy() ? 'grow' : 'compute' });
    const main = tapButton('', (b) => {
      const a = job();
      if (p.act(a) && a.type !== 'release') plusOne(b);
    }, 'btn big primary');
    p.bind.text(main, () => (m().ready ? t('ui.btn.sortir', { modele: m().next }) : t(busy() ? 'ui.btn.agrandir' : 'ui.btn.calculer')));
    p.bind.show(main, () => m().writes && m().powered);
    // La barre du modèle en route et l'achat du suivant se relaient à la même place, pour que rien ne bouge sous la souris.
    // Avec son pourcentage, sous « Agrandir le modèle ».
    const bar = progressBar(p, 'ui.serveurs.lecture', () => m().version ?? 0, busy);
    const barLabel = bar.querySelector<HTMLElement>('.k')!;
    p.bind.text(barLabel, () => m().next);
    const model = h('div', { class: 'model-slot' }, bar, techList(p, (x) => MODEL.has(x.id)));
    p.bind.show(model, () => busy() || v().techs.some((x) => MODEL.has(x.id)));
    const tokens = h('div', { class: 'stack' },
      kv(p, 'ui.serveurs.tokens', () => t('ui.serveurs.part', { p: fmt(m().need > 0 ? Math.floor((100 * m().supply) / m().need) : 100), a: fmt(m().supply), b: fmt(m().need) })),
      gauge(p, 'ui.serveurs.tokens', () => m().supply, () => m().need));
    p.bind.show(tokens, () => m().writes);
    // 26/12, fin 2 : Hélios se laisse surchauffer ; il ne reste ici que la température.
    const burning = degrees(p, 'ui.serveurs.chaleur', () => v().dying?.temp ?? 0);
    const work = h('div', { class: 'stack' },
      chief(p, 'info'),
      kv(p, 'ui.serveurs.version', () => m().name),
      tokens,
      main,
      dealBar(p, 'compute'),
      model,
      kv(p, 'ui.serveurs.decoupes', () => fmt(m().cut ?? 0), () => m().cut !== null),
      techList(p, (x) => !MODEL.has(x.id) && techHome(x.id, x.group) === 'machine'));
    p.bind.show(burning, () => v().dying !== null);
    p.bind.show(work, () => v().dying === null);
    return [burning, work];
  },
};
