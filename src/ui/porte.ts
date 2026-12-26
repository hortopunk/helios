/**
 * La porte d'Hélios, dessinée avec les carreaux de son dernier écran.
 * Le carré noir s'étire en porte ; dedans, le cœur d'Hélios bat, et ses carreaux s'écartent autour du bouton.
 * Tout se compte en pas de 62,5 ms : `b` depuis que la porte pousse, `o` depuis qu'elle s'ouvre (−1 avant).
 */
import { BLUE, G, GREEN, INK, PAPER, RED, T, YELLOW, gray, hola, noise, rect, smooth, tile, type Frame } from './dream';

/** Demi-largeur et demi-hauteur de l'ouverture, demi-hauteur du bouton, en carreaux. */
const HX = 9;
const HY = 14;
export const MID = 3;
/** Taille de la maquette, en points ; la porte garde sa taille, la ville s'arrête d'elle-même. */
export const WIDE = 750;
export const TALL = 458;
/** Jusqu'où la ville s'étend autour de la porte, en carreaux. */
const REACH = 17;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

function mix(a: number, b: number, k: number): number {
  const f = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return ((255 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
}
const tint = (k: number, colour: number, plain: number) => (k <= 0 ? plain : k >= 1 ? colour : mix(plain, colour, k));
const hueOf = (own: number) => (own < 0.45 ? BLUE : own < 0.6 ? GREEN : own > 0.95 ? RED : own > 0.86 ? YELLOW : PAPER);
/** En noir et blanc, le bleu et le vert deviennent une trame : un point sur deux. */
const half = (g: boolean[]) => g.map((on, i) => on && G.fine[i]);
const SCREENED = { w: half(G.w), e: half(G.e), n: half(G.n), s: half(G.s) };
/** De −1, −2… et 0, 1… vers la même distance à l'axe. */
const fold = (i: number) => (i < 0 ? -i - 1 : i);

/** L'écran, en points, et le masque de la vision : un octet par carreau. */
export interface Stage {
  w: number;
  h: number;
  /** Le milieu de la porte. */
  cx: number;
  cy: number;
  mask: Uint8Array;
  mw: number;
  mh: number;
  /** Premier carreau du masque, en points. */
  ox: number;
  oy: number;
  /** Sur un écran plus grand que la maquette, la vision va plus vite pour arriver en même temps aux bords. */
  pace: number;
}

export function stageFor(w: number, h: number): Stage {
  const cx = Math.round(w / 2);
  const cy = Math.round(h / 2) - 1;
  const mw = 2 * Math.ceil(Math.max(cx, w - cx) / T);
  const mh = 2 * Math.ceil(Math.max(cy, h - cy) / T);
  const edge = Math.hypot(Math.max(0, mw / 2 - HX), Math.max(0, mh / 2 - HY));
  return { w, h, cx, cy, mask: new Uint8Array(mw * mh), mw, mh, ox: cx - (mw / 2) * T, oy: cy - (mh / 2) * T, pace: Math.min(1, 40.85 / edge) };
}

/** Pas après lequel la vision couvre tout l'écran. */
export const COVERED = 90;

export interface Moment {
  b: number;
  o: number;
  fin: number;
  /** La souris est sur le bouton. */
  hot: boolean;
  /** Fin 1 : la vision se retire, mais reste dans la porte. */
  back: boolean;
}

/** La porte à un instant donné. Les points laissés vides montrent le bouton, ou la vision ; le masque est mis à jour. */
export function door(s: Stage, m: Moment): Frame {
  const f: Frame = { w: s.w, h: s.h, px: new Uint32Array(s.w * s.h) };
  const n = m.b;
  const grow = clamp(m.b / 72);
  // La couleur part de la porte au clic ; en fin 2, tout reste en noir et blanc.
  const front = m.o * 1.5;
  const colour = (far: number, i: number, j: number) => (m.o < 0 || m.fin === 2 ? 0 : clamp((front - far - noise(i, j, 5) * 3) / 3));
  town(f, s, HX + 4, HY + 4, n, grow, colour);
  ring(f, s, HX + 4, HY + 4, 'void', n, grow, colour);
  ring(f, s, HX + 3, HY + 3, 'pins', n, grow, colour);
  ring(f, s, HX + 2, HY + 2, 'dots', n, grow, colour);
  ring(f, s, HX + 1, HY + 1, 'bars', n, grow, colour);
  if (grow >= 0.5) sill(f, s);
  heart(f, s, m, grow, colour);
  if (m.o >= 0) {
    // La vision passe devant : elle ouvre la porte, puis gagne tout l'écran, carreau par carreau.
    for (let y = 0; y < s.mh; y++) {
      for (let x = 0; x < s.mw; x++) {
        const on = taken(s, x - s.mw / 2, y - s.mh / 2, m);
        s.mask[y * s.mw + x] = on ? 255 : 0;
        if (on) hole(f, s, x, y);
      }
    }
  }
  return f;
}

const hole = (f: Frame, s: Stage, x: number, y: number, c = 0) => rect(f, x * T + s.ox, y * T + s.oy, T, T, c);

/** Le carreau (i, j), compté depuis le milieu de la porte, est-il pris par la vision ? */
function taken(s: Stage, i: number, j: number, m: Moment): boolean {
  const a = fold(i);
  const q = fold(j);
  if (a < HX && q < HY) return m.back || m.o > 10 + Math.hypot(a, q * 0.8) * 2 + noise(i, j, 9) * 7;
  return m.o > 34 + Math.hypot(Math.max(0, a - HX), Math.max(0, q - HY)) * 0.95 * s.pace + noise(i, j, 9) * 9;
}

/** La porte disparaît sur place, carreau par carreau, du bord vers le milieu. `p` : de 0 à 1. */
export function vanish(f: Frame, s: Stage, p: number): void {
  const left = 62 * (1 - p) - 4;
  for (let y = 0; y < s.mh; y++) {
    for (let x = 0; x < s.mw; x++) {
      const i = x - s.mw / 2;
      const j = y - s.mh / 2;
      const a = fold(i);
      const q = fold(j);
      const far = a < HX && q < HY ? 22 * Math.max((a + 1) / HX, (q + 1) / HY) : 24 + Math.hypot(Math.max(0, a - HX), Math.max(0, q - HY));
      if (far + noise(i, j, 41) * 7 <= left) continue;
      s.mask[y * s.mw + x] = 0;
      hole(f, s, x, y);
    }
  }
}

/** Personne n'a cliqué : tout devient noir, carreau par carreau. `k` : de 0 à 1. */
export function darken(f: Frame, s: Stage, k: number): void {
  for (let y = 0; y < s.mh; y++) for (let x = 0; x < s.mw; x++) if (noise(x, y, 17) < k) hole(f, s, x, y, INK);
}

type Colour = (far: number, i: number, j: number) => number;

/** La ville pliée en quatre, comme au dernier écran d'Hélios, autour d'un vide de hx × hy carreaux. */
function town(f: Frame, s: Stage, hx: number, hy: number, n: number, grow: number, colour: Colour): void {
  const seed = 158;
  const slow = n / 260;
  const ci = s.mw / 2;
  const up = Math.ceil(s.cy / T) + 1;
  const down = Math.ceil((s.h - s.cy) / T) + 1;
  const dist = (a: number, q: number) => Math.max(a - hx, (q - hy) * 1.25);
  const city = (a: number, q: number) => {
    if (a <= hx && q <= hy) return false;
    return smooth(a / 2.3, q / 2.3, slow, seed) > 0.33 + Math.max(0, dist(a, q) - REACH * 0.45) * 0.03 && !(a % 4 === 1 && q % 3 === 1);
  };
  const blocks = [G.links, G.bars, G.dice, G.rows, G.hollow, G.key, G.check, G.full];
  for (let j = -up; j < down; j++) {
    for (let i = -ci; i < ci; i++) {
      const a = fold(i);
      const q = fold(j);
      const x = s.cx + i * T;
      const y = s.cy + j * T;
      if (a < hx && q < hy) continue;
      const far = Math.hypot(Math.max(0, a - hx), Math.max(0, q - hy));
      const d = dist(a, q);
      if (d > REACH || grow < 0.12 + 0.022 * far + 0.35 * noise(i, j, 7)) continue;
      const k = colour(far + 3, i, j);
      const own = noise(a, q, seed + 1);
      const lit = hola(far, n, 26, 0.32);
      if (city(a, q)) {
        const hue = hueOf(own);
        const h = hue === PAPER ? PAPER : tint(k, hue, PAPER);
        const out = !city(a + 1, q) ? (i < 0 ? 'w' : 'e') : a > 0 && !city(a - 1, q) ? (i < 0 ? 'e' : 'w') : !city(a, q + 1) ? (j < 0 ? 'n' : 's') : q > 0 && !city(a, q - 1) ? (j < 0 ? 's' : 'n') : null;
        if (out) tile(f, x, y, (k < 0.5 && own < 0.6 ? SCREENED : G)[out], h, INK);
        else {
          const g = blocks[Math.floor(noise(a, q, seed + 3 + (lit > 0.4 ? 1 : 0)) * 8)];
          const back = hue === PAPER ? tint(k, BLUE, INK) : lit > 0.55 && k > 0.5 ? hue : INK;
          tile(f, x, y, g, hue === PAPER || lit > 0.55 ? PAPER : h, back, own > 0.5);
        }
        continue;
      }
      if (d > REACH * 0.55 && noise(i, j, 13) < (d / REACH - 0.55) * 2.6) continue;
      rect(f, x, y, T, T, INK);
      if (own >= 0.5 || d >= REACH * 0.9) continue;
      const tone = tint(k, own < 0.12 ? GREEN : lit > 0.3 ? PAPER : BLUE, gray(0.5));
      if (own < 0.32) for (let r = 0; r < T; r++) rect(f, x + (i < 0 !== j < 0 ? T - 1 - r : r), y + r, 1, 1, tone);
      else rect(f, x + 3, y + 3, 2, 2, tone);
    }
  }
}

/** Un anneau du cadre : barres, points ou broches. */
function ring(f: Frame, s: Stage, hx: number, hy: number, kind: 'void' | 'pins' | 'dots' | 'bars', n: number, grow: number, colour: Colour): void {
  for (let j = -hy; j < hy; j++) {
    for (let i = -hx; i < hx; i++) {
      const a = fold(i);
      const q = fold(j);
      if ((a !== hx - 1 && q !== hy - 1) || grow < 0.05 + 0.3 * noise(i, j, 7)) continue;
      const x = s.cx + i * T;
      const y = s.cy + j * T;
      const side = a === hx - 1 && q !== hy - 1;
      const corner = a === hx - 1 && q === hy - 1;
      const along = side ? q : a;
      const k = colour(1, i, j);
      const lit = hola(i + hx + 0.15 * j, n, hx * 2.6, 0.5) > 0.45;
      if (kind === 'bars') tile(f, x, y, corner ? G.links : G.bars, PAPER, tint(k, lit ? BLUE : RED, lit ? gray(0.4) : INK), side);
      else if (kind === 'dots') tile(f, x, y, lit ? G.hollow : G.dot, PAPER, INK);
      else if (kind === 'pins' && along % 3 !== 2 && !corner) tile(f, x, y, G.bars, PAPER, tint(k, along % 3 === 0 ? RED : BLUE, INK), !side);
      else rect(f, x, y, T, T, INK);
    }
  }
}

/** Le seuil : le bas du cadre s'ouvre en marches, pour qu'on lise une porte et pas un écran. */
function sill(f: Frame, s: Stage): void {
  rect(f, s.cx - (HX + 5) * T, s.cy + HY * T, (HX + 5) * 2 * T, 4 * T, INK);
  for (let r = 0; r < 4; r++) {
    const e = HX + 2 + r;
    for (let i = -e; i < e; i++) tile(f, s.cx + i * T, s.cy + (HY + r) * T, G.rows, PAPER, INK);
  }
}

/** Le cœur d'Hélios bat ; ses carreaux s'écartent un à un et découvrent le bouton. */
function heart(f: Frame, s: Stage, m: Moment, grow: number, colour: Colour): void {
  const up = ease(grow / 0.4);
  const write = clamp((m.b - 66) / 14);
  const fast = m.hot ? 2.5 : 7;
  const signs = [G.key, G.rows, G.links, G.fine, G.star, G.check];
  for (let j = -HY; j < HY; j++) {
    for (let i = -HX; i < HX; i++) {
      const a = fold(i);
      const q = fold(j);
      if (q >= HY * up) continue;
      if (q < MID && write > 0.15 + 0.8 * noise(i, j, 3)) continue; // vide : le bouton est dessous
      const x = s.cx + i * T;
      const y = s.cy + j * T;
      rect(f, x, y, T, T, INK);
      if (a >= HX - 1 || q >= HY - 1 || (q === MID && write >= 0.5) || grow <= 0.25 + 0.4 * noise(i, j, 31)) continue;
      const own = noise(a, q, 172);
      const g = signs[Math.floor(noise(a, q, 171 + Math.floor(m.b / fast + own * 11)) * 6)];
      // Le battement va des bords vers le bouton.
      const pulse = hola(HY - q + a * 0.3, m.b, 18, m.hot ? 0.7 : 0.32);
      tile(f, x, y, g, pulse > 0.5 ? PAPER : tint(colour(0, i, j), own < 0.5 ? BLUE : GREEN, gray(own < 0.5 ? 0.62 : 0.4)), INK);
    }
  }
}
