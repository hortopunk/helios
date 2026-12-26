/** Contrat Verbatim : location de calcul (08 §4.2). 24/12 : plus de taux à régler. */
import { t } from '../../i18n/t';
import { fmt, fmtEur } from '../../core/format';
import type { PanelDef } from './types';
import { kv, techList, progressBar, tapButton } from '../widgets';
import { plusOne } from './maison';
import { techHome } from '../layout';
import { chief } from './equipe';

export const verbatimPanel: PanelDef = {
  id: 'verbatim',
  col: 'ia',
  tab: 'atelier',
  titleKey: 'ui.panneau.omniscribe',
  // Le contrat disparaît quand notre propre IA est prête ; la plateforme de vente prend la suite.
  visible: (v) => v.verbatim !== null && !v.verbatim.built,
  // Verbatim est une IA ; son encadré est noir dès l'arrivée.
  dark: () => true,
  build: (p) => {
    const v = p.view;
    const amelie = chief(p, 'info');
    // 20/12 (lot 4) : la location en clair (tokens/s, facture, gain), puis la construction de l'IA maison.
    const vb = () => v().verbatim;
    const on = () => vb() !== null;
    const bought = kv(p, 'ui.omni.achetes', () => `${fmt(vb()?.bought ?? 0)} / ${fmt(vb()?.need ?? 0)} ${t('ui.unite.tokens')}`, () => on() && (vb()?.bought ?? 0) < (vb()?.need ?? 0) && (vb()?.bought ?? 0) > 0);
    const building = () => vb()?.build !== null && vb()?.build !== undefined;
    const bar = progressBar(p, 'ui.ia.construction', () => vb()?.build ?? 0, building);
    const help = tapButton(t('ui.btn.construire'), (b) => {
      if (p.act({ type: 'buildAI' })) plusOne(b);
    });
    p.bind.show(help, building);
    return [
      amelie,
      kv(p, 'ui.omni.debit', () => `${fmt(vb()?.tps ?? 0)} ${t('ui.unite.tps')}`, on),
      kv(p, 'ui.omni.facture', () => `${fmtEur(vb()?.bill ?? 0)}${t('ui.unite.min')}`, on),
      kv(p, 'ui.omni.gain', () => `+${fmt(vb()?.gain ?? 0, 1)} ${t('ui.unite.lpa')}`, on),
      bought,
      bar,
      help,
      techList(p, (x) => techHome(x.id, x.group) === 'verbatim'),
    ];
  },
};
