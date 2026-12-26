/** Le moteur : enchaîne les musiques à la mesure, suit la fièvre, joue les bruitages dans la tonalité du moment. */
import { INSTRUMENTS, NOISES, hum, room, shepard, hz, type Instrument, type Pcm } from './instruments';
import { Strip, type CueEdit, type Edits, type Heard, type LayerEdit } from './mix';
import { CUES2, dryRun2 } from './score2';
import { CUES, MELODY, THEME, dryRun, type Cue, type NoteOpts, type Step } from './score';

export type Crisis = 'panne' | 'boycott';
interface Live { src: AudioBufferSourceNode; end: number }
const ready = new Map<string, AudioBuffer>();
/** Ce qui sonne sans arrêt doit sonner bas. */
const LEVEL: Record<string, number> = { calculer: 1.4, modele: 0.8 };
/** Réverbération d'origine des bruitages, quand on les règle à la main. */
const WET: Record<string, number> = { parler: 0.4, modele: 0.35, agrandir: 0.2, calculer: 0.1 };
/** Ces sons-là restent à part, tous les autres boutons partagent « action-défaut ». */
export const SPECIAL = ['modele', 'parler', 'alerte', 'panne', 'retour', 'boycott', 'agrandir', 'calculer', 'acheterIA'];
const DRUM_MACHINE = ['pulse', 'kick80', 'snare80', 'hat80', 'open80', 'tom80', 'bit', 'bitSnare'];
const HUMAN: string[] = ['piano', 'cello', 'pluck'];

export class AudioEngine {
  readonly out: GainNode;
  private master: DynamicsCompressorNode;
  private music: GainNode;
  private pads: GainNode;
  private effects: GainNode;
  private verbs: ConvolverNode[] = [];
  private verbMix: GainNode[] = [];
  /** Volumes du joueur, et l'envoi de chacun vers la réverbération. */
  private musicVol: GainNode;
  private effectsVol: GainNode;
  private musicSend: GainNode;
  private effectsSend: GainNode;
  private beds = new Map<string, GainNode>();
  private live = new Set<Live>();
  private cue: Cue | null = null;
  private next: Cue | null = null;
  private i = 0;
  private bar = 0;
  private t = 0;
  private timer = 0;
  private crisis: Crisis | null = null;
  private chordNow = [38, 53, 57, 62];
  private spam = { name: '', n: 0, t: 0 };
  private lastAt = new Map<string, number>();
  fever = 0.3;
  /** 1 : voix de verre et chœurs. 2 : puces 8 bits et synthés analogiques pour les IA. */
  version: 1 | 2 = 2;
  /** Réglages faits à la main, morceau par morceau. */
  edits: Edits = {};
  private strips = new Map<string, Strip>();
  private sfxStrips = new Map<string, Strip>();
  private heard = new Map<string, Heard[]>();
  private turn = 0;
  onStep: (bar: number, i: number, t: number, dur: number) => void = () => {};
  /** Pour dessiner la musique : chaque note, avec l'instant où elle sonnera. */
  onNote: (name: string, midi: number | null, t: number, len: number, gain: number) => void = () => {};
  onBar: (bar: number, cue: Cue) => void = () => {};

  constructor(readonly ctx: BaseAudioContext) {
    const g = (v: number, to: AudioNode) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.out = g(1, ctx.destination);
    this.master = ctx.createDynamicsCompressor();
    this.master.threshold.value = -10; this.master.ratio.value = 4; this.master.attack.value = 0.004; this.master.release.value = 0.18; this.master.knee.value = 8;
    this.master.connect(this.out);
    this.musicVol = g(1, this.master);
    this.effectsVol = g(1, this.master);
    this.music = g(0.85, this.musicVol);
    this.pads = g(1, this.music);
    this.effects = g(0.9, this.effectsVol);
    this.musicSend = ctx.createGain();
    this.effectsSend = ctx.createGain();
    for (const [s, lp, seed] of [[1.1, 4200, 5], [3.6, 5200, 8]]) {
      const c = ctx.createConvolver();
      c.normalize = false;
      const b = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * s), ctx.sampleRate);
      b.copyToChannel(room(ctx.sampleRate, s, lp, seed), 0);
      b.copyToChannel(room(ctx.sampleRate, s, lp, seed + 50), 1);
      c.buffer = b;
      this.verbs.push(c);
      const m = g(this.verbs.length === 1 ? 1 : 0, c);
      this.verbMix.push(m);
      this.musicSend.connect(m);
      this.effectsSend.connect(m);
      c.connect(g(0.75, this.master));
    }
  }

  private buffer(key: string, render: () => Pcm): AudioBuffer {
    const k = `${key}@${this.ctx.sampleRate}`;
    let b = ready.get(k);
    if (!b) {
      const x = render();
      b = this.ctx.createBuffer(1, x.length, this.ctx.sampleRate);
      b.copyToChannel(x, 0);
      ready.set(k, b);
    }
    return b;
  }

  /** Un échantillon tous les trois demi-tons, le reste par vitesse de lecture. */
  private note(inst: Instrument, midi: number): [AudioBuffer, number] {
    const root = Math.round(midi / 3) * 3;
    return [this.buffer(`${inst}${root}`, () => INSTRUMENTS[inst](this.ctx.sampleRate, root)), hz(midi) / hz(root)];
  }
  private noise(name: string): AudioBuffer {
    return this.buffer(name, () => NOISES[name](this.ctx.sampleRate));
  }

  private fire(b: AudioBuffer, t: number, rate: number, gain: number, o: NoteOpts, dest: AudioNode, attack = 0): void {
    const c = this.ctx;
    const at = Math.max(c.currentTime, t + (o.late ?? 0));
    const src = c.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = rate * 2 ** ((o.cents ?? 0) / 1200);
    const g = c.createGain();
    g.gain.value = gain;
    if (attack) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); }
    if (o.len) { g.gain.setValueAtTime(gain, at + Math.max(attack, o.len * 0.8)); g.gain.linearRampToValueAtTime(0, at + o.len + (o.rel ?? 0.25)); }
    const p = c.createStereoPanner();
    p.pan.value = o.pan ?? 0;
    src.connect(g).connect(p).connect(dest);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; p.connect(w); w.connect(dest === this.effects ? this.effectsSend : this.musicSend); }
    src.start(at);
    if (o.len) src.stop(at + o.len + 0.3);
    const l: Live = { src, end: at };
    this.live.add(l);
    src.onended = () => { this.live.delete(l); src.disconnect(); p.disconnect(); };
  }

  /** Calcule d'avance les sons d'une musique, par petites tranches, pour ne jamais figer l'écran. */
  async prepare(cue: Cue): Promise<void> {
    const jobs = new Map<string, () => void>();
    dryRun(() => dryRun2(() => {
    cue.start?.();
    for (const fever of [0.3, 1]) for (let bar = 0; bar < Math.max(48, cue.bars); bar++) for (let i = 0; i < cue.steps; i++) {
      cue.step({
        bar, i, dur: 0.1, fever, duck() {}, chord() {},
        play: (n0, m0) => {
          const e = this.edit(cue.id)?.layers?.[n0];
          const n = (e?.as ?? n0) as Instrument;
          const m = m0 + 12 * (e?.octave ?? 0);
          jobs.set(`${n}${Math.round(m / 3)}`, () => this.note(n, m));
        },
        hit: (n) => { jobs.set(n, () => this.noise(n)); },
      });
    }
    }));
    for (const e of Object.values(this.edit(cue.id)?.layers ?? {})) if (e.as && e.as in NOISES) { const n = e.as; jobs.set(n, () => this.noise(n)); }
    for (const b of Object.keys(cue.beds ?? {})) jobs.set(b, () => this.bedBuffer(b));
    let last = performance.now();
    for (const j of jobs.values()) { j(); if (performance.now() - last > 14) { await new Promise((ok) => setTimeout(ok)); last = performance.now(); } }
  }
  async prepareEffects(): Promise<void> {
    for (const n of Object.keys(NOISES)) { this.noise(n); await new Promise((ok) => setTimeout(ok)); }
  }

  private bedBuffer(n: string): AudioBuffer {
    return this.buffer(`bed-${n}`, () => (n === 'hum' ? hum : shepard)(this.ctx.sampleRate));
  }
  private setBeds(t: number): void {
    const want = this.cue?.beds ?? {};
    const alone = this.cue && Object.values(this.edit(this.cue.id)?.layers ?? {}).some((e) => e.solo);
    for (const n of ['hum', 'shepard'] as const) {
      const v = this.crisis === 'panne' || alone ? 0 : (want[n] ?? 0) * (n === 'shepard' ? 0.35 + 0.65 * this.fever : 1);
      let g = this.beds.get(n);
      if (!g) {
        if (!v) continue;
        g = this.ctx.createGain();
        g.gain.value = 0;
        g.connect(this.music);
        const s = this.ctx.createBufferSource();
        s.buffer = this.bedBuffer(n);
        s.loop = true;
        s.connect(g);
        s.start(t);
        this.beds.set(n, g);
      }
      g.gain.setTargetAtTime(v, t, this.crisis === 'panne' ? 0.4 : 1.2);
    }
  }

  private edit(id: string): CueEdit | undefined {
    return this.edits[`${this.version}:${id}`];
  }
  /** Ce que joue un morceau, sans le jouer : sert à dessiner la table de réglage. */
  listen(cue: Cue, fever: number, from: number, bars: number, f: (name: string, midi: number | null, bar: number, i: number, o: NoteOpts, gain: number) => void, onChord: (bar: number, c: number[]) => void = () => {}): void {
    dryRun(() => dryRun2(() => {
      cue.start?.();
      for (let bar = 0; bar < from + bars; bar++) for (let i = 0; i < cue.steps; i++) {
        const on = bar >= from;
        cue.step({ bar, i, dur: 0.1, fever, duck() {}, chord: (c) => { if (on) onChord(bar, c); }, play: (n, m, g, o = {}) => { if (on) f(n, m, bar, i, o, g); }, hit: (n, g, o = {}) => { if (on) f(n, null, bar, i, o, g); } });
      }
    }));
  }

  /** Fait entendre une note seule, pendant qu'on la choisit. */
  preview(name: string, m: number | null): void {
    const e = this.edit(this.cue?.id ?? '')?.layers?.[name];
    const t = this.ctx.currentTime;
    const n = e?.as ?? name;
    if (m === null) { this.fire(this.noise(n), t, 1, 0.4, {}, this.effects); return; }
    const [b, rate] = this.note(n as Instrument, m + 12 * (e?.octave ?? 0));
    this.fire(b, t, rate, 0.35, { len: 0.35, wet: 0.2 }, this.effects);
  }

  /** Joue un instrument réglé à la main. */
  private playEdited(name: string, e: LayerEdit, now: Heard[], t: number, dur: number): void {
    const isNote = name in INSTRUMENTS;
    const main = now.filter((h) => (h.o.late ?? 0) < dur * 1.5);
    if (main.length) this.heard.set(name, main);
    let notes = now;
    if (e.score) {
      const w = e.score;
      const pos = (this.bar % w.bars) * this.cue!.steps + this.i;
      notes = w.notes.filter((n) => n.s === pos).map((n, k) => ({ m: n.m, g: n.g * (n.a ? 1.5 : 1), o: { pan: main[k]?.o.pan ?? w.pan, wet: w.wet, bus: w.pad ? 'pad' : 'main', cents: n.c, len: n.m === null || n.r ? undefined : n.l * dur } }));
    } else if (e.grid) {
      const v = e.grid[this.i] ?? 0;
      if (!v) return;
      notes = main.length ? main : (this.heard.get(name) ?? [{ m: isNote ? this.chordNow[name.includes('bass') || name === 'tri' ? 0 : 1 + (this.turn++ % 3)] : null, g: 0.25, o: { len: isNote ? dur * 2 : undefined } }]);
      notes = notes.map((h) => ({ ...h, g: h.g * (v > 1 ? 1.5 : 1) }));
    }
    if (e.grid && !e.score) { // une note tenue s'arrête quand la case suivante frappe
      let gap = 1;
      while (gap < e.grid.length && !e.grid[(this.i + gap) % e.grid.length]) gap++;
      notes = notes.map((h) => (h.o.len ? { ...h, o: { ...h.o, len: Math.min(h.o.len, gap * dur) } } : h));
    }
    if (!notes.length) return;
    let strip = this.strips.get(name);
    if (!strip) { strip = new Strip(this.ctx, notes[0].o.bus === 'pad' ? this.pads : this.music, [this.musicSend]); this.strips.set(name, strip); }
    strip.set(e, notes[0].o.wet ?? 0, dur);
    for (const h of notes) {
      const o: NoteOpts = { ...h.o, wet: 0 };
      let b: AudioBuffer;
      let rate = 1;
      const m = h.m === null ? null : h.m + 12 * (e.octave ?? 0);
      if (m === null) { b = this.noise(e.as ?? name); o.cents = (o.cents ?? 0) + 1200 * (e.octave ?? 0); } else [b, rate] = this.note((e.as ?? name) as Instrument, m);
      if (e.length !== undefined && e.length !== 1) o.len = Math.min(o.len ?? b.duration / rate, b.duration / rate) * e.length;
      this.onNote(name, m === null ? null : m + (o.cents ?? 0) / 100, t + (o.late ?? 0), o.len ?? 0.3, h.g * (e.vol ?? 1));
      const d = e.detune ?? 0;
      for (const c of d ? [-d, d] : [0]) this.fire(b, t, rate, d ? h.g * 0.7 : h.g, { ...o, cents: (o.cents ?? 0) + c }, strip.input, e.attack);
    }
  }

  /** Volumes du joueur, de 0 à 1 : la musique d'un côté, les sons de l'autre. */
  volume(music: number, effects: number): void {
    const t = this.ctx.currentTime;
    for (const n of [this.musicVol, this.musicSend]) n.gain.setTargetAtTime(music, t, 0.1);
    for (const n of [this.effectsVol, this.effectsSend]) n.gain.setTargetAtTime(effects, t, 0.02);
  }

  /** Si ce morceau joue déjà, il reste, et l'on oublie celui qui devait suivre. */
  stay(id: string): boolean {
    if (this.cue?.id !== id) return false;
    this.next = null;
    return true;
  }

  /** Change de musique : tout de suite si rien ne joue, sinon à la fin de la mesure. */
  play(id: string): void {
    const c = (this.version === 2 ? CUES2 : CUES).find((x) => x.id === id)!;
    if (!this.cue) { this.begin(c, this.ctx.currentTime + 0.08); this.run(); } else this.next = c;
  }
  private begin(c: Cue, t: number): void {
    this.cue = c; this.next = null; this.i = 0; this.bar = 0; this.t = t;
    c.start?.();
    for (const x of this.strips.values()) setTimeout(() => x.close(), 4000);
    this.strips.clear();
    this.heard.clear();
    this.music.gain.setTargetAtTime(0.85 * (c.level ?? 1), t, 0.05);
    this.verbMix[0].gain.setTargetAtTime(1 - (c.hall ?? 0), t, 0.3);
    this.verbMix[1].gain.setTargetAtTime(c.hall ?? 0, t, 0.3);
    this.setBeds(t);
  }
  stop(fade = 0.6): void {
    clearInterval(this.timer);
    this.timer = 0;
    this.cue = this.next = this.crisis = null;
    const t = this.ctx.currentTime;
    this.setBeds(t);
    for (const l of this.live) { try { l.src.stop(Math.max(t + 0.02, l.end > t ? t : t + fade)); } catch { /* déjà arrêté */ } }
  }
  private run(): void {
    if (this.timer || !('resume' in this.ctx)) return;
    this.timer = setInterval(() => this.schedule(this.ctx.currentTime + 0.25), 50) as unknown as number;
    this.schedule(this.ctx.currentTime + 0.25);
  }

  /** Écrit toutes les notes jusqu'à l'instant `until`. Sert aussi au rendu hors ligne. */
  schedule(until: number): void {
    if (this.cue && this.t < this.ctx.currentTime - 1) this.t = this.ctx.currentTime + 0.05; // onglet endormi
    while (this.cue && this.t < until) {
      if (this.i === 0) {
        if (this.next) { this.begin(this.next, this.t); }
        this.setBeds(this.t);
        this.onBar(this.bar, this.cue);
        if (!this.cue) return;
      }
      const c = this.cue;
      const t = this.t;
      const mine = this.edit(c.id);
      const dur = 60 / (c.bpm(this.fever, this.bar) * (mine?.tempo ?? 1)) / 4;
      const layers = mine?.layers ?? {};
      const solo = Object.values(layers).some((e) => e.solo);
      const now = new Map<string, Heard[]>();
      const mute = (n: string) => layers[n]?.mute || (solo && !layers[n]?.solo);
      const keep = (n: string, h: Heard) => { const l = now.get(n); if (l) l.push(h); else now.set(n, [h]); };
      const off = this.crisis;
      const hush = (n: string) => off === 'panne' || (off === 'boycott' && (n in INSTRUMENTS ? !HUMAN.includes(n) && !n.includes('bass') : n !== 'pulse' && DRUM_MACHINE.includes(n)));
      const s: Step = {
        bar: this.bar, i: this.i, dur, fever: this.fever,
        play: (n, m, g, o = {}) => {
          if (hush(n)) return;
          if (layers[n]) { keep(n, { m, g, o }); return; }
          if (solo) return;
          const [b, rate] = this.note(n, m);
          this.onNote(n, m + (o.cents ?? 0) / 100, t, o.len ?? 0.3, g);
          this.fire(b, t, rate, g, o, o.bus === 'pad' ? this.pads : this.music);
        },
        hit: (n, g, o = {}) => {
          if (hush(n)) return;
          if (layers[n]) { keep(n, { m: null, g, o }); return; }
          if (solo) return;
          this.onNote(n, null, t, 0.1, g);
          this.fire(this.noise(n), t, 1, g, o, this.music);
        },
        duck: () => {
          if (off === 'panne') return;
          const p = this.pads.gain;
          p.setTargetAtTime(0.45, t, 0.008);
          p.setTargetAtTime(1, t + 0.06, 0.11);
        },
        chord: (x) => { this.chordNow = x; },
      };
      c.step(s);
      for (const [n, e] of Object.entries(layers)) if (!mute(n) && !hush(n)) this.playEdited(n, e, now.get(n) ?? [], t, dur);
      this.onStep(this.bar, this.i, t, dur);
      this.t += dur;
      if (++this.i >= c.steps) { this.i = 0; this.bar++; }
    }
  }

  /** Panne : tout ralentit et meurt. Boycott : les machines se taisent. */
  setCrisis(k: Crisis | null, silent = false): void {
    const t = this.ctx.currentTime;
    if (k === 'panne') for (const l of this.live) {
      if (l.end > t) { try { l.src.stop(t); } catch { /* déjà arrêté */ } continue; }
      const p = l.src.playbackRate;
      p.setValueAtTime(p.value, t);
      p.exponentialRampToValueAtTime(0.02, t + 1.6);
      try { l.src.stop(t + 1.7); } catch { /* déjà arrêté */ }
    }
    if (k === null && this.crisis === 'panne' && this.cue) { this.i = 0; this.t = t + 1.7; }
    if (!silent) { if (k) this.sfx(k); else if (this.crisis === 'panne') this.sfx('retour'); }
    this.crisis = k;
    this.setBeds(t);
  }

  private own(name: string): string {
    return this.version === 2 && `${name}2` in NOISES ? `${name}2` : name;
  }

  /** Un bruitage : un des neuf sons spéciaux, ou « action-défaut » pour tous les autres boutons. Les notes viennent de l'accord en cours, pour ne jamais jurer avec la musique. */
  sfx(asked: string): void {
    const name = SPECIAL.includes(asked) ? asked : 'action-defaut';
    const e = this.edits[`${this.version}:bruitages`]?.layers?.[name];
    const t = this.ctx.currentTime;
    // Les clics pleuvent parfois : on en entend quinze par seconde au plus.
    if (e?.mute || t - (this.lastAt.get(name) ?? -1) < 0.065) return;
    this.lastAt.set(name, t);
    const gain = 0.55 * (LEVEL[name] ?? 1);
    let out: AudioNode = this.effects;
    if (e) {
      let strip = this.sfxStrips.get(name);
      const fresh = !strip;
      if (!strip) { strip = new Strip(this.ctx, this.effects, [this.effectsSend]); this.sfxStrips.set(name, strip); }
      strip.set(e, WET[name] ?? 0.14, 0.12, fresh);
      out = strip.input;
    }
    const emit = (b: AudioBuffer, at: number, rate0: number, g: number, o: NoteOpts) => {
      if (!e) { this.fire(b, at, rate0, g, o, out); return; }
      const rate = rate0 * 2 ** (e.octave ?? 0);
      const len = e.length === undefined ? o.len : Math.min(o.len ?? 99, b.duration / rate) * e.length;
      const d = e.detune ?? 0;
      for (const c of d ? [-d, d] : [0]) this.fire(b, at, rate, d ? g * 0.7 : g, { ...o, len, rel: len === undefined ? undefined : Math.min(0.25, len / 2), wet: 0, cents: (o.cents ?? 0) + c }, out, e.attack);
    };
    const c = this.chordNow;
    const tone = (n: Instrument, m: number, g: number, at = 0, o: NoteOpts = {}) => { const [b, rate] = this.note(n, m); emit(b, t + at, rate, g, { wet: 0.35, ...o }); };
    if (name === 'calculer' || name === 'agrandir') { // ils montent jusqu'au centième clic
      const s = this.spam;
      if (s.name !== name || t - s.t > 1.2) { s.name = name; s.n = 0; }
      s.t = t;
      const u = Math.min(1, s.n++ / 100);
      const m = 57 + [0, 3, 5, 7, 10][s.n % 5] + Math.floor(u * 24);
      const calc = name === 'calculer';
      emit(this.noise(this.own('calculer')), t, calc ? 2 ** u : 1, gain * (0.6 + 0.4 * u), { cents: calc ? 0 : (Math.random() - 0.5) * 90, wet: 0.1 });
      if (!calc) { const v2 = this.version === 2; tone(v2 ? 'chip' : 'seq', m, (v2 ? 0.16 : 0.3) + 0.2 * u, 0, { len: 0.12 }); tone(v2 ? 'abassOpen' : 'bass', 38 + Math.floor(u * 12), 0.35 * u); }
      return;
    }
    if (name === 'modele') { // HÉLIOS-n sort : les cinq premières notes du thème, plus vite et plus haut
      emit(this.noise('modele'), t, 1, gain * 0.7, { wet: 0.3 });
      MELODY.slice(0, 5).forEach((m, k) => {
        if (this.version === 1) { tone('glass', m, 0.3, 0.25 + k * 0.11, { wet: 0.5 }); tone('syl', m, 0.2, 0.25 + k * 0.11, { wet: 0.5 }); return; }
        tone('chip', m, 0.2, 0.25 + k * 0.1, { wet: 0.25, len: k < 4 ? 0.1 : undefined });
        if (k === 4) for (const x of [m - 14, m - 7, m]) tone('brass', x, 0.24, 0.25 + k * 0.1, { wet: 0.4 });
      });
      return;
    }
    if (name === 'parler') { // une IA ouvre la bouche
      for (let k = 0, at = 0; k < 5; k++) { tone(this.version === 2 ? 'talk' : 'syl', c[1 + Math.floor(Math.random() * (c.length - 1))] + (Math.random() < 0.3 ? 12 : 0), 0.28, at, { cents: Math.random() * 60 - 30, wet: 0.4 }); at += 0.1 + Math.random() * 0.12; }
      return;
    }
    emit(this.noise(this.own(name)), t, 1, gain, { wet: 0.14 });
  }
}
export { CUES, CUES2, THEME, INSTRUMENTS, NOISES };
export type { Edits };
