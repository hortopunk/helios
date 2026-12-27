/**
 * La grosse commande (27/12, A1). L'offre s'ouvre au centre de l'écran et s'en va d'elle-même si on n'y répond pas ;
 * acceptée, il n'en reste qu'une barre sous le bouton à marteler, Imprimer, puis Calculer quand nos IA écrivent.
 */
import { h } from '../dom';
import { t } from '../../i18n/t';
import { fmt, fmtEur } from '../../core/format';
import type { PanelCtx } from './types';
import type { View } from '../view';
import { progressBar } from '../widgets';

type DV = NonNullable<View['deal']>;
const EMPTY: DV = { run: false, gesture: 'print', copies: 0, prize: 0, stake: 0, done: 0, left: 0, seconds: 0 };

function parts(p: PanelCtx) {
  const d = (): DV => p.view().deal ?? EMPTY;
  const part = (cls: string, text: () => string): HTMLElement => {
    const el = h('span', { class: cls });
    p.bind.text(el, text);
    return el;
  };
  /** Une barre, et les secondes qui restent à sa droite. */
  const timed = (get: () => number): HTMLElement => {
    const bar = progressBar(p, 'ui.commande.encours', get, undefined, true, true);
    bar.classList.remove('nopct');
    bar.append(part('bar-pct', () => t('ui.commande.secondes', { n: fmt(d().seconds) })));
    return bar;
  };
  return { d, part, timed };
}

/** L'offre : un seul bouton, écrit comme les autres achats, et le temps pour répondre. */
export function dealOffer(p: PanelCtx): HTMLElement {
  const { d, part, timed } = parts(p);
  const accept = h('button', { class: 'btn tech', onclick: () => p.act({ type: 'accept' }) },
    part('name', () => t('ui.btn.commande')),
    part('cost', () => t('ui.commande.exemplaires', { n: fmt(d().copies) })),
    part('gain', () => `+${fmtEur(d().prize)}`),
    part('eff', () => t('ui.commande.remboursement', { n: `−${fmtEur(d().stake)}` })));
  const box = h('aside', { class: 'deal-offer', 'aria-label': t('ui.commande.encours') }, accept, timed(() => d().left));
  p.bind.show(box, () => p.view().deal?.run === false);
  return box;
}

/** Le tirage à remplir, sous le bouton à marteler. Sa place est gardée tant qu'une commande peut venir : rien ne bouge sous la souris. */
export function dealBar(p: PanelCtx, gesture: DV['gesture']): HTMLElement {
  const { d, timed } = parts(p);
  const bar = timed(() => d().done);
  bar.classList.add('deal-bar');
  p.bind.each(() => bar.classList.toggle('on', d().run && d().gesture === gesture));
  // Pas de commande avant la rotative ; ensuite, sous Imprimer jusqu'à ce que nos IA écrivent (l'élan passe alors à Calculer).
  if (gesture === 'print') p.bind.show(bar, () => p.view().press.level >= 2 && p.view().press.elan !== null);
  return bar;
}
