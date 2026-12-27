/**
 * Les derniers mots d'Hélios, avant que tout s'efface. Fin 3 : un flash blanc, le noir, puis le message dans la langue
 * des IA, avec le français dessous, plus petit. Fin 2 : le noir, puis l'inverse. Les durées sont dans systems/ending.ts.
 */
import { h } from './dom';
import { t } from '../i18n/t';
import type { View } from './view';

const lines = (cls: string, ...keys: string[]) => h('p', { class: cls }, ...keys.map((k) => h('span', {}, t(k))));

export class LastWords {
  private box: HTMLElement | null = null;
  private words: HTMLElement | null = null;

  constructor(private view: () => View) {}

  /** À chaque mise à jour de la vue. */
  sync(root: HTMLElement): void {
    const w = this.view().lastWords;
    if (!w) return this.close();
    if (!this.box) {
      const said = w.fin === 3
        ? [lines('', 'fin.3.ia.1', 'fin.3.ia.2'), lines('', 'fin.3.fr')]
        : [lines('', 'fin.2.fr.1', 'fin.2.fr.2', 'fin.2.fr.3'), lines('', 'fin.2.ia.1', 'fin.2.ia.2')];
      this.words = h('div', { class: 'mots-dits' }, ...said);
      this.box = h('div', { class: 'mots', role: 'status' }, this.words);
      root.append(this.box);
    }
    this.box.classList.toggle('flash', w.flash);
    this.words!.hidden = !w.said;
  }

  close(): void {
    this.box?.remove();
    this.box = this.words = null;
  }
}
