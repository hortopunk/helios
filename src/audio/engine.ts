/** Le moteur : enchaîne les musiques à la mesure, suit la fièvre, joue les bruitages dans la tonalité du moment. */
import { burst, INSTRUMENTS, NOISES, SHARP, hum, room, shepard, hz, tone as sound, familyOf, type Family, type Instrument, type Pcm } from './instruments';
import { Strip, type CueEdit, type Edits, type Heard, type LayerEdit } from './mix';
import { CUES2, dryRun2 } from './score2';
import { announce, conclude, CORRECTIONS, dryRun3, HANDS, OUTROS, QUICK } from './corrections';
import { ENDINGS } from './endings';
import { at3, at4, CUES, fold, MELODY, THEME, dryRun, type Cue, type NoteOpts, type Step } from './score';

export type Crisis = 'panne' | 'boycott';
interface Live { src: AudioBufferSourceNode; end: number; music: boolean }
const ready = new Map<string, AudioBuffer>();
/** Ce qui sonne sans arrêt doit sonner bas. */
const LEVEL: Record<string, number> = { calculer: 1.4, modele: 0.8 };
/** Réverbération d'origine des bruitages, quand on les règle à la main. */
const WET: Record<string, number> = { parler: 0.4, modele: 0.35, calculer: 0.1 };
/** Ces sons-là restent à part, tous les autres boutons partagent « action-défaut ». */
/** Du retour du courant à celui de la musique, en secondes. */
const BACK = 1;
export const SPECIAL = ['modele', 'parler', 'alerte', 'panne', 'retour', 'boycott', 'calculer', 'acheterIA'];
const DRUM_MACHINE = ['pulse', 'kick80', 'snare80', 'hat80', 'open80', 'tom80', 'bit', 'bitSnare'];
const HUMAN: string[] = ['piano', 'cello', 'pluck'];
/** Pendant qu'elles n'achètent plus : ce qui reste, un accord tenu et une basse fermée. */
const CALM: string[] = [...HUMAN, 'juno', 'vox', 'strings', 'abass', 'bass', 'tri'];
/** Un nouveau morceau commence doucement, et trouve son volume en autant de secondes. */
const ENTER = 3;

export class AudioEngine {
  readonly out: GainNode;
  private master: DynamicsCompressorNode;
  /** La console du morceau en cours : `cut` en ouvre une neuve, pour que l'ancien s'éteigne à part. */
  private music!: GainNode;
  private pads!: GainNode;
  private send!: GainNode;
  private effects: GainNode;
  private verbs: ConvolverNode[] = [];
  private verbMix: GainNode[] = [];
  /** Volumes du joueur, et l'envoi de chacun vers la réverbération. */
  private musicVol: GainNode;
  private effectsVol: GainNode;
  private musicSend: GainNode;
  private effectsSend: GainNode;
  private beds = new Map<string, { g: GainNode; src: AudioBufferSourceNode }>();
  private live = new Set<Live>();
  private cue: Cue | null = null;
  private next: Cue | null = null;
  private i = 0;
  private bar = 0;
  private t = 0;
  private timer = 0;
  private crisis: Crisis | null = null;
  private chordNow = [38, 53, 57, 62];
  private lastAt = new Map<string, number>();
  fever = 0.3;
  hot = false;
  wear: number | undefined = undefined;
  rush: number | undefined = undefined;
  /** Faux : la musique d'avant les corrections du 26/12, pour comparer. */
  revised = true;
  /** Le boycott est fini, mais les machines attendent la mesure suivante pour revenir. */
  private calm = false;
  /** Le morceau conclut : de quelle mesure à quelle mesure, et sa durée de pas à l'arrivée. */
  private leaving: { from: number; to: number; lap: number } | null = null;
  /** L'instrument du morceau d'avant, qui double encore le début du thème. */
  private hand: Instrument | null = null;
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

  /** Mixeur d'essai : volume de chaque famille d'instruments et de la réverbération, 1 = la partition telle quelle. */
  readonly balance: Partial<Record<Family, number>> = {};
  reverb = 1;
  /** La rondeur, de 0 (le son brut) à 1, et celle que l'on vient de demander : voir `round`. */
  private mellow = 0;
  private wanted = 0;

  constructor(readonly ctx: BaseAudioContext) {
    const g = (v: number, to: AudioNode) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.out = g(1, ctx.destination);
    this.master = ctx.createDynamicsCompressor();
    this.master.threshold.value = -10; this.master.ratio.value = 4; this.master.attack.value = 0.004; this.master.release.value = 0.18; this.master.knee.value = 8;
    this.master.connect(this.out);
    this.musicVol = g(1, this.master);
    this.effectsVol = g(1, this.master);
    this.effects = g(0.9, this.effectsVol);
    this.musicSend = ctx.createGain();
    this.effectsSend = ctx.createGain();
    this.open();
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

  private open(): void {
    const g = (v: number, to: AudioNode) => { const n = this.ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.music = g(0.85, this.musicVol);
    this.pads = g(1, this.music);
    this.send = g(1, this.musicSend);
  }
  /**
   * La rondeur : les sons de `SHARP` sont recalculés avec moins d'harmoniques et une attaque plus douce, à volume égal.
   * Pas de filtre sur le mélange : aucune note ne disparaît. Si un morceau joue, il garde l'ancien grain jusqu'à ce que le nouveau soit prêt.
   */
  async round(v: number): Promise<void> {
    if (v === this.wanted) return;
    this.wanted = v;
    if (this.cue) await this.prepare(this.cue);
    if (v !== this.wanted || v === this.mellow) return;
    const old = `~${this.mellow}@`;
    if (this.mellow) for (const k of ready.keys()) if (k.includes(old)) ready.delete(k);
    this.mellow = v;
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
  private note(inst: Instrument, midi: number, soft = this.mellow): [AudioBuffer, number] {
    const root = Math.round(midi / 3) * 3;
    const v = SHARP.includes(inst) ? soft : 0;
    return [this.buffer(`${inst}${root}~${v}`, () => sound(inst, this.ctx.sampleRate, root, v)), hz(midi) / hz(root)];
  }
  private noise(name: string, soft = this.mellow): AudioBuffer {
    const v = SHARP.includes(name) ? soft : 0;
    return this.buffer(`${name}~${v}`, () => burst(name, this.ctx.sampleRate, v));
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
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; p.connect(w); w.connect(dest === this.effects ? this.effectsSend : this.send); }
    src.start(at, o.skip ?? 0);
    if (o.len) src.stop(at + o.len + 0.3);
    const l: Live = { src, end: at, music: dest !== this.effects };
    this.live.add(l);
    src.onended = () => { this.live.delete(l); src.disconnect(); p.disconnect(); };
  }

  /** Calcule d'avance les sons d'une musique, par petites tranches, pour ne jamais figer l'écran. */
  async prepare(cue: Cue): Promise<void> {
    const v = this.wanted;
    const jobs = new Map<string, () => void>();
    dryRun(() => dryRun2(() => dryRun3(() => {
    cue.start?.();
    for (const fever of [0.3, 1]) for (let bar = 0; bar < Math.max(48, cue.bars); bar++) for (let i = 0; i < cue.steps; i++) {
      cue.step({
        bar, i, dur: 0.1, fever, duck() {}, chord() {}, space() {}, rush: fever === 1 ? 1 : 0,
        play: (n0, m0) => {
          const e = this.edit(cue.id)?.layers?.[n0];
          const n = (e?.as ?? n0) as Instrument;
          const m = m0 + 12 * (e?.octave ?? 0);
          jobs.set(`${n}${Math.round(m / 3)}`, () => this.note(n, m, v));
        },
        hit: (n) => { jobs.set(n, () => this.noise(n, v)); },
      });
    }
    })));
    const add = { dur: 0.1, fever: 1, duck() {}, chord() {}, space() {}, play: (n: Instrument, m: number) => { jobs.set(`${n}${Math.round(m / 3)}`, () => this.note(n, m, v)); }, hit: (n: string) => { jobs.set(n, () => this.noise(n, v)); } };
    for (let bar = 12; bar < 16; bar++) for (let i = 0; i < 16; i++) { const o = OUTROS[cue.id]; if (o && !o.own) conclude({ ...add, bar, i }, o); announce(cue.id, { ...add, bar, i }, 16); }
    for (const e of Object.values(this.edit(cue.id)?.layers ?? {})) if (e.as && e.as in NOISES) { const n = e.as; jobs.set(n, () => this.noise(n, v)); }
    for (const n of cue.hits ?? []) jobs.set(n, () => this.noise(n, v));
    for (const b of Object.keys(cue.beds ?? {})) jobs.set(b, () => this.bedBuffer(b));
    let last = performance.now();
    for (const j of jobs.values()) { if (v !== this.wanted) return; j(); if (performance.now() - last > 14) { await new Promise((ok) => setTimeout(ok)); last = performance.now(); } }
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
      const v = this.crisis === 'panne' || (this.revised && this.crisis && n === 'shepard') || alone ? 0 : (want[n] ?? 0) * (this.balance.nappes ?? 1) * (n === 'shepard' ? 0.35 + 0.65 * this.fever : 1);
      let bed = this.beds.get(n);
      if (!bed) {
        if (!v) continue;
        const g = this.ctx.createGain();
        g.gain.value = 0;
        g.connect(this.music);
        const s = this.ctx.createBufferSource();
        s.buffer = this.bedBuffer(n);
        s.loop = true;
        s.connect(g);
        s.start(t);
        bed = { g, src: s };
        this.beds.set(n, bed);
      }
      bed.g.gain.setTargetAtTime(v, t, this.crisis === 'panne' ? 0.4 : 1.2);
    }
  }

  private edit(id: string): CueEdit | undefined {
    return this.edits[`${this.version}:${id}`];
  }
  /** Ce que joue un morceau, sans le jouer : sert à dessiner la table de réglage. */
  listen(cue: Cue, fever: number, from: number, bars: number, f: (name: string, midi: number | null, bar: number, i: number, o: NoteOpts, gain: number) => void, onChord: (bar: number, c: number[]) => void = () => {}): void {
    dryRun(() => dryRun2(() => dryRun3(() => {
      cue.start?.();
      for (let bar = 0; bar < from + bars; bar++) for (let i = 0; i < cue.steps; i++) {
        const on = bar >= from;
        cue.step({ bar, i, dur: 0.1, fever, duck() {}, space() {}, chord: (c) => { if (on) onChord(bar, c); }, play: (n, m, g, o = {}) => { if (on) f(n, m, bar, i, o, g); }, hit: (n, g, o = {}) => { if (on) f(n, null, bar, i, o, g); } });
      }
    })));
  }

  /** Fait entendre une note seule, pendant qu'on la choisit. */
  preview(name: string, m: number | null, id = this.cue?.id ?? ''): void {
    const e = this.edit(id)?.layers?.[name];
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
    if (!strip) { strip = new Strip(this.ctx, notes[0].o.bus === 'pad' ? this.pads : this.music, [this.send]); this.strips.set(name, strip); }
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
    this.musicVol.gain.setTargetAtTime(music, t, 0.1);
    this.musicSend.gain.setTargetAtTime(music * this.reverb, t, 0.1);
    this.effectsVol.gain.setTargetAtTime(effects, t, 0.02);
    this.effectsSend.gain.setTargetAtTime(effects * this.reverb, t, 0.02);
  }

  /** Si ce morceau joue déjà, il reste, et l'on oublie celui qui devait suivre. */
  stay(id: string): boolean {
    if (this.cue?.id !== id) return false;
    this.next = null;
    return true;
  }

  /** Change de musique : tout de suite si rien ne joue, sinon à la fin de la mesure. */
  play(id: string): void {
    const c = this.find(id);
    if (!this.cue) { this.begin(c, this.ctx.currentTime + 0.08); this.run(); } else this.next = c;
  }
  /**
   * Change de musique sur l'image, sans attendre la mesure. L'ancienne s'éteint en `fade` secondes.
   * `since` : l'image a commencé depuis tant de secondes ; la partition reprend à cet endroit. Sans morceau : le silence.
   * `leave` : l'ancienne continue de jouer pendant qu'elle s'éteint, comme derrière une porte que l'on ferme.
   */
  cut(id: string | null, fade = 0.3, since = 0, leave = false): void {
    const t = this.ctx.currentTime;
    if (leave && this.cue) {
      this.next = null;
      this.schedule(t + fade);
      const shut = this.ctx.createBiquadFilter();
      shut.frequency.setValueAtTime(18000, t);
      shut.frequency.exponentialRampToValueAtTime(320, t + fade);
      this.music.disconnect();
      this.music.connect(shut).connect(this.musicVol);
      for (const l of this.live) l.music = false; // plus rien ne les arrête avant la fin du fondu
    }
    const gone = [this.music, this.send];
    for (const n of gone) { n.gain.cancelScheduledValues(t); n.gain.setValueAtTime(n.gain.value, t); n.gain.linearRampToValueAtTime(0, t + fade); }
    for (const l of this.live) if (l.music) { try { l.src.stop(l.end > t ? t : t + fade); } catch { /* déjà arrêté */ } }
    for (const b of this.beds.values()) b.src.stop(t + fade);
    this.beds.clear();
    this.open();
    this.cue = this.next = this.leaving = null;
    if (!id) return;
    this.begin(this.find(id), t + 0.02 - since);
    this.seek(t + 0.02);
    this.setBeds(t);
    this.run();
  }
  /** Avance dans la partition sans jouer, jusqu'à l'instant `t`. */
  private seek(t: number): void {
    const quiet = { fever: this.fever, wear: this.wear, rush: this.rush, play() {}, hit() {}, duck() {}, space() {}, chord: (x: number[]) => { this.chordNow = x; } };
    while (this.cue && this.t < t - 0.03) {
      const dur = this.lap(this.cue);
      this.cue.step({ ...quiet, bar: this.bar, i: this.i, dur });
      this.t += dur;
      if (++this.i >= this.cue.steps) { this.i = 0; this.bar++; }
    }
    if (this.t < this.ctx.currentTime) this.t = this.ctx.currentTime;
  }
  /** Durée d'un pas. */
  private lap(c: Cue, bar = this.bar): number {
    return 60 / (c.bpm(this.fever, bar, this.rush) * (this.edit(c.id)?.tempo ?? 1)) / 4;
  }
  find(id: string): Cue {
    return (this.version === 2 ? CUES2 : CUES).find((x) => x.id === id) ?? [...ENDINGS, ...CORRECTIONS].find((x) => x.id === id)!;
  }

  /** `soft` : le morceau arrive à la suite d'un autre. Il a sa propre console, l'ancien finit de résonner sur la sienne. */
  private begin(c: Cue, t: number, soft = false): void {
    this.cue = c; this.next = this.leaving = this.hand = null; this.i = 0; this.bar = 0; this.t = t;
    c.start?.();
    for (const x of this.strips.values()) setTimeout(() => x.close(), 4000);
    this.strips.clear();
    this.heard.clear();
    const at = Math.max(t, this.ctx.currentTime);
    const v = 0.85 * (c.level ?? 1);
    if (soft) {
      for (const b of this.beds.values()) { b.g.gain.setTargetAtTime(0, at, 0.8); b.src.stop(at + 5); }
      this.beds.clear();
      this.open();
      for (const [n, x] of [[this.music, v], [this.send, 1]] as const) { n.gain.setValueAtTime(x * 0.6, at); n.gain.linearRampToValueAtTime(x, at + ENTER); }
    } else this.music.gain.setTargetAtTime(v, at, 0.05);
    this.space(c.hall ?? 0, at, soft ? 1 : 0.3);
    this.setBeds(at);
  }
  /** De la petite pièce (0) à la grande salle (1). */
  private space(v: number, t: number, tau: number): void {
    this.verbMix[0].gain.setTargetAtTime(1 - v, t, tau);
    this.verbMix[1].gain.setTargetAtTime(v, t, tau);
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
        if (!this.crisis) this.calm = false;
        const end = this.revised ? OUTROS[this.cue.id] : undefined;
        if (!this.next) this.leaving = null;
        else if (!end) { if (this.bar >= (this.cue.hold ?? 1)) this.begin(this.next, this.t, this.revised); }
        else {
          const quick = QUICK.includes(this.next.id);
          const over = this.bar > 0 && this.bar % 16 === 0; // le thème vient de finir
          if (this.leaving ? this.bar >= this.leaving.to : over && end.own) {
            const hand = HANDS[`${this.cue.id}>${this.next.id}`] ?? null;
            this.begin(this.next, this.t, true);
            this.hand = hand;
          } else if (!this.leaving) {
            const to = this.bar - (this.bar % 16) + 16;
            const there = !!end.own && to - this.bar <= 4; // il joue déjà la fin du thème
            if (there || this.next.id === 'rouge' || this.bar % (quick ? 2 : 4) === 0) {
              if (!there) this.bar = to - (quick ? 2 : 4);
              const lap = this.lap(this.cue);
              this.leaving = { from: this.bar, to, lap: Math.min(lap * 1.25, Math.max(lap * 0.8, this.lap(this.next, 0))) };
            }
          }
        }
        this.setBeds(this.t);
        this.onBar(this.bar, this.cue);
        if (!this.cue) return;
      }
      const c = this.cue;
      const out = this.leaving;
      const o = OUTROS[c.id];
      const gone = out ? (this.bar - out.from + this.i / c.steps) / (out.to - out.from) : 0;
      const dur = out ? this.lap(c) * (1 - gone) + out.lap * gone : this.lap(c);
      this.perform(c, this.t, dur, (s) => {
        if (!out) c.step(s);
        else {
          const hit = s.hit;
          const fading = { ...s, hit: (n: string, g: number, x?: NoteOpts) => hit(n, g * (1 - gone), x) }; // la batterie s'efface
          if (o.own) c.step(fading); else conclude(fading, o);
          if (this.next && this.bar >= out.to - 2) announce(this.next.id, s, c.steps);
        }
        if (this.hand) {
          const k = (this.bar * c.steps + this.i) / (4 * c.steps);
          if (k >= 1) this.hand = null;
          else for (const n of (c.steps === 12 ? at3 : at4)(this.bar, this.i)) s.play(this.hand, n[2], 0.3 * (1 - k), { len: this.hand === 'piano' ? undefined : n[1] * 5.3 * dur, wet: 0.5 });
        }
      });
      this.onStep(this.bar, this.i, this.t, dur);
      this.t += dur;
      if (++this.i >= c.steps) { this.i = 0; this.bar++; }
    }
  }

  /** Joue un pas de partition : les notes partent, avec les réglages faits à la main et ce que la crise fait taire. */
  private perform(c: Cue, t: number, dur: number, write: (s: Step) => void): void {
    const layers = this.edit(c.id)?.layers ?? {};
    const solo = Object.values(layers).some((e) => e.solo);
    const now = new Map<string, Heard[]>();
    const mute = (n: string) => layers[n]?.mute || (solo && !layers[n]?.solo);
    const keep = (n: string, h: Heard) => { const l = now.get(n); if (l) l.push(h); else now.set(n, [h]); };
    const off = this.crisis ?? (this.calm ? 'boycott' : null);
    const hush = (n: string) => off === 'panne' || (off === 'boycott' && (this.revised
      ? (n in INSTRUMENTS ? !CALM.includes(n) : n !== 'heart' && n !== 'coeur')
      : n in INSTRUMENTS ? !HUMAN.includes(n) && !n.includes('bass') : n !== 'pulse' && DRUM_MACHINE.includes(n)));
    const s: Step = {
      bar: this.bar, i: this.i, dur, fever: this.fever, hot: this.hot, wear: this.wear, rush: this.rush,
      play: (n, m, g0, o = {}) => {
        const g = g0 * (this.balance[familyOf(n)] ?? 1);
        if (hush(n) || !g) return;
        if (layers[n]) { keep(n, { m, g, o }); return; }
        if (solo) return;
        const [b, rate] = this.note(n, m);
        this.onNote(n, m + (o.cents ?? 0) / 100, t, o.len ?? 0.3, g);
        this.fire(b, t, rate, g, o, o.bus === 'pad' ? this.pads : this.music);
      },
      hit: (n, g0, o = {}) => {
        const g = g0 * (this.balance.percussions ?? 1);
        if (hush(n) || !g) return;
        if (layers[n]) { keep(n, { m: null, g, o }); return; }
        if (solo) return;
        this.onNote(n, null, t, 0.1, g);
        this.fire(this.noise(n), t, 1, g, o, this.music);
      },
      duck: () => {
        if (off === 'panne' || (off && this.revised)) return;
        const p = this.pads.gain;
        p.setTargetAtTime(0.45, t, 0.008);
        p.setTargetAtTime(1, t + 0.06, 0.11);
      },
      chord: (x) => { this.chordNow = x; },
      space: (v) => this.space(v, t, 1),
    };
    write(s);
    for (const [n, e] of Object.entries(layers)) if (!mute(n) && !hush(n)) this.playEdited(n, e, now.get(n) ?? [], t, dur);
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
    if (k === null && this.crisis === 'panne' && this.cue) { // une seconde après le courant, la musique reprend au début de la phrase
      this.i = 0;
      if (!this.leaving) this.bar -= this.bar % 4;
      this.t = t + BACK;
    }
    if (!silent) { if (k) this.sfx(k); else if (this.crisis === 'panne') this.sfx('retour'); }
    this.crisis = k;
    if (k === 'boycott' && this.revised) this.calm = true;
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
    if (name === 'calculer') { // toujours le même son, au premier clic comme au centième
      emit(this.noise(this.own(name)), t, 1, gain * 0.8, { wet: 0.1 });
      return;
    }
    if (name === 'modele' && this.revised) { // HÉLIOS-n sort : un seul « ding », sur la note de base de l'accord en cours
      tone('ding', fold(c[0], 81), 0.34, 0, { wet: 0.3 });
      return;
    }
    if (name === 'modele') { // avant : les cinq premières notes du thème, plus vite et plus haut
      emit(this.noise('modele'), t, 1, gain * 0.7, { wet: 0.3 });
      MELODY.slice(0, 5).forEach((m, k) => {
        if (this.version === 1) { tone('glass', m, 0.3, 0.25 + k * 0.11, { wet: 0.5 }); tone('syl', m, 0.2, 0.25 + k * 0.11, { wet: 0.5 }); return; }
        tone('chip', m, 0.2, 0.25 + k * 0.1, { wet: 0.25, len: k < 4 ? 0.1 : undefined });
        if (k === 4) for (const x of [m - 14, m - 7, m]) tone('brass', x, 0.24, 0.25 + k * 0.1, { wet: 0.4 });
      });
      return;
    }
    if (name === 'parler') { // une IA ouvre la bouche
      for (let k = 0, at = 0; k < 5; k++) { tone(this.version === 2 ? 'talk' : 'syl', c[1 + Math.floor(Math.random() * (c.length - 1))] + (Math.random() < 0.3 ? 12 : 0), 0.28, at, { cents: this.revised ? 0 : Math.random() * 60 - 30, wet: 0.4 }); at += 0.1 + Math.random() * 0.12; }
      return;
    }
    emit(this.noise(this.own(name)), t, 1, gain, { wet: 0.14 });
  }
}
export { CORRECTIONS, CUES, CUES2, ENDINGS, THEME, INSTRUMENTS, NOISES };
export type { Edits };
