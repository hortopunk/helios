/**
 * Hélios parle dans l'écran des IA : le dessin s'efface, sa question s'écrit à la machine, puis les réponses,
 * l'une sous l'autre, avec une flèche devant celle qu'on vise. Tout le texte est posé dès le début, encore invisible :
 * rien ne bouge pendant qu'il s'écrit. On peut l'ignorer.
 */
import { h } from './dom';
import { t } from '../i18n/t';
import type { PanelCtx } from './panels/types';

/** Le dessin met tant de millisecondes à s'effacer, puis à revenir. */
export const VEIL = 700;
/** Une lettre de la question, une lettre des réponses, en millisecondes. */
const LETTER = 32;
const REPLY = 16;

/** Un texte dont on découvre les lettres une par une, à leur place définitive. */
function typed(text: string): { nodes: HTMLElement[]; length: number; show(n: number): void } {
  const seen = h('span', {});
  const rest = h('span', { class: 'attend' }, text);
  return {
    nodes: [seen, rest],
    length: text.length,
    show(n) {
      seen.textContent = text.slice(0, n);
      rest.textContent = text.slice(n);
    },
  };
}

export function chatBox(p: PanelCtx, still: () => boolean): HTMLElement {
  const said = h('p', { class: 'chat-dit' });
  const list = h('div', { class: 'chat-reponses' });
  const box = h('div', { class: 'chat', role: 'group', 'aria-label': t('ui.panneau.dialogue'), hidden: true }, said, list);
  let open = '';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const aim = (b: Element) => {
    for (const x of list.children) x.classList.toggle('vise', x === b);
  };
  const speak = () => {
    const d = p.view().dialogue!;
    const q = typed(d.said.map((k) => t(k)).join(' '));
    said.replaceChildren(...q.nodes);
    const rows = d.replies.map((r) => {
      const w = typed(t(r.key));
      const b = h('button', { class: 'btn attend', onclick: () => p.act(r.act) }, ...w.nodes);
      for (const e of ['pointerenter', 'focus']) b.addEventListener(e, () => aim(b));
      list.append(b);
      return { b, w };
    });
    const answer = (i: number) => {
      rows[i].b.classList.remove('attend');
      if (i === 0 && !list.querySelector('.vise')) aim(rows[0].b);
    };
    if (still()) {
      q.show(q.length);
      rows.forEach((r, i) => {
        answer(i);
        r.w.show(r.w.length);
      });
      return;
    }
    const write = (w: ReturnType<typeof typed>, pace: number, then: () => void, n = 1) => {
      w.show(n);
      timer = setTimeout(() => (n < w.length ? write(w, pace, then, n + 1) : then()), pace);
    };
    const next = (i: number) => {
      if (i >= rows.length) return;
      answer(i);
      write(rows[i].w, REPLY, () => next(i + 1));
    };
    timer = setTimeout(() => write(q, LETTER, () => next(0)), VEIL);
  };

  p.bind.each(() => {
    const id = p.view().dialogue?.id ?? '';
    if (id === open) return;
    open = id;
    clearTimeout(timer);
    said.replaceChildren();
    list.replaceChildren();
    box.hidden = !id;
    if (id) speak();
  });

  // Les flèches passent d'une réponse à l'autre ; Entrée valide celle qui est visée, sauf si un autre bouton est choisi.
  addEventListener('keydown', (e) => {
    const all = [...list.children].filter((x) => !x.classList.contains('attend')) as HTMLElement[];
    if (!box.isConnected || !all.length || document.querySelector('.overlay')) return;
    if (e.key === 'Enter' && !e.repeat && e.target === document.body) return list.querySelector<HTMLElement>('.vise')?.click();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if ((e.target as Element | null)?.closest?.('input, textarea')) return;
    e.preventDefault();
    const at = all.findIndex((x) => x.classList.contains('vise'));
    all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
  });
  return box;
}
