/** Votre roman (19/12) : le premier geste du jeu. Écrire ajoute des titres au catalogue. */
import { t } from '../../i18n/t';
import { fmt } from '../../core/format';
import type { PanelDef } from './types';
import { kv, techList, progressBar, tapButton } from '../widgets';
import { techHome } from '../layout';
import { plusOne } from './maison';

export const romanPanel: PanelDef = {
  id: 'roman',
  col: 'production',
  tab: 'maison',
  titleKey: 'ui.panneau.roman',
  hideTitle: true,
  // Écrire reste toute la partie.
  visible: () => true,
  build: (p) => {
    const v = p.view;
    // Vingt chiffres au plus à l'écran : passé dix contrats, le bouton et sa barre restent, leurs deux chiffres s'en vont.
    const few = () => v().writers.total < 10;
    // Un clic par page, pas de répétition en maintenant le bouton.
    // Ce bouton reste blanc quand tout l'écran est noir, comme « Licencier Élias ».
    const write = tapButton(t('ui.btn.ecrire'), (b) => {
      if (p.act({ type: 'write' })) plusOne(b);
    }, 'btn big primary human');
    p.bind.show(write, () => v().house.canWrite);
    // 20/12 : au tout début, un seul bouton, Balayer l'atelier.
    // Il reste là pendant le balayage, et chaque clic l'accélère.
    const sweep = tapButton(t('projet.balayer.nom'), (b) => {
      if (p.act({ type: 'sweep' })) plusOne(b);
    }, 'btn big primary');
    p.bind.show(sweep, () => v().house.sweep < 1);
    const sweepBar = progressBar(p, 'projet.balayer.nom', () => Math.max(0, v().house.sweep), () => v().house.sweep >= 0 && v().house.sweep < 1, true);
    const own = progressBar(p, 'ui.maison.roman', () => v().house.own, () => v().house.canWrite, true);
    const titles = kv(p, 'ui.commerce.titres', () => fmt(v().catalog.count), () => few() && (v().house.written > 0 || v().catalog.count > 0));
    // Sans son pourcentage, la barre prend toute la largeur du bouton.
    p.bind.show(own.querySelector<HTMLElement>('.bar-pct')!, few);
    p.bind.each(() => own.classList.toggle('nopct', !few()));
    return [sweep, sweepBar, write, own, titles, techList(p, (x) => techHome(x.id, x.group) === 'roman')];
  },
};
