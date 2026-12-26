/**
 * Rendu par liaison de valeurs (04 §1.3) : chaque nœud n'est mis à jour que si sa valeur
 * a changé, au plus 10 fois par seconde, en textContent.
 */
interface Item {
  update(): void;
}

export class Binder {
  private items: Item[] = [];
  private lastRun = -1e9;
  static readonly MIN_INTERVAL_MS = 100;

  text(el: HTMLElement, get: () => string): HTMLElement {
    let last: string | null = null;
    this.items.push({
      update: () => {
        const v = get();
        if (v !== last) {
          el.textContent = v;
          last = v;
        }
      },
    });
    return el;
  }

  show(el: HTMLElement, get: () => boolean): HTMLElement {
    let last: boolean | null = null;
    this.items.push({
      update: () => {
        const v = get();
        if (v !== last) {
          el.hidden = !v;
          last = v;
        }
      },
    });
    return el;
  }

  enabled(el: HTMLButtonElement | HTMLInputElement, get: () => boolean): HTMLElement {
    let last: boolean | null = null;
    this.items.push({
      update: () => {
        const v = get();
        if (v !== last) {
          el.disabled = !v;
          last = v;
        }
      },
    });
    return el;
  }

  attr(el: HTMLElement, name: string, get: () => string | null): HTMLElement {
    let last: string | null | undefined;
    this.items.push({
      update: () => {
        const v = get();
        if (v !== last) {
          if (v === null) el.removeAttribute(name);
          else el.setAttribute(name, v);
          last = v;
        }
      },
    });
    return el;
  }

  each(f: () => void): void {
    this.items.push({ update: f });
  }

  /** Met à jour les liaisons ; `force` ignore la limite de fréquence. */
  update(nowMs: number, force = false): boolean {
    if (!force && nowMs - this.lastRun < Binder.MIN_INTERVAL_MS) return false;
    this.lastRun = nowMs;
    for (const it of this.items) it.update();
    return true;
  }

  clear(): void {
    this.items = [];
  }
}
