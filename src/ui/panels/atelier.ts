/** L'atelier : qui écrit, les humains et les IA face à face, chef·fes, et le bouton pour mettre la pression. */
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import { falls, kv, techList, progressBar, tapButton } from '../widgets';
import { plusOne } from './maison';
import { techHome } from '../layout';
import { chief } from './equipe';

export const atelierPanel: PanelDef = {
  id: 'atelier',
  col: 'production',
  tab: 'atelier',
  titleKey: 'ui.panneau.atelier',
  // L'atelier vidé, il reste aux IA.
  visible: (v) => v.writers.total > 0 || v.writers.ai !== null,
  // Noir quand des auteurs IA sont engagés, pas avant.
  dark: (v) => v.writers.ai !== null,
  build: (p) => {
    const v = p.view;
    const has = () => v().writers.total > 0;
    const ai = () => v().writers.ai;
    // 20/12 (lot 3) : une seule barre ; elle va d'autant plus vite que l'atelier produit.
    const pub = progressBar(p, 'ui.atelier.parution', () => v().pub, () => has() && !ai(), false, true);
    // Un bouton à marteler ; l'atelier va plus vite, puis retombe.
    const whip = tapButton(t('ui.btn.cravacher'), (b) => {
      if (p.act({ type: 'whip' })) plusOne(b);
    }, 'btn big primary');
    p.bind.show(whip, () => v().writers.whip);
    // « des humains » ne se dit qu'une fois des IA à l'œuvre.
    const books = kv(p, 'ui.atelier.livres', () => `${fmt(v().writers.perYear, 1)} ${t('ui.unite.an')}`, has);
    p.bind.text(books.querySelector<HTMLElement>('.k')!, () => t(ai() ? 'ui.atelier.livres.humains' : 'ui.atelier.livres'));
    // Renvoyer tout l'atelier, à part et en dernier, loin des boutons qu'on martèle.
    const APART = ['AGENT', 'M20'];
    const mine = (id: string) => (x: { id: string; group: string }) => techHome(x.id, x.group) === 'atelier' && (id ? x.id === id : !APART.includes(x.id));
    // Un auteur IA est un auteur : on le recrute ici, sous les humains, en noir.
    const agents = techList(p, mine('AGENT'));
    agents.classList.add('ai');
    return [
      chief(p, 'cheffe'),
      chief(p, 'editrice'),
      // En tête du bloc, au-dessus des auteur·ices.
      whip,
      kv(p, 'ui.atelier.nombre', () => fmt(v().writers.total), has),
      kv(p, 'ui.atelier.nombre.ia', () => fmt(ai()?.count ?? 0), () => !!ai()),
      books,
      falls(kv(p, 'ui.atelier.livres.ia', () => `${fmt(ai()?.perYear ?? 0)} ${t('ui.unite.an')}`, () => !!ai()), 'ai'),
      pub,
      techList(p, mine('')),
      agents,
      techList(p, mine('M20')),
    ];
  },
};
