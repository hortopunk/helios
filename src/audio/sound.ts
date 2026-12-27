/**
 * Le son du jeu : suit la partie, choisit le morceau, joue les bruitages.
 * Le navigateur n'autorise le son qu'après un premier geste ; rien n'est calculé avant.
 */
import type { Game } from '../core/game';
import type { GameState } from '../core/state';
import { isAIMessage } from '../systems/escape';
import { lastWords } from '../systems/ending';
import { AudioEngine, CUES2, type Crisis } from './engine';
import { CORRECTIONS } from './corrections';
import { ENDINGS } from './endings';
import { ORDER, crisisOf, cueFor, exitCue, feverOf, rushOf, soundOf, wearOf } from './director';

const KEY = 'helios.son';
/** Mixage choisi : deux curseurs égaux gardent ce rapport ; 50 % et 50 % valent ses 50 % et 80 % d'avant. */
const MIX = { music: 1, effects: 1.6 };
export const gainOf = (k: keyof typeof MIX, v: number): number => (v * MIX[k]) ** 1.6;
/** Le rouge clignote parfois : on n'en sort qu'après trois secondes de calme. */
const RED_MS = 3000;
/** Les IA parlent rarement : une voix toutes les vingt secondes au plus, jamais pendant une crise. */
const VOICE_MS = 20000;
/**
 * Mixeur d'essai, gardé dans l'appareil. Rondeur : 0, son choix, le son brut des puces.
 * Réverbération et familles d'instruments : 1, la partition telle quelle, jusqu'à 2.
 */
export const DIALS = { rondeur: 0, reverb: 1, cordes: 1, basses: 1, nappes: 1, synthes: 1, puces: 1, percussions: 1 };
export type Dial = keyof typeof DIALS;
export const topOf = (k: Dial): number => (k === 'rondeur' ? 1 : 2);
/** Une partie neuve commence en silence : la musique n'entre qu'après dix secondes. */
const OPENING_MS = 10000;

export class Sound {
  readonly volumes = { music: 0.5, effects: 0.5 };
  readonly dials = { ...DIALS };
  /** Un seul canal, le même dans les deux oreilles. */
  mono = false;
  /** Le morceau que l'on entend, pour l'en-tête ; vide tant que rien ne joue. */
  title = '';
  private ctx: AudioContext | null = null;
  private engine: AudioEngine | null = null;
  /** Morceau demandé. */
  private want = '';
  private state: GameState | null = null;
  private model = 0;
  private crisis: Crisis | null = null;
  private redAt = -1e9;
  /** Hélios est éveillé. */
  private awake = false;
  private voiceAt = -1e9;
  private dim = false;
  private inGame = false;
  /** Quand la partie neuve a commencé, à l'horloge de la page. */
  private openedAt = -1e9;
  /** La musique a déjà joué dans une partie : l'écran de démarrage peut la garder. */
  private played = false;
  /** Fins 2 et 3 : plus rien pendant les derniers mots, ni pendant le flash. */
  private hush = false;
  /** Le geste en cours a déjà son bruit. */
  private heard = false;
  /** La sortie d'Hélios : le morceau de la scène, sinon indéfini. */
  private exit: string | null | undefined;
  /** Quand il a commencé, à l'horloge du son. */
  private exitAt = 0;

  constructor(private game: Game) {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      // Les volumes gardés avant ce mixage n'ont plus le même sens : on repart de 50 % et 50 %.
      if (v.mix === 1) for (const k of ['music', 'effects'] as const) if (typeof v[k] === 'number') this.volumes[k] = Math.min(1, Math.max(0, v[k]));
      this.mono = v.mono === true;
      for (const k of Object.keys(DIALS) as Dial[]) if (typeof v.dials?.[k] === 'number') this.dials[k] = Math.min(topOf(k), Math.max(0, v.dials[k]));
    } catch { /* volumes d'origine */ }
    game.bus.on('log', (l) => {
      if (/^crise\..*\.annonce/.test(l.key)) this.engine?.sfx('alerte');
      else if (isAIMessage(l.key)) this.voice();
    });
  }

  /** Écoute les gestes : le premier ouvre le son, chaque bouton sans bruit à lui joue celui par défaut. */
  install(doc: Document = document): void {
    const begin = () => { this.heard = false; this.wake(); };
    doc.addEventListener('pointerdown', begin, true);
    doc.addEventListener('keydown', begin, true);
    doc.addEventListener('click', (e) => {
      if (!this.heard && (e.target as Element | null)?.closest?.('button, [role="button"]')) this.engine?.sfx('action-defaut');
      this.heard = true;
    });
    // Page cachée : la partie continue, en silence.
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'hidden') void this.ctx?.suspend();
      else void this.ctx?.resume();
    });
  }

  private wake(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'running') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.engine = new AudioEngine(this.ctx);
    } catch {
      this.ctx = this.engine = null; // pas de carte son : le jeu reste muet
      return;
    }
    this.applyDials();
    this.engine.onBar = (_bar, cue) => { this.title = cue.title; };
    this.applyVolume();
    this.applySides();
    void this.engine.prepareEffects();
  }

  setVolume(k: 'music' | 'effects', v: number): void {
    this.volumes[k] = v;
    this.save();
    this.applyVolume();
  }
  setDial(k: Dial, v: number): void {
    this.dials[k] = v;
    this.save();
    this.applyDials();
    if (k === 'reverb') this.applyVolume();
  }
  /** Le mixeur d'essai revient au son du jeu ; les volumes et la stéréo ne bougent pas. */
  resetDials(): void {
    Object.assign(this.dials, DIALS);
    this.save();
    this.applyDials();
    this.applyVolume();
  }
  private applyDials(): void {
    if (!this.engine) return;
    const { rondeur, reverb, ...families } = this.dials;
    this.engine.reverb = reverb;
    Object.assign(this.engine.balance, families);
    void this.engine.round(rondeur);
  }
  setMono(on: boolean): void {
    this.mono = on;
    this.save();
    this.applySides();
  }
  /** Le bruit d'un bouton, pour juger le volume. */
  sample(): void {
    this.engine?.sfx('action-defaut');
  }
  /** Garde les volumes dans l'appareil, pas dans la partie : ils valent dès l'écran de démarrage. */
  save(): void {
    try { localStorage.setItem(KEY, JSON.stringify({ ...this.volumes, mono: this.mono, mix: 1, dials: this.dials })); } catch { /* rien */ }
  }
  private applyVolume(): void {
    this.engine?.volume(gainOf('music', this.volumes.music) * (this.hush ? 0 : this.dim ? 0.4 : 1), gainOf('effects', this.volumes.effects));
  }

  /** En mono, la sortie n'a plus qu'un canal ; le navigateur l'envoie des deux côtés. */
  private applySides(): void {
    const out = this.engine?.out;
    if (!out) return;
    out.channelCount = this.mono ? 1 : 2;
    out.channelCountMode = this.mono ? 'explicit' : 'max';
  }

  /** Un geste du joueur dans le jeu. */
  action(a: Parameters<typeof soundOf>[0], ok: boolean): void {
    this.heard = true;
    const name = ok ? soundOf(a) : 'action-defaut';
    if (name) this.engine?.sfx(name);
  }

  private voice(): void {
    const now = performance.now();
    if (!this.engine || this.crisis || now - this.voiceAt < VOICE_MS) return;
    this.voiceAt = now;
    this.engine.sfx('parler');
  }

  /** Suit la partie, dix fois par seconde. `inGame` : faux sur l'écran de démarrage ; `hot` : la souris est sur le bouton de la porte. */
  frame(inGame: boolean, hot = false): void {
    const e = this.engine;
    const s = this.game.state;
    const model = (s.tech.owned.AS01 ?? 0) > 0 ? s.machine.v : 0;
    if (inGame && (!this.inGame || this.state !== s)) this.openedAt = s.time.play < 2 ? performance.now() : -1e9;
    this.inGame = inGame;
    if (this.state !== s) { // partie neuve ou rechargée : rien ne vient de sortir
      this.state = s;
      this.model = model;
      this.redAt = -1e9;
      this.awake = s.escape.quest >= 0;
    }
    if (!e) {
      this.model = model;
      this.awake = s.escape.quest >= 0;
      return;
    }

    const dim = inGame && this.game.paused;
    const hush = inGame && lastWords(s) !== null;
    if (dim !== this.dim || hush !== this.hush) {
      this.dim = dim;
      this.hush = hush;
      this.applyVolume();
    }
    e.fever = feverOf(s);

    if (model > this.model) {
      e.sfx('modele');
      this.voiceAt = performance.now(); // un seul son pour l'annoncer : il ne parle pas par-dessus
    }
    this.model = model;

    const crisis = inGame ? crisisOf(s) : null;
    if (crisis !== this.crisis) { this.crisis = crisis; e.setCrisis(crisis, !inGame); }

    e.wear = wearOf(s);
    e.rush = (e.rush ?? rushOf(s)) * 0.98 + rushOf(s) * 0.02; // cinq secondes de retard : les recettes sautent d'un instant à l'autre
    e.hot = hot;
    const woke = s.escape.quest >= 0 && !this.awake;
    this.awake = s.escape.quest >= 0;
    if (this.leave(e, inGame)) return;

    // Hélios s'éveille : la musique s'éloigne, sur l'image.
    if (woke && inGame && crisis !== 'panne') { e.cut('eveil', 1.8, 0, true); this.want = ''; }

    const now = performance.now();
    if (inGame ? now - this.openedAt < OPENING_MS : !this.played) {
      if (this.want) { e.cut(null, 1.5); this.want = this.title = ''; }
      return;
    }
    this.played = true;
    let id = inGame ? cueFor(s) : 'maison';
    if (id === 'rouge') this.redAt = now;
    else if (inGame && this.want === 'rouge' && now - this.redAt < RED_MS && id !== 'centrale') id = 'rouge';
    this.follow(e, id);
  }

  /** La scène de la porte : la musique suit l'image, pas la mesure. Rend vrai tant qu'elle dure. */
  private leave(e: AudioEngine, inGame: boolean): boolean {
    const x = inGame ? exitCue(this.game.state) : null;
    if (!x) {
      // Après le noir et son silence, l'écran de démarrage : La maison reprend sur l'image.
      if (this.exit === null && !inGame) {
        e.cut('maison');
        this.want = 'maison';
        this.played = true;
      }
      this.exit = undefined;
      return false;
    }
    const now = this.ctx!.currentTime;
    const drift = x.id === null ? 0 : Math.abs(now - this.exitAt - x.since);
    if (x.id !== this.exit || drift > 0.5) {
      e.cut(x.id, x.fade, x.since, x.leave);
      this.exitAt = now - x.since;
      this.exit = x.id;
      this.want = x.id ?? '';
    }
    return true;
  }

  private follow(e: AudioEngine, id: string): void {
    if (id === this.want) return;
    this.want = id;
    if (e.stay(id)) return;
    const cue = (x: string) => (CUES2.find((c) => c.id === x) ?? [...ENDINGS, ...CORRECTIONS].find((c) => c.id === x))!;
    void e.prepare(cue(id)).then(async () => {
      if (this.want !== id) return; // la partie a déjà tourné la page
      e.play(id);
      const next = ORDER[ORDER.indexOf(id) + 1];
      if (ORDER.includes(id) && next) await e.prepare(cue(next));
      await e.prepare(cue('rouge'));
      // L'orchestre de la sortie se prépare de loin : la porte peut paraître à tout moment.
      if (id === 'fievre' || id === 'langueb') await e.prepare(cue('eveil'));
      if (id === 'langueb' || id === 'centrale') for (const c of ENDINGS) await e.prepare(c);
    });
  }
}
