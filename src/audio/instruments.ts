/**
 * Instruments et bruitages d'HÉLIOS, calculés par le jeu lui-même : aucun fichier son.
 * Chaque fonction rend une note ou un bruit (mono) à la fréquence d'échantillonnage donnée.
 */
export type Pcm = Float32Array<ArrayBuffer>;
const TAU = Math.PI * 2;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Hasard reproductible : un même bruitage sonne pareil d'une partie à l'autre. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const make = (sr: number, s: number): Pcm => new Float32Array(Math.ceil(sr * s));

function normalize(x: Pcm, peak = 0.9): Pcm {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

function fadeEnd(x: Pcm, sr: number, s = 0.02): Pcm {
  const n = Math.min(x.length, Math.floor(sr * s));
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
  return x;
}

/** Ajoute une sinusoïde amortie (récurrence, sans Math.sin par échantillon). */
function ring(x: Pcm, sr: number, f: number, amp: number, t60: number, at = 0, phase = 0): void {
  if (f >= sr * 0.45) return;
  const r = 0.001 ** (1 / (t60 * sr));
  const c = 2 * r * Math.cos((TAU * f) / sr);
  let y1 = amp * Math.sin(phase - (TAU * f) / sr) / r;
  let y2 = amp * Math.sin(phase - (2 * TAU * f) / sr) / (r * r);
  const start = Math.floor(at * sr);
  const end = Math.min(x.length, start + Math.ceil(t60 * sr * 1.3));
  for (let i = start; i < end; i++) {
    const y = c * y1 - r * r * y2;
    x[i] += y;
    y2 = y1;
    y1 = y;
  }
}

/** Filtre biquad appliqué sur place. */
function biquad(x: Pcm, sr: number, type: 'lp' | 'hp' | 'bp', f: number, q = 0.707): Pcm {
  const w = (TAU * Math.min(f, sr * 0.45)) / sr;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al;
  const [b0, b1, b2] = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : type === 'hp' ? [(1 + cs) / 2, -1 - cs, (1 + cs) / 2] : [al, 0, -al];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = (b0 * v + b1 * x1 + b2 * x2 + 2 * cs * y1 - (1 - al) * y2) / a0;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

/** Bouffée de bruit filtrée, ajoutée à x : attaque `a`, chute `d` (secondes). */
function puff(x: Pcm, sr: number, r: () => number, o: { at?: number; a?: number; d: number; amp: number; hp?: number; lp?: number }): void {
  const n = make(sr, (o.a ?? 0.001) + o.d * 5);
  for (let i = 0; i < n.length; i++) {
    const t = i / sr;
    const a = o.a ?? 0.001;
    n[i] = (r() * 2 - 1) * (t < a ? t / a : Math.exp(-(t - a) / o.d));
  }
  if (o.lp) biquad(n, sr, 'lp', o.lp);
  if (o.hp) biquad(n, sr, 'hp', o.hp);
  const s = Math.floor((o.at ?? 0) * sr);
  for (let i = 0; i < n.length && s + i < x.length; i++) x[s + i] += n[i] * o.amp;
}

/** Coup grave : la hauteur tombe de f0 à f1. */
function thud(x: Pcm, sr: number, f0: number, f1: number, d: number, amp: number, at = 0): void {
  let p = 0;
  const s = Math.floor(at * sr);
  for (let i = s; i < x.length; i++) {
    const t = (i - s) / sr;
    if (t > d * 7) break;
    p += (f1 + (f0 - f1) * Math.exp(-t / 0.025)) / sr;
    x[i] += Math.sin(TAU * p) * Math.exp(-t / d) * amp * Math.min(1, t / 0.002);
  }
}

/** Glissement de hauteur entretenu. */
function glide(x: Pcm, sr: number, at: number, dur: number, f0: number, f1: number, amp: number, harm = 1): void {
  let p = 0;
  const s = Math.floor(at * sr);
  const n = Math.floor(dur * sr);
  for (let i = 0; i < n && s + i < x.length; i++) {
    const u = i / n;
    p += (f0 * (f1 / f0) ** u) / sr;
    let v = 0;
    for (let h = 1; h <= harm; h++) v += Math.sin(TAU * p * h) / h;
    x[s + i] += v * amp * Math.min(1, u * 12) * Math.min(1, (1 - u) * 6);
  }
}

function mix(x: Pcm, sr: number, y: Pcm, at: number, amp: number): void {
  const s = Math.floor(at * sr);
  for (let i = 0; i < y.length && s + i < x.length; i++) x[s + i] += y[i] * amp;
}

/* ---- Tables d'onde : cordes, voix, séquenceur ---- */
const TABLE = 2048;
function table(harm: number, amp: (h: number) => number): Pcm {
  const t = new Float32Array(TABLE + 1);
  const r = rng(harm * 7 + 3);
  for (let h = 1; h <= harm; h++) {
    const a = amp(h);
    const p = r() * TAU;
    if (a > 0.0005) for (let i = 0; i <= TABLE; i++) t[i] += a * Math.sin((TAU * h * i) / TABLE + p);
  }
  return normalize(t, 1);
}
const bell = (f: number, c: number, w: number) => Math.exp(-(((f - c) / w) ** 2));
const VOWELS: Record<string, [number, number, number]> = { a: [750, 1200, 2600], o: [430, 820, 2500], u: [320, 700, 2300], e: [420, 1950, 2600], i: [290, 2200, 2950] };
const vowel = (f0: number, v: string, sr: number) => {
  const [a, b, c] = VOWELS[v];
  return table(Math.min(60, Math.floor((sr * 0.4) / f0)), (h) => (bell(h * f0, a, 110) + 0.55 * bell(h * f0, b, 130) + 0.25 * bell(h * f0, c, 200) + 0.03) / h ** 0.35);
};

function reed(sr: number, dur: number, f: number, tabs: Pcm[], o: { voices: number; spread: number; vib: number; vibHz: number; a: number; rel: number; breath?: number; seed: number }): Pcm {
  const x = make(sr, dur);
  const r = rng(o.seed);
  for (let v = 0; v < o.voices; v++) {
    const det = 2 ** (((o.voices > 1 ? (v / (o.voices - 1) - 0.5) * 2 : 0) * o.spread) / 1200);
    let p = r();
    const vp = r() * TAU;
    const vh = o.vibHz * (0.9 + r() * 0.2);
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      p += (f * det * (1 + o.vib * Math.min(1, t / 0.6) * Math.sin(TAU * vh * t + vp))) / sr;
      const q = (p - Math.floor(p)) * TABLE;
      const k = q | 0;
      const m = Math.min(tabs.length - 1.0001, (t / dur) * (tabs.length - 1) * 1.6);
      const A = tabs[m | 0];
      const B = tabs[Math.min(tabs.length - 1, (m | 0) + 1)];
      const g = m - (m | 0);
      x[i] += (A[k] + (A[k + 1] - A[k]) * (q - k)) * (1 - g) + (B[k] + (B[k + 1] - B[k]) * (q - k)) * g;
    }
  }
  if (o.breath) {
    const n = make(sr, dur);
    for (let i = 0; i < n.length; i++) n[i] = (r() * 2 - 1) * o.breath * o.voices;
    biquad(n, sr, 'bp', 1800, 0.6);
    for (let i = 0; i < x.length; i++) x[i] += n[i];
  }
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    x[i] *= Math.sin((Math.min(1, t / o.a) * Math.PI) / 2) ** 2 * Math.min(1, (dur - t) / o.rel);
  }
  return normalize(x);
}

/* ---- L'orchestre de la fin 1 ---- */
/** Une onde périodique dont on choisit chaque harmonique ; la phase change avec `seed`, pour que deux archets ne se ressemblent pas. */
function wave(harm: number, amp: (h: number) => number, seed: number): Pcm {
  const t = new Float32Array(TABLE + 1);
  const r = rng(seed);
  for (let h = 1; h <= harm; h++) {
    const a = amp(h);
    const p = r() * TAU;
    if (a < 0.0004) continue;
    // Une table de sinus par récurrence : le calcul reste court.
    const c = 2 * Math.cos((TAU * h) / TABLE);
    let y1 = Math.sin(p - (TAU * h) / TABLE), y2 = Math.sin(p - (2 * TAU * h) / TABLE);
    for (let i = 0; i <= TABLE; i++) { const y = c * y1 - y2; t[i] += a * y; y2 = y1; y1 = y; }
  }
  let e = 0;
  for (const v of t) e += v * v;
  const k = Math.sqrt(TABLE / e);
  for (let i = 0; i <= TABLE; i++) t[i] *= k;
  return t;
}

interface Players {
  dur: number; voices: number;
  /** Écart de justesse entre les musiciens, en cents. */
  spread: number;
  /** Attaque, extinction naturelle à la fin de la note. */
  a: number; rel: number;
  vib: number; vibHz: number;
  /** Du timbre sombre (0) au timbre éclatant (1), au fil de la note. */
  glow(t: number): number;
  /** Volume au fil de la note, une fois l'attaque passée. */
  hold?(t: number): number;
  /** Spectre : harmonique h, à la fréquence hf, pour un éclat donné. */
  tone(h: number, hf: number, bright: number): number;
  /** Souffle ou crin de l'archet : quantité, fréquence. */
  air?: [number, number];
  /** Ils n'attaquent pas ensemble : retard au plus, en secondes. */
  loose?: number;
}
/** Un pupitre : plusieurs musiciens, chacun sa justesse, son vibrato et son départ. */
function players(sr: number, m: number, seed: number, o: Players): Pcm {
  const f = hz(m);
  const x = make(sr, o.dur);
  const H = Math.min(64, Math.floor((sr * 0.4) / f));
  const LV = 4;
  const sets = [0, 1, 2].map((s) => Array.from({ length: LV }, (_, l) => wave(H, (h) => o.tone(h, h * f, l / (LV - 1)), seed + s * 31)));
  const r = rng(seed * 17 + m);
  const CR = 32; // le vibrato et le timbre se règlent toutes les 32 valeurs
  for (let v = 0; v < o.voices; v++) {
    const tabs = sets[v % 3];
    const cents = (o.voices > 1 ? (v / (o.voices - 1) - 0.5) * 2 * o.spread : 0) + (r() - 0.5) * o.spread * 0.6;
    const late = r() * (o.loose ?? 0);
    const vh = o.vibHz * (0.88 + r() * 0.24), vp = r() * TAU, vd = o.vib * (0.7 + r() * 0.6);
    const dh = 0.25 + r() * 0.5, dp = r() * TAU;
    const at = o.a * (0.85 + r() * 0.4);
    let p = r();
    for (let i = Math.floor(late * sr); i < x.length; i += CR) {
      const t = i / sr - late;
      const k = (cents + 3 * Math.sin(TAU * dh * t + dp)) / 1200 + vd * Math.min(1, Math.max(0, (t - 0.12) / 0.45)) * Math.sin(TAU * vh * t + vp);
      const inc = (f * 2 ** k * TABLE) / sr;
      const g = Math.min(LV - 1.001, Math.max(0, o.glow(t)) * (LV - 1));
      const A = tabs[g | 0], B = tabs[(g | 0) + 1], u = g - (g | 0);
      const e0 = Math.sin((Math.min(1, t / at) * Math.PI) / 2) ** 2;
      const e1 = Math.sin((Math.min(1, (t + CR / sr) / at) * Math.PI) / 2) ** 2;
      const n = Math.min(CR, x.length - i);
      for (let j = 0; j < n; j++) {
        p += inc;
        if (p >= TABLE) p -= TABLE;
        const q = p | 0;
        const w = p - q;
        x[i + j] += ((A[q] + (A[q + 1] - A[q]) * w) * (1 - u) + (B[q] + (B[q + 1] - B[q]) * w) * u) * (e0 + ((e1 - e0) * j) / CR);
      }
    }
  }
  if (o.air) {
    const n = make(sr, o.dur);
    for (let i = 0; i < n.length; i++) n[i] = (r() * 2 - 1) * o.air[0] * Math.sqrt(o.voices) * 3;
    biquad(n, sr, 'bp', o.air[1], 0.7);
    for (let i = 0; i < x.length; i++) x[i] += n[i] * Math.min(1, i / sr / o.a);
  }
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    x[i] *= (o.hold ? o.hold(t) : 1) * Math.min(1, (o.dur - t) / o.rel);
  }
  return normalize(x);
}
/** La caisse des instruments à archet : les mêmes bosses pour toutes les notes, plus basses pour les grands. */
const body = (m: number) => {
  const k = m >= 60 ? 1 : m >= 48 ? 0.72 : 0.45; // violons, altos, violoncelles et contrebasses
  return (f: number) => 0.3 + 0.9 * bell(f, 290 * k, 70 * k) + 1.1 * bell(f, 480 * k, 120 * k) + 0.6 * bell(f, 1000 * k, 320 * k) + 0.75 * bell(f, 2500 * k, 900 * k);
};
const bowed = (m: number) => { const b = body(m); return (h: number, f: number, br: number) => (b(f) / h ** 0.95) * Math.exp(-f / (1500 + 3800 * br)); };
const blown = (peak: number, wide: number, dark: number, lit: number) => (h: number, f: number, br: number) => (0.22 + bell(f, peak, wide)) * h ** (-0.35) * Math.exp(-f / (dark + (lit - dark) * br));

/* ---- Version 2 : puces 8 bits et synthés analogiques ---- */
/**
 * La rondeur, de 0 (le son brut) à 1 : ce qui reste d'une harmonique à la fréquence `f`, pour une note à la fréquence `f0`.
 * La limite suit la hauteur de la note : une note aiguë garde son fondamental, elle change de grain sans disparaître.
 */
function mellow(f: number, f0: number, soft: number): number {
  if (!soft) return 1;
  const lid = Math.max(20000 * (700 / 20000) ** soft, f0 * 24 * (1.2 / 24) ** soft);
  return (1 + (f / lid) ** 2) ** -1.5;
}

/** Onde carrée d'une puce 8 bits : volume sur seize crans, vibrato tardif, le tout rafraîchi soixante fois par seconde. */
function chip(sr: number, m: number, duty: number, dur: number, decay: number, soft = 0, arp: number[] = [0]): Pcm {
  const x = make(sr, dur);
  const rise = 30 + 0.01 * sr * soft; // l'attaque : un claquement, puis un souffle
  const tabs = arp.map((a) => {
    const t = new Float32Array(TABLE + 1);
    const H = Math.min(70, Math.floor((sr * 0.42) / hz(m + a)));
    for (let h = 1; h <= H; h++) { const k = (Math.sin(Math.PI * h * duty) / h) * mellow(h * hz(m + a), hz(m + a), soft); for (let i = 0; i <= TABLE; i++) t[i] += k * Math.cos((TAU * h * i) / TABLE); }
    return normalize(t, 1);
  });
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    const frame = Math.floor(t * 60);
    const k = arp.length > 1 ? Math.floor(frame / 2) % arp.length : 0;
    const vib = t > 0.28 ? Math.round(Math.sin(frame * 0.62) * 2) / 2 * 0.006 : 0;
    p += (hz(m + arp[k]) * (1 + vib)) / sr;
    const step = Math.ceil(15 * Math.exp(-frame / 60 / decay)) / 15;
    x[i] = tabs[k][Math.floor((p % 1) * TABLE)] * (step + (Math.exp(-t / decay) - step) * soft) * Math.min(1, i / rise);
  }
  return fadeEnd(normalize(x), sr, 0.03);
}

/** Synthé analogique : dents de scie désaccordées dans un filtre résonant qui s'ouvre et se referme. */
function analog(sr: number, m: number, o: { dur: number; voices: number; spread: number; cut: [number, number, number]; fd: number; q: number; a: number; d: number; sus: number; rel: number; sub?: number; drive?: number; vib?: number; swell?: boolean }, soft = 0): Pcm {
  const x = make(sr, o.dur);
  const f = hz(m);
  const r = rng(m * 13 + o.voices);
  const ph = Array.from({ length: o.voices }, () => r());
  const inc = ph.map((_, v) => (f * 2 ** ((o.voices > 1 ? (v / (o.voices - 1) - 0.5) * 2 * o.spread : 0) / 1200)) / sr);
  const lfo = ph.map(() => [0.15 + r() * 0.5, r() * TAU]);
  const drift = ph.map(() => 1);
  let sp = 0, lo = 0, bd = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
  const [c0, c1, c2] = soft ? o.cut.map((c) => Math.max(c * 0.2 ** soft, Math.min(c, f * (1.7 - 0.7 * soft)))) : o.cut;
  const q = o.q + (0.7 - o.q) * soft;
  const drive = 1 + ((o.drive ?? 1) - 1) * (1 - soft);
  const rise = o.a + 0.008 * soft;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    let s = 0;
    const vb = o.vib ? 1 + o.vib * Math.min(1, Math.max(0, (t - 0.25) / 0.5)) * Math.sin(TAU * 5.3 * t) : 1;
    for (let v = 0; v < o.voices; v++) {
      const dt = inc[v] * vb * drift[v];
      let p = ph[v] + dt;
      if (p >= 1) p -= 1;
      ph[v] = p;
      let y = 2 * p - 1;
      if (p < dt) { const u = p / dt; y -= u + u - u * u - 1; } else if (p > 1 - dt) { const u = (p - 1) / dt; y -= u * u + u + u + 1; }
      s += y;
    }
    s /= Math.sqrt(o.voices);
    if (o.sub) { sp += f / sr; s += o.sub * Math.sin(TAU * sp); }
    if (i % 16 === 0) {
      for (let v = 0; v < o.voices; v++) drift[v] = 1 + 0.0012 * Math.sin(lfo[v][0] * TAU * t + lfo[v][1]);
      const e = o.swell ? c0 + (c1 - c0) * Math.sin(Math.min(1, t / o.dur) * Math.PI) ** 2 : t < 0.006 ? c0 + (c1 - c0) * (t / 0.006) : c2 + (c1 - c2) * Math.exp(-t / o.fd);
      g = Math.tan((Math.PI * Math.min(e, sr * 0.4)) / sr);
      a1 = 1 / (1 + g * (g + 1 / q)); a2 = g * a1; a3 = g * a2;
    }
    const v3 = s * 0.5 - lo;
    const v1 = a1 * bd + a2 * v3;
    const v2 = lo + a2 * bd + a3 * v3;
    bd = Math.tanh(2 * v1 - bd); lo = 2 * v2 - lo;
    const env = (t < rise ? t / rise : o.sus + (1 - o.sus) * Math.exp(-(t - rise) / o.d)) * Math.min(1, (o.dur - t) / o.rel);
    x[i] = Math.tanh(v2 * drive) * env;
  }
  return normalize(x);
}

/** Échantillonneur de 1983 : peu de points, peu de bits. */
function crush(x: Pcm, sr: number, rate: number, bits: number): Pcm {
  const hold = sr / rate;
  const q = 2 ** (bits - 1);
  let v = 0, n = 0;
  for (let i = 0; i < x.length; i++) { if (i >= n) { v = Math.round(x[i] * q) / q; n += hold; } x[i] = v; }
  return x;
}

/* ---- Instruments (hauteur MIDI) ---- */
export const INSTRUMENTS = {
  /** Vieux piano droit, feutre baissé : la maison, les humains. */
  piano(sr: number, m: number): Pcm {
    const f = hz(m);
    const x = make(sr, Math.min(5.5, 3 + (80 - m) / 16));
    const r = rng(m);
    const T = 9 * 2 ** (-(m - 40) / 17);
    for (let n = 1; n <= 16; n++) {
      const fn = f * n * Math.sqrt(1 + 0.00035 * n * n * 2 ** ((m - 60) / 14));
      const amp = (Math.abs(Math.sin(n * Math.PI * 0.12)) / n) * Math.exp(-fn / 2200);
      const t60 = T / (1 + 0.32 * (n - 1));
      const d = 1 + (0.25 + r() * 0.35) / 1200;
      const p = r() * 0.6;
      ring(x, sr, fn, amp * 0.62, t60 * 0.55, 0, p);
      ring(x, sr, fn * d, amp * 0.38, t60 * 1.5, 0, p);
    }
    const at = Math.floor(sr * 0.006);
    for (let i = 0; i < at; i++) x[i] *= Math.sin((i / at) * Math.PI / 2) ** 2;
    normalize(x, 0.86);
    puff(x, sr, r, { d: 0.018, amp: 0.16, lp: 900, hp: 90 });
    puff(x, sr, r, { d: 0.05, amp: 0.05, lp: 260 });
    return fadeEnd(x, sr, 0.3);
  },
  /** Corde pincée, sèche : les plumes au travail. */
  pluck(sr: number, m: number): Pcm {
    const x = make(sr, 1.6);
    const r = rng(m + 500);
    const f = hz(m);
    const N = sr / f - 0.5;
    const n = Math.floor(N);
    const fr = N - n;
    const d = new Float32Array(n + 2);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    for (let k = 0; k < 3; k++) for (let i = 1; i < d.length; i++) d[i] = d[i] * 0.45 + d[i - 1] * 0.55;
    let last = 0;
    for (let i = 0, k = 0; i < x.length; i++, k = (k + 1) % (n + 1)) {
      const a = d[k];
      const b = d[(k + 1) % (n + 1)];
      const y = b + (a - b) * fr;
      const w = 0.5 * (y + last) * 0.9955;
      last = y;
      d[k] = w;
      x[i] = y;
    }
    biquad(x, sr, 'hp', 90);
    return fadeEnd(normalize(x), sr, 0.2);
  },
  /** Violoncelles : l'émotion que les machines n'ont pas. */
  cello(sr: number, m: number): Pcm {
    const f = hz(m);
    const t = table(Math.min(40, Math.floor((sr * 0.35) / f)), (h) => (1 / h ** 1.15) * (0.35 + bell(h * f, 260, 130) + 0.8 * bell(h * f, 620, 260) + 0.35 * bell(h * f, 1500, 500)) * Math.exp((-h * f) / 3200));
    return reed(sr, 4.5, f, [t], { voices: 3, spread: 5, vib: 0.0035, vibHz: 5.2, a: 0.28, rel: 1.2, breath: 0.02, seed: m + 90 });
  },
  /** Une machine qui apprend à chanter : la voix des IA. */
  vox(sr: number, m: number): Pcm {
    const f = hz(m);
    return reed(sr, 4, f, [vowel(f, 'u', sr), vowel(f, 'a', sr), vowel(f, 'o', sr)], { voices: 3, spread: 7, vib: 0.004, vibHz: 4.6, a: 0.35, rel: 1.4, breath: 0.05, seed: m + 11 });
  },
  /** Une syllabe : les IA se parlent. */
  syl(sr: number, m: number): Pcm {
    const f = hz(m);
    const v = 'aoeiu';
    const r = rng(m * 31);
    const a = v[Math.floor(r() * 5)];
    const b = v[Math.floor(r() * 5)];
    return reed(sr, 0.42, f, [vowel(f, a, sr), vowel(f, b, sr)], { voices: 1, spread: 0, vib: 0, vibHz: 1, a: 0.02, rel: 0.2, breath: 0.05, seed: m });
  },
  /** Note de verre, exacte, sans souffle : Verbatim puis HÉLIOS. */
  glass(sr: number, m: number): Pcm {
    const f = hz(m);
    const x = make(sr, 1.8);
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      const y = Math.sin(TAU * f * t + 1.3 * Math.exp(-t / 0.12) * Math.sin(TAU * f * 3 * t) + 0.25 * Math.exp(-t / 0.5) * Math.sin(TAU * f * 7 * t));
      x[i] = Math.round(y * Math.exp(-t / 0.42) * 40) / 40 * Math.min(1, t / 0.003);
    }
    biquad(x, sr, 'lp', 5200);
    return fadeEnd(normalize(x), sr, 0.4);
  },
  /** Impulsion de séquenceur : le calcul. */
  seq(sr: number, m: number, soft = 0): Pcm {
    const f = hz(m);
    const a = table(24, (h) => (Math.exp(-h / 9) / h ** 0.6) * mellow(h * f, f, soft));
    const b = table(24, (h) => (Math.exp(-h / 2.2) / h) * mellow(h * f, f, soft));
    const x = make(sr, 0.32);
    let p = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      p += f / sr;
      const k = Math.floor((p % 1) * TABLE);
      const g = Math.exp(-t / 0.045);
      x[i] = (a[k] * g + b[k] * (1 - g)) * Math.exp(-t / 0.085) * Math.min(1, t / (0.002 + 0.006 * soft));
    }
    return fadeEnd(normalize(x), sr, 0.05);
  },
  /** Basse des serveurs. */
  bass(sr: number, m: number): Pcm {
    const f = hz(m);
    const x = make(sr, 1.4);
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      const s = Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2 * t) * Math.exp(-t / 0.3) + 0.3 * Math.sin(TAU * f * 3 * t) * Math.exp(-t / 0.12) + 0.12 * Math.sin(TAU * f * 5 * t) * Math.exp(-t / 0.06);
      x[i] = Math.tanh(s * 1.4) * Math.min(1, t / 0.006) * Math.exp(-t / 0.55);
    }
    return fadeEnd(normalize(x), sr, 0.2);
  },
  /* version 2 */
  /** Première voix de Verbatim : un seul canal carré. */
  chip(sr: number, m: number, soft = 0): Pcm { return chip(sr, m, 0.25, 0.9, 0.3, soft); },
  /** Créneau étroit, nasillard : le calcul, les codes, les alarmes. */
  thin(sr: number, m: number, soft = 0): Pcm { return chip(sr, m, 0.125, 0.22, 0.09, soft); },
  /** Tenue carrée, qui chante. */
  hold(sr: number, m: number, soft = 0): Pcm { return chip(sr, m, 0.5, 2.6, 2.4, soft); },
  /** Un accord entier sur un seul canal, note après note, trente fois par seconde. */
  arpMin(sr: number, m: number, soft = 0): Pcm { return chip(sr, m, 0.25, 0.5, 0.2, soft, [0, 3, 7, 12]); },
  arpMaj(sr: number, m: number, soft = 0): Pcm { return chip(sr, m, 0.25, 0.5, 0.2, soft, [0, 4, 7, 12]); },
  /** Triangle à seize marches : la basse des consoles. */
  tri(sr: number, m: number): Pcm {
    const x = make(sr, 0.7);
    const f = hz(m);
    for (let i = 0; i < x.length; i++) { const p = (i * f / sr) % 1; x[i] = (Math.round((p < 0.5 ? 4 * p - 1 : 3 - 4 * p) * 7.5) / 7.5) * Math.min(1, i / 60); }
    biquad(x, sr, 'lp', 5000);
    return fadeEnd(normalize(x), sr, 0.05);
  },
  /** Basse analogique qui pulse, filtre fermé puis ouvert. */
  abass(sr: number, m: number): Pcm { return analog(sr, m, { dur: 0.6, voices: 2, spread: 7, cut: [180, 620, 160], fd: 0.07, q: 2.6, a: 0.002, d: 0.22, sus: 0.25, rel: 0.05, sub: 0.35, drive: 2.2 }); },
  abassOpen(sr: number, m: number, soft = 0): Pcm { return analog(sr, m, { dur: 0.6, voices: 2, spread: 9, cut: [500, 3400, 420], fd: 0.085, q: 3.2, a: 0.002, d: 0.24, sus: 0.3, rel: 0.05, sub: 0.3, drive: 2.4 }, soft * 0.5); },
  /** Nappe large, désaccordée, qui respire. */
  juno(sr: number, m: number): Pcm { return analog(sr, m, { dur: 4.6, voices: 5, spread: 13, cut: [420, 2100, 420], fd: 1, q: 0.9, a: 0.5, d: 9, sus: 0.8, rel: 1.2, swell: true }); },
  /** Le grand thème des machines. */
  lead(sr: number, m: number, soft = 0): Pcm { return analog(sr, m, { dur: 3, voices: 3, spread: 9, cut: [700, 4200, 1500], fd: 0.5, q: 1.5, a: 0.018, d: 1.6, sus: 0.6, rel: 0.7, vib: 0.005, drive: 1.5 }, soft); },
  /** Cuivres de synthé, brefs. */
  brass(sr: number, m: number, soft = 0): Pcm { return analog(sr, m, { dur: 0.75, voices: 4, spread: 11, cut: [300, 3000, 700], fd: 0.16, q: 1.1, a: 0.012, d: 0.3, sus: 0.35, rel: 0.25, drive: 1.6 }, soft); },
  /** Les IA parlent, version puce de synthèse vocale. */
  talk(sr: number, m: number, soft = 0): Pcm { return fadeEnd(biquad(biquad(crush(INSTRUMENTS.syl(sr, m), sr, 7350 * 3 ** soft, 5 + 4 * soft), sr, 'lp', 4200 * 0.3 ** soft), sr, 'lp', 16000 * 0.09 ** soft), sr, 0.03); },
  /* L'orchestre. */
  /** Les cordes, archets tenus : seize musiciens dans l'aigu, dix dans le grave. */
  strings(sr: number, m: number): Pcm {
    return players(sr, m, 300, { dur: 4.4, voices: m >= 60 ? 14 : 9, spread: 11, a: 0.085, rel: 0.9, vib: 0.0034, vibHz: 5.7, loose: 0.03, air: [0.012, 3800], glow: (t) => 0.45 + 0.35 * Math.min(1, t / 0.35), hold: (t) => 0.82 + 0.18 * Math.min(1, t / 0.4), tone: bowed(m) });
  },
  /** Quatre cors : ronds, et cuivrés quand ils poussent. */
  horns(sr: number, m: number): Pcm {
    return players(sr, m, 380, { dur: 3.8, voices: 4, spread: 6, a: 0.055, rel: 0.7, vib: 0.0008, vibHz: 4.8, loose: 0.018, air: [0.006, 1200], glow: (t) => (t < 0.09 ? (t / 0.09) * 0.7 : 0.45 + 0.25 * Math.exp(-(t - 0.09) / 0.3)), tone: blown(430, 330, 420, 1500) });
  },
  /** Jeu de timbres : la lumière sur le dessus de l'orchestre. */
  bells(sr: number, m: number): Pcm {
    const f = hz(m);
    const x = make(sr, 2.6);
    ([[1, 1, 2.2], [2.756, 0.42, 0.9], [5.404, 0.2, 0.35], [8.933, 0.08, 0.15]] as const).forEach(([k, a, d]) => ring(x, sr, f * k, a, d));
    return fadeEnd(normalize(x), sr, 0.3);
  },
  /** Une lame frappée une fois : le « ding » qui signale un nouveau modèle. */
  ding(sr: number, m: number): Pcm {
    const f = hz(m);
    const x = make(sr, 2.2);
    ([[1, 1, 1.9], [2.756, 0.2, 0.5], [5.404, 0.07, 0.12]] as const).forEach(([k, a, d]) => ring(x, sr, f * k, a, d));
    puff(x, sr, rng(m), { d: 0.004, amp: 0.25, hp: 1200, lp: 5000 });
    return fadeEnd(normalize(x), sr, 0.4);
  },
};
export type Instrument = keyof typeof INSTRUMENTS;

/* ---- Bruits, sans hauteur jouée ---- */
type Noise = (sr: number, soft?: number) => Pcm;
const noise = (s: number, seed: number, f: (x: Pcm, sr: number, r: () => number, soft: number) => void, peak = 0.9): Noise => (sr, soft = 0) => {
  const x = make(sr, s);
  f(x, sr, rng(seed), soft);
  return fadeEnd(normalize(x, peak), sr, Math.min(0.1, s / 5));
};
const metal = (x: Pcm, sr: number, f: number, amp: number, d: number, at = 0) =>
  [1, 1.51, 2.27, 2.93, 4.18, 5.43].forEach((k, i) => ring(x, sr, f * k, (amp / (1 + i * 0.6)) * (i % 2 ? -1 : 1), d / (1 + i * 0.5), at));
const typebar = (x: Pcm, sr: number, r: () => number, at: number, amp: number) => {
  puff(x, sr, r, { at, d: 0.004, amp, hp: 1400, lp: 7000 });
  puff(x, sr, r, { at: at + 0.004, d: 0.012, amp: amp * 0.7, lp: 700, hp: 150 });
  metal(x, sr, 1720, amp * 0.09, 0.07, at);
};

/** Le bruit d'une puce 8 bits : une valeur au hasard toutes les `every` mesures du son. */
const static8 = (x: Pcm, sr: number, r: () => number, every: number, d: number, soft: number) => {
  let v = 0;
  for (let i = 0; i < x.length; i++) { if (i % every === 0) v = r() < 0.5 ? -1 : 1; x[i] = v * Math.ceil(15 * Math.exp(-i / sr / d)) / 15 * Math.min(1, i / (1 + 0.004 * sr * soft)); }
  if (soft) biquad(x, sr, 'lp', 12000 * 0.1 ** soft, 0.6);
};
/** Une cymbale adoucie devient un balai : le souffle descend, l'attaque se fond. */
const brush = (soft: number) => (soft ? { a: 0.001 + 0.005 * soft, lp: 16000 * 0.2 ** soft } : {});

export const NOISES: Record<string, Noise> = {
  /* percussions de la musique */
  press: noise(0.7, 1, (x, sr, r) => {
    thud(x, sr, 120, 47, 0.12, 1);
    puff(x, sr, r, { d: 0.012, amp: 0.7, lp: 1500 });
    metal(x, sr, 210, 0.1, 0.3, 0.004);
  }),
  pulse: noise(0.5, 2, (x, sr, r) => { thud(x, sr, 140, 44, 0.13, 1); puff(x, sr, r, { d: 0.003, amp: 0.25, hp: 900 }); }),
  clack: noise(0.3, 3, (x, sr, r) => {
    puff(x, sr, r, { d: 0.02, amp: 0.9, hp: 500, lp: 4200 });
    puff(x, sr, r, { at: 0.028, d: 0.03, amp: 0.45, hp: 300, lp: 2600 });
    metal(x, sr, 640, 0.16, 0.16);
  }),
  tick: noise(0.09, 4, (x, sr, r) => typebar(x, sr, r, 0, 1)),
  tick2: noise(0.09, 5, (x, sr, r) => typebar(x, sr, r, 0, 1)),
  tick3: noise(0.09, 6, (x, sr, r) => typebar(x, sr, r, 0, 1)),
  hat: noise(0.06, 7, (x, sr, r) => puff(x, sr, r, { d: 0.008, amp: 1, hp: 6500 })),
  ting: noise(1.8, 8, (x, sr) => [[2093, 1, 1.6], [2099, 0.5, 1.2], [5650, 0.3, 0.6], [9800, 0.12, 0.2]].forEach(([f, a, d]) => ring(x, sr, f, a, d))),
  paper: noise(0.45, 9, (x, sr, r) => { puff(x, sr, r, { a: 0.09, d: 0.045, amp: 1, hp: 1500, lp: 6500 }); puff(x, sr, r, { at: 0.16, a: 0.03, d: 0.03, amp: 0.6, hp: 2200 }); }),
  geiger: noise(0.02, 10, (x, sr, r) => puff(x, sr, r, { d: 0.0015, amp: 1, hp: 2500 })),
  heart: noise(0.9, 11, (x, sr) => { thud(x, sr, 70, 42, 0.09, 1); thud(x, sr, 60, 38, 0.11, 0.7, 0.24); }),
  /** Le même cœur, à travers une épaisseur de feutre : plus rond, et assez haut pour s'entendre sur de petites enceintes. */
  coeur: noise(1.1, 13, (x, sr, r) => { thud(x, sr, 170, 66, 0.11, 1); puff(x, sr, r, { a: 0.006, d: 0.06, amp: 1.6, lp: 210 }); thud(x, sr, 140, 58, 0.13, 0.74, 0.26); puff(x, sr, r, { at: 0.26, a: 0.008, d: 0.07, amp: 1.1, lp: 180 }); }),
  boom: noise(3.2, 12, (x, sr, r) => { thud(x, sr, 90, 31, 0.6, 1); puff(x, sr, r, { a: 0.01, d: 0.5, amp: 0.8, lp: 240 }); }),

  /* boîte à rythmes de la version 2 */
  kick80: noise(0.5, 50, (x, sr, r) => { thud(x, sr, 210, 49, 0.14, 1); puff(x, sr, r, { d: 0.003, amp: 0.5, hp: 1200 }); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.8); }),
  snare80: noise(0.5, 51, (x, sr, r, soft) => { // la réverbération coupée net, signature de la décennie
    thud(x, sr, 260, 178, 0.09, 0.7);
    puff(x, sr, r, { a: 0.001 + 0.004 * soft, d: 0.05, amp: 0.8, hp: 1200 * 0.4 ** soft, lp: 9000 * 0.22 ** soft });
    const tail = make(sr, 0.24);
    for (let i = 0; i < tail.length; i++) tail[i] = (r() * 2 - 1) * (1 - 0.45 * (i / tail.length));
    biquad(biquad(tail, sr, 'lp', 5200 * 0.3 ** soft), sr, 'hp', 300);
    for (let i = 0; i < tail.length; i++) x[i] += tail[i] * 0.42 * Math.min(1, (tail.length - i) / (sr * 0.012));
  }),
  hat80: noise(0.07, 52, (x, sr, r, soft) => { puff(x, sr, r, { ...brush(soft), d: 0.012, amp: 1, hp: 7000 * 0.25 ** soft }); [5400, 6630, 8120].forEach((f) => ring(x, sr, f, 0.14 * (1 - soft), 0.04)); }),
  open80: noise(0.3, 53, (x, sr, r, soft) => puff(x, sr, r, { ...brush(soft), d: 0.075, amp: 1, hp: 6500 * 0.25 ** soft })),
  tom80: noise(0.6, 54, (x, sr, r) => { thud(x, sr, 210, 96, 0.17, 1); puff(x, sr, r, { d: 0.05, amp: 0.4, lp: 2600 }); }),
  bit: noise(0.07, 55, (x, sr, r, soft) => static8(x, sr, r, 9, 0.015, soft)),
  bitSnare: noise(0.16, 56, (x, sr, r, soft) => static8(x, sr, r, 22, 0.045, soft)),
  riser: noise(3.6, 57, (x, sr, r) => { for (let k = 0; k < 24; k++) puff(x, sr, r, { at: k * 0.15, a: 0.15, d: 0.04, amp: 0.1 + (k / 24) ** 2, hp: 300 + k * 190, lp: 900 + k * 420 }); }, 0.8),

  /* touches jouées par la musique */
  ecrire: noise(0.16, 20, (x, sr, r) => { typebar(x, sr, r, 0, 1); typebar(x, sr, r, 0.055, 0.35); }),
  vendre: noise(0.35, 24, (x, sr, r) => { ring(x, sr, 3140, 0.5, 0.18); ring(x, sr, 4710, 0.35, 0.12, 0.035); puff(x, sr, r, { d: 0.01, amp: 0.3, hp: 1200, lp: 5000 }); }),

  /* le son de tous les boutons */
  'action-defaut': noise(0.2, 34, (x, sr, r) => { puff(x, sr, r, { d: 0.014, amp: 1, lp: 700 }); ring(x, sr, 155, 0.7, 0.1); }),

  /* les neuf sons spéciaux ; le chiffre 2 : version 2 */
  modele: noise(3, 27, (x, sr, r) => {
    thud(x, sr, 100, 36, 0.35, 1);
    puff(x, sr, r, { d: 0.06, amp: 0.7, lp: 700 });
    metal(x, sr, 131, 0.35, 1.8, 0.01);
    puff(x, sr, r, { at: 0.35, a: 0.4, d: 0.35, amp: 0.4, hp: 2500, lp: 8000 });
  }),
  acheterIA: noise(0.6, 26, (x, sr, r) => { // le même tampon, sans la main
    thud(x, sr, 190, 60, 0.07, 1);
    puff(x, sr, r, { d: 0.002, amp: 0.6, hp: 2000 });
    for (let i = 0; i < 4; i++) ring(x, sr, 1174.66 * [1, 1.25, 1.5, 1.75][i], 0.22, 0.2, 0.06 + i * 0.045);
  }),
  acheterIA2: noise(0.5, 60, (x, sr, r, soft) => { // le tampon, puis l'arpège d'une pièce avalée
    thud(x, sr, 200, 58, 0.07, 1); puff(x, sr, r, { d: 0.003, amp: 0.5, hp: 1500 });
    [74, 81, 86].forEach((m, k) => mix(x, sr, chip(sr, m, 0.25, k === 2 ? 0.3 : 0.06, 0.12, soft), 0.05 + k * 0.05, 0.42));
  }),
  calculer: noise(0.12, 29, (x, sr) => { ring(x, sr, 880, 1, 0.09); ring(x, sr, 2640, 0.25, 0.04); }),
  calculer2: noise(0.09, 61, (x, sr, _, soft) => mix(x, sr, chip(sr, 81, 0.125, 0.08, 0.04, soft), 0, 1)),
  alerte: noise(2.4, 35, (x, sr) => { for (let i = 0; i < 3; i++) { ring(x, sr, 587.33, 0.7, 0.5, i * 0.62); ring(x, sr, 830.6, 0.5, 0.5, i * 0.62); ring(x, sr, 1174.7, 0.12, 0.3, i * 0.62); } }),
  panne: noise(3, 37, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.8, lp: 2500 }); glide(x, sr, 0.03, 2.3, 220, 21, 0.3, 7); puff(x, sr, r, { at: 0.05, a: 0.05, d: 0.5, amp: 0.25, lp: 1200 }); }),
  panne2: noise(3, 64, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.8, lp: 2500 }); const y = make(sr, 2.4); glide(y, sr, 0, 2.3, 293.7, 18, 0.5, 24); mix(x, sr, crush(y, sr, 9000, 5), 0.03, 0.6); }),
  retour: noise(2.2, 38, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.7, lp: 2200 }); glide(x, sr, 0.05, 1.9, 40, 147, 0.28, 6); metal(x, sr, 300, 0.1, 0.4); }),
  retour2: noise(2.2, 65, (x, sr, r, soft) => { puff(x, sr, r, { d: 0.02, amp: 0.7, lp: 2200 }); const y = make(sr, 1.4); glide(y, sr, 0, 1.3, 36, 146.8, 0.5, 20); mix(x, sr, crush(y, sr, 11000, 5), 0.04, 0.5); [74, 78, 81, 86].forEach((m, k) => mix(x, sr, chip(sr, m, 0.25, k === 3 ? 0.5 : 0.09, 0.2, soft), 1.3 + k * 0.08, 0.35)); }),

  boycott: noise(1.6, 39, (x, sr) => { for (let i = 0; i < 9; i++) ring(x, sr, 3140 * 0.9 ** i, 0.5 * 0.8 ** i, 0.14, 0.05 * i * (1 + i * 0.22)); }),
  boycott2: noise(1.7, 63, (x, sr, _, soft) => { for (let i = 0; i < 9; i++) mix(x, sr, chip(sr, 86 - i * 3, 0.25, 0.09, 0.05, soft), 0.05 * i * (1 + i * 0.25), 0.6 * 0.86 ** i); }),
};

/** Les sons qui piquent, et que la rondeur adoucit : ondes carrées, grand synthé, voix de puce, percussions des machines. */
export const SHARP = ['chip', 'thin', 'hold', 'arpMin', 'arpMaj', 'lead', 'brass', 'abassOpen', 'talk', 'seq', 'snare80', 'open80', 'hat80', 'bit', 'bitSnare', 'acheterIA2', 'calculer2', 'retour2', 'boycott2'];

/** L'oreille, par tiers d'octave : seuil d'audition en dB, largeur en barks, et le rapport entre un son du jeu et ce seuil. */
const bark = (f: number) => 13 * Math.atan(0.00076 * f) + 3.5 * Math.atan((f / 7500) ** 2);
const EAR = Array.from({ length: 24 }, (_, i) => {
  const f = 63 * 2 ** (i / 3);
  const k = f / 1000;
  const floor = 3.64 * k ** -0.8 - 6.5 * Math.exp(-0.6 * (k - 3.3) ** 2) + 0.001 * k ** 4;
  return { f, wide: bark(f * 2 ** (1 / 6)) - bark(f / 2 ** (1 / 6)), floor, over: 10 ** ((81 - floor) / 10) };
});
/** L'énergie du premier tiers de seconde dans chaque bande. */
const bands = (x: Pcm, sr: number) => EAR.map(({ f }) => {
  const y = biquad(biquad(x.slice(0, Math.floor(sr * 0.35)), sr, 'bp', f, 3), sr, 'bp', f, 3);
  let e = 0;
  for (const v of y) e += v * v;
  return e / y.length;
});
/** Le volume perçu, d'après Zwicker : chaque bande compte peu à peu, et un son fort couvre les bandes au-dessus de lui. */
function loudness(e: number[], gain: number): number {
  let cover = 0, n = 0;
  EAR.forEach((b, i) => {
    cover = Math.max(e[i] * gain * gain * b.over, cover * 0.1);
    n += b.wide * 10 ** (0.023 * b.floor) * Math.max(0, (0.75 + 0.25 * cover) ** 0.23 - 1);
  });
  return n;
}
/** Le son adouci, ramené au volume du son brut : la rondeur change le grain, jamais le mélange. */
function even(x: Pcm, raw: Pcm, sr: number): Pcm {
  const want = loudness(bands(raw, sr), 1);
  const e = bands(x, sr);
  let k = 1;
  for (let i = 0; i < 6; i++) k *= (want / loudness(e, k)) ** 1.8;
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}
/** Le milieu du curseur s'entend déjà bien. */
const BEND = 0.5;
/** Les familles du mixeur d'essai. Tout ce qui n'est pas une note est une percussion. */
export const FAMILIES = {
  cordes: ['piano', 'cello', 'pluck', 'strings', 'horns', 'bells'],
  basses: ['bass', 'abass', 'abassOpen', 'tri'],
  nappes: ['juno', 'vox', 'glass'],
  synthes: ['lead', 'brass', 'seq'],
  puces: ['chip', 'thin', 'hold', 'arpMin', 'arpMaj', 'talk', 'syl'],
  percussions: [] as string[],
};
export type Family = keyof typeof FAMILIES;
export const familyOf = (n: string): Family => (Object.keys(FAMILIES) as Family[]).find((f) => FAMILIES[f].includes(n)) ?? 'percussions';

/** Une note, avec sa rondeur. */
export function tone(n: Instrument, sr: number, m: number, soft: number): Pcm {
  const f: (sr: number, m: number, soft?: number) => Pcm = INSTRUMENTS[n];
  return soft ? even(f(sr, m, soft ** BEND), f(sr, m), sr) : f(sr, m);
}
/** Un bruit, avec sa rondeur. */
export function burst(n: string, sr: number, soft: number): Pcm {
  return soft ? even(NOISES[n](sr, soft ** BEND), NOISES[n](sr), sr) : NOISES[n](sr);
}

/** Gamme de Shepard : une montée qui ne s'arrête jamais et n'arrive nulle part. Boucle parfaite. */
export function shepard(sr: number, T = 14): Pcm {
  const x = make(sr, T);
  const N = 9;
  const f0 = 27.5;
  let phase = 0;
  for (let k = 0; k < N; k++) {
    const F = f0 * 2 ** k;
    for (let i = 0; i < x.length; i++) {
      const u = i / x.length;
      const w = 0.5 - 0.5 * Math.cos((TAU * (k + u)) / N);
      const f = F * 2 ** u;
      if (f < sr * 0.45) x[i] += Math.sin(TAU * (phase + ((F * T) / Math.LN2) * (2 ** u - 1))) * w ** 2.2 * (400 / (400 + f));
    }
    phase = (phase + (F * T) / Math.LN2) % 1;
  }
  return normalize(x);
}


/** Souffle et ronflement des serveurs, en boucle. */
export function hum(sr: number): Pcm {
  const T = 6;
  const x = make(sr, T);
  const r = rng(77);
  const n = make(sr, T + 1);
  for (let i = 0; i < n.length; i++) n[i] = r() * 2 - 1;
  biquad(biquad(n, sr, 'lp', 900), sr, 'hp', 120);
  const c = Math.floor(sr);
  for (let i = 0; i < x.length; i++) {
    const g = i < c ? i / c : 1;
    x[i] = (n[i] * Math.sqrt(g) + (i < c ? n[x.length + i] * Math.sqrt(1 - g) : 0)) * 0.6;
    const t = i / sr;
    for (const [f, a] of [[50, 0.25], [100, 0.2], [150, 0.09], [220, 0.03], [221.5, 0.03]]) x[i] += a * Math.sin(TAU * f * t);
  }
  return normalize(x);
}

/** Réponse d'une pièce, pour la réverbération : grenier de bois ou hall de béton. */
export function room(sr: number, seconds: number, lp: number, seed: number): Pcm {
  const x = make(sr, seconds);
  const r = rng(seed);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    const u = i / x.length;
    const k = 1 - Math.exp((-TAU * (lp * (1 - u) ** 2 + 250)) / sr);
    y += k * (r() * 2 - 1 - y);
    x[i] = y * Math.exp(-6.9 * u) * Math.min(1, i / (sr * 0.012));
  }
  for (let i = 0; i < 9; i++) x[Math.floor(sr * (0.008 + r() * 0.055))] += (r() - 0.5) * 0.8;
  let e = 0;
  for (const v of x) e += v * v;
  const g = 1 / Math.sqrt(e);
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
