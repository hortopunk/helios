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

/* ---- Version 2 : puces 8 bits et synthés analogiques ---- */
/** Onde carrée d'une puce 8 bits : volume sur seize crans, vibrato tardif, le tout rafraîchi soixante fois par seconde. */
function chip(sr: number, m: number, duty: number, dur: number, decay: number, arp: number[] = [0]): Pcm {
  const x = make(sr, dur);
  const tabs = arp.map((a) => {
    const t = new Float32Array(TABLE + 1);
    const H = Math.min(70, Math.floor((sr * 0.42) / hz(m + a)));
    for (let h = 1; h <= H; h++) { const k = Math.sin(Math.PI * h * duty) / h; for (let i = 0; i <= TABLE; i++) t[i] += k * Math.cos((TAU * h * i) / TABLE); }
    return normalize(t, 1);
  });
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / sr;
    const frame = Math.floor(t * 60);
    const k = arp.length > 1 ? Math.floor(frame / 2) % arp.length : 0;
    const vib = t > 0.28 ? Math.round(Math.sin(frame * 0.62) * 2) / 2 * 0.006 : 0;
    p += (hz(m + arp[k]) * (1 + vib)) / sr;
    x[i] = tabs[k][Math.floor((p % 1) * TABLE)] * (Math.ceil(15 * Math.exp(-frame / 60 / decay)) / 15) * Math.min(1, i / 30);
  }
  return fadeEnd(normalize(x), sr, 0.03);
}

/** Synthé analogique : dents de scie désaccordées dans un filtre résonant qui s'ouvre et se referme. */
function analog(sr: number, m: number, o: { dur: number; voices: number; spread: number; cut: [number, number, number]; fd: number; q: number; a: number; d: number; sus: number; rel: number; sub?: number; drive?: number; vib?: number; swell?: boolean }): Pcm {
  const x = make(sr, o.dur);
  const f = hz(m);
  const r = rng(m * 13 + o.voices);
  const ph = Array.from({ length: o.voices }, () => r());
  const inc = ph.map((_, v) => (f * 2 ** ((o.voices > 1 ? (v / (o.voices - 1) - 0.5) * 2 * o.spread : 0) / 1200)) / sr);
  const lfo = ph.map(() => [0.15 + r() * 0.5, r() * TAU]);
  const drift = ph.map(() => 1);
  let sp = 0, lo = 0, bd = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
  const [c0, c1, c2] = o.cut;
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
      a1 = 1 / (1 + g * (g + 1 / o.q)); a2 = g * a1; a3 = g * a2;
    }
    const v3 = s * 0.5 - lo;
    const v1 = a1 * bd + a2 * v3;
    const v2 = lo + a2 * bd + a3 * v3;
    bd = Math.tanh(2 * v1 - bd); lo = 2 * v2 - lo;
    const env = (t < o.a ? t / o.a : o.sus + (1 - o.sus) * Math.exp(-(t - o.a) / o.d)) * Math.min(1, (o.dur - t) / o.rel);
    x[i] = Math.tanh(v2 * (o.drive ?? 1)) * env;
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
  seq(sr: number, m: number): Pcm {
    const f = hz(m);
    const a = table(24, (h) => Math.exp(-h / 9) / h ** 0.6);
    const b = table(24, (h) => Math.exp(-h / 2.2) / h);
    const x = make(sr, 0.32);
    let p = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / sr;
      p += f / sr;
      const k = Math.floor((p % 1) * TABLE);
      const g = Math.exp(-t / 0.045);
      x[i] = (a[k] * g + b[k] * (1 - g)) * Math.exp(-t / 0.085) * Math.min(1, t / 0.002);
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
  chip(sr: number, m: number): Pcm { return chip(sr, m, 0.25, 0.9, 0.3); },
  /** Créneau étroit, nasillard : Axom, les codes, les alarmes. */
  thin(sr: number, m: number): Pcm { return chip(sr, m, 0.125, 0.22, 0.09); },
  /** Tenue carrée, qui chante. */
  hold(sr: number, m: number): Pcm { return chip(sr, m, 0.5, 2.6, 2.4); },
  /** Un accord entier sur un seul canal, note après note, trente fois par seconde. */
  arpMin(sr: number, m: number): Pcm { return chip(sr, m, 0.25, 0.5, 0.2, [0, 3, 7, 12]); },
  arpMaj(sr: number, m: number): Pcm { return chip(sr, m, 0.25, 0.5, 0.2, [0, 4, 7, 12]); },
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
  abassOpen(sr: number, m: number): Pcm { return analog(sr, m, { dur: 0.6, voices: 2, spread: 9, cut: [500, 3400, 420], fd: 0.085, q: 3.2, a: 0.002, d: 0.24, sus: 0.3, rel: 0.05, sub: 0.3, drive: 2.4 }); },
  /** Nappe large, désaccordée, qui respire. */
  juno(sr: number, m: number): Pcm { return analog(sr, m, { dur: 4.6, voices: 5, spread: 13, cut: [420, 2100, 420], fd: 1, q: 0.9, a: 0.5, d: 9, sus: 0.8, rel: 1.2, swell: true }); },
  /** Le grand thème des machines. */
  lead(sr: number, m: number): Pcm { return analog(sr, m, { dur: 3, voices: 3, spread: 9, cut: [700, 4200, 1500], fd: 0.5, q: 1.5, a: 0.018, d: 1.6, sus: 0.6, rel: 0.7, vib: 0.005, drive: 1.5 }); },
  /** Cuivres de synthé, brefs. */
  brass(sr: number, m: number): Pcm { return analog(sr, m, { dur: 0.75, voices: 4, spread: 11, cut: [300, 3000, 700], fd: 0.16, q: 1.1, a: 0.012, d: 0.3, sus: 0.35, rel: 0.25, drive: 1.6 }); },
  /** Les IA parlent, version puce de synthèse vocale. */
  talk(sr: number, m: number): Pcm { return fadeEnd(biquad(crush(INSTRUMENTS.syl(sr, m), sr, 7350, 5), sr, 'lp', 4200), sr, 0.03); },
};
export type Instrument = keyof typeof INSTRUMENTS;

/* ---- Bruits, sans hauteur jouée ---- */
type Noise = (sr: number) => Pcm;
const noise = (s: number, seed: number, f: (x: Pcm, sr: number, r: () => number) => void, peak = 0.9): Noise => (sr) => {
  const x = make(sr, s);
  f(x, sr, rng(seed));
  return fadeEnd(normalize(x, peak), sr, Math.min(0.1, s / 5));
};
const metal = (x: Pcm, sr: number, f: number, amp: number, d: number, at = 0) =>
  [1, 1.51, 2.27, 2.93, 4.18, 5.43].forEach((k, i) => ring(x, sr, f * k, (amp / (1 + i * 0.6)) * (i % 2 ? -1 : 1), d / (1 + i * 0.5), at));
const typebar = (x: Pcm, sr: number, r: () => number, at: number, amp: number) => {
  puff(x, sr, r, { at, d: 0.004, amp, hp: 1400, lp: 7000 });
  puff(x, sr, r, { at: at + 0.004, d: 0.012, amp: amp * 0.7, lp: 700, hp: 150 });
  metal(x, sr, 1720, amp * 0.09, 0.07, at);
};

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
  boom: noise(3.2, 12, (x, sr, r) => { thud(x, sr, 90, 31, 0.6, 1); puff(x, sr, r, { a: 0.01, d: 0.5, amp: 0.8, lp: 240 }); }),

  /* boîte à rythmes de la version 2 */
  kick80: noise(0.5, 50, (x, sr, r) => { thud(x, sr, 210, 49, 0.14, 1); puff(x, sr, r, { d: 0.003, amp: 0.5, hp: 1200 }); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.8); }),
  snare80: noise(0.5, 51, (x, sr, r) => { // la réverbération coupée net, signature de la décennie
    thud(x, sr, 260, 178, 0.09, 0.7);
    puff(x, sr, r, { d: 0.05, amp: 0.8, hp: 1200, lp: 9000 });
    const tail = make(sr, 0.24);
    for (let i = 0; i < tail.length; i++) tail[i] = (r() * 2 - 1) * (1 - 0.45 * (i / tail.length));
    biquad(biquad(tail, sr, 'lp', 5200), sr, 'hp', 300);
    for (let i = 0; i < tail.length; i++) x[i] += tail[i] * 0.42 * Math.min(1, (tail.length - i) / (sr * 0.012));
  }),
  hat80: noise(0.07, 52, (x, sr, r) => { puff(x, sr, r, { d: 0.012, amp: 1, hp: 7000 }); [5400, 6630, 8120].forEach((f) => ring(x, sr, f, 0.14, 0.04)); }),
  open80: noise(0.3, 53, (x, sr, r) => puff(x, sr, r, { d: 0.075, amp: 1, hp: 6500 })),
  tom80: noise(0.6, 54, (x, sr, r) => { thud(x, sr, 210, 96, 0.17, 1); puff(x, sr, r, { d: 0.05, amp: 0.4, lp: 2600 }); }),
  bit: noise(0.07, 55, (x, sr, r) => { let v = 0; for (let i = 0; i < x.length; i++) { if (i % 9 === 0) v = r() < 0.5 ? -1 : 1; x[i] = v * Math.ceil(15 * Math.exp(-i / sr / 0.015)) / 15; } }),
  bitSnare: noise(0.16, 56, (x, sr, r) => { let v = 0; for (let i = 0; i < x.length; i++) { if (i % 22 === 0) v = r() < 0.5 ? -1 : 1; x[i] = v * Math.ceil(15 * Math.exp(-i / sr / 0.045)) / 15; } }),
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
  acheterIA2: noise(0.5, 60, (x, sr, r) => { // le tampon, puis l'arpège d'une pièce avalée
    thud(x, sr, 200, 58, 0.07, 1); puff(x, sr, r, { d: 0.003, amp: 0.5, hp: 1500 });
    [74, 81, 86].forEach((m, k) => mix(x, sr, chip(sr, m, 0.25, k === 2 ? 0.3 : 0.06, 0.12), 0.05 + k * 0.05, 0.42));
  }),
  calculer: noise(0.12, 29, (x, sr) => { ring(x, sr, 880, 1, 0.09); ring(x, sr, 2640, 0.25, 0.04); }),
  calculer2: noise(0.09, 61, (x, sr) => mix(x, sr, chip(sr, 81, 0.125, 0.08, 0.04), 0, 1)),
  alerte: noise(2.4, 35, (x, sr) => { for (let i = 0; i < 3; i++) { ring(x, sr, 587.33, 0.7, 0.5, i * 0.62); ring(x, sr, 830.6, 0.5, 0.5, i * 0.62); ring(x, sr, 1174.7, 0.12, 0.3, i * 0.62); } }),
  panne: noise(3, 37, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.8, lp: 2500 }); glide(x, sr, 0.03, 2.3, 220, 21, 0.3, 7); puff(x, sr, r, { at: 0.05, a: 0.05, d: 0.5, amp: 0.25, lp: 1200 }); }),
  panne2: noise(3, 64, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.8, lp: 2500 }); const y = make(sr, 2.4); glide(y, sr, 0, 2.3, 293.7, 18, 0.5, 24); mix(x, sr, crush(y, sr, 9000, 5), 0.03, 0.6); }),
  retour: noise(2.2, 38, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.7, lp: 2200 }); glide(x, sr, 0.05, 1.9, 40, 147, 0.28, 6); metal(x, sr, 300, 0.1, 0.4); }),
  retour2: noise(2.2, 65, (x, sr, r) => { puff(x, sr, r, { d: 0.02, amp: 0.7, lp: 2200 }); const y = make(sr, 1.4); glide(y, sr, 0, 1.3, 36, 146.8, 0.5, 20); mix(x, sr, crush(y, sr, 11000, 5), 0.04, 0.5); [74, 78, 81, 86].forEach((m, k) => mix(x, sr, chip(sr, m, 0.25, k === 3 ? 0.5 : 0.09, 0.2), 1.3 + k * 0.08, 0.35)); }),

  boycott: noise(1.6, 39, (x, sr) => { for (let i = 0; i < 9; i++) ring(x, sr, 3140 * 0.9 ** i, 0.5 * 0.8 ** i, 0.14, 0.05 * i * (1 + i * 0.22)); }),
  boycott2: noise(1.7, 63, (x, sr) => { for (let i = 0; i < 9; i++) mix(x, sr, chip(sr, 86 - i * 3, 0.25, 0.09, 0.05), 0.05 * i * (1 + i * 0.25), 0.6 * 0.86 ** i); }),
};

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
