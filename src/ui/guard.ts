/**
 * Clics ratés : un bouton qui vient d'apparaître, de changer ou de glisser sous la souris ignore
 * les clics pendant une seconde. Un clic compte si ce même bouton occupait déjà ce point une seconde plus tôt :
 * une fois en place, il se martèle sans limite. Écrire et Imprimer (`data-libre`) échappent à la règle.
 */
export const GUARD_MS = 1000;

type Rect = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;
interface Spot {
  rect: Rect;
  label: string;
  /** Arrivée, ou dernier changement de libellé. */
  born: number;
  /** Places quittées depuis moins d'une seconde. */
  past: { rect: Rect; until: number }[];
}

const same = (a: Rect, b: Rect) => a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
const inside = (r: Rect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

export class ClickGuard {
  private spots = new Map<unknown, Spot>();
  private started = false;

  constructor(private root: HTMLElement) {
    for (const type of ['pointerdown', 'click', 'keydown'] as const) root.addEventListener(type, (e) => this.filter(e as MouseEvent | KeyboardEvent), true);
  }

  /** Une liste refaite recrée ses boutons : un achat se reconnaît à son nom, pas à son élément. */
  private key(b: HTMLElement): unknown {
    return b.dataset.tech ?? b;
  }

  /** Le libellé d'un bouton dit ce qu'il fait ; les achats gardent le leur, seul leur prix bouge. */
  private label(b: HTMLElement): string {
    if (b.dataset.tech) return '';
    return [...b.childNodes].filter((n) => !(n instanceof Element && n.matches('.plus-one, .cost'))).map((n) => n.textContent).join('');
  }

  /** À appeler après chaque mise à jour de l'écran. Les boutons présents à l'ouverture sont libres. */
  scan(now = performance.now()): void {
    const seen = new Map<unknown, Spot>();
    for (const b of this.root.querySelectorAll<HTMLElement>('.btn')) {
      if (b.closest('[hidden], .test-panel')) continue;
      const k = this.key(b);
      const rect = b.getBoundingClientRect();
      const label = this.label(b);
      const s = this.spots.get(k) ?? { rect, label, born: this.started ? now : -Infinity, past: [] };
      if (s.label !== label) Object.assign(s, { label, born: now });
      s.past = s.past.filter((p) => now - p.until < GUARD_MS);
      if (!same(s.rect, rect)) {
        s.past.push({ rect: s.rect, until: now });
        s.rect = rect;
      }
      seen.set(k, s);
    }
    this.spots = seen;
    this.started = true;
  }

  private filter(e: MouseEvent | KeyboardEvent): void {
    const b = (e.target as Element | null)?.closest<HTMLElement>('.btn');
    if (!b || 'libre' in b.dataset || ('key' in e && e.key !== 'Enter' && e.key !== ' ')) return;
    const s = this.spots.get(this.key(b));
    if (!s) return;
    const now = performance.now();
    // Au clavier, le bouton choisi suit ses déplacements : seul un nouveau venu, ou un bouton qui a changé, attend.
    const mouse = !('key' in e) && !(e.type === 'click' && e.detail === 0);
    const moved = mouse && s.past.some((p) => now - p.until < GUARD_MS && !inside(p.rect, e.clientX, e.clientY));
    if (now - s.born >= GUARD_MS && !moved) return;
    e.preventDefault();
    e.stopPropagation();
  }
}
