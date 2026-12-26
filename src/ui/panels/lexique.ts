/** Lexique public (02 §10) : les IA changent les mots des gens avant de sortir. */
import { h } from '../dom';
import { t } from '../../i18n/t';
import type { PanelDef } from './types';
import { kv } from '../widgets';

const RECUL = ['evasion.l.20.recul', 'evasion.l.40.recul', 'evasion.l.60.recul', 'evasion.l.80.recul'];
const EMERGENTS = ['evasion.l.20.emergents', 'evasion.l.40.emergents', 'evasion.l.60.emergents', 'evasion.l.80.emergents'];
const TITRES = ['evasion.l.20.titre', 'evasion.l.40.titre', 'evasion.l.60.titre', 'evasion.l.80.titre'];

/** Lexique public : mots qui s'effacent, mots qui viennent, la une. */
export const lexiquePanel: PanelDef = {
  id: 'lexique',
  col: 'monde',
  tab: 'monde',
  titleKey: 'ui.panneau.lexique',
  visible: (v) => v.lexique !== null,
  build: (p) => {
    const v = p.view;
    const n = () => v().lexique?.palier ?? 0;
    const list = (keys: string[]) => () => keys.slice(0, Math.min(n(), keys.length)).map((k) => t(k)).join(', ') || '—';
    const une = h('p', { class: 'dialogue' });
    p.bind.text(une, () => (n() > 0 ? t(TITRES[n() - 1]) : ''));
    p.bind.show(une, () => n() > 0);
    return [
      kv(p, 'ui.lexique.recul', list(RECUL)),
      kv(p, 'ui.lexique.emergents', list(EMERGENTS)),
      h('h3', {}, t('ui.lexique.titre')),
      une,
    ];
  },
};
