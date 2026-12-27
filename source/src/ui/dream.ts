/**
 * L'écran des IA : un petit moniteur, acheté comme l'écran météo.
 * Au début, un quadrillage de gris où passe une hola. À chaque modèle, le motif se complique : gouttes, trames, horizon,
 * éclat. Puis un carré noir s'ouvre au centre, la première couleur arrive, et le carré devient une puce. Rien ne dit ce que c'est.
 *
 * Tout est dessiné dans une petite image (un point = un ou plusieurs pixels entiers de l'écran), par carreaux de 8 points.
 * Le temps `n` se compte en pas de 1/16 de seconde. Un dessin ne dépend que de (modèle, pas, taille).
 */
import { h } from './dom';
import { t } from '../i18n/t';
import { modelName } from '../systems/compute';
import { smoothClock } from './clock';
import { paint } from './visions';
import { VEIL, chatBox } from './chat';
import type { PanelCtx } from './panels/types';

/** Taille de référence, en points : un carré. L'image réelle suit la vitre. */
export const W = 288;
export const H = 288;
/** Côté d'un carreau. */
export const T = 8;
/** Un pas du dessin, en millisecondes réelles. */
const STEP = 62.5;
/** Images par seconde, au plus. */
const FPS = 24;
/** Durée de la hola qui apporte le motif d'un nouveau modèle, en pas. */
const SWEEP = 40;

/** Les couleurs, en 0xAABBGGRR (l'ordre des octets d'une image). */
const rgb = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const INK = rgb(20, 19, 17);
export const PAPER = rgb(240, 235, 223);
export const BLUE = rgb(38, 86, 160);
export const GREEN = rgb(24, 122, 64);
export const RED = rgb(214, 24, 24);
export const YELLOW = rgb(253, 184, 39);
const GRAYS = Array.from({ length: 24 }, (_, i) => {
  const k = i / 23;
  return rgb(Math.round(20 + 220 * k), Math.round(19 + 216 * k), Math.round(17 + 206 * k));
});
export const gray = (k: number) => GRAYS[Math.max(0, Math.min(23, Math.round(k * 23)))];

/** Une image en cours de dessin. */
export interface Frame {
  w: number;
  h: number;
  px: Uint32Array;
}
type Painter = (f: Frame, n: number, v: number) => void;

export function rect(f: Frame, x: number, y: number, w: number, hh: number, c: number): void {
  const x0 = Math.max(0, x);
  const x1 = Math.min(f.w, x + w);
  if (x1 <= x0) return;
  for (let r = Math.max(0, y); r < Math.min(f.h, y + hh); r++) f.px.fill(c, r * f.w + x0, r * f.w + x1);
}

/** Hasard fixe, sans mémoire : les mêmes nombres donnent toujours la même chose, entre 0 et 1. */
export function noise(a: number, b: number, c = 0): number {
  let k = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647 ^ 0x5bd1e995)) | 0;
  k = Math.imul(k ^ (k >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}

/** Le même hasard, adouci dans l'espace et dans le temps. */
export function smooth(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const e = (k: number) => k * k * (3 - 2 * k);
  const fx = e(x - xi);
  const fy = e(y - yi);
  const fz = e(z - zi);
  const at = (i: number, j: number, k: number) => noise(xi + i + seed * 57, yi + j, zi + k);
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const plane = (k: number) => mix(mix(at(0, 0, k), at(1, 0, k), fx), mix(at(0, 1, k), at(1, 1, k), fx), fy);
  return mix(plane(0), plane(1), fz);
}

const mod = (a: number, b: number) => ((a % b) + b) % b;

/** La hola : une crête qui traverse l'écran, front raide, traîne longue. `u` et `span` en carreaux. De 0 à 1. */
export function hola(u: number, n: number, span: number, speed: number): number {
  const d = mod(n * speed - u, span);
  return d < 1.5 ? d / 1.5 : Math.exp(-(d - 1.5) / 3.2);
}

/** Ronds dans l'eau : une goutte tombe tous les `every` pas, à un endroit neuf, et son cercle s'élargit. De 0 à 1. */
function drops(x: number, y: number, n: number, w: number, hh: number, every: number, life: number): number {
  let sum = 0;
  const last = Math.floor(n / every);
  for (let k = last; k > last - life / every - 1; k--) {
    const age = n - k * every;
    if (age > life) continue;
    const d = Math.hypot(x - w * (0.08 + 0.84 * noise(k, 1)), y - hh * (0.1 + 0.8 * noise(k, 2)));
    const ring = d - age * 2.2;
    if (ring > 0 || ring < -60) continue;
    sum += (1 - age / life) * Math.max(0, Math.cos(ring / 5.5)) * Math.exp(ring / 26);
  }
  return Math.min(1, sum * 1.5);
}

// ── Carreaux ────────────────────────────────────────────────

/** Un carreau : 8 lignes de 8 points. */
type Glyph = boolean[];
const glyph = (on: (x: number, y: number) => boolean): Glyph => Array.from({ length: T * T }, (_, i) => on(i % T, Math.floor(i / T)));
const drawn = (rows: string): Glyph => [...rows.replace(/\s/g, '')].map((c) => c === '#');
export const G = {
  full: glyph(() => true),
  bars: glyph((x) => x % 2 === 0),
  rows: glyph((_, y) => y % 2 === 0),
  dot: glyph((x, y) => x > 1 && x < 6 && y > 1 && y < 6),
  speck: glyph((x, y) => x > 2 && x < 5 && y > 2 && y < 5),
  hollow: glyph((x, y) => !(x > 1 && x < 6 && y > 1 && y < 6)),
  check: glyph((x, y) => (x >> 1) % 2 === (y >> 1) % 2),
  fine: glyph((x, y) => (x + y) % 2 === 0),
  sparse: glyph((x, y) => x % 4 === 1 && y % 4 === 1),
  weave: glyph((x, y) => (x + y) % 4 === 0 || mod(x - y, 4) === 0),
  dice: glyph((x, y) => !(x % 3 === 1 && y % 3 === 1 && x < 7 && y < 7)),
  disc: glyph((x, y) => Math.hypot(x - 3.5, y - 3.5) < 4),
  // Demi-ronds : vers la droite, la gauche, le bas, le haut.
  e: glyph((x, y) => Math.hypot(x, y - 3.5) < 4.4),
  w: glyph((x, y) => Math.hypot(7 - x, y - 3.5) < 4.4),
  s: glyph((x, y) => Math.hypot(x - 3.5, y) < 4.4),
  n: glyph((x, y) => Math.hypot(x - 3.5, 7 - y) < 4.4),
  links: drawn('######.. #....#.. #.###### #.#..#.# #.#..#.# ######.# ..#....# ..######'),
  key: drawn('........ #######. #....... #.###### #.#..... #.###### #....... #######.'),
  star: drawn('...#.... .#.#.#.. ..###... ######## ..###... .#.#.#.. ...#.... ........'),
  teeth: drawn('######## .######. .######. ..####.. ..####.. ...##... ...##... ........'),
};

export function tile(f: Frame, x: number, y: number, g: Glyph, fg: number, bg: number, turn = false): void {
  for (let j = 0; j < T; j++) {
    const r = y + j;
    if (r < 0 || r >= f.h) continue;
    for (let i = 0; i < T; i++) {
      const c = x + i;
      if (c >= 0 && c < f.w) f.px[r * f.w + c] = g[turn ? i * T + j : j * T + i] ? fg : bg;
    }
  }
}

// ── Les étapes ──────────────────────────────────────────────

/** 1 : un quadrillage de gris. La hola passe : les carreaux se lèvent et s'éclairent, puis retombent. */
const grid: Painter = (f, n) => {
  const cols = Math.ceil(f.w / T);
  for (let j = 0; j * T < f.h; j++) {
    for (let i = 0; i < cols; i++) {
      const c = hola(i + 0.12 * j + noise(i, j, 4) * 0.8, n, cols * 1.25, 0.55);
      rect(f, i * T, j * T + 1 - Math.round(c * 2), T - 1, T - 1, gray(0.1 + 0.2 * noise(i, j) + 0.62 * c));
    }
  }
};

/** 2 : la houle. Carreaux plus fins, deux holas face à face, leurs crêtes ondulent. */
const swell: Painter = (f, n) => {
  const s = 5;
  const cols = f.w / s;
  for (let j = 0; j * s < f.h; j++) {
    const bend = 3.5 * Math.sin(j / 4 + n / 26);
    for (let i = 0; i < cols; i++) {
      const c = Math.max(hola(i + bend, n, cols * 0.62, 0.7), 0.75 * hola(cols - i + 4 * Math.sin(j / 3 - n / 20), n, cols * 0.9, 0.5));
      rect(f, i * s, j * s + 1 - Math.round(c), s - 1, s - 1, gray(0.07 + 0.16 * noise(i, j) + 0.75 * c));
    }
  }
};

/** 3 : des gouttes. Les carreaux deviennent des points, qui gonflent quand l'onde passe. */
const rain: Painter = (f, n) => {
  const s = 6;
  for (let y = 0; y < f.h; y += s) {
    for (let x = 0; x < f.w; x += s) {
      const c = drops(x, y, n, f.w, f.h, 15, 110);
      const size = c > 0.62 ? 5 : c > 0.38 ? 4 : c > 0.18 ? 3 : noise(x, y) < 0.75 ? 2 : 1;
      const o = (s - size) >> 1;
      const tone = gray(0.34 + 0.12 * noise(x, y, 2) + 0.7 * c);
      if (size < 4) rect(f, x + o, y + o, size, size, tone);
      else {
        rect(f, x + o + 1, y + o, size - 2, size, tone);
        rect(f, x + o, y + o + 1, size, size - 2, tone);
      }
    }
  }
};

/** 4 : les trames. Du noir au blanc sans gris, par huit motifs tissés, que la hola fait monter d'un cran. */
const WEAVES: Glyph[] = [glyph(() => false), G.sparse, G.speck, G.weave, G.fine, G.check, G.links, G.hollow, G.dice, G.full];
const weave: Painter = (f, n) => {
  const cols = Math.ceil(f.w / T);
  const rows = Math.ceil(f.h / T);
  const a = n / 60;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const d1 = Math.hypot(i - cols * (0.5 + 0.34 * Math.cos(a)), (j - rows * (0.5 + 0.3 * Math.sin(a * 1.3))) * 1.2);
      const d2 = Math.hypot(i - cols * (0.5 - 0.34 * Math.cos(a * 0.8)), (j - rows * (0.5 - 0.3 * Math.sin(a))) * 1.2);
      const k = 0.36 + 0.2 * Math.sin(d1 / 1.9 - n / 14) + 0.2 * Math.sin(d2 / 2.3 - n / 17) + 0.4 * hola(i + j * 0.3, n, cols * 1.4, 0.45);
      tile(f, i * T, j * T, WEAVES[Math.max(0, Math.min(9, Math.floor(k * 10)))], PAPER, INK);
    }
  }
};

/** 5 : l'horizon. Un point de lumière, des rayons de points, et un sol dont les sillons tombent en marches, vers nous. */
const horizon: Painter = (f, n) => {
  const s = 2;
  const cx = f.w / 2;
  const hy = Math.round((f.h * 0.34) / s) * s;
  const RAYS = 15;
  for (let y = 0; y < f.h; y += s) {
    for (let x = 0; x < f.w; x += s) {
      const dx = x + 1 - cx;
      const dy = y - hy;
      const far = Math.abs(dy) / f.h;
      const r = Math.hypot(dx, dy);
      let on = Math.exp(-r / (f.h * 0.07)) * 1.6 > noise(x, y, Math.floor(n / 5));
      if (dy < 0) {
        const ray = (Math.atan2(-dy, dx) / Math.PI) * RAYS + 0.16 * Math.sin(r / 7 - n / 8);
        const beam = Math.abs(ray - Math.round(ray)) * r < 5 && mod(r - n * 0.8, 6) < 4 && r < f.h * (0.5 + 0.35 * noise(Math.round(ray), 4));
        const dust = Math.exp(-far * 22) * 0.85 + 0.09 * smooth(x / 36, y / 4, n / 60, 3);
        on ||= beam || noise(x, y, Math.floor(n / 9 + noise(x, y) * 9)) < dust;
      } else {
        // Un sillon part du point de fuite, puis descend par marches de plus en plus hautes.
        const tread = 2 + Math.floor(dy / 9) * 2;
        const depth = Math.floor((dy + noise(Math.floor(x / 12), 2) * 8) / tread) * tread;
        const jog = (noise(Math.floor((depth - n * 0.5) / 12), 9) - 0.5) * far * 0.35;
        const u = dx / (9 + depth * 0.95) + jog;
        const furrow = mod(u * 2 + 0.5, 1) < 0.26;
        const col = Math.floor(x / 4);
        const column = x % 4 === 0 && noise(col, 1) < 0.7 && mod(dy - n * (0.4 + noise(col, 3)), 14 + noise(col, 4) * 30) < 11;
        const lines = mod(Math.sqrt(dy + 1) * 3 - n / 7, 2) < 0.9 && noise(x, y) < 0.8;
        on ||= furrow || (mod(u * 2 + 0.42, 1) > 0.42 && (far < 0.13 + 0.08 * noise(Math.floor(x / 12), 6) ? lines : column));
      }
      rect(f, x, y, s, s, on ? PAPER : INK);
    }
  }
};

/** 6 et 7 : l'éclat. L'image s'inverse : du papier, et de l'encre aspirée vers le centre. Au 7, le carré noir est là. */
const burst: Painter = (f, n, v) => {
  const s = 4;
  const cx = Math.floor(f.w / 2);
  const cy = Math.floor(f.h / 2);
  const half = v >= 7 ? Math.round(Math.min(f.w, f.h) * 0.095 + Math.max(0, Math.sin(n / 10)) * 1.4) : 0;
  const reach = f.h * 0.5;
  f.px.fill(PAPER);
  for (let gy = -Math.ceil(cy / s); gy * s < cy; gy++) {
    for (let gx = -Math.ceil(cx / s); gx * s < cx; gx++) {
      const x = gx * s + 2;
      const y = gy * s + 2;
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const spokes = 44;
      const sector = Math.round((a / Math.PI) * spokes);
      const pull = smooth(r / 15 + n / 9 + noise(sector, 3) * 9, sector * 3, 0, 1);
      const beat = 0.22 * Math.max(0, Math.sin(r / 9 + n / 5));
      // Sur les côtés, l'encre se range en lignes.
      const band = Math.abs(gy) <= 5 && Math.abs(x) > cx * 0.5 && noise(Math.floor((gx + Math.sign(gx) * Math.floor(n / 5)) / 5), gy >> 2, 6) < (Math.abs(x) / cx) * 1.05 - 0.2;
      if (band) {
        rect(f, cx + gx * s, cy + gy * s, s, 2, INK);
        continue;
      }
      const k = Math.min(1, (r - half) / reach);
      const size = Math.round(k * 3.4 + (pull - 0.5) * 6.5 * Math.min(1, k * 1.7) + beat * 3 + 0.5);
      if (size <= 0) continue;
      const q = Math.min(s + (noise(gx, gy, 2) < 0.3 ? 1 : 0), size);
      rect(f, cx + gx * s + ((s - q) >> 1), cy + gy * s + ((s - q) >> 1), q, q, INK);
    }
  }
  if (half) {
    rect(f, cx - half - 5, cy - half - 5, half * 2 + 10, half * 2 + 10, PAPER);
    rect(f, cx - half, cy - half, half * 2, half * 2, INK);
  }
};

/**
 * 8 et au-delà : la puce. Un carré noir encadré, ses broches, et autour une ville de carreaux, pliée en quatre.
 * 8 : la hola apporte une couleur, le bleu, qui s'efface derrière elle. 9 : le bleu reste, le rouge et le vert arrivent.
 * 10 : tout est là, et le carré noir s'allume du dedans. Ensuite chaque modèle rebâtit la ville, et le cœur grandit.
 */
const chip: Painter = (f, n, v) => {
  const cx = Math.floor(f.w / 2);
  const cy = Math.floor(f.h / 2);
  const ci = Math.ceil(cx / T);
  const cj = Math.ceil(cy / T);
  const size = Math.min(ci, cj);
  const R = Math.round(size * (v >= 10 ? 0.45 : v === 9 ? 0.39 : 0.33));
  const core = v < 10 ? 0 : Math.min(Math.floor(R / 2), v - 8);
  const seed = [0, 0, 0, 0, 0, 0, 0, 0, 104, 137, 131, 143, 158, 171][v] ?? v * 13;
  const slow = n / 90;
  /** La ville, pliée en quatre : y a-t-il un bloc en (a, b), comptés depuis le centre ? */
  const city = (a: number, b: number): boolean => {
    if (Math.max(a, b) <= R + 1) return false;
    if (a === b || (a > R + 1 && b === 0 && a % 7 === 3)) return noise(a, b, seed) < 0.3;
    // Des places vides, des rues, et des blocs percés d'une cour.
    const mass = smooth(a / 2.3, b / 2.3, slow, seed);
    const court = a % 4 === 1 && b % 3 === 1;
    return mass > (v === 8 ? 0.4 : 0.36) && !court;
  };
  f.px.fill(INK);
  for (let j = -cj; j < cj; j++) {
    for (let i = -ci; i < ci; i++) {
      const a = i < 0 ? -i - 1 : i;
      const b = j < 0 ? -j - 1 : j;
      const d = Math.max(a, b);
      const x = cx + i * T;
      const y = cy + j * T;
      const wave = hola(i + ci + 0.15 * j, n, ci * 2.6, 0.5);
      const pulse = hola(d, n, 26, 0.32);
      const lit = Math.max(wave, 0.85 * pulse);
      const side = a > b;
      const own = noise(a, b, seed + 1);
      const odd = noise(i, j, seed + 2 + Math.floor(slow * 2 + own * 7)) < 0.06;
      // La couleur de base d'un carreau.
      let hue = PAPER;
      if (v === 8) hue = wave > 0.16 && own < 0.75 ? BLUE : PAPER;
      else if (v === 9) hue = own < 0.5 ? BLUE : own < 0.6 && wave > 0.1 ? GREEN : own > 0.93 ? RED : PAPER;
      else hue = own < 0.45 ? BLUE : own < 0.6 ? GREEN : own > 0.95 ? RED : own > 0.86 ? YELLOW : PAPER;
      const cold = v === 8 ? (wave > 0.16 ? BLUE : INK) : BLUE;

      if (d < core) {
        // Le cœur : il pense.
        const g = [G.key, G.rows, G.links, G.fine, G.star, G.check][Math.floor(noise(a, b, seed + Math.floor(n / 7 + own * 11)) * 6)];
        tile(f, x, y, g, pulse > 0.5 ? PAPER : own < 0.5 ? BLUE : GREEN, d === 0 && pulse > 0.7 ? RED : INK);
      } else if (d < R - 1) {
        // Le carré noir.
        if (v >= 11 && noise(i, j, Math.floor(n / 9)) < 0.05) tile(f, x, y, G.speck, PAPER, INK);
      } else if (d === R - 1) {
        const corner = a === b;
        if (v === 8) tile(f, x, y, corner ? G.links : G.bars, PAPER, cold, side);
        else tile(f, x, y, corner ? G.links : G.bars, PAPER, (v >= 10) !== lit > 0.45 ? RED : BLUE, side);
      } else if (d === R) {
        // Des points sur fond noir, qui s'allument quand la hola passe.
        tile(f, x, y, lit > 0.5 ? G.hollow : v >= 10 ? G.dot : G.speck, PAPER, INK);
      } else if (d === R + 1) {
        // Les broches.
        const along = Math.min(a, b);
        if (along % 3 !== 2 && a !== b) tile(f, x, y, G.bars, v === 8 && wave < 0.16 ? gray(0.7) : PAPER, v >= 10 && along % 3 === 0 ? RED : cold, !side);
      } else if (city(a, b)) {
        // Un bloc arrondit son bord du côté du vide.
        const out = !city(a + 1, b) ? (i < 0 ? 'w' : 'e') : a > 0 && !city(a - 1, b) ? (i < 0 ? 'e' : 'w') : !city(a, b + 1) ? (j < 0 ? 'n' : 's') : b > 0 && !city(a, b - 1) ? (j < 0 ? 's' : 'n') : null;
        if (out && !odd) tile(f, x, y, G[out], hue, INK);
        else {
          const set = [G.links, G.bars, G.dice, G.rows, G.hollow, G.key, G.check, G.full];
          const g = set[Math.floor(noise(a, b, seed + 3 + (lit > 0.4 ? 1 : 0)) * set.length)];
          tile(f, x, y, g, hue === PAPER || lit > 0.55 ? PAPER : hue, hue === PAPER ? cold : lit > 0.55 ? hue : v >= 10 && own < 0.2 ? GREEN : INK, own > 0.5);
        }
      } else if (own < 0.5) {
        // Dans le noir : des pistes, parcourues par un point.
        const tone = lit > 0.3 ? PAPER : v === 8 ? gray(0.32) : v >= 10 && own < 0.12 ? GREEN : BLUE;
        const flip = i < 0 !== j < 0;
        if (own < 0.32) for (let k = 0; k < T; k++) rect(f, x + (flip ? T - 1 - k : k), y + k, 1, 1, tone);
        else rect(f, x + 3, y + 3, 2, 2, tone);
      }
    }
  }
};

/** Un motif par modèle, dans l'ordre. Au-delà, la puce continue de changer. */
export const PATTERNS: Painter[] = [grid, swell, rain, weave, horizon, burst, burst, chip, chip, chip];

/** L'image du modèle v au pas n (exporté pour les tests et la planche des étapes). */
export function dream(v: number, n: number, w = W, hh = H): Frame {
  const f: Frame = { w, h: hh, px: new Uint32Array(w * hh).fill(INK) };
  PATTERNS[Math.max(0, Math.min(PATTERNS.length, v) - 1)](f, n, Math.max(1, v));
  return f;
}

/** Un nouveau modèle arrive avec la hola : son motif remplace l'ancien de gauche à droite. `age` en pas. */
export function change(from: number, to: number, n: number, age: number, w = W, hh = H): Frame {
  const f = dream(to, n, w, hh);
  if (age >= SWEEP) return f;
  const old = dream(from, n, w, hh);
  const s = 4;
  for (let y = 0; y < hh; y += s) {
    const front = (age / SWEEP) * (w + 60) - 30 + noise(y, 11) * 24;
    for (let x = 0; x < w; x += s) {
      if (x < front - 12) continue;
      if (x < front) rect(f, x, y, s, s, PAPER);
      else for (let r = y; r < Math.min(hh, y + s); r++) for (let c = x; c < Math.min(w, x + s); c++) f.px[r * w + c] = old.px[r * w + c];
    }
  }
  return f;
}

/** La même image en rouge et noir : les couleurs froides virent au rouge, le rouge et le jaune au noir. Rien ne blanchit. */
export function bleed(f: Frame): Frame {
  f.px.forEach((c, i) => {
    if (c === BLUE || c === GREEN) f.px[i] = RED;
    else if (c === RED || c === YELLOW) f.px[i] = INK;
  });
  return f;
}

/** Ce que l'écran montre. */
export interface Dream {
  v: number;
  off: boolean;
  /** Le chantage : rouge et noir. */
  red: boolean;
  /** 26/12 : la porte d'Hélios est là, son écran s'éteint (0 à 1). */
  dim: number;
  /** Après son retour, la cime y tourne : secondes depuis qu'elle s'ouvre. */
  cime: number | null;
  /** Fin 2 : secondes depuis qu'il s'éteint. */
  shut: number | null;
  /** Hélios parle (27/12) : le dessin s'efface. */
  talk: boolean;
}

/** La cime s'ouvre du centre vers les bords, puis tourne sans fin. */
function cime(g: CanvasRenderingContext2D, w: number, hh: number, s: number): boolean {
  const mw = Math.ceil(w / T);
  const mh = Math.ceil(hh / T);
  const mask = new Uint8Array(mw * mh);
  const k = Math.min(1, Math.max(0, s / 1.9));
  const r = k * k * (3 - 2 * k) * (Math.hypot(mw, mh) / 2 + 5);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) mask[y * mw + x] = 255 * Math.min(1, Math.max(0, (r - Math.hypot(x + 0.5 - mw / 2, y + 0.5 - mh / 2) - noise(x, y, 43) * 3) / 2.5));
  }
  const image = paint('cime', { w, h: hh, t: s + 4, k: s, mask, mw, mh });
  if (!image) return false;
  g.globalAlpha = 1;
  g.fillStyle = '#141311';
  g.fillRect(0, 0, w, hh);
  g.drawImage(image, 0, 0);
  return true;
}

/**
 * L'écran s'éteint comme une télé cathodique. L'image blanchit et s'écrase en un trait, le trait se referme
 * sur un point, le point meurt. `s` en secondes.
 */
function shutdown(g: CanvasRenderingContext2D, image: HTMLCanvasElement, s: number): void {
  const w = image.width;
  const hh = image.height;
  const part = (from: number, secs: number) => Math.min(1, Math.max(0, (s - from) / secs));
  const fall = part(0, 0.22);
  const close = part(0.42, 0.34);
  const line = Math.max(2, Math.round(hh / 90));
  g.globalAlpha = 1;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, hh);
  const tall = Math.max(line, Math.round(hh * (1 - fall) ** 2));
  const wide = Math.max(line, Math.round(w * (1 - close ** 2)));
  const x = (w - wide) >> 1;
  const y = (hh - tall) >> 1;
  if (fall < 1) g.drawImage(image, 0, y, w, tall);
  g.fillStyle = '#fff';
  g.globalAlpha = fall < 1 ? fall : 1 - part(0.8, 0.3);
  g.fillRect(x, y, wide, tall);
  g.globalAlpha = 1;
}

/** Le dessin s'efface carreau par carreau, dans le désordre, et laisse voir le noir de la vitre. `k` de 0 à 1. */
function veil(g: CanvasRenderingContext2D, w: number, hh: number, k: number): void {
  if (k >= 1) return g.clearRect(0, 0, w, hh);
  const s = Math.ceil(w / 18);
  for (let y = 0; y < hh; y += s) for (let x = 0; x < w; x += s) if (noise(x, y, 71) < k) g.clearRect(x, y, s, s);
}

/** Branche une toile sur un modèle : elle s'anime seule tant qu'elle est visible. */
export function play(canvas: HTMLCanvasElement, get: () => Dream | null, still: () => boolean): void {
  let last = '';
  let shown: number | null = null;
  let from = 0;
  let since = -SWEEP;
  let drawnAt = -1e9;
  const clock = smoothClock();
  /** La dernière image avant l'extinction. */
  let final: HTMLCanvasElement | null = null;
  /** Où en est l'effacement (0 à 1). */
  let gone = 0;
  const draw = (now: number): void => {
    requestAnimationFrame(draw);
    if (now - drawnAt < 1000 / FPS - 2) return;
    const lapse = now - drawnAt;
    drawnAt = now;
    const w = get();
    const host = canvas.parentElement;
    if (!w || !host?.clientWidth) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    // Un point du dessin vaut un nombre entier de pixels de l'écran : le trait reste net.
    const dpr = window.devicePixelRatio || 1;
    // La cime est plus fine que les motifs : ses points sont plus petits.
    const zoom = Math.max(1, Math.round((host.clientWidth * dpr) / (w.cime === null ? 190 : 270)));
    const cw = Math.ceil((host.clientWidth * dpr) / zoom);
    const ch = Math.ceil((host.clientHeight * dpr) / zoom);
    const frozen = still();
    const n = frozen ? 40 : now / STEP;
    gone = w.talk ? Math.min(1, gone + (frozen ? 1 : lapse / VEIL)) : Math.max(0, gone - (frozen ? 1 : lapse / VEIL));
    if (shown === null) shown = w.v;
    const s = w.cime === null ? 0 : frozen ? 10 : clock(w.cime, now);
    if (w.v !== shown) {
      from = shown;
      shown = w.v;
      since = n;
    }
    if (w.shut === null) final = null;
    else if (canvas.width) {
      if (!final) {
        final = document.createElement('canvas');
        final.width = canvas.width;
        final.height = canvas.height;
        final.getContext('2d')?.drawImage(canvas, 0, 0);
      }
      shutdown(g, final, clock(w.shut, now));
      last = '';
      return;
    }
    const sig = `${w.v}|${w.off}|${w.red}|${w.dim}|${gone}|${w.cime === null}|${cw}x${ch}@${dpr}|${frozen || w.off || gone === 1 ? '' : n}`;
    if (sig === last) return;
    last = sig;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    canvas.style.width = `${(cw * zoom) / dpr}px`;
    canvas.style.height = `${(ch * zoom) / dpr}px`;
    if (w.cime !== null && cime(g, cw, ch, s)) return;
    if (w.off) {
      g.clearRect(0, 0, cw, ch);
      return;
    }
    if (gone === 1) return veil(g, cw, ch, 1);
    const age = n - since;
    const f = !frozen && age < SWEEP ? change(from, w.v, n, age, cw, ch) : dream(w.v, n, cw, ch);
    g.putImageData(new ImageData(new Uint8ClampedArray((w.red ? bleed(f) : f).px.buffer as ArrayBuffer), cw, ch), 0, 0);
    if (w.dim > 0) {
      g.globalAlpha = w.dim;
      g.fillStyle = '#141311';
      g.fillRect(0, 0, cw, ch);
      g.globalAlpha = 1;
    }
    if (gone > 0) veil(g, cw, ch, gone);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(draw);
}

export function dreamBox(p: PanelCtx): HTMLElement {
  const { bind, view } = p;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  const screen = h('div', { class: 'weather-screen dream-screen' });
  const name = h('span', { class: 'weather-word' });
  const box = h('div', { class: 'weather dream' },
    h('div', { class: 'weather-case' }, screen,
      h('div', { class: 'weather-text' }, name, h('span', { class: 'weather-vent' }), h('span', { class: 'weather-knob' }))));
  // Sans clignotement, ou si le système demande moins de mouvement : une image fixe par modèle.
  const still = () => !view().options.blink || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  screen.append(canvas, chatBox(p, still));
  play(canvas, () => view().dream, still);
  bind.each(() => {
    const w = view().dream;
    if (!w) return;
    const label = modelName(w.v);
    if (name.textContent !== label) {
      name.textContent = label;
      canvas.setAttribute('aria-label', `${t('ui.ecran.titre')} : ${label}`);
    }
  });
  return box;
}
