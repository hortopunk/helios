/**
 * Réglages faits à la main dans la table de réglage, au format JSON.
 * Un instrument sans réglage joue exactement ce qu'écrit la partition.
 */
import type { NoteOpts } from './score';

/** Une note écrite à la main. */
export interface Written {
  /** Début et durée, en doubles croches depuis le début du morceau. */
  s: number; l: number;
  /** Hauteur MIDI, null pour une percussion. */
  m: number | null;
  g: number;
  /** Écart en cents, note qui résonne librement, accent, main (haut ou bas du piano). */
  c?: number; r?: 1; a?: 1; h?: 'h' | 'b';
}
export interface LayerEdit {
  /** Partie réécrite à la main ; elle tourne en boucle et remplace celle de la partition. */
  score?: { bars: number; notes: Written[]; pan?: number; wet?: number; pad?: 1 };
  /** Volume, 1 = celui de la partition. */
  vol?: number;
  mute?: boolean;
  solo?: boolean;
  /** Autre instrument, ou autre percussion, à la place. */
  as?: string;
  octave?: number;
  /** Rythme imposé : 0 silence, 1 frappe, 2 accent, une case par pas. */
  grid?: number[];
  /** Fréquence de coupure du filtre, en hertz. */
  cut?: number;
  /** Résonance du filtre, de 0 à 20. */
  res?: number;
  /** Saturation, de 0 à 1. */
  drive?: number;
  /** Nombre de bits, de 2 à 16 (16 = pur). */
  bits?: number;
  /** Attaque en secondes. */
  attack?: number;
  /** Durée des notes, 1 = celle de la partition. */
  length?: number;
  /** Second son décalé de tant de cents. */
  detune?: number;
  echo?: number;
  wet?: number;
}
export interface CueEdit { tempo?: number; layers?: Record<string, LayerEdit> }
/** Clé : « version:morceau », par exemple « 2:fievre », ou « version:bruitages ». */
export type Edits = Record<string, CueEdit>;

export interface Heard { m: number | null; g: number; o: NoteOpts }

const curve = (drive: number, bits: number) => {
  const n = 8193;
  const c = new Float32Array(n);
  const k = 1 + drive * 14;
  const q = 2 ** (bits - 1);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const y = drive ? Math.tanh(k * x) / Math.tanh(k) / (1 + drive * 1.2) : x;
    c[i] = bits < 16 ? Math.round(y * q) / q : y;
  }
  return c;
};

/** La tranche de console d'un instrument réglé : saturation, bits, filtre, volume, écho, réverbération. */
export class Strip {
  readonly input: GainNode;
  private shaper: WaveShaperNode;
  private filter: BiquadFilterNode;
  private vol: GainNode;
  private echo: GainNode;
  private delay: DelayNode;
  private wet: GainNode;
  private shape = '';
  constructor(private ctx: BaseAudioContext, dest: AudioNode, rooms: AudioNode[]) {
    const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.input = g(2);
    this.shaper = ctx.createWaveShaper();
    this.filter = ctx.createBiquadFilter();
    this.vol = g(0);
    this.echo = g(0);
    this.delay = ctx.createDelay(2);
    const back = g(0.45);
    this.wet = g(0);
    this.input.connect(this.shaper).connect(this.filter).connect(this.vol).connect(dest);
    this.vol.connect(this.echo).connect(this.delay).connect(dest);
    this.delay.connect(back).connect(this.delay);
    this.vol.connect(this.wet);
    for (const r of rooms) this.wet.connect(r);
  }
  /** `now` : sans glissement, pour qu'un bruitage garde son attaque. */
  set(e: LayerEdit, naturalWet: number, step: number, now = false): void {
    const t = this.ctx.currentTime;
    const to = (p: AudioParam, v: number, k = 0.02) => { if (now) p.setValueAtTime(v, t); else p.setTargetAtTime(v, t, k); };
    const shape = `${e.drive ?? 0}/${e.bits ?? 16}`;
    if (shape !== this.shape) { this.shape = shape; this.shaper.curve = shape === '0/16' ? null : curve(e.drive ?? 0, e.bits ?? 16); }
    to(this.filter.frequency, Math.min(e.cut ?? 20000, this.ctx.sampleRate * 0.45));
    to(this.filter.Q, e.res ?? 0);
    to(this.vol.gain, (e.vol ?? 1) / 2);
    to(this.echo.gain, e.echo ?? 0);
    to(this.delay.delayTime, step * 3, 0.05);
    to(this.wet.gain, e.wet ?? naturalWet);
  }
  close(): void { this.vol.disconnect(); this.delay.disconnect(); this.wet.disconnect(); }
}
