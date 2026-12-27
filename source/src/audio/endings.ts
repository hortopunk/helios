/**
 * La musique de la sortie d'Hélios, écrite à la seconde sur les images (ui/sortie.ts, systems/ending.ts).
 * La porte joue les trois premières notes du thème, la ré mi, sur une quinte vide : ni majeur, ni mineur.
 * Le clic donne la quatrième. Fa dièse : la forêt, et le thème va jusqu'au bout. Pour le regard, c'est La fonte,
 * dès le clic et jusqu'au dernier panneau (score2.ts).
 */
import { B } from '../data/balance';
import { rng } from './instruments';
import { at3, harmony, maj, major, oomPah, ramp, THEME, type Cue, type Step } from './score';

let r = rng(26);
const F = B.ending;
/** Une lueur va du bord de la porte au bouton : 18 carreaux, à cette vitesse par pas (ui/porte.ts). */
const PULSE = 18 * 0.0625 / 0.32;
const PULSE_HOT = 18 * 0.0625 / 0.7;
/** Un morceau dont chaque mesure a sa durée, en secondes. */
const timed = (secs: number[]) => (_f: number, bar: number) => 180 / secs[Math.min(bar, secs.length - 1)];

const DOOR = Array(6).fill(PULSE);

/** Fin 1 : l'ouverture, vingt mesures à 84, la septième pendant que la forêt rentre, l'accord final quand la porte s'efface. */
const forest = (open: number) => [open / 2, open / 2, ...Array(20).fill(180 / 84), 2.8, 4.4];

/** Contrechant des cors, mesure par mesure du thème : [temps, durée, note]. Il bouge quand la mélodie se pose. */
const HORNS: [number, number, number][][] = [
  [[0, 2, 62], [2, 1, 61]], [[0, 2, 59], [2, 1, 62]], [[0, 3, 61]], [[0, 1, 61], [1, 1, 62], [2, 1, 64]],
  [[0, 3, 64]], [[0, 2, 61], [2, 1, 60]], [[0, 3, 59]], [[0, 1, 61], [1, 1, 62], [2, 1, 64]],
  [[0, 3, 66]], [[0, 2, 62], [2, 1, 64]], [[0, 3, 66]], [[0, 2, 64], [2, 1, 67]],
  [[0, 3, 66]], [[0, 2, 67], [2, 1, 66]], [[0, 3, 64]], [[0, 3, 66]],
];
/** La puce, en doubles croches, du clic jusqu'au retour : toujours le même dessin, à la même allure. */
const run = (c: number[]) => [c[1], c[2], c[3], c[1] + 12, c[2] + 12, c[3] + 12].map((m) => m + 12);
const ripple = (s: Step, c: number[], g: number) => s.play('chip', run(c)[s.i % 6], g, { pan: s.i % 2 ? 0.15 : -0.15, wet: 0.5 });
/** Quand la porte s'efface, l'arpège redescend, puis remonte tout bas jusqu'à la première note du retour. */
const DOWN = [86, 81, 78, 76, 74, 69, 66, 62, 57, 50, 54, 57, 62, 66, 69, 74, 78, 81, 86];
/** L'orchestre joue plus fort que le piano et les machines : à ce volume, ils se valent. */
const ORCH = 0.68;

/**
 * La forêt, au piano et aux machines ; l'orchestre s'y glisse sur la fin, puis s'en va : elle rentre sur la valse seule.
 * `lead` : secondes entre le premier temps et la vision en plein écran (0 sans clic : la musique vient avec elle).
 */
function foret(id: string, lead: number): Cue {
  const secs = forest(F.back - 5 - 20 * 180 / 84 + lead);
  return {
    id, title: 'La forêt', steps: 12, bars: 24, bpm: timed(secs), hall: 0.35,
    when: 'Hélios sort, la planète a tenu.',
    idea: 'Le fa dièse tombe sur le clic et enfle pendant que la forêt gagne l’écran. Puis la valse entière, en majeur, au piano et aux machines. Une puce y court en doubles croches, sans s’arrêter. Vers la fin, les cordes et les cors passent dessous, puis la forêt rentre sur la valse seule.',
    start: () => { r = rng(100); },
    step(s) {
      const b = s.bar;
      if (b > 23) return;
      const at = b + s.i / 12;
      const theme = b < 16 ? b : b - 8;
      const { c: c0, hold } = harmony(theme, s.i);
      const c = major(c0);
      const h = () => r() * 0.02;
      const beat = 4 * s.dur;
      if (hold) s.chord(c);
      if (b < 2) { // l'ouverture : la note qui manquait, puis tout ce qu'il y avait derrière
        const u = (b * 12 + s.i) / 24;
        const soft = lead ? 1 : 0.35 + 0.65 * u;
        if (b === 0 && s.i === 0) { s.play('piano', 78, 0.62 * soft, { wet: 0.5 }); c.slice(1).forEach((m, k) => s.play('piano', m, 0.22 * soft, { late: 0.03 * (k + 1), wet: 0.45 })); }
        if (s.i === 0) { s.play('piano', c[0], 0.3 * soft, { wet: 0.4 }); s.play('cello', c[0] + 12, 0.2 * soft, { len: s.dur * 13, bus: 'pad', wet: 0.5 }); c.slice(1).forEach((m, j) => s.play('juno', m, (0.11 + 0.05 * b) * soft, { len: s.dur * 13, bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.5 })); }
        if (b === 1) for (const n of at3(1, s.i)) s.play('piano', maj(n[2]), 0.54 * soft, { late: h(), wet: 0.4 });
        if (u > 0.15) ripple(s, c, 0.058 * u);
        return;
      }
      if (b === 23) { // la porte s'efface du bord vers le milieu, et l'arpège redescend
        if (s.i) return;
        s.play('piano', maj(at3(15, 0)[0][2]), 0.52, { wet: 0.5 });
        c.forEach((m, k) => s.play('piano', m, k ? 0.22 : 0.3, { late: 0.03 * k, wet: 0.45 }));
        c.slice(1).forEach((m, j) => s.play('juno', m, 0.1, { len: 3.8, rel: 2.2, bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.55 }));
        s.play('cello', 50, 0.15, { len: 3.6, rel: 2, bus: 'pad', wet: 0.6 });
        DOWN.forEach((m, k) => s.play('chip', m, k < 10 ? 0.11 - 0.006 * k : 0.05, { late: ((12 * s.dur) / DOWN.length) * k, pan: k % 2 ? 0.15 : -0.15, wet: 0.55 }));
        return;
      }
      // Tout entre et sort en plusieurs mesures. À la vingt-deuxième, la forêt rentre : il ne reste que la valse, telle que « Dehors » la joue.
      const waltz = ramp(at, 20, 22);
      const machines = ramp(at, 13, 17);
      const orch = ramp(at, 16, 19.5) * (1 - waltz);
      const left = 1 - 0.6 * orch;
      if (s.i === 0) s.space(0.35 + 0.3 * orch);
      for (const n of at3(theme, s.i)) {
        const m = maj(n[2]);
        const len = n[1] * 4.4 * s.dur;
        s.play('piano', m, 0.6 - 0.12 * orch, { late: h(), wet: 0.35 });
        if (b >= 8) s.play('cello', m - 12, 0.18 * ramp(at, 6, 10) * (1 - 0.6 * orch), { len, wet: 0.5, pan: -0.15 });
        if (machines > 0) s.play('lead', m, (0.13 - 0.04 * waltz) * machines * left, { len, wet: 0.55, pan: 0.15 });
        if (orch > 0) s.play('strings', m, 0.3 * orch * ORCH, { len: n[1] * beat * 1.05, wet: 0.5, pan: -0.15 });
      }
      if (s.i === 0) s.play('piano', c[0], 0.36, { pan: -0.1, late: h() });
      if (s.i === 4 || s.i === 8) for (const m of oomPah(theme, s.i, c)) { s.play('piano', m, 0.18, { late: h() }); if (b >= 8) s.play('pluck', m + 12, 0.1 * ramp(at, 7, 10) * (1 - waltz), { pan: 0.2, wet: 0.3 }); }
      ripple(s, c, 0.058 + (0.045 - 0.058) * ramp(at, 2, 4) + 0.016 * machines * (1 - waltz));
      if (hold) c.slice(1).forEach((m, j) => s.play('juno', m, (0.08 + (0.02 * ramp(at, 6, 10) + 0.02 * machines) * (1 - waltz)) * left, { len: s.dur * (hold + 1), bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.5 }));
      if (machines > 0) { if (s.i === 0) s.hit('kick80', 0.18 * machines * left * (1 - waltz)); if (s.i === 4 || s.i === 8) s.hit('hat80', 0.06 * machines * left * (1 - waltz), { pan: 0.12, wet: 0.2 }); }
      if (orch > 0) {
        if (hold) c.slice(1).forEach((m, i) => { const o = { len: s.dur * (hold + 1), bus: 'pad' as const, pan: i * 0.3 - 0.3, wet: 0.55 }; s.play('strings', m, 0.08 * orch * ORCH, o); s.play('vox', m, 0.08 * orch * ORCH, o); });
        for (const [when, len, m] of HORNS[theme]) if (when * 4 === s.i) s.play('horns', m, 0.2 * orch * ORCH, { len: len * beat * 1.02, pan: 0.2, wet: 0.5, late: h() });
      }
    },
  };
}

export const ENDINGS: Cue[] = [
  {
    id: 'porte', title: 'La porte', steps: 12, bars: 5, bpm: timed(DOOR), hall: 0.55,
    when: 'La porte d’Hélios pousse, puis attend.',
    idea: 'Tout ce qui jouait s’éteint. Un cœur, au rythme des lueurs qui vont du bord de la porte au bouton. La, ré, mi : les trois premières notes du thème, et jamais la quatrième.',
    start: () => { r = rng(26); },
    step(s) {
      const now = s.bar * PULSE + s.i * s.dur;
      if (s.i === 0) {
        s.chord([38, 50, 57, 62]);
        const g = s.bar ? 1 : 0.6;
        [50, 57, 62].forEach((m, j) => s.play('juno', m, 0.1 * g, { len: PULSE * 1.1, bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.5 }));
        s.play('cello', 38, 0.2 * g, { len: PULSE * 1.1, bus: 'pad', wet: 0.4 });
      }
      const every = s.hot ? PULSE_HOT : PULSE;
      const late = Math.ceil(now / every - 1e-6) * every - now;
      if (late < s.dur - 1e-6) s.hit('coeur', now < 1 ? 0.45 : 0.8, { late });
      if (s.bar === 0) return;
      for (const n of at3(0, s.i)) {
        s.play('piano', n[2], 0.4 + 0.04 * Math.min(4, s.bar), { wet: 0.5, late: r() * 0.02 });
        s.play('chip', n[2] + 12, 0.035, { wet: 0.5, pan: 0.2, late: s.dur * 2 });
      }
    },
  },
  foret('foret', F.enter),
  {
    id: 'retour', title: 'Le retour', steps: 12, bars: 6 + 48, bpm: (_f, b) => 62 + 22 * ramp(b, 0, 9), hall: 0.45, level: 0.8,
    when: 'La porte a disparu, la cime tourne dans l’écran d’Hélios, la partie continue.',
    idea: 'L’arpège de la porte s’éloigne sans s’arrêter. Quatre notes de piano, une par mesure, cherchent le thème. Puis La maison revient, en majeur, doucement, et trouve peu à peu son tempo.',
    start: () => { r = rng(1911); },
    step(s) {
      const h = () => (r() - 0.4) * 0.03;
      if (s.bar < 6) { // le thème revient de loin
        const b = s.bar;
        if (s.i === 0) {
          s.chord([38, 54, 57, 62]);
          [50, 57, 62, 66].forEach((m, j) => s.play('juno', m, 0.09 - 0.008 * b, { len: s.dur * 12, rel: 1.6, bus: 'pad', pan: j * 0.2 - 0.3, wet: 0.55 }));
        }
        ripple(s, [38, 54, 57, 62], 0.05 - 0.028 * ramp(b + s.i / 12, 0, 4));
        if (b >= 2 && s.i === 0) s.play('piano', maj(THEME[b - 2][0][2]), 0.28 + 0.03 * (b - 2), { late: h(), wet: 0.45 });
        return;
      }
      const at = s.bar - 6;
      const b = at % 48;
      const part = Math.floor(b / 8); // thème, thème, puce seule, thème, thème, puce seule
      const alone = part === 2 || part === 5;
      const theme = (part > 2 ? b - 24 : b) % 16;
      const { c: c0, hold } = harmony(theme, s.i);
      const c = major(c0);
      const soft = 0.66 + 0.34 * ramp(at, 0, 8);
      if (s.i === 0 && at < 12) s.space(0.45 - 0.2 * ramp(at, 0, 8));
      if (hold) s.chord(c);
      if (at < 8 || alone || part === 1 || part >= 3) ripple(s, c, at < 16 ? 0.022 + 0.014 * ramp(at, 7, 12) : 0.036);
      if (hold && (alone || part >= 3)) c.slice(1).forEach((m, j) => s.play('juno', m, 0.05, { len: s.dur * (hold + 1), bus: 'pad', pan: j * 0.35 - 0.35, wet: 0.5 }));
      if (alone) return;
      for (const n of at3(theme, s.i)) s.play('piano', maj(n[2]), (n[3] ?? (n[0] === 0 ? 0.62 : 0.5)) * soft, { late: h(), wet: 0.32 });
      if (s.i === 0) s.play('piano', c[0], 0.36 * soft, { late: h(), pan: -0.1, wet: 0.32 });
      if ((s.i === 4 || s.i === 8) && at >= 4) for (const m of oomPah(theme, s.i, c)) s.play('piano', m, 0.19 * ramp(at, 2, 8), { late: h(), pan: -0.1, wet: 0.32 });
    },
  },
];
