/** Le générique : le jeu, son auteur, et dessous, plus petit, la même chose dans la langue des IA. */
import { h } from './dom';
import { t } from '../i18n/t';

/** « hortopunk » s'écrit en Montserrat gras, seule exception à la police du jeu. */
const signed = (key: string): (Node | string)[] =>
  t(key).split(/(hortopunk)/).filter(Boolean).map((x) => (x === 'hortopunk' ? h('b', { class: 'hortopunk' }, x) : x));

export const credits = (): HTMLElement[] => [
  h('p', { class: 'generique-nom' }, t('nom.jeu')),
  h('p', { class: 'generique-jeu' }, ...signed('generique.jeu')),
  h('p', { class: 'generique-ia' }, h('span', {}, t('generique.ia.1')), h('span', {}, ...signed('generique.ia.2'))),
];
