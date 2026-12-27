/**
 * La partition d'HÉLIOS.
 * Un seul thème, une valse de seize mesures pour une vieille maison. Les machines l'apprennent, le rejouent
 * à quatre temps, puis s'entraînent sur leurs propres versions : la musique subit ce que subit la langue du jeu.
 */
import { rng, type Instrument } from './instruments';

export interface NoteOpts { gain?: number; pan?: number; wet?: number; cents?: number; len?: number; bus?: 'pad' | 'main'; late?: number; rel?: number; skip?: number }
export interface Step {
  bar: number; i: number; dur: number; fever: number;
  /** La souris est sur le bouton de la porte : le cœur va plus vite, comme à l'image. */
  hot?: boolean;
  /** Où en est l'effondrement de la langue, de 0 à 1. Absent : la musique tourne sur elle-même. */
  wear?: number;
  /** Les recettes au-delà de la fièvre, de 0 à 1. */
  rush?: number;
  play(inst: Instrument, midi: number, gain: number, o?: NoteOpts): void;
  hit(name: string, gain: number, o?: NoteOpts): void;
  duck(): void;
  chord(notes: number[]): void;
  /** De la petite pièce (0) à la grande salle (1), sans à-coup. */
  space(v: number): void;
}
export interface Cue {
  id: string; title: string; when: string; idea: string;
  steps: number; bars: number;
  bpm(fever: number, bar: number, rush?: number): number;
  /** Mesures à jouer avant de céder la place, une sinon. */
  hold?: number;
  hall?: number;
  /** Volume du morceau, pour que tous s'enchaînent sans sursaut. */
  level?: number;
  beds?: Partial<Record<'hum' | 'shepard', number>>;
  /** Bruits calés à la seconde, à préparer d'avance. */
  hits?: string[];
  start?(): void;
  step(s: Step): void;
}

/* [temps dans la mesure, durée, note] ; valse en ré mineur */
type N = [number, number, number, number?];
export const THEME: N[][] = [
  [[0, 1, 69], [1, 1, 74], [2, 1, 76]], [[0, 2, 77], [2, 1, 76]], [[0, 1, 74], [1, 0.5, 76], [1.5, 0.5, 74], [2, 0.5, 72, 0.5], [2.5, 0.5, 70, 0.5]], [[0, 3, 69]],
  [[0, 1, 67], [1, 1, 72], [2, 1, 74]], [[0, 1.5, 76, 0.62], [1.5, 0.25, 77, 0.62], [1.75, 0.25, 76, 0.62], [2, 1, 76]], [[0, 0.5, 74, 0.62], [0.5, 0.5, 70, 0.62], [1, 1, 69], [2, 1, 67]], [[0, 3, 69]],
  [[0, 1, 69], [1, 1, 74], [2, 1, 76]], [[0, 2, 77], [2, 1, 79]], [[0, 1.5, 81], [1.5, 0.5, 79], [2, 1, 77]], [[0, 2, 76], [2, 1, 72]],
  [[0, 1, 74], [1, 1, 77], [2, 1, 76]], [[0, 2, 74], [2, 1, 70]], [[0, 2, 69], [2, 1, 73]], [[0, 3, 74]],
];
/** La suite des notes du thème : ce que les machines apprennent. */
export const MELODY = THEME.flat().map((n) => n[2]);

export const C = {
  Dm: [38, 53, 57, 62], Bb: [34, 53, 58, 62], F: [41, 53, 57, 60], Am: [33, 52, 57, 60], C: [36, 52, 55, 60], Gm: [43, 50, 55, 58], A: [33, 52, 55, 61], D: [38, 54, 57, 62], G: [43, 50, 55, 59],
  D7: [38, 50, 54, 60], DmA: [33, 53, 57, 62],
};
export const CH = [C.Dm, C.Bb, C.F, C.Am, C.C, C.Am, C.Gm, C.A, C.Dm, C.Bb, C.F, C.C, C.Bb, C.Gm, C.A, C.Dm];

/**
 * L'accord à cet endroit de la mesure, et le nombre de pas qu'il tient s'il commence ici (0 sinon).
 * Un accord par mesure, sauf deux inflexions : la mesure 6 finit sur ré 7, qui appelle le sol mineur
 * de la mesure 7 ; la mesure 8 passe par ré mineur sur basse de la avant la 7. `steps` : 12 à trois temps, 16 à quatre, 32 pour deux mesures.
 */
const BEATS: Record<number, number[]> = { 12: [0, 4, 8, 12], 16: [0, 6, 12, 16], 32: [0, 12, 24, 32] };
export function harmony(bar: number, i: number, steps = 12): { c: number[]; hold: number } {
  const b = bar % 16;
  const at = BEATS[steps];
  const beat = i < at[1] ? 0 : i < at[2] ? 1 : 2;
  const c = b === 5 && beat === 2 ? C.D7 : b === 7 && beat === 1 ? C.DmA : CH[b];
  const cuts = b === 5 ? [0, 2] : b === 7 ? [0, 1, 2] : [0];
  const k = cuts.findIndex((x) => at[x] === i);
  return { c, hold: k < 0 ? 0 : at[cuts[k + 1] ?? 3] - i };
}
/** Les deux accords légers de la valse, aux deuxième et troisième temps. */
export const oomPah = (bar: number, i: number, c: number[]) => (i === 4 ? [c[1], c[2]] : bar % 16 === 7 ? c.slice(1) : [c[2], c[3]]);
/** En majeur, pour la fin 1. Ré 7 reste tel quel : c'est son do naturel qui appelle la suite. */
export const maj = (m: number) => ([0, 5, 10].includes(((m % 12) + 12) % 12) ? m + 1 : m);
export const major = (c: number[]) => (c === C.D7 ? c : c.map(maj));

export const ramp = (f: number, a: number, b: number) => Math.max(0, Math.min(1, (f - a) / (b - a)));
export const fold = (m: number, lo: number) => lo + ((((m - lo) % 12) + 12) % 12);
/** À trois temps : une mesure = 12 pas. */
export const at3 = (bar: number, i: number) => THEME[bar % 16].filter((n) => Math.round(n[0] * 4) === i);
/** À quatre temps : la valse, serrée de force dans la mesure des machines (3 + 3 + 2). */
export const at4 = (bar: number, i: number) => THEME[bar % 16].filter((n) => step4(n) === i);
export const step4 = ([at, len]: N) => (at === 1.5 ? (len < 0.5 ? 10 : 8) : at === 1.75 ? 11 : at === 2.5 ? 14 : Math.round(at * 6));

/** Modèle de langue minuscule : apprend quelle note suit les deux précédentes. */
export class Markov {
  private map = new Map<string, number[]>();
  constructor(readonly corpus: number[], private r: () => number) {
    const c = [...corpus, corpus[0], corpus[1]];
    for (let i = 0; i + 2 < c.length; i++) {
      const k = `${c[i]},${c[i + 1]}`;
      this.map.set(k, [...(this.map.get(k) ?? []), c[i + 2]]);
    }
  }
  write(n: number): number[] {
    const s = Math.floor(this.r() * (this.corpus.length - 1));
    const out = [this.corpus[s], this.corpus[s + 1]];
    while (out.length < n) {
      const next = this.map.get(`${out.at(-2)},${out.at(-1)}`) ?? [this.corpus[Math.floor(this.r() * this.corpus.length)]];
      out.push(next[Math.floor(this.r() * next.length)]);
    }
    return out;
  }
}

/** Gamme des machines : les harmoniques 8 à 15 de ré, justes pour le calcul, étranges pour nous. Écart en cents. */
export const alien = (m: number, amount: number): number => {
  const deg = (((m - 74) % 12) + 12) % 12;
  const table = [0, 5, 4, -49, -14, 51, -49, 2, 41, 6, -31, -12];
  return table[deg] * amount;
};

/* ---- états qui durent d'une mesure à l'autre ---- */
let r = rng(1911);
let line: number[] = [];
let model = new Markov(MELODY, r);

/** Lit la partition sans rien changer à la musique en cours. */
export function dryRun(f: () => void): void {
  const keep = { r, line, model };
  try { f(); } finally { ({ r, line, model } = keep); }
}

export function waltzPiano(s: Step, late = 0.012, soft = 1, left = 0): void {
  const { c } = harmony(s.bar, s.i);
  const h = () => (r() - 0.4) * late;
  for (const n of at3(s.bar, s.i)) s.play('piano', n[2], (n[3] ?? (n[0] === 0 ? 0.62 : 0.5)) * soft, { late: h(), wet: 0.32, len: n[3] ? n[1] * 4 * s.dur : undefined });
  if (s.bar >= 8 || s.bar % 16 >= 8 || s.fever > 0.2 || left) {
    if (s.i === 0) s.play('piano', c[0], 0.36 * soft, { late: h(), pan: -0.15, wet: left });
    if (s.i === 4 || s.i === 8) for (const m of oomPah(s.bar, s.i, c)) s.play('piano', m, 0.19 * soft, { late: h(), pan: -0.1, wet: left });
  }
}

export const CUES: Cue[] = [
  {
    id: 'maison', title: 'La maison', steps: 12, bars: 24, bpm: () => 84, hall: 0,
    when: 'Écran de démarrage, premiers romans écrits à la main.',
    idea: 'Le thème, seul, sur un vieux piano droit. Tout le reste de la musique sort de ces seize mesures.',
    start: () => { r = rng(1911); },
    step(s) {
      const { c, hold } = harmony(s.bar, s.i);
      if (hold) s.chord(c);
      waltzPiano(s, 0.03, 1, 0.32);
      if (s.bar >= 16 && hold) s.play('cello', c[1], 0.15, { len: s.dur * (hold + 1), bus: 'pad', wet: 0.5, pan: 0.25 });
    },
  },
  {
    id: 'atelier', title: "L'atelier", steps: 12, bars: 32, bpm: (f) => 92 + 14 * f, hall: 0,
    when: 'Contrats, ordinateurs d’occasion, presse réparée.',
    idea: 'La même valse, mais la presse marque le premier temps et les machines à écrire remplissent les silences.',
    start: () => { r = rng(20); },
    step(s) {
      const { c, hold } = harmony(s.bar, s.i);
      const f = s.fever;
      if (hold) s.chord(c);
      if (s.i === 0) s.hit('press', 0.5);
      if ((s.i === 4 || s.i === 8) && f > 0.12) s.hit('clack', 0.13 * ramp(f, 0.1, 0.5) + 0.04, { pan: 0.3 });
      if (r() < 0.2 + 0.6 * f) s.hit(['tick', 'tick2', 'tick3'][Math.floor(r() * 3)], (0.09 + r() * 0.1) * (0.6 + f), { pan: r() * 1.4 - 0.7, late: r() * 0.02, wet: 0.12 });
      if (s.i === 8 && s.bar % 8 === 7) s.hit('ting', 0.1, { pan: 0.55, wet: 0.4 });
      waltzPiano(s, 0.014, 0.9);
      if (s.i % 2 === 0) { const m = [c[0] + 12, c[2], c[3], c[1] + 12, c[3], c[2]][s.i / 2]; s.play('pluck', m, (s.i ? 0.13 : 0.2) + 0.06 * f, { pan: 0.35, wet: 0.22, late: r() * 0.01 }); }
      if (f > 0.4 && hold) s.play('cello', c[1], 0.17 * ramp(f, 0.4, 0.7), { len: s.dur * (hold + 1), bus: 'pad', wet: 0.45, pan: -0.35 });
      if (f > 0.65) for (const n of at3(s.bar, s.i)) s.play('cello', n[2] - 12, 0.2, { len: n[1] * 4 * s.dur * 1.15, wet: 0.45, pan: -0.2 });
    },
  },
  {
    id: 'verbatim', title: 'Verbatim', steps: 16, bars: 32, bpm: (f) => 98 + 8 * f, hall: 0.35,
    when: 'Premier contrat avec une IA, premiers postes remplacés.',
    idea: 'Le piano joue, une voix de verre le répète. Elle répond de plus en plus vite, puis joue en même temps, puis avant lui. À la fin, il se tait.',
    start: () => { r = rng(5); },
    step(s) {
      const { c, hold } = harmony(s.bar, s.i, 16);
      const f = s.fever;
      const p = Math.floor((s.bar % 32) / 8);
      const lag = [8, 4, 0, -2][p];
      if (hold) s.chord(c);
      if (s.i === 0 || s.i === 6 || s.i === 12) s.play('bass', fold(c[0], 33), s.i ? 0.2 : 0.3, { len: s.dur * 5 });
      if (s.i % 8 === 0) { s.hit('pulse', 0.34); s.duck(); }
      if (s.i % 8 === 4) s.hit('clack', 0.17, { pan: 0.2 });
      if (s.i % 2 === 0 || f > 0.5) s.hit('tick', 0.09 + 0.06 * f, { pan: s.i % 4 ? 0.5 : -0.5, wet: 0.08 });
      if (p < 3 || s.bar % 4 === 0) for (const n of at4(s.bar, s.i)) s.play('piano', n[2], 0.5 - p * 0.09, { late: 0.01 + r() * 0.02, pan: -0.25, wet: 0.3 });
      const g = s.bar * 16 + s.i - lag;
      if (g >= 0) for (const n of at4(Math.floor(g / 16), g % 16)) s.play('glass', n[2] + 12, 0.1 + p * 0.03, { pan: 0.35, wet: 0.4 });
      if (hold) for (const m of c.slice(1)) s.play('vox', m, 0.045 + 0.05 * ramp(f, 0.2, 0.8), { len: s.dur * (hold + 1), bus: 'pad', wet: 0.6 });
    },
  },
  {
    id: 'serveurs', title: 'La salle des serveurs', steps: 16, bars: 32, bpm: (f) => 116 + 8 * f, hall: 0.6, beds: { hum: 0.05 },
    when: 'De HÉLIOS-1 au troisième modèle.',
    idea: 'La mélodie n’est plus écrite. Un petit modèle a appris le thème et en invente la suite, jamais deux fois la même.',
    start: () => { r = rng(1); model = new Markov(MELODY, r); },
    step(s) {
      const k = (s.bar % 2) * 16 + s.i;
      const { c, hold } = harmony(s.bar >> 1, k, 32);
      const f = s.fever;
      if (hold) s.chord(c);
      if (s.i === 0) { if (s.bar % 2 === 0) line = model.write(12); }
      if (s.i % 4 === 0) { s.hit('pulse', 0.42); s.duck(); }
      if (s.i % 8 === 4) s.hit('clack', 0.17 + 0.07 * f);
      if (s.i % 4 === 2 && f > 0.25) s.hit('hat', 0.2 * f, { pan: 0.3, wet: 0.1 });
      if (s.i % 4 !== 0) s.play('bass', fold(c[0], 33), 0.17 + 0.05 * f, { len: s.dur * 0.9 });
      const t = [c[1], c[2], c[3], c[2] + 12, c[3], c[1] + 12, c[2], c[3]];
      s.play('seq', t[(s.i * 3 + s.bar) % 8] + (s.i % 5 === 0 ? 12 : 0), (0.09 + 0.08 * f) * (s.i % 4 ? 0.8 : 1.1), { pan: Math.sin(s.i * 0.8) * 0.6, wet: 0.28 });
      const slot = [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27, 30].indexOf(k);
      if (slot >= 0 && s.bar >= 4 && (s.bar >> 2) % 4 !== 3) s.play('glass', line[slot], 0.17, { pan: slot % 2 ? 0.3 : -0.3, wet: 0.45 });
      if (hold) for (const m of c.slice(1)) s.play('vox', m, 0.05 + 0.07 * f, { len: s.dur * (hold + 1), bus: 'pad', wet: 0.6 });
    },
  },
  {
    id: 'fievre', title: 'La fièvre', steps: 16, bars: 32, bpm: (f) => 128 + 16 * f, hall: 0.6, beds: { hum: 0.05, shepard: 0.17 },
    when: 'Les recettes s’emballent : usines, quartiers rasés, IA acheteuses.',
    idea: 'Une montée sans fin, illusion d’oreille qui grimpe toujours et n’arrive jamais. Tout monte d’un demi-ton toutes les huit mesures.',
    start: () => { r = rng(3); model = new Markov(MELODY, r); },
    step(s) {
      const up = (s.bar >> 3) % 6; // après trois tons, on repart d'en bas sans que l'oreille le voie
      const c = [C.Dm, C.Bb, C.Gm, C.A][(s.bar >> 1) % 4].map((m) => m + up);
      const f = s.fever;
      if (s.i === 0) { s.chord(c); if (s.bar % 2 === 0) line = model.write(16); }
      const fill = s.bar % 8 === 7;
      if (s.i % 4 === 0 && !(fill && s.i >= 8)) { s.hit('pulse', 0.5); s.hit('press', 0.2); s.duck(); }
      if (fill && s.i >= 8) s.hit('tick', 0.12 + (s.i - 8) * 0.03, { wet: 0.2 });
      if (s.i % 8 === 4) s.hit('clack', 0.32);
      if (s.i % 2 === 0) s.hit('hat', s.i % 4 ? 0.24 * f + 0.05 : 0.07, { pan: 0.25, wet: 0.08 });
      if (f > 0.55 && r() < f * 0.5) s.hit('vendre', 0.05, { pan: r() * 1.6 - 0.8, cents: Math.floor(r() * 3) * 200, wet: 0.2 });
      s.play('bass', fold(c[0], 33) + (s.i % 4 === 2 ? 12 : 0), s.i % 4 ? 0.22 : 0.12, { len: s.dur * 0.9 });
      const t = [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[3] + 12];
      s.play('seq', t[(s.i + s.bar * 2) % 6], 0.1 + 0.05 * f, { pan: s.i % 2 ? 0.5 : -0.5, wet: 0.22 });
      if (s.bar >= 8 || f > 0.4) for (const n of at4(s.bar, s.i)) { s.play('glass', n[2] + up, 0.17, { wet: 0.35 }); if (f > 0.6) s.play('vox', n[2] + up, 0.2, { len: n[1] * 5.3 * s.dur, wet: 0.5 }); }
      if (s.i % 2 === 0 && f > 0.3) s.play('seq', fold(line[s.i / 2 + (s.bar % 2) * 8] + up, 76), 0.07, { pan: 0.7, wet: 0.4 });
      if (s.i === 0 && s.bar % 2 === 0) for (const m of c.slice(1)) s.play('cello', m, 0.1 + 0.07 * f, { len: s.dur * 33, bus: 'pad', wet: 0.45 });
    },
  },
  {
    id: 'langue', title: 'La langue', steps: 16, bars: 32, bpm: () => 104, hall: 0.9, beds: { hum: 0.07 },
    when: 'Les IA lisent leurs propres livres.',
    idea: 'Le modèle s’entraîne sur ce qu’il vient de jouer. À chaque génération, le thème se fige en boucles et glisse vers une gamme qui n’est plus la nôtre.',
    start: () => { r = rng(9); model = new Markov(MELODY, r); line = MELODY.slice(0, 24); },
    step(s) {
      const g = Math.floor((s.bar % 32) / 4);
      if (s.i === 0 && s.bar % 4 === 0) { line = model.write(24); if (s.bar % 32 === 0) model = new Markov(MELODY, r); else model = new Markov([...line.slice(0, Math.max(5, 24 - g * 3))], r); }
      const odd = g / 7;
      if (s.i === 0) s.chord([38, 57, 62, 69]);
      const k = s.bar * 16 + s.i;
      const span = [16, 15, 14, 13, 11, 11, 7, 7][g];
      const u = k % span;
      if ([0, 3, 6, 9, 12].includes(u)) {
        const m = line[Math.floor(k / 3) % line.length];
        s.play('syl', m - 12, 0.2, { pan: Math.sin(k) * 0.7, wet: 0.45, cents: alien(m, odd) });
        s.play('glass', m + (g > 4 ? 12 : 0), 0.11, { pan: -Math.sin(k) * 0.7, wet: 0.5, cents: alien(m, odd) });
      }
      if (u === 1 || u === 5) s.hit('geiger', 0.16, { pan: r() * 2 - 1, wet: 0.3 });
      if (k % (span * 2) === 0) { s.hit('pulse', 0.4); s.duck(); }
      if (s.i === 0 && s.bar % 4 === 0) { s.play('bass', 38, 0.3); [50, 57, 62, 66, 69].slice(0, 3 + (g >> 1)).forEach((m, j) => s.play('vox', m, 0.13, { len: s.dur * 60, bus: 'pad', wet: 0.7, pan: j * 0.3 - 0.5, cents: alien(m, odd) })); }
      if (s.i === 0 && s.bar % 4 === 2) [50, 57, 62, 69].forEach((m, j) => s.play('vox', m, 0.11, { len: s.dur * 60, bus: 'pad', wet: 0.7, pan: 0.5 - j * 0.3, cents: alien(m, odd) }));
    },
  },
  {
    id: 'guerre', title: 'La guerre des IA', steps: 16, bars: 24, bpm: () => 132, hall: 0.5, beds: { hum: 0.04 },
    when: 'HÉLIOS contre elle-même, jusqu’au pari.',
    idea: 'À gauche, le récit chante. À droite, le calcul compte. Ils se coupent la parole, de plus en plus court.',
    start: () => { r = rng(66); },
    step(s) {
      const c = [C.Dm, C.Dm, C.Bb, C.A][(s.bar >> 1) % 4];
      const b = s.bar % 24;
      const turn = b < 8 ? 32 : b < 16 ? 16 : b < 20 ? 8 : 4;
      const k = s.bar * 16 + s.i;
      const left = Math.floor(k / turn) % 2 === 0;
      if (s.i === 0) s.chord(c);
      if (k % turn === 0) { s.hit('boom', 0.26, { pan: left ? -0.6 : 0.6, wet: 0.4 }); s.duck(); }
      if (s.i % 4 === 0) s.hit('press', 0.32);
      if (left) {
        for (const n of at4(s.bar, s.i)) { s.play('vox', n[2], 0.42, { len: n[1] * 5.5 * s.dur, pan: -0.75, wet: 0.5 }); s.play('cello', n[2] - 12, 0.24, { len: n[1] * 5.5 * s.dur, pan: -0.6, wet: 0.4 }); }
        if (s.i === 0) s.play('cello', c[1], 0.2, { len: s.dur * 16, pan: -0.5, wet: 0.4 });
      } else {
        const prime = [0, 2, 3, 5, 7, 11, 13].includes(s.i);
        if (prime) s.play('seq', [c[3], c[3] + 12, c[2] + 12][s.i % 3], 0.34, { pan: 0.75, wet: 0.1 });
        s.hit('geiger', 0.14, { pan: 0.8 });
      }
      if (s.i % 2 === 0) s.play('bass', fold(c[0], 33), 0.17, { len: s.dur * 1.5 });
    },
  },
  {
    id: 'rouge', title: 'Dans le rouge', steps: 12, bars: 16, bpm: () => 58, hall: 0.2,
    when: 'La trésorerie passe sous zéro.',
    idea: 'Tout s’arrête sauf un cœur, une horloge et la première note du thème, qui n’arrive plus à partir.',
    start: () => { r = rng(13); },
    step(s) {
      const b = s.bar % 16;
      if (s.i === 0) { s.chord(C.Dm); s.hit('heart', 0.85); }
      if (s.i % 4 === 0) s.hit('tick2', 0.1, { pan: 0.4, wet: 0.35 });
      if (s.i === 4) s.play('piano', 69, 0.4, { wet: 0.5, late: 0.03 });
      if (s.i === 8 && b % 4 === 3) s.play('piano', b === 15 ? 74 : 68, 0.34, { wet: 0.5 });
      if (s.i === 0 && b % 2 === 0) { s.play('cello', 38, 0.36, { len: s.dur * 25, wet: 0.4, bus: 'pad' }); if (b >= 4) s.play('cello', b % 4 ? 45 : 39 + 12, 0.2, { len: s.dur * 25, wet: 0.5, bus: 'pad', pan: 0.4 }); }
    },
  },
  {
    id: 'centrale', title: 'La centrale', steps: 16, bars: 16, bpm: () => 80, hall: 1, beds: { hum: 0.06 },
    when: 'La prise d’otage du réacteur.',
    idea: 'Le thème à l’envers, dans un hall de béton. Le compteur s’affole.',
    start: () => { r = rng(235); },
    step(s) {
      const b = s.bar % 16;
      if (s.i === 0) s.chord([38, 56, 62, 68]);
      if (r() < 0.12 + b * 0.035) s.hit('geiger', 0.25 + r() * 0.2, { pan: r() * 1.6 - 0.8, late: r() * 0.08, wet: 0.25 });
      if (s.i === 0 && b % 2 === 0) { s.hit('boom', 0.5, { wet: 0.5 }); s.play('bass', 38, 0.3); for (const m of [50, 56, 62]) s.play('vox', m, 0.14, { len: s.dur * 40, bus: 'pad', wet: 0.75, pan: (m - 56) / 9 }); }
      if (s.i % 8 === 0 && b >= 8) { s.play('glass', s.i ? 80 : 74, 0.15, { wet: 0.7 }); s.hit('pulse', 0.3); }
      for (const n of THEME[b].filter((x) => Math.round(x[0] * 5) === s.i)) s.play('cello', 124 - n[2], 0.27, { len: n[1] * 5.5 * s.dur, wet: 0.6 });
    },
  },
  {
    id: 'dehors', title: 'Fin 1, dehors', steps: 12, bars: 24, bpm: () => 72, hall: 0.35,
    when: 'La planète a tenu, les IA reviennent écrire.',
    idea: 'La valse revient, à trois temps, en majeur. La voix de verre ne copie plus : elle accompagne.',
    start: () => { r = rng(100); },
    step(s) {
      const { c: c0, hold } = harmony(s.bar, s.i);
      const c = major(c0);
      if (hold) s.chord(c);
      for (const n of at3(s.bar, s.i)) { s.play('piano', maj(n[2]), 0.56, { late: r() * 0.02, wet: 0.35 }); if (s.bar >= 8) s.play('cello', maj(n[2]) - 12, 0.2, { len: n[1] * 4.4 * s.dur, wet: 0.5, pan: -0.3 }); }
      if (s.i === 0) s.play('piano', c[0], 0.34, { pan: -0.15, late: r() * 0.02 });
      if (s.i === 4 || s.i === 8) for (const m of oomPah(s.bar, s.i, c)) s.play('piano', m, 0.17, { late: r() * 0.02 });
      if (s.bar >= 4 && s.i % 2 === 0) s.play('glass', [c[3], c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 12, c[1] + 12][s.i / 2] + 12, 0.055, { pan: 0.45, wet: 0.6 });
      if (s.bar >= 8 && hold) for (const m of c.slice(1)) s.play('vox', m, 0.09, { len: s.dur * (hold + 1), bus: 'pad', wet: 0.65 });
    },
  },
  {
    id: 'fonte', title: 'La fonte', steps: 12, bars: 22, bpm: (_f, b) => 66 - Math.min(16, b) * 1.7, hall: 0.8,
    when: 'Les IA ont vu le dehors. Elles laissent chauffer leurs serveurs.',
    idea: 'Elles chantent la valse une dernière fois. La hauteur s’affaisse, les voix s’éteignent une à une. Silence. Puis une seule touche.',
    start: () => { r = rng(0); },
    step(s) {
      if (s.bar >= 17) { if (s.bar === 20 && s.i === 0) { s.hit('ecrire', 0.4, { wet: 0.3 }); s.play('piano', 69, 0.4, { wet: 0.4 }); } return; }
      const { c, hold } = harmony(s.bar, s.i);
      const sag = -7 * Math.max(0, s.bar - 6) ** 1.7;
      const left = 4 - Math.floor(s.bar / 4.3);
      if (hold) { s.chord(c); c.slice(1).slice(0, left).forEach((m, j) => s.play('vox', m, 0.14, { len: s.dur * (hold + 1), bus: 'pad', wet: 0.6, cents: sag, pan: j * 0.5 - 0.5 })); s.play('vox', c[0] + 12, 0.24, { len: s.dur * (hold + 1), wet: 0.5, cents: sag }); }
      if (s.bar < 16) for (const n of at3(s.bar, s.i)) s.play('vox', n[2], 0.32, { len: n[1] * 4.5 * s.dur, wet: 0.55, cents: sag });
      if (r() < s.bar * 0.02) s.hit('geiger', 0.12, { pan: r() * 2 - 1, wet: 0.4 });
      if (s.bar === 16 && s.i === 0) s.hit('panne', 0.4, { wet: 0.5 });
    },
  },
];
