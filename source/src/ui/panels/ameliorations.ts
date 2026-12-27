/** Améliorations (22/12) : la prochaine étape du jeu, toujours au même endroit. */
import { h } from '../dom';
import { t } from '../../i18n/t';
import type { PanelDef } from './types';
import { techButtons } from '../widgets';
import { upgrades, themeOf } from '../upgrades';

export const ameliorationsPanel: PanelDef = {
  id: 'ameliorations',
  col: 'ameliorations',
  tab: 'idees',
  titleKey: 'ui.panneau.techno',
  visible: (v) => upgrades(v.techs).length > 0,
  build: (p) => {
    const pick = () => upgrades(p.view().techs);
    const list = techButtons(p, () => pick(), {
      decorate: (btn, tv) => {
        const theme = themeOf(tv);
        btn.classList.add(`theme-${theme}`);
        if (theme === 'ia') btn.classList.add('ai');
        btn.append(h('span', { class: 'theme' }, t(`ui.theme.${theme}`)));
      },
    });
    return [list];
  },
};
