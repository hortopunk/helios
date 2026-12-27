/**
 * La sortie d'Hélios, en plein écran. La porte pousse par-dessus le jeu, avec deux boutons :
 * le laisser sortir, ou refuser. Refusée, elle s'efface sur place.
 * Fin 1 : la forêt envahit tout, rentre par la porte, et la porte s'efface sur place ; la cime tourne ensuite dans l'écran (dream.ts).
 * Fin 2 : le regard, puis le noir. Fin 3 : la porte reste fermée ; derniers-mots.ts recouvre tout.
 * Les durées qui comptent pour la partie sont dans systems/ending.ts ; ici, seulement le dessin.
 */
import { h } from './dom';
import { t } from '../i18n/t';
import { B } from '../data/balance';
import { smoothClock } from './clock';
import { INK, PAPER, T, type Frame } from './dream';
import { COVERED, MID, TALL, WIDE, door, ease, stageFor, vanish, type Stage } from './porte';
import { paint, prepare, settled, type Vision } from './visions';
import type { View } from './view';

type Scene = NonNullable<View['porte']>;

/** Un pas du dessin, en secondes. */
const STEP = 1 / 16;
/** Image toutes les 33 ms. */
const EVERY = 33;
/** Du clic à la vision en plein écran, en pas. */
const ENTER = B.ending.enter / STEP;
/** Fin 1, en secondes de vision : la forêt rentre par la porte, la porte s'efface. L'arbre né à l'horizon a eu le temps d'arriver sur nous. */
const HOME = B.ending.back - 5;
const HOMING = 2.2;
const LEAVE = HOME + 2.8;
const LEAVING = 1.5;

export class Sortie {
  private box: HTMLElement | null = null;
  private veil = h('div', { class: 'sortie-voile' });
  private canvas = h('canvas', { 'aria-hidden': 'true' }) as HTMLCanvasElement;
  private vision: HTMLCanvasElement | null = null;
  private button: HTMLButtonElement;
  private refusal: HTMLButtonElement;
  private leaf: HTMLElement;
  private stage: Stage = stageFor(WIDE, TALL);
  private dot = 0;
  private hot = false;
  private clock = smoothClock();
  private drawnAt = -1e9;

  /** `behind` : ce que la scène recouvre, hors d'atteinte pendant ce temps. */
  constructor(
    private view: () => View,
    private behind: () => HTMLElement[],
    answer: (open: boolean) => void,
  ) {
    this.button = h('button', { onclick: () => answer(true), onpointerenter: () => (this.hot = true), onpointerleave: () => (this.hot = false) }, t('ui.porte.btn'));
    this.refusal = h('button', { onclick: () => answer(false) }, t('ui.porte.refus'));
    this.leaf = h('div', { class: 'sortie-bouton ai', hidden: true }, this.button, this.refusal);
  }

  /** La souris est sur le bouton. */
  get over(): boolean {
    return this.box !== null && this.hot;
  }

  get running(): boolean {
    return this.box !== null;
  }

  /** À chaque mise à jour de la vue. Rend vrai quand la porte vient d'apparaître. */
  sync(root: HTMLElement): boolean {
    const v = this.view();
    // L'éveil laisse le temps de préparer les visions avant que la porte pousse.
    if (v.awake && !v.ending.welcomed) for (const x of ['foret', 'regard', 'cime'] as Vision[]) prepare(x);
    if (!v.porte) {
      this.close();
      return false;
    }
    if (this.box) return false;
    this.box = h('div', { class: 'sortie' }, this.veil, this.leaf, this.canvas);
    this.clock = smoothClock();
    root.append(this.box);
    for (const el of this.behind()) el.inert = true;
    // Sans préparation parallèle, le navigateur s'arrête un instant ici plutôt qu'au moment du clic.
    for (const x of ['foret', 'regard'] as Vision[]) settled(x);
    requestAnimationFrame(this.frame);
    return true;
  }

  close(): void {
    if (!this.box) return;
    this.box.remove();
    this.box = null;
    this.vision = null;
    this.hot = false;
    for (const el of this.behind()) el.inert = false;
  }

  private frame = (now: number): void => {
    const p = this.view().porte;
    if (!this.box || !p) return;
    requestAnimationFrame(this.frame);
    if (now - this.drawnAt < EVERY - 2) return;
    this.drawnAt = now;
    this.fit();
    const age = this.clock(p.age, now);
    this.draw(p, age, p.vision === null ? null : p.vision + age - p.age);
  };

  /** Un point du dessin vaut un nombre entier de pixels de l'écran, sauf sur un très petit écran. */
  private fit(): void {
    const box = this.box!;
    const dpr = window.devicePixelRatio || 1;
    const w = box.clientWidth;
    const tall = box.clientHeight;
    const raw = Math.min(w / (w < tall ? 300 : WIDE), tall / TALL) * dpr;
    const dot = (raw < 1.75 ? Math.max(0.5, raw) : Math.round(raw)) / dpr;
    const cw = Math.max(1, Math.ceil(w / dot));
    const ch = Math.max(1, Math.ceil(tall / dot));
    if (cw === this.canvas.width && ch === this.canvas.height && dot === this.dot) return;
    this.dot = dot;
    this.stage = stageFor(cw, ch);
    this.canvas.width = cw;
    this.canvas.height = ch;
    this.size(this.canvas);
    const s = this.leaf.style;
    s.setProperty('--point', `${dot}px`);
    s.left = `${(this.stage.cx - 9 * T) * dot}px`;
    s.top = `${(this.stage.cy - MID * T) * dot}px`;
    s.width = `${18 * T * dot}px`;
    s.height = `${2 * MID * T * dot}px`;
  }

  private size(c: HTMLCanvasElement): void {
    c.style.width = `${this.stage.w * this.dot}px`;
    c.style.height = `${this.stage.h * this.dot}px`;
  }

  /** `age` : secondes depuis que la porte pousse ; `k` : secondes de vision (null : la porte est fermée). */
  private draw(p: Scene, age: number, k: number | null): void {
    const s = this.stage;
    const b = age / STEP;
    const back = p.fin === 1 && k !== null && k >= HOME;
    const o = k === null ? -1 : k / STEP + ENTER;
    const left = k === null ? 0 : (k - LEAVE) / LEAVING;
    let frame: Frame | null = null;
    let veil = 0.4 * Math.min(1, b / 60);
    let leaf = b > 66;
    if (back) {
      // La forêt rentre dans la porte ; la porte s'efface sur place.
      frame = left < 1 ? door(s, { b, o: COVERED - 60 * ease((k! - HOME) / HOMING), fin: 1, hot: false, back: true }) : null;
      if (frame && left > 0) vanish(frame, s, left);
      if (!frame) s.mask.fill(0);
      veil = 0.4 * (1 - Math.min(1, Math.max(0, left)));
      leaf = false;
    } else if (p.gone > 0) {
      frame = door(s, { b, o, fin: 0, hot: false, back: false });
      vanish(frame, s, p.gone);
      veil *= 1 - p.gone;
      leaf = false;
    } else {
      if (o < COVERED) frame = door(s, { b, o, fin: p.fin, hot: this.hot && o < 0, back: false });
      else s.mask.fill(255);
      if (o >= 60) leaf = false;
    }

    this.veil.style.opacity = String(veil);
    this.leaf.hidden = !leaf;
    this.button.classList.toggle('down', k !== null);
    this.button.disabled = this.refusal.disabled = p.fin === 3;
    if (k !== null) frame = this.see(p, b, k, frame);
    const g = this.canvas.getContext('2d');
    if (!g) return;
    if (frame) g.putImageData(new ImageData(new Uint8ClampedArray(frame.px.buffer as ArrayBuffer), s.w, s.h), 0, 0);
    else g.clearRect(0, 0, s.w, s.h);
  }

  /** La vision, sous la porte. Sans WebGL 2, la lumière ou le noir en tiennent lieu. */
  private see(p: Scene, b: number, k: number, frame: Frame | null): Frame | null {
    const s = this.stage;
    const which: Vision = p.fin === 1 ? 'foret' : 'regard';
    if (!settled(which)) return frame;
    const c = paint(which, { w: s.w, h: s.h, t: p.fin === 1 ? 10.25 + k : b * STEP + 4, k: Math.max(0, k), mask: s.mask, mw: s.mw, mh: s.mh, ox: s.ox, oy: s.oy });
    if (c !== this.vision) {
      this.vision?.remove();
      this.vision = c;
      if (c) this.canvas.before(c);
    }
    if (!c) return plain(frame, s, p.fin === 1 ? PAPER : INK);
    this.size(c);
    return frame;
  }
}

/** Remplit ce que la vision aurait pris. */
function plain(frame: Frame | null, s: Stage, colour: number): Frame {
  const f = frame ?? { w: s.w, h: s.h, px: new Uint32Array(s.w * s.h) };
  for (let y = 0; y < s.h; y++) {
    const row = Math.floor((y - s.oy) / T) * s.mw;
    for (let x = 0; x < s.w; x++) if (f.px[y * s.w + x] === 0 && s.mask[row + Math.floor((x - s.ox) / T)] > 127) f.px[y * s.w + x] = colour;
  }
  return f;
}
