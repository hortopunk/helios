/** L'atelier : qui écrit, les humains et les IA face à face, chef·fes, et le bouton pour mettre la pression. */
import { t } from '../../i18n/t';
import { h } from '../dom';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import { kv, techList, progressBar, tapButton } from '../widgets';
import { plusOne } from './maison';
import { techHome } from '../layout';
import { chief } from './equipe';

export const atelierPanel: PanelDef = {
  id: 'atelier',
  col: 'production',
  tab: 'atelier',
  titleKey: 'ui.panneau.atelier',
  visible: (v) => v.writers.total > 0,
  dark: (v) => v.chiefsAI.cheffe,
  build: (p) => {
    const v = p.view;
    const count = h('div', { class: 'kv' });
    const k = h('span', { class: 'k' });
    const val = h('span', { class: 'v' });
    count.append(k, val);
    p.bind.text(k, () => t(v().ending.welcomed ? 'fin.1.auteurs' : v().line ? 'ui.atelier.nombre.apres' : 'ui.atelier.nombre'));
    p.bind.text(val, () => fmt(v().writers.total));
    const has = () => v().writers.total > 0;
    const ai = () => v().writers.ai;
    // 20/12 (lot 3) : une seule barre ; elle va d'autant plus vite que l'atelier produit.
    const pub = progressBar(p, 'ui.atelier.parution', () => v().pub, () => has() && !ai(), false, true);
    // Un bouton à marteler ; l'atelier va plus vite, puis retombe.
    const whip = tapButton(t('ui.btn.cravacher'), (b) => {
      if (p.act({ type: 'whip' })) plusOne(b);
    }, 'btn big primary');
    p.bind.show(whip, () => v().writers.whip);
    const mine = (id: string) => (x: { id: string; group: string }) => techHome(x.id, x.group) === 'atelier' && (x.id === 'AGENT') === (id === 'AGENT');
    // Un auteur IA est un auteur : on le recrute ici, sous les humains, en noir.
    const agents = techList(p, mine('AGENT'));
    agents.classList.add('ai');
    return [
      // En tête du bloc, au-dessus des auteur·ices.
      whip,
      count,
      kv(p, 'ui.atelier.nombre.ia', () => fmt(ai()?.count ?? 0), () => !!ai()),
      kv(p, 'ui.atelier.livres.humains', () => `${fmt(v().writers.perYear, 1)} ${t('ui.unite.an')}`, has),
      kv(p, 'ui.atelier.livres.ia', () => `${fmt(ai()?.perYear ?? 0)} ${t('ui.unite.an')}`, () => !!ai()),
      pub,
      chief(p, 'cheffe'),
      chief(p, 'editrice'),
      techList(p, mine('')),
      agents,
    ];
  },
};
