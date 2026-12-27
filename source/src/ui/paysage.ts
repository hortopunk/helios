/**
 * Le paysage de l'écran météo : 126 × 126 points, douze gris, redessinés à chaque image.
 * Au loin, l'air et l'eau se fondent sans trait. La pollution est une brume grise, en bancs, derrière et devant le soleil :
 * elle ne va jamais au noir, réservé à la nuit. L'eau baisse, la terre se fend, les fleurs fanent une par une.
 */

/** Ce que l'écran montre, chaque valeur de 0 à 1. */
export interface Outside {
  /** Le ciel, de 0 (beau) à 4 (cendres). */
  sky: number;
  /** La brume : 0, l'air est pur. */
  haze: number;
  /** L'eau : 1, pleine ; 0, à sec. */
  water: number;
  /** Ce que la terre et les plantes ont subi. */
  harm: number;
  night: number;
}

export const SIDE = 126;
const N = SIDE;
const TONES = 12;
/** Du plus sombre au plus clair, dans les tons du papier. */
export const GREYS = Array.from({ length: TONES }, (_, i) => [[30, 236], [28, 230], [25, 217]].map(([a, b]) => Math.round(a + ((b - a) * i) / (TONES - 1))));

/** La hauteur où tout se fond. */
const FAR = 76;
const SUN = { x: 34, y: 31 };

const rnd = (a: number, b = 0): number => {
  let k = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  k = Math.imul(k ^ (k >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
};
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const ramp = (a: number, b: number, x: number): number => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Un hasard lisse, entre 0 et 1. */
const blur = (x: number, y: number, seed = 0): number => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = ramp(0, 1, x - i);
  const v = ramp(0, 1, y - j);
  const q = seed * 57;
  return mix(mix(rnd(i + q, j), rnd(i + 1 + q, j), u), mix(rnd(i + q, j + 1), rnd(i + 1 + q, j + 1), u), v);
};

/** Ce qui ne bouge pas : les collines, la profondeur du lit et ses fentes. */
interface Ground {
  hills: number[];
  depth: Float32Array;
  crack: Float32Array;
}
let ground: Ground | null = null;

function shape(): Ground {
  const hills: number[] = [];
  const depth = new Float32Array(N * N);
  const crack = new Float32Array(N * N);
  const hill = (x: number, at: number, wide: number, pow: number) => Math.exp(-(Math.abs((x - at) / wide) ** pow));
  for (let x = 0; x < N; x++) hills[x] = 75 - 24 * hill(x, 92, 19, 1.5) - 13 * hill(x, 62, 13, 1.6) - 17 * hill(x, 122, 13, 1.6) + 2.6 * (blur(x * 0.2, 2, 1) - 0.5);
  const cell = 15;
  for (let y = FAR; y < N; y++) {
    for (let x = 0; x < N; x++) {
      depth[y * N + x] = 1 - Math.hypot((x - 64) / 80, (y - 118) / 40) + 0.34 * (blur(x * 0.07, y * 0.13, 3) - 0.5) + 0.12 * (blur(x * 0.25, y * 0.4, 4) - 0.5);
      // Des plaques, plus petites au loin : une fente passe là où deux centres sont à la même distance.
      const zoom = mix(0.55, 1.25, (y - 84) / 42);
      const px = (x - 63) / zoom + 300;
      const py = (60 * Math.log(y - 62)) / zoom;
      const i = Math.floor(px / cell);
      const j = Math.floor(py / cell);
      let near = 99;
      let next = 99;
      for (let q = -1; q < 2; q++) {
        for (let p = -1; p < 2; p++) {
          const d = Math.hypot(px - (i + p + 0.15 + 0.7 * rnd(i + p, j + q)) * cell, py - (j + q + 0.15 + 0.7 * rnd(i + p + 9, j + q + 5)) * cell);
          if (d < near) [near, next] = [d, near];
          else if (d < next) next = d;
        }
      }
      crack[y * N + x] = next - near;
    }
  }
  return { hills, depth, crack };
}

/** [x, y, rayon] */
const STONES = [[84, 112, 2.6], [47, 106, 1.8], [104, 119, 3], [58, 118, 2.2]];
/** Le nuage : [x, y, rayon] de chaque bosse, autour de son centre. */
const CLOUD = [[-19, 2, 8], [-9, -6, 11], [6, -9, 13], [20, -2, 9.5], [28, 4, 5.5]];
/** Les fleurs : [pied, hauteur, penchant, sorte, moment où elle commence à faner]. */
const FLOWERS = [[25, 13, 0.16, 2, 0.3], [18, 22, 0.1, 1, 0.12], [6, 24, -0.04, 0, 0.22], [11, 35, 0.05, 0, 0.42], [100, 12, -0.18, 2, 0.16], [106, 21, -0.1, 1, 0.36], [120, 18, 0.06, 2, 0.05], [114, 32, -0.03, 0, 0.28]];
/** W : pétale ; g : pétale à l'ombre ; o : cœur. */
const OPEN = [
  ['...WWW...', '.WWgWgWW.', '.WWWgWWW.', 'WgWoooWgW', 'WWgooogWW', 'WgWoooWgW', '.WWWgWWW.', '.WWgWgWW.', '...WWW...'],
  ['.W..W..W.', '.WW.W.WW.', '.WWWWWWW.', '.WgWWWgW.', '.WgWgWgW.', '..ggggg..', '...ooo...'],
  ['..W.W..', '.WWgWW.', 'WWoooWW', '.gooog.', 'WWoooWW', '.WWgWW.', '..W.W..'],
];
const HANGING = ['...oo...', '..oooo..', '.WWooWW.', 'WWgWWgWW', 'Wg.WW.gW', 'W..Wg..g', '...g....'];
const FADED = ['..ooo..', '.ooooo.', '.gWoWg.', 'gW.g.Wg', 'g..W..g', '...g...'];
const DRY = ['.ooo.', 'ooooo', 'g.o.g', 'g...g', '..g..'];

/** Une image : le ton de chaque point, de 0 (sombre) à 11 (clair). `t` : secondes. */
export function landscape(o: Outside, t: number): Uint8Array {
  const { hills, depth, crack } = (ground ??= shape());
  const { sky, haze, water, harm, night } = o;
  const tone = new Float32Array(N * N);
  const lit = (day: number, dark: number) => mix(day, dark, night);
  const put = (x: number, y: number, k: number): void => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < N && y < N) tone[y * N + x] = k;
  };

  // La brume va du blanc au gris moyen ; la nuit, elle reste plus claire que le ciel.
  const grey = haze ** 0.8;
  const mist = lit(mix(0.93, 0.62, grey), mix(0.22, 0.34, grey));
  const zenith = lit(mix(0.72, 0.5, grey), mix(0.05, 0.17, grey));
  const thick = ramp(0, 0.55, haze);
  /** Un banc de brume couché, qui glisse à sa hauteur et à sa vitesse. */
  const bank = (x: number, y: number, seed: number, at: number, tall: number, speed: number): number =>
    thick && thick * Math.exp(-(((y - at) / (tall * (0.6 + 0.6 * haze))) ** 2)) *
      ramp(0.36, 0.6, 0.74 * blur(x * 0.034 - t * speed, y * 0.13 + seed * 3.7 + t * 0.02, seed) + 0.26 * blur(x * 0.12 - t * speed * 2, y * 0.28 + seed, seed + 40));

  // ── Le ciel, la brume de derrière, le soleil, la brume de devant, puis les collines.
  const R = sky === 1 ? 16 : 14;
  const ray = R + (sky === 1 ? 10 : 8.5) + 0.7 * Math.sin(t * 1.5);
  const clear = 1 - ramp(0.15, 0.85, haze);
  const bright = clear * (sky > 2 ? 0.5 : 1);
  const hillTone = mix(lit(0.56, 0.12), mist, 1 - Math.exp(-(0.45 + 3.2 * haze)));
  for (let y = 0; y < 90; y++) {
    for (let x = 0; x < N; x++) {
      let k = mix(zenith, mist, ramp(4, FAR, y + 13 * (blur(x * 0.035 + t * 0.03, y * 0.05, 20) - 0.5) + 4 * (blur(x * 0.13 + t * 0.05, y * 0.1, 19) - 0.5)));
      k = mix(k, zenith - 0.09, 0.85 * bank(x, y, 21, 26, 26, 0.05));
      const dx = x + 0.5 - SUN.x;
      const dy = y + 0.5 - SUN.y;
      const r = Math.hypot(dx, dy);
      if (night < 1) {
        const slice = Math.PI / 4;
        const off = Math.abs((((Math.atan2(dy, dx) + t * 0.02) % slice) + slice * 1.5) % slice - slice / 2);
        let s = k;
        if (r < R) s = mix(k + 0.17, 1, bright);
        else if (r > R + 3.5 && r < ray && r * Math.sin(off) < 1.4) s = mix(k, 1, bright);
        else if (r < R + 13) s = Math.max(k, Math.min(0.86, k + (r < R + 6 ? 0.1 : 0.05) * (0.35 + 0.65 * clear)));
        k = mix(s, k, night);
      }
      if (night > 0 && r < 10 && Math.hypot(dx - 5, dy + 3) > 9) k = mix(k, mix(0.92, 0.55, haze), night);
      k = mix(k, mist - 0.02, 0.92 * bank(x, y, 22, SUN.y + 7, 11, 0.09));
      k = mix(k, mist + 0.12, 0.8 * bank(x, y, 23, 52, 10, 0.07));
      if (y >= hills[x]) k = mix(hillTone, mist, Math.max(ramp(63, 74, hills[x]), ramp(hills[x] + 1, FAR + 1, y)));
      tone[y * N + x] = mix(k, mist - 0.09, 0.8 * bank(x, y, 24, 66, 9, 0.12));
    }
  }
  if (night > 0.5) {
    for (let i = 0; i < 16; i++) {
      const x = Math.floor(rnd(i, 61) * N);
      const y = Math.floor(rnd(i, 62) * 46);
      if (Math.hypot(x - SUN.x, y - SUN.y) > 14) put(x, y, mix(tone[y * N + x], 0.75, (1 - haze) * (0.6 + 0.4 * Math.sin(t + i))));
    }
  }

  // ── L'eau et la terre qu'elle découvre : au loin, elles ont le ton de l'air.
  const shore = water > 0.995 ? -9 : mix(-0.45, 1.02, (1 - water) ** 0.72) + 0.008 * Math.sin(t * 1.3);
  const dirty = 0.55 * haze + 0.45 * harm;
  for (let y = FAR; y < N; y++) {
    const p = (y - FAR) / (N - FAR);
    const row = Math.floor(y / (p < 0.4 ? 1 : 2));
    const long = mix(5, 15, p);
    const way = rnd(row, 30) < 0.5 ? -1 : 1;
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const deep = depth[i] - shore;
      const wet = water > 0.01 ? ramp(-0.1, 0.02, deep) : 0;
      const seen = ramp(0.02, 0.44, p - 0.24 * (blur(x * 0.045 + t * 0.03, 3, 15) - 0.35)) * (1 - 0.45 * haze * (1 - p));
      let k = 0;
      let g = 0;
      if (wet > 0) {
        k = lit(mix(mix(0.86, 0.5, p), mix(0.6, 0.36, p), dirty), mix(0.2, 0.1, p));
        const wave = blur((x + way * t * mix(0.8, 2.6, p)) / long + row * 7.31, t * 0.4 + row * 5.17, 11);
        k += (wave > 0.68 ? 0.11 : wave < 0.3 ? -0.1 : 0) * mix(0.7, 1, p) * (1 - 0.35 * haze) * lit(1, 0.6);
        // La lumière sur les vagues s'éteint avec la brume.
        const side = Math.abs(x - SUN.x - 2.5 * Math.sin(y * 0.7 + t)) / mix(5, 14, p);
        if (sky < 3 && side < 1 && blur((x + t * 2) / mix(2.5, 7, p), y * 0.95 - t * 1.4, 14) > 0.45 + 0.35 * side + 0.45 * haze) k = mix(k, lit(1, 0.6), 0.9 - 0.5 * haze);
      }
      if (wet < 1) {
        const dry = water > 0.01 ? ramp(0.1, 0.36, -deep) : 1;
        g = mix(0.52, 0.74, dry) - (blur(x * 0.16, y * 0.35, 8) > 0.6 ? 0.06 : 0) - 0.1 * haze;
        if (dry > 0.4 && crack[i] < mix(1.2, 2.3, p)) g = mix(g, 0.24, dry);
        g = mix(g, g * 0.3, night);
      }
      tone[i] = mix(y < 90 ? tone[i] : mist, mix(g, k, wet), seen);
    }
  }
  // La pluie et la suie marquent l'eau.
  if (sky >= 3 && water > 0.02) {
    for (let j = 0; j < 14; j++) {
      const g = t * (sky === 3 ? 1.5 : 0.5) + rnd(j, 20) * 5;
      const n = Math.floor(g);
      const age = g - n;
      const x = Math.floor(rnd(j, n + 21) * N);
      const y = Math.floor(94 + rnd(j, n + 55) * 30);
      if (age > 0.8 || depth[y * N + x] < shore + 0.05) continue;
      const wide = age < 0.4 ? 1 : 3;
      for (let a = -wide; a <= wide; a++) {
        if (x + a >= 0 && x + a < N && depth[y * N + x + a] > shore) put(x + a, y, tone[y * N + x] + (sky === 3 ? 0.16 : -0.16));
      }
    }
  }
  for (const [x, y, r] of STONES) {
    if (depth[y * N + x] >= shore) continue;
    for (let b = -Math.ceil(r * 0.75); b <= r * 0.7; b++) {
      for (let a = -Math.ceil(r * 1.25); a <= r * 1.25; a++) {
        if ((a / (r * 1.25)) ** 2 + (b / (r * 0.75)) ** 2 <= 1) put(x + a, y + b, (-a * 0.5 - b > r * 0.35 ? 0.82 : b > r * 0.2 ? 0.26 : 0.46) * lit(1, 0.35));
      }
    }
  }

  // ── Le nuage, en volume, sans contour ; un peu de brume passe devant. Puis ce qui en tombe.
  if (sky >= 3) {
    const cx = 31 + 1.5 * Math.sin(t * 0.15);
    const cy = 30;
    const base = sky === 3 ? 0.36 : 0.26;
    for (let y = 2; y < 40; y++) {
      for (let x = 0; x < 70; x++) {
        if (y - cy > 8 - 1.5 * blur(x * 0.2, 1, 26)) continue;
        let sum = 0;
        let light = 0;
        for (const [a, b, r] of CLOUD) {
          const u = x - cx - a;
          const v = y - cy - b;
          const h = r * r - u * u - v * v;
          if (h <= 0) continue;
          const w = Math.exp((Math.sqrt(h) + r * 0.3) / 2.2);
          sum += w;
          light += w * ((-u * 0.45 - v * 0.8) / r + (0.4 * Math.sqrt(h)) / r);
        }
        if (!sum) continue;
        light = (0.75 * light) / sum - 0.022 * (y - cy);
        tone[y * N + x] = mix(lit(base + 0.26 * ramp(-0.35, 0.85, light), 0.08 + 0.1 * ramp(-0.2, 0.8, light)), mist, 0.6 * bank(x, y, 25, 39, 6, 0.1));
      }
    }
    if (sky === 3) {
      for (let i = 0; i < 17; i++) {
        const top = (t * 34 + rnd(i, 1) * 60) % 40;
        for (let j = 0; j < 7 && top + j < 42; j++) {
          const y = Math.round(39 + top + j);
          const x = Math.round(cx - 22 + i * 3 + 2 * rnd(i, 2) - (top + j) * 0.3);
          if (x >= 0) put(x, y, mix(tone[y * N + x], lit(0.14, 0.62), 0.75 * (1 - (top + j) / 48)));
        }
      }
    } else {
      for (let i = 0; i < 46; i++) {
        const y = 26 + ((t * (4 + 4 * rnd(i, 4)) + rnd(i, 3) * 200) % 92);
        const x = (rnd(i, 5) * N + 3 * Math.sin(t * 0.6 + i) + N) % N;
        const k = i % 3 ? 0.24 : 0.8;
        put(x, y, k);
        if (i % 4 === 0) put(x + 1, y, k);
      }
    }
  }

  // ── L'herbe et les fleurs, tout près : elles restent nettes quand le reste s'efface.
  const hurt = Math.max(harm, 0.85 * (1 - water), 0.9 * haze);
  const stem = lit(mix(0.1, 0.18, hurt), 0.02);
  const blade = lit(mix(0.1, 0.36, hurt), 0.02);
  for (let x = 0; x < N; x++) {
    if ((x >= 31 && x <= 97) || rnd(x, 70) >= 0.62) continue;
    const tall = (3 + 7 * rnd(x, 71)) * Math.min(1, Math.abs(x - 64) / 50) * (1 - 0.5 * hurt);
    const lean = (rnd(x, 72) - 0.5) * 3 + 0.6 * Math.sin(t * 1.1 + x * 0.3) + hurt * 2 * (rnd(x, 73) - 0.5);
    for (let j = 0; j < tall; j++) put(x + lean * (j / tall) ** 2, N - 1 - j, blade + (rnd(x, 74) > 0.6 ? 0.1 : 0));
  }
  FLOWERS.forEach(([foot, high, lean, kind, when], n) => {
    const fade = ramp(when, when + 0.5, hurt);
    const side = foot < 64 ? 1 : -1;
    const tall = high * (1 - 0.1 * fade);
    const wind = 0.05 * Math.sin(t * 0.9 + n * 1.7) * (1 - 0.5 * fade);
    let x = foot;
    let y = N - 1;
    // La tige se courbe par le haut, jusqu'à laisser pendre la tête.
    for (let j = 0; j < tall; j++) {
      const q = j / tall;
      const angle = lean + wind * q * 2 + side * fade * 2.75 * q ** 3.2;
      put(x, y, stem);
      if (q < 0.45 && high > 18) put(x + 1, y, stem + 0.08);
      for (const [at, dir] of [[0.28, 1], [0.48, -1]]) {
        if (high <= 15 || j !== Math.floor(at * tall)) continue;
        for (let l = 1; l < 5; l++) {
          const drop = y - l * (0.8 - 1.5 * fade);
          put(x + dir * l, drop - 0.5, stem + 0.06);
          if (l > 1 && l < 4) put(x + dir * l, drop + 0.5, stem + 0.14);
        }
      }
      x += Math.sin(angle);
      y -= Math.cos(angle);
    }
    const head = fade < 0.3 ? OPEN[kind] : fade < 0.62 ? HANGING : fade < 0.94 ? FADED : DRY;
    const up = fade < 0.3 ? (kind === 1 ? head.length - 1 : head.length >> 1) : 0;
    const petal = lit(mix(1, 0.62, fade), 0.52);
    const shade = lit(mix(0.68, 0.4, fade), 0.34);
    const heart = lit(mix(0.2, 0.14, fade), 0.05);
    head.forEach((line, b) => {
      for (let a = 0; a < line.length; a++) {
        if (line[a] !== '.') put(Math.round(x) + a - (line.length >> 1), Math.round(y) + b - up, line[a] === 'W' ? petal : line[a] === 'g' ? shade : heart);
      }
    });
    // Un pétale se détache de temps en temps ; quelques-uns restent au pied.
    if (fade > 0.25 && fade < 0.97) {
      const fall = (t * 0.22 + rnd(n, 80)) % 1;
      const swing = Math.sin(fall * 9 + n);
      const py = y + 4 + fall * (N - y);
      if (py < N - 1) {
        put(x + 3 * swing + side * fall * 5, py, petal);
        put(x + 3 * swing + side * fall * 5 + 1, py + (swing > 0 ? 0 : 1), shade);
      }
    }
    if (fade > 0.6) {
      for (let i = 0; i < 3; i++) {
        const px = foot + side * (2 + 9 * rnd(n, 81 + i));
        const py = N - 1 - Math.floor(3 * rnd(n, 85 + i));
        put(px, py, shade + 0.14);
        put(px + 1, py, shade);
      }
    }
  });

  const out = new Uint8Array(N * N);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(clamp(tone[i]) * (TONES - 1));
  return out;
}
