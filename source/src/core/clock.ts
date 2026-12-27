/**
 * Horloge à pas fixe de 100 ms (04 §1.1), pilotée par requestAnimationFrame avec un accumulateur.
 * Le retard est rattrapé dans la limite de 1 s par image.
 * 20/12 : quand la page est cachée (onglet quitté), le jeu continue : une minuterie
 * rattrape le temps écoulé, et le retour sur la page rattrape le reste (jusqu'à 2 h).
 */
export const DT = 0.1;
const MAX_CATCHUP = 1.0;
/** Au-delà de ce retard (ms), on considère que la page était cachée et on rattrape tout. */
const HIDDEN_GAP_MS = 1500;
const MAX_HIDDEN_S = 2 * 3600;

export interface ClockHooks {
  step(dt: number): void;
  frame(now: number): void;
  /** Vrai : ce qui se joue doit être vu (la porte d'Hélios) ; le temps passé hors de la page ne se rattrape pas. */
  hold?(): boolean;
}

export class Clock {
  private acc = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private bg: ReturnType<typeof setInterval> | null = null;
  /** Multiplicateur de vitesse : ×1 en jeu, plus en mode debug seulement. */
  speed = 1;

  constructor(
    private hooks: ClockHooks,
    private now: () => number = () => performance.now(),
    private schedule: (cb: (t: number) => void) => number = (cb) => requestAnimationFrame(cb),
    private cancel: (id: number) => void = (id) => cancelAnimationFrame(id),
  ) {}

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = this.now();
    this.acc = 0;
    this.raf = this.schedule(this.tick);
    // requestAnimationFrame s'arrête quand la page est cachée : cette minuterie prend le relais.
    if (typeof setInterval === 'function' && !this.bg) {
      this.bg = setInterval(() => {
        if (!this.running) return;
        const t = this.now();
        if (t - this.last > HIDDEN_GAP_MS) {
          this.catchUp(t - this.last);
          this.last = t;
        }
      }, 1000);
    }
  }

  stop(): void {
    this.running = false;
    this.cancel(this.raf);
    if (this.bg) clearInterval(this.bg);
    this.bg = null;
  }

  /** Rattrape un long retard (page cachée), sans la limite de 1 s par image. */
  catchUp(elapsedMs: number): number {
    this.acc += Math.min(elapsedMs / 1000, MAX_HIDDEN_S) * this.speed;
    let n = 0;
    while (this.acc >= DT - 1e-9) {
      if (this.hooks.hold?.()) {
        this.acc = 0;
        break;
      }
      this.acc -= DT;
      this.hooks.step(DT);
      n++;
    }
    return n;
  }

  /** Avance l'accumulateur de `elapsedMs` et exécute les pas dus. Exposé pour les tests. */
  advance(elapsedMs: number): number {
    this.acc += Math.min(elapsedMs / 1000, MAX_CATCHUP) * this.speed;
    let n = 0;
    while (this.acc >= DT - 1e-9) {
      this.acc -= DT;
      this.hooks.step(DT);
      n++;
    }
    return n;
  }

  private tick = (t: number) => {
    if (!this.running) return;
    const elapsed = t - this.last;
    this.last = t;
    if (elapsed > HIDDEN_GAP_MS) this.catchUp(elapsed);
    else this.advance(elapsed);
    this.hooks.frame(t);
    this.raf = this.schedule(this.tick);
  };
}
