/** Contrat Verbatim : location de calcul (08 §4.2). Un curseur, plus de tokens, plus de livres, beaucoup plus cher. */
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt, fmtEur } from '../../core/format';
import type { PanelDef } from './types';
import { modelName } from '../../systems/compute';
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
    // Finie, HÉLIOS-1 se sort au clic, comme les modèles suivants.
    const ready = () => (vb()?.build ?? 0) >= 1;
    const help = tapButton('', (b) => {
      const go = ready();
      if (p.act({ type: go ? 'release' : 'buildAI' }) && !go) plusOne(b);
    }, 'btn big primary');
    p.bind.text(help, () => (ready() ? t('ui.btn.sortir', { modele: modelName(1) }) : t('ui.btn.construire')));
    p.bind.show(help, building);
    const dial = h('input', { type: 'range', class: 'dial', min: 0, max: 1, step: 0.01, 'aria-label': t('ui.omni.debit') }) as HTMLInputElement;
    dial.addEventListener('input', () => p.act({ type: 'assist', level: Number(dial.value) }));
    p.bind.each(() => {
      const x = String(vb()?.level ?? 0);
      if (document.activeElement !== dial && dial.value !== x) dial.value = x;
    });
    p.bind.show(dial, on);
    return [
      amelie,
      kv(p, 'ui.omni.debit', () => `${fmt(vb()?.tps ?? 0)} ${t('ui.unite.tps')}`, on),
      dial,
      kv(p, 'ui.omni.facture', () => `${fmtEur(vb()?.bill ?? 0)}${t('ui.unite.min')}`, on),
      kv(p, 'ui.omni.gain', () => `+${fmt(vb()?.gain ?? 0, 1)} ${t('ui.unite.lpa')}`, on),
      bought,
      bar,
      help,
      techList(p, (x) => techHome(x.id, x.group) === 'verbatim'),
    ];
  },
};
