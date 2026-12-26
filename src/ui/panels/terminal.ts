/** L'ordinateur : inspiration, panachage, idées (technologies). */
import { techHome } from '../layout';
import type { PanelDef } from './types';
import { techList } from '../widgets';

export const terminalPanel: PanelDef = {
  id: 'terminal',
  col: 'production',
  tab: 'idees',
  titleKey: 'ui.panneau.terminal',
  // 20/12 (lot 2) : le bloc n'existe que s'il propose une idée.
  visible: () => false,
  build: (p) => {
    // 20/12 (lot 2) : l'inspiration est dans le bandeau ; le bloc ne garde que les idées.
    return [techList(p, (x) => techHome(x.id, x.group) === 'terminal')];
  },
};
