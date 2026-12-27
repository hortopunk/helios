/**
 * Version 2 : les machines ont leur propre époque. Une puce 8 bits d'abord, puis les synthés analogiques
 * qui pulsent, à la manière des génériques électroniques des années 80. Les humains gardent le piano de la version 1.
 */
import { rng } from './instruments';
import { alien, at3, at4, C, CUES, fold, harmony, maj, major, Markov, MELODY, oomPah, ramp, step4, THEME, type Cue, type NoteOpts, type Step } from './score';
import type { Instrument } from './instruments';
import { B } from '../data/balance';

let r = rng(1983);
let line: number[] = MELODY.slice(0, 24);
let model = new Markov(MELODY, r);
export function dryRun2(f: () => void): void {
  const keep = { r, line, model };
  try { f(); } finally { ({ r, line, model } = keep); }
}

/** Une note et ses échos à la croche pointée, d'un côté puis de l'autre. */
function echo(s: Step, n: Instrument, m: number, g: number, o: NoteOpts = {}, times = 2): void {
  const p = o.pan ?? 0.3;
  for (let k = 0; k <= times; k++) s.play(n, m, g * 0.42 ** k, { ...o, pan: k % 2 ? -p : p, late: (o.late ?? 0) + s.dur * 3 * k });
}
const minor = (c: number[]) => c.some((m) => (m - c[0]) % 12 === 3);
/** Le thème deux fois plus lent, sur deux mesures : la grande phrase des machines. */
const slow = (bar: number, i: number) => { const k = (bar % 2) * 16 + i; return THEME[(bar >> 1) % 16].filter((n) => step4(n) * 2 === k); };
/** Basse en doubles croches : le filtre s'ouvre avec la fièvre. */
function pulse(s: Step, root: number, open: number, g: number): void {
  const m = fold(root, 33) + (s.i === 7 || s.i === 14 ? 12 : 0);
  const acc = [1, 0.55, 0.75, 0.6][s.i % 4] * g * 1.4;
  s.play('abass', m, acc * (1 - open * 0.75), { len: s.dur * 0.8 });
  if (open > 0.03) s.play('abassOpen', m, acc * open * 0.8, { len: s.dur * 0.8, wet: 0.05 });
}

const V1 = (id: string) => CUES.find((c) => c.id === id)!;

/**
 * Les mesures de « La fonte », en secondes, calées sur la fin 2 (B.ending.last). Du clic au noir : huit mesures du thème.
 * Une mesure de silence dans le noir. Quand l'écran revient : les trois dernières mesures du thème, jusqu'au
 * dernier encadré arraché. Puis le temps que l'écran des IA reste seul. Le tempo est celui de toujours, à 8 % près.
 */
const MELT = (() => {
  const { enter, dark, last } = B.ending;
  const bars = (from: number, n: number, secs: number) => {
    const laps = Array.from({ length: n }, (_, k) => 180 / (66 - 1.7 * (from + k)));
    const all = laps.reduce((a, x) => a + x, 0);
    return laps.map((x) => (x * secs) / all);
  };
  return [...bars(0, 8, enter + dark), last.back - dark, ...bars(13, 3, last.alone - last.back), last.black - last.alone];
})();

const MACHINES: Cue[] = [
  {
    ...V1('verbatim'), level: 0.85, hall: 0.25,
    idea: 'Le piano joue, une puce 8 bits le répète sur un seul canal. Elle répond de plus en plus vite, puis joue avant lui. À la fin, il se tait.',
    start: () => { r = rng(5); },
    step(s) {
      const { c, hold } = harmony(s.bar, s.i, 16);
      const root = c === C.DmA ? C.Dm : c;
      const f = s.fever;
      const p = Math.floor((s.bar % 32) / 8);
      const lag = [8, 4, 0, -2][p];
      if (hold) s.chord(c);
      if ([0, 6, 12].includes(s.i) || (f > 0.5 && s.i === 14)) s.play('tri', fold(c[0], 33) + (s.i === 14 ? 12 : 0), 0.3, { len: s.dur * 3.4 });
      if (s.i % 8 === 0) { s.hit(p < 2 ? 'pulse' : 'kick80', 0.36); s.duck(); }
      if (s.i % 8 === 4) s.hit('bitSnare', 0.11, { pan: 0.1, wet: 0.15 });
      if (s.i % 4 === 2 || (f > 0.45 && s.i % 2 === 0)) s.hit('bit', 0.045 + 0.03 * f, { pan: s.i % 4 ? 0.4 : -0.4 });
      if (p < 3 || s.bar % 4 === 0) for (const n of at4(s.bar, s.i)) s.play('piano', n[2], 0.62 - p * 0.1, { late: 0.01 + r() * 0.02, pan: -0.25, wet: 0.3 });
      const g = s.bar * 16 + s.i - lag;
      if (g >= 0) for (const n of at4(Math.floor(g / 16), g % 16)) echo(s, 'chip', n[2] + (p === 3 ? 0 : 12), 0.12 + p * 0.03, { pan: 0.35, wet: 0.15 }, p < 2 ? 1 : 2);
      if (hold || (f > 0.6 && s.i === 8)) s.play(minor(root) ? 'arpMin' : 'arpMaj', fold(root[0], 57), 0.05 + 0.05 * ramp(f, 0.2, 0.8), { pan: -0.5, wet: 0.25 });
      if (hold && p >= 2) c.slice(1).forEach((m, j) => s.play('juno', m, 0.08 + 0.05 * f, { len: s.dur * (hold + 1), bus: 'pad', pan: j * 0.65 - 0.65, wet: 0.35 }));
    },
  },
  {
    ...V1('serveurs'), level: 0.76, hall: 0.45, beds: { hum: 0.035 }, bpm: (f) => 110 + 6 * f,
    idea: 'Une basse analogique qui pulse sans respirer, comme un voyant qui clignote. Au-dessus, la puce invente des suites au thème, puis un grand synthé le chante au ralenti.',
    start: () => { r = rng(1); model = new Markov(MELODY, r); },
    step(s) {
      const k = (s.bar % 2) * 16 + s.i;
      const { c, hold } = harmony(s.bar >> 1, k, 32);
      const f = s.fever;
      const b = s.bar % 32;
      if (hold) s.chord(c);
      if (s.i === 0) { if (s.bar % 2 === 0) line = model.write(12); }
      pulse(s, c[0], Math.min(1, ramp(f, 0.25, 1) * 0.7 + 0.3 * ((s.bar % 8) / 8)), 0.42);
      if (b >= 4 || f > 0.6) {
        if (s.i % 8 === 0 || (f > 0.5 && s.i % 4 === 0)) { s.hit('kick80', 0.4); s.duck(); }
        if (s.i % 8 === 4) s.hit('snare80', 0.13 + 0.13 * f, { wet: 0.12 });
        if (s.i % 4 === 2) s.hit('hat80', 0.16 + 0.12 * f, { pan: 0.25 });
      }
      const slot = [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27, 30].indexOf(k);
      if (slot >= 0 && (s.bar >> 2) % 4 !== 3) echo(s, 'chip', line[slot] + (slot % 3 === 2 ? 12 : 0), 0.16, { pan: 0.45, wet: 0.2 });
      if (f > 0.35 && s.i % 2 === 1) s.play('thin', c[1 + ((s.i >> 1) % 3)] + 24, 0.05 * f, { pan: s.i % 4 === 1 ? -0.7 : 0.7, wet: 0.15 });
      if (hold) c.slice(1).forEach((m, j) => s.play('juno', m, 0.11 + 0.06 * f, { len: s.dur * (hold + 1), bus: 'pad', pan: j * 0.65 - 0.65, wet: 0.35 }));
      if (b >= 16) for (const n of slow(s.bar, s.i)) echo(s, 'lead', n[2], 0.29, { len: n[1] * 10.6 * s.dur, wet: 0.4, pan: 0.12 }, 1);
      if (b % 16 === 14 && s.i === 0) s.hit('riser', 0.12, { wet: 0.2 });
    },
  },
  {
    ...V1('fievre'), level: 0.66, hall: 0.4, beds: { shepard: 0.1 }, bpm: (f) => 122 + 14 * f,
    idea: 'Le générique de ta propre chute : batterie des années 80, basse grande ouverte, thème hurlé par les synthés, et toujours cette montée sans fin. Tout grimpe d’un demi-ton toutes les huit mesures.',
    start: () => { r = rng(3); model = new Markov(MELODY, r); },
    step(s) {
      const up = (s.bar >> 3) % 6;
      const base = [C.Dm, C.Bb, C.Gm, C.A][(s.bar >> 1) % 4];
      const c = base.map((m) => m + up);
      const f = s.fever;
      if (s.i === 0) { s.chord(c); if (s.bar % 2 === 0) line = model.write(16); }
      const fill = s.bar % 8 === 7 && s.i >= 8;
      pulse(s, c[0], 0.35 + 0.65 * f, 0.4);
      if (s.i % 4 === 0 && !fill) { s.hit('kick80', 0.44); s.duck(); }
      if (s.i % 8 === 4 && !fill) s.hit('snare80', 0.42, { wet: 0.15 });
      if (fill && [8, 10, 11, 12, 14, 15].includes(s.i)) s.hit(s.i < 12 ? 'tom80' : 'snare80', 0.3, { cents: s.i < 12 ? (10 - s.i) * 250 : 0, pan: (s.i - 11) / 6, wet: 0.2 });
      if (s.i % 2 === 0) s.hit(s.i % 4 === 2 ? 'open80' : 'hat80', (s.i % 4 ? 0.14 : 0.12) + 0.12 * f, { pan: 0.25 });
      if (s.bar % 8 === 6 && s.i === 0) s.hit('riser', 0.14, { wet: 0.2 });
      const t = [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[3] + 12];
      s.play('thin', t[(s.i + s.bar * 2) % 6] + 12, 0.1 + 0.06 * f, { pan: s.i % 2 ? 0.55 : -0.55, wet: 0.15 });
      if ([0, 3, 6].includes(s.i) && s.bar % 2 === 0 && f > 0.3) for (const m of c.slice(1)) s.play('brass', m + 12, 0.13 + 0.05 * f, { pan: (m - c[2]) / 12, wet: 0.25 });
      if (s.bar >= 8 || f > 0.4) for (const n of at4(s.bar, s.i)) { s.play('lead', n[2] + up, 0.36, { len: n[1] * 5.3 * s.dur, wet: 0.35 }); if (f > 0.7) s.play('hold', n[2] + up + 12, 0.045, { len: n[1] * 5.3 * s.dur, wet: 0.3, pan: 0.3 }); }
      if (f > 0.6 && s.i % 4 === 3) s.play('chip', fold(line[(s.i >> 2) + (s.bar % 4) * 4] + up, 81), 0.08, { pan: -0.6, wet: 0.3 });
      if (s.i === 0 && s.bar % 2 === 0) c.slice(1).forEach((m, j) => s.play('juno', m, 0.14 + 0.06 * f, { len: s.dur * 33, bus: 'pad', pan: j * 0.65 - 0.65, wet: 0.3 }));
    },
  },
  {
    ...V1('langue'), level: 0.82, hall: 0.7, beds: { hum: 0.05 },
    idea: 'Les puces parlent entre elles et s’entraînent sur ce qu’elles viennent de dire. Les phrases se raccourcissent, bégaient, glissent vers une gamme qui n’est plus la nôtre.',
    start: () => { r = rng(9); model = new Markov(MELODY, r); line = MELODY.slice(0, 24); },
    step(s) {
      const g = Math.floor((s.bar % 32) / 4);
      if (s.i === 0 && s.bar % 4 === 0) { line = model.write(24); model = new Markov(s.bar % 32 === 0 ? MELODY : line.slice(0, Math.max(5, 24 - g * 3)), r); }
      const odd = g / 7;
      if (s.i === 0) s.chord([38, 57, 62, 69]);
      const k = s.bar * 16 + s.i;
      const span = [16, 15, 14, 13, 11, 11, 7, 7][g];
      const u = k % span;
      if ([0, 3, 6, 9, 12].includes(u)) {
        const m = line[Math.floor(k / 3) % line.length];
        const pan = Math.sin(k) * 0.7;
        const stutter = r() < 0.08 + g * 0.05 ? 4 : 1;
        for (let j = 0; j < stutter; j++) s.play('talk', m - 12, 0.27 * 0.85 ** j, { pan, wet: 0.25, cents: alien(m, odd), late: j * s.dur * 0.5, len: stutter > 1 ? s.dur * 0.4 : undefined });
        s.play(g % 2 ? 'thin' : 'chip', m + (g > 4 ? 12 : 0), 0.12, { pan: -pan, wet: 0.35, cents: alien(m, odd) });
      }
      if (u === 1 || u === 5 || (g > 3 && u === 6)) s.hit('bit', 0.09, { pan: r() * 2 - 1, wet: 0.15 });
      if (k % (span * 2) === 0) { s.hit('kick80', 0.45); s.duck(); }
      if (k % (span * 2) === span) s.hit('bitSnare', 0.14, { wet: 0.4 });
      if (u % 2 === 0) s.play(g > 3 ? 'abassOpen' : 'abass', 38 + (u === 10 ? 12 : 0), 0.22, { len: s.dur * 0.9 });
      if (s.i === 0 && s.bar % 2 === 0) [50, 57, 62, 66, 69].slice(0, 3 + (g >> 1)).forEach((m, j) => s.play('juno', m, 0.14, { len: s.dur * 33, bus: 'pad', wet: 0.5, pan: j * 0.3 - 0.5, cents: alien(m, odd) }));
    },
  },
  {
    ...V1('guerre'), level: 0.72, beds: {},
    idea: 'À gauche, le récit chante au synthé analogique. À droite, le calcul compte en 8 bits. Ils se coupent la parole, de plus en plus court.',
    start: () => { r = rng(66); },
    step(s) {
      const c = [C.Dm, C.Dm, C.Bb, C.A][(s.bar >> 1) % 4];
      const b = s.bar % 24;
      const turn = b < 8 ? 32 : b < 16 ? 16 : b < 20 ? 8 : 4;
      const k = s.bar * 16 + s.i;
      const left = Math.floor(k / turn) % 2 === 0;
      if (s.i === 0) s.chord(c);
      if (k % turn === 0) { s.hit('tom80', 0.4, { pan: left ? -0.6 : 0.6, wet: 0.3, cents: -500 }); }
      if (s.i % 4 === 0) { s.hit('kick80', 0.44); s.duck(); }
      if (s.i % 8 === 4) s.hit(left ? 'snare80' : 'bitSnare', left ? 0.34 : 0.2, { pan: left ? -0.3 : 0.3, wet: 0.12 });
      if (left) {
        for (const n of at4(s.bar, s.i)) s.play('lead', n[2], 0.34, { len: n[1] * 5.5 * s.dur, pan: -0.7, wet: 0.4 });
        if (s.i === 0) for (const m of c.slice(1)) s.play('juno', m, 0.17, { len: s.dur * 16, pan: -0.5, wet: 0.35 });
      } else {
        if ([0, 2, 3, 5, 7, 11, 13].includes(s.i)) s.play('thin', [c[3], c[3] + 12, c[2] + 12][s.i % 3] + 12, 0.3, { pan: 0.7, wet: 0.08 });
        if (s.i % 4 === 0) s.play(minor(c) ? 'arpMin' : 'arpMaj', fold(c[0], 57), 0.13, { pan: 0.5, wet: 0.1 });
        s.hit('bit', 0.06, { pan: 0.8 });
      }
      pulse(s, c[0], left ? 0.6 : 0.15, 0.36);
    },
  },
  {
    ...V1('centrale'), level: 0.7, hall: 0.85, beds: { hum: 0.05 },
    idea: 'Le thème à l’envers, grondé par un synthé, dans un hall de béton. Une alarme de console, un compteur qui s’affole.',
    start: () => { r = rng(235); },
    step(s) {
      const b = s.bar % 16;
      if (s.i === 0) s.chord([38, 56, 62, 68]);
      if (r() < 0.12 + b * 0.035) s.hit('geiger', 0.22 + r() * 0.2, { pan: r() * 1.6 - 0.8, late: r() * 0.08, wet: 0.25 });
      if (s.i === 0 && b % 2 === 0) { s.hit('boom', 0.42, { wet: 0.45 }); for (const m of [50, 56, 62]) s.play('juno', m, 0.16, { len: s.dur * 33, bus: 'pad', wet: 0.6, pan: (m - 56) / 9 }); }
      if (s.i % 2 === 0) s.play(b >= 8 ? 'abassOpen' : 'abass', 38 + (s.i === 14 ? 6 : 0), (s.i % 4 ? 0.16 : 0.26) + b * 0.004, { len: s.dur * 1.2, wet: 0.1 });
      if (s.i % 8 === 0 && b >= 8) { s.play('hold', s.i ? 80 : 74, 0.12, { len: s.dur * 6, wet: 0.55 }); s.hit('kick80', 0.36); }
      for (const n of THEME[b].filter((x) => Math.round(x[0] * 5) === s.i)) s.play('lead', 124 - n[2], 0.32, { len: n[1] * 5.5 * s.dur, wet: 0.5 });
    },
  },
  {
    ...V1('dehors'),
    idea: 'La valse revient, à trois temps, en majeur. La puce ne copie plus : elle accompagne le piano, tout bas.',
    start: () => { r = rng(100); },
    step(s) {
      const { c: c0, hold } = harmony(s.bar, s.i);
      const c = major(c0);
      if (hold) s.chord(c);
      for (const n of at3(s.bar, s.i)) { s.play('piano', maj(n[2]), 0.6, { late: r() * 0.02, wet: 0.35 }); if (s.bar >= 8) s.play('cello', maj(n[2]) - 12, 0.17, { len: n[1] * 4.4 * s.dur, wet: 0.5, pan: -0.3 }); if (s.bar >= 16) s.play('lead', maj(n[2]), 0.09, { len: n[1] * 4.4 * s.dur, wet: 0.6, pan: 0.3 }); }
      if (s.i === 0) s.play('piano', c[0], 0.36, { pan: -0.15, late: r() * 0.02 });
      if (s.i === 4 || s.i === 8) for (const m of oomPah(s.bar, s.i, c)) s.play('piano', m, 0.18, { late: r() * 0.02 });
      if (s.bar >= 4 && s.i % 2 === 0) s.play('chip', [c[3], c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 12, c[1] + 12][s.i / 2] + 12, 0.035, { pan: 0.45, wet: 0.5 });
      if (s.bar >= 8 && hold) c.slice(1).forEach((m, j) => s.play('juno', m, 0.08, { len: s.dur * (hold + 1), bus: 'pad', pan: j * 0.65 - 0.65, wet: 0.5 }));
    },
  },
  {
    ...V1('fonte'), bars: MELT.length, bpm: (_f, b) => 180 / MELT[Math.min(b, MELT.length - 1)], level: 0.74, hall: 0.65,
    idea: 'Les synthés jouent la valse une dernière fois. Le noir, une mesure de silence. L’écran revient : la fin du thème, affaissée comme une bande qui fond, les voix s’éteignent une à une. Puis l’écran des IA s’éteint, sur une seule touche.',
    start: () => { r = rng(0); },
    step(s) {
      if (s.bar === 8) return; // le noir
      const b = s.bar < 8 ? s.bar : s.bar + 4;
      if (b > 15) { // l'écran des IA reste seul ; il s'éteint aux deux tiers de la mesure (B.ending.last.shut)
        if (b === 16 && s.i === 8) { s.hit('panne2', 0.4, { wet: 0.4 }); s.play('piano', 69, 0.4, { wet: 0.4 }); }
        return;
      }
      const { c, hold } = harmony(b, s.i);
      const sag = -7 * Math.max(0, b - 6) ** 1.7;
      const left = 4 - Math.floor(b / 4.3);
      if (hold) { s.chord(c); c.slice(1).slice(0, left).forEach((m, j) => s.play('juno', m, 0.2, { len: s.dur * (hold + 1), bus: 'pad', wet: 0.45, cents: sag, pan: j * 0.5 - 0.5 })); }
      if (s.i % 4 === 0 && b < 13) s.play('abass', fold(c[0], 33), s.i ? 0.16 : 0.3, { len: s.dur * 3, cents: sag, wet: 0.1 });
      for (const n of at3(b, s.i)) { s.play('lead', n[2], 0.32, { len: n[1] * 4.5 * s.dur, wet: 0.45, cents: sag }); if (b < 8) s.play('hold', n[2] + 12, 0.05, { len: n[1] * 4.5 * s.dur, wet: 0.4, cents: sag }); }
      if (r() < b * 0.02) s.hit('bit', 0.1, { pan: r() * 2 - 1, wet: 0.3 });
    },
  },
];

/** La maison, l'atelier et le rouge restent aux humains : inchangés. */
export const CUES2: Cue[] = CUES.map((c) => MACHINES.find((m) => m.id === c.id) ?? c);
