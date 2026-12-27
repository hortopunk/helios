/**
 * Corrections de la musique en cours de partie. Aucune note du thème ne change.
 * La règle : un seul chant à la fois, juste, au centre ; ce qui l'accompagne reste discret et symétrique.
 * Chaque morceau conclut le thème avant de céder la place, et le suivant le reprend au début.
 */
import { rng, type Instrument } from './instruments';
import { at3, at4, CUES, fold, harmony, Markov, MELODY, oomPah, ramp, step4, THEME, type Cue, type NoteOpts, type Step } from './score';
import { CUES2 } from './score2';

let r = rng(1926);
let line: number[] = MELODY.slice(0, 24);
let model = new Markov(MELODY, r);
export function dryRun3(f: () => void): void {
  const keep = { r, line, model };
  try { f(); } finally { ({ r, line, model } = keep); }
}

const V = (id: string) => CUES2.find((c) => c.id === id) ?? CUES.find((c) => c.id === id)!;

/**
 * D'un morceau à l'autre. Celui qui part va au bout de sa phrase, puis joue la fin du thème, qui se
 * repose sur ré. Celui qui arrive commence par le début du même thème : la mélodie ne s'interrompt pas,
 * elle change de mains. `sing` : qui chante la fin.
 */
interface Outro { sing: Instrument; g: number; /** Joue la fin du thème lui-même, à sa façon. */ own?: boolean }
export const OUTROS: Record<string, Outro> = {
  maison: { sing: 'piano', g: 0.5, own: true },
  atelierb: { sing: 'piano', g: 0.5, own: true },
  verbatim: { sing: 'piano', g: 0.46, own: true },
  serveursb: { sing: 'lead', g: 0.28 },
  fievre: { sing: 'lead', g: 0.34 },
  langueb: { sing: 'chip', g: 0.16 },
  guerre: { sing: 'lead', g: 0.3 },
};
/** Ces changements suivent l'image de près : deux mesures pour finir la phrase, deux pour conclure, au lieu de quatre et quatre. */
export const QUICK = ['langueb', 'rouge', 'centrale'];

/** La fin du thème, aux mesures 13 à 16, par les machines qui s'en vont. */
export function conclude(s: Step, o: Outro): void {
  const b = s.bar % 16;
  const { c, hold } = harmony(b, s.i, 16);
  if (hold) {
    s.chord(c);
    c.slice(1).forEach((m, j) => s.play('juno', m, 0.13, { len: s.dur * (hold + 1), bus: 'pad', wet: 0.4, pan: j * 0.35 - 0.35 }));
  }
  for (const n of at4(b, s.i)) s.play(o.sing, n[2], o.g, { len: n[1] * 5.3 * s.dur, wet: 0.4 });
  if (s.i % 2 === 0 && b < 15) s.play('abass', fold(c[0], 33), s.i % 4 ? 0.2 : 0.3, { len: s.dur * 1.6 });
  if (b === 15 && s.i === 0) s.play('abass', 38, 0.3, { len: s.dur * 14 });
  if (s.i % 4 === 0) s.hit('kick80', 0.36);
  if (s.i % 4 === 2) s.hit('hat80', 0.12, { pan: 0.12 });
}
/** Celui qui arrive se glisse sous les deux dernières mesures : un instrument à lui, sur les accords de la fin. */
export function announce(id: string, s: Step, steps: number): void {
  const { c, hold } = harmony(s.bar % 16, s.i, steps);
  if (id === 'atelierb') { if (s.i % 4 === 0) s.play('pluck', c[1 + (s.i / 4) % 3] + 12, s.bar % 2 ? 0.16 : 0.1, { pan: 0.2, wet: 0.25 }); return; }
  if (id === 'rouge' || !hold) return;
  c.slice(1).forEach((m, j) => s.play('juno', m, s.bar % 2 ? 0.1 : 0.06, { len: s.dur * (hold + 1), rel: 1, bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.5 }));
}
/** Celui qui part double encore le début du thème, de plus en plus loin, quand l'autre le joue avec d'autres sons. */
export const HANDS: Record<string, Instrument> = { 'verbatim>serveursb': 'piano', 'fievre>langueb': 'lead', 'guerre>langueb': 'lead' };

const slow = (bar: number, i: number) => { const k = (bar % 2) * 16 + i; return THEME[(bar >> 1) % 16].filter((n) => step4(n) * 2 === k); };
/** Une note et ses échos, tout près du centre. */
function echo(s: Step, n: Instrument, m: number, g: number, o: NoteOpts = {}, times = 2): void {
  const p = o.pan ?? 0.15;
  for (let k = 0; k <= times; k++) s.play(n, m, g * 0.42 ** k, { ...o, pan: k % 2 ? -p : p, late: (o.late ?? 0) + s.dur * 3 * k });
}
/** Les secondes de l'éveil : l'accord de la, celui de mi, puis il résonne. */
const WAKE = { la: 1.7, mi: 3.5, end: 7.2 };
/** Le même grand accord majeur, posé sur la puis sur mi : la cadence d'un ordinateur qui s'ouvre. */
const BIG = [40, 47, 56, 59, 64, 66, 68, 71, 76];
/** Les notes claires qui montent dans chaque accord : [secondes après lui, note]. */
const SPARKS: [number, number][][] = [[[0.6, 76], [1.2, 81]], [[0.6, 80], [1.2, 83], [1.8, 88]]];

export const CORRECTIONS: Cue[] = [
  {
    ...V('atelier'), id: 'atelierb', title: "L'atelier", bars: 128,
    idea: 'La même valse. Et chaque tour a sa couleur : la presse se tait un moment, le violoncelle prend le thème, la corde pincée le double.',
    start: () => { r = rng(20); },
    step(s) {
      const { c, hold } = harmony(s.bar, s.i);
      const f = s.fever;
      const q = ramp(f, 0.15, 0.4); // la fièvre de ce morceau : elle y va de 0,17 à 0,39
      const b = s.bar % 32;
      const turn = (s.bar >> 5) % 4;
      const second = b >= 16;
      const alone = turn === 1 && second && b < 24;
      const sung = turn === 2 && second;
      const twin = turn === 3 && second;
      const h = () => (r() - 0.4) * 0.014;
      if (hold) s.chord(c);
      if (!alone) {
        if (s.i === 0) s.hit('press', 0.5);
        if ((s.i === 4 || s.i === 8) && f > 0.12) s.hit('clack', 0.13 * ramp(f, 0.1, 0.5) + 0.04, { pan: 0.15 });
        if (r() < 0.2 + 0.45 * f) s.hit(['tick', 'tick2', 'tick3'][Math.floor(r() * 3)], (0.08 + r() * 0.08) * (0.6 + f), { pan: s.i % 2 ? 0.2 : -0.2, late: r() * 0.02, wet: 0.12 });
      }
      if (s.i === 8 && s.bar % 8 === 7) s.hit('ting', 0.1, { pan: 0.25, wet: 0.4 });
      if (!sung) for (const n of at3(s.bar, s.i)) s.play('piano', n[2], (n[3] ?? (n[0] === 0 ? 0.62 : 0.5)) * 0.9, { late: h(), wet: 0.32, len: n[3] ? n[1] * 4 * s.dur : undefined });
      if (s.bar >= 8 || f > 0.2) {
        if (s.i === 0) s.play('piano', c[0], 0.32, { late: h(), pan: -0.1 });
        if ((s.i === 4 || s.i === 8) && !alone) for (const m of oomPah(s.bar, s.i, c)) s.play('piano', m, 0.17, { late: h(), pan: -0.1 });
      }
      if (twin) for (const n of at3(s.bar, s.i)) s.play('pluck', n[2] + 12, 0.2, { wet: 0.35, late: h() });
      else if (s.i % 2 === 0) { const m = [c[0] + 12, c[2], c[3], c[1] + 12, c[3], c[2]][s.i / 2]; s.play('pluck', m, (s.i ? 0.12 : 0.18) + 0.05 * f, { pan: 0.2, wet: 0.22, late: r() * 0.01 }); }
      if (sung) for (const n of at3(s.bar, s.i)) s.play('cello', n[2] - 12, 0.3, { len: n[1] * 4 * s.dur * 1.15, wet: 0.45 });
      else if (q > 0.4 && hold) s.play('cello', c[1], 0.17 * ramp(q, 0.4, 0.7), { len: s.dur * (hold + 1), bus: 'pad', wet: 0.45, pan: -0.2 });
    },
  },
  {
    ...V('serveurs'), id: 'serveursb', title: 'La salle des serveurs', bars: 128, bpm: (f) => 110 + 10 * ramp(f, 0.47, 0.64),
    idea: 'La basse s’ouvre et la batterie se remplit du début à la fin du morceau. La puce se tait quand le thème chante : un seul chant à la fois.',
    start: () => { r = rng(1); model = new Markov(MELODY, r); },
    step(s) {
      const k = (s.bar % 2) * 16 + s.i;
      const first = s.bar < 4; // la puce reprend le thème là où le morceau d'avant l'a laissé, puis elle improvise
      const { c, hold } = first ? harmony(s.bar, s.i, 16) : harmony(s.bar >> 1, k, 32);
      const q = ramp(s.fever, 0.47, 0.64); // la fièvre de ce morceau : elle y va de 0,48 à 0,62
      const b = s.bar % 32;
      const turn = (s.bar >> 5) % 4;
      const hush = turn === 1 && b >= 8 && b < 16;
      const half = turn === 3 && b < 16;
      const sung = b >= 16 || half;
      if (hold) s.chord(c);
      if (s.i === 0 && s.bar % 2 === 0) line = model.write(12);
      const open = Math.min(1, q * 0.7 + 0.3 * ((s.bar % 8) / 8));
      const m = fold(c[0], 33) + (s.i === 7 || s.i === 14 ? 12 : 0);
      const acc = [1, 0.55, 0.75, 0.6][s.i % 4] * 0.42 * 1.4;
      s.play('abass', m, acc * (1 - open * 0.75), { len: s.dur * 0.8 });
      if (open > 0.03) s.play('abassOpen', m, acc * open * 0.7, { len: s.dur * 0.8, wet: 0.05 });
      if ((s.bar >= 4 || q > 0.8) && !hush) {
        if (s.i % (half ? 16 : 8) === 0 || (q > 0.55 && !half && s.i % 4 === 0)) { s.hit('kick80', 0.4); s.duck(); }
        if (s.i % 8 === 4 && (!half || s.i === 12)) s.hit('snare80', 0.13 + 0.12 * q, { wet: 0.12 });
        if (s.i % 4 === 2) s.hit('hat80', 0.1 + 0.1 * q, { pan: 0.12 });
      }
      const slot = [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27, 30].indexOf(k);
      if (first) for (const n of at4(s.bar, s.i)) s.play('chip', n[2] + 12, 0.16, { pan: 0.1, wet: 0.25 });
      else if (slot >= 0 && !sung && (s.bar >> 2) % 4 !== 3) echo(s, 'chip', line[slot] + (slot % 3 === 2 ? 12 : 0), 0.15, { pan: 0.2, wet: 0.2 }, 1);
      if (hold) c.slice(1).forEach((x, j) => s.play('juno', x, 0.11 + 0.05 * q, { len: s.dur * (hold + 1), bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.35 }));
      if (sung) for (const n of slow(s.bar, s.i)) {
        const len = n[1] * 10.6 * s.dur;
        if (turn === 2) { s.play('talk', n[2], 0.32, { len, wet: 0.45 }); s.play('hold', n[2], 0.05, { len, wet: 0.45 }); }
        else s.play('lead', n[2], 0.3, { len, wet: 0.45 });
      }
      if (b % 16 === 14 && s.i === 0) s.hit('riser', 0.08, { wet: 0.2 });
    },
  },
  {
    ...V('langue'), id: 'langueb', title: 'La langue', bpm: (_f, _b, rush = 0) => 104 + 26 * rush,
    idea: 'Le tempo, la basse et la batterie suivent les recettes. Les phrases, elles, restent justes et se raréfient jusqu’à la porte : à la fin, les machines ne savent plus dire que la, ré, mi.',
    start: () => { r = rng(9); model = new Markov(MELODY, r); line = MELODY.slice(0, 24); },
    step(s) {
      const w = s.wear ?? 0;
      const run = s.rush ?? 0;
      const b = s.bar % 4;
      if (s.i === 0) { s.chord([38, 57, 62, 69]); if (b === 0) line = model.write(24); }
      // Une phrase, puis un silence. Elles raccourcissent à mesure que plus personne ne lit.
      const said = w < 0.4 ? 3 : w < 0.7 ? 2 : 1;
      const words = w < 0.55 ? 5 : w < 0.8 ? 4 : 3;
      const k = s.i % 3 === 0 ? s.i / 3 : 9;
      if (w < 0.4 && s.bar < 4) { // elle commence par le début du thème, entier, avant de le défaire
        for (const n of at4(s.bar, s.i)) { s.play('talk', n[2] - 12, 0.25, { pan: -0.12, wet: 0.3 }); s.play('chip', n[2], 0.12, { pan: 0.12, wet: 0.35 }); }
      } else if (b < said && k < words) {
        const m = w >= 0.9 ? MELODY[k] : line[b * 5 + k];
        s.play('talk', m - 12, 0.25, { pan: -0.12, wet: 0.3 });
        s.play('chip', m, 0.11, { pan: 0.12, wet: 0.35 });
      }
      if (s.i === 0 && s.bar % 2 === 0) [50, 57, 62].forEach((m, j) => s.play('juno', m, 0.15, { len: s.dur * 33, bus: 'pad', wet: 0.5, pan: j * 0.35 - 0.35 }));
      // L'argent bat la mesure.
      if (s.i % 2 === 0) {
        const open = ramp(run, 0.2, 0.9) * 0.8;
        const acc = s.i % 4 ? 0.2 : 0.28;
        const m = s.i === 14 && run > 0.3 ? 50 : 38;
        s.play('abass', m, acc * (1 - open * 0.7), { len: s.dur * 1.5 });
        if (open > 0.03) s.play('abassOpen', m, acc * open, { len: s.dur * 1.5 });
      }
      const every = run < 0.25 ? 32 : run < 0.5 ? 8 : 4;
      if ((s.bar * 16 + s.i) % every === 0) { s.hit('kick80', 0.4); s.duck(); }
      if (run > 0.12 && s.i % 4 === 2) s.hit('hat80', 0.14 * ramp(run, 0.12, 0.6), { pan: 0.12 });
      if (run > 0.35 && s.i % 8 === 4) s.hit('snare80', 0.24 * ramp(run, 0.35, 0.75), { wet: 0.15 });
    },
  },
  {
    id: 'eveil', title: 'L’éveil d’Hélios', steps: 12, bars: 4, hold: 4, bpm: () => (180 * 4) / WAKE.end, hall: 0.7,
    when: 'Hélios s’éveille et cherche l’extérieur.',
    idea: 'La musique s’éloigne. Deux grands accords majeurs, la puis mi : les cordes les ouvrent, le piano les pose, quelques notes claires montent. Un ordinateur s’allume.',
    step(s) {
      const now = (s.bar * 12 + s.i) * s.dur;
      const at = (t: number) => (t >= now - 1e-6 && t < now + s.dur - 1e-6 ? t - now : null);
      ([[WAKE.la, -7, WAKE.mi - WAKE.la, 0.85], [WAKE.mi, 0, 3.4, 1]] as const).forEach(([t, up, len, g], k) => {
        const swell = at(t - 0.3); // les nappes s'ouvrent un peu avant que le piano ne tombe
        const rel = k ? 2 : 0.35;
        if (swell !== null) {
          [52, 59, 64, 68, 71].forEach((m, j) => s.play('juno', m + up, g * 0.1, { late: swell, len, rel, bus: 'pad', wet: 0.6, pan: j * 0.15 - 0.3 }));
          [40, 47, 56, 64, 71, 76].forEach((m, j) => s.play('strings', m + up, g * 0.11, { late: swell, len, rel, wet: 0.6, pan: 0.3 - j * 0.12 }));
        }
        const late = at(t);
        if (late !== null) {
          s.chord([40, 56, 59, 64].map((m) => m + up));
          BIG.forEach((m, j) => s.play('piano', m + up, g * (m === 76 ? 0.5 : m === 40 ? 0.42 : 0.24), { late: late + 0.03 * j, len: k ? undefined : len - 0.03 * j, rel, wet: 0.5, pan: j * 0.05 - 0.2 }));
        }
        SPARKS[k].forEach(([u, m], j) => { const l = at(t + u); if (l !== null) s.play('bells', m, 0.07 * g, { late: l, wet: 0.7, pan: j % 2 ? 0.15 : -0.15 }); });
      });
    },
  },
];
