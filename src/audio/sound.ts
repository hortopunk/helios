/**
 * Le son du jeu : suit la partie, choisit le morceau, joue les bruitages.
 * Le navigateur n'autorise le son qu'après un premier geste ; rien n'est calculé avant.
 */
import type { Game } from '../core/game';
import type { GameState } from '../core/state';
import { isAIMessage } from '../systems/escape';
import { AudioEngine, CUES2, type Crisis } from './engine';
import { ORDER, crisisOf, cueFor, feverOf, soundOf } from './director';

const KEY = 'helios.son';
/** Le rouge clignote parfois : on n'en sort qu'après trois secondes de calme. */
const RED_MS = 3000;
/** Une IA laisse finir l'autre, et laisse passer l'annonce d'un nouveau modèle. */
const VOICE_MS = 1500;

export class Sound {
  readonly volumes = { music: 0.8, effects: 0.8 };
  private ctx: AudioContext | null = null;
  private engine: AudioEngine | null = null;
  /** Morceau demandé. */
  private want = '';
  private state: GameState | null = null;
  private model = 0;
  private crisis: Crisis | null = null;
  private redAt = -1e9;
  private voiceAt = -1e9;
  private dim = false;
  /** Le geste en cours a déjà son bruit. */
  private heard = false;

  constructor(private game: Game) {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      for (const k of ['music', 'effects'] as const) if (typeof v[k] === 'number') this.volumes[k] = Math.min(1, Math.max(0, v[k]));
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
    this.applyVolume();
    void this.engine.prepareEffects();
  }

  setVolume(k: 'music' | 'effects', v: number): void {
    this.volumes[k] = v;
    this.save();
    this.applyVolume();
  }
  /** Garde les volumes dans l'appareil, pas dans la partie : ils valent dès l'écran de démarrage. */
  save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.volumes)); } catch { /* rien */ }
  }
  private applyVolume(): void {
    this.engine?.volume(this.volumes.music ** 1.6 * (this.dim ? 0.4 : 1), this.volumes.effects ** 1.6);
  }

  /** Un geste du joueur dans le jeu. */
  action(a: Parameters<typeof soundOf>[0], ok: boolean): void {
    this.heard = true;
    const name = ok ? soundOf(a) : 'action-defaut';
    if (name) this.engine?.sfx(name);
  }

  private voice(): void {
    const now = performance.now();
    if (!this.engine || now - this.voiceAt < VOICE_MS) return;
    this.voiceAt = now;
    this.engine.sfx('parler');
  }

  /** Suit la partie, dix fois par seconde. `inGame` : faux sur l'écran de démarrage. */
  frame(inGame: boolean): void {
    const e = this.engine;
    const s = this.game.state;
    const model = (s.tech.owned.AS01 ?? 0) > 0 ? s.machine.v : 0;
    if (this.state !== s) { // partie neuve ou rechargée : rien ne vient de sortir
      this.state = s;
      this.model = model;
      this.redAt = -1e9;
    }
    if (!e) { this.model = model; return; }

    const dim = inGame && this.game.paused;
    if (dim !== this.dim) { this.dim = dim; this.applyVolume(); }
    e.fever = feverOf(s);

    if (model > this.model) {
      e.sfx('modele');
      // Il parlera après son entrée.
      this.voiceAt = performance.now();
      setTimeout(() => e.sfx('parler'), VOICE_MS);
    }
    this.model = model;

    const crisis = inGame ? crisisOf(s) : null;
    if (crisis !== this.crisis) { this.crisis = crisis; e.setCrisis(crisis, !inGame); }

    let id = inGame ? cueFor(s) : 'maison';
    const now = performance.now();
    if (id === 'rouge') this.redAt = now;
    else if (inGame && this.want === 'rouge' && now - this.redAt < RED_MS && s.escape.door < 0) id = 'rouge';
    this.follow(e, id);
  }

  private follow(e: AudioEngine, id: string): void {
    if (id === this.want) return;
    this.want = id;
    if (e.stay(id)) return;
    const cue = (x: string) => CUES2.find((c) => c.id === x)!;
    void e.prepare(cue(id)).then(async () => {
      if (this.want !== id) return; // la partie a déjà tourné la page
      e.play(id);
      const next = ORDER[ORDER.indexOf(id) + 1];
      if (ORDER.includes(id) && next) await e.prepare(cue(next));
      await e.prepare(cue('rouge'));
    });
  }
}
