/** L'ordinateur : les idées (technologies). */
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
    return [techList(p, (x) => techHome(x.id, x.group) === 'terminal')];
  },
};
