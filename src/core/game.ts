/**
 * La partie en cours : état, bus, stockage, sauvegarde automatique et cycle de vie.
 */
import { B } from '../data/balance';
import { Bus } from './bus';
import { runStep, pushLog, type GameEvents, type System } from './engine';
import { newState, type GameState } from './state';
import { serialize, deserialize, exportText, importText } from './save';
import { wipeAll, type SaveStore } from './storage';
import { DT } from './clock';
import { SYSTEMS } from '../systems';
import { applyAction, type Action } from '../systems/actions';
import { initGame } from '../systems/init';

export const AUTOSAVE_S = 10;

export class Game {
  state: GameState;
  readonly bus = new Bus<GameEvents>();
  paused = true;
  private sinceSave = 0;
  storageOk = true;

  constructor(
    public store: SaveStore,
    seed = Math.floor(Math.random() * 2 ** 31),
    public systems: System[] = SYSTEMS,
  ) {
    this.state = newState(seed);
  }

  newGame(seed = Math.floor(Math.random() * 2 ** 31)): void {
    // Une partie finit souvent par une vente : les réglages du joueur, eux, restent.
    const options = this.state.options;
    this.state = newState(seed);
    this.state.options = options;
    initGame(this.state);
    pushLog(this.state, this.bus, 'perso.elias.01');
  }

  async load(): Promise<boolean> {
    try {
      const txt = await this.store.load();
      if (!txt) return false;
      const { state, migrated } = deserialize(txt);
      this.state = state;
      if (migrated) pushLog(this.state, this.bus, 'sys.migration');
      return true;
    } catch {
      return false;
    }
  }

  async save(): Promise<boolean> {
    this.sinceSave = 0;
    // Fin 2 : plus rien ne s'écrit, l'effacement est en cours.
    if (this.state.ending.wipe || this.state.meta.sold) return false;
    try {
      await this.store.save(serialize(this.state));
      this.storageOk = true;
      return true;
    } catch {
      if (this.storageOk) pushLog(this.state, this.bus, 'sys.stockage.erreur');
      this.storageOk = false;
      return false;
    }
  }

  step(dt = DT): void {
    if (this.paused || !this.state.meta.started) return;
    // 21/12 (lot C) : B.timeScale pas de jeu par pas réel.
    for (let k = 0; k < B.timeScale; k++) runStep(this.state, this.systems, dt, this.bus);
    this.sinceSave += dt;
    if (this.sinceSave >= AUTOSAVE_S) void this.save();
  }

  dispatch(a: Action): boolean {
    return applyAction(this.state, a, (key, vars, ch) => pushLog(this.state, this.bus, key, vars, ch));
  }

  /** Pause automatique (arrière-plan) : sauvegarde immédiate. */
  async suspend(): Promise<void> {
    this.paused = true;
    if (this.state.meta.started) await this.save();
  }

  resume(): void {
    this.paused = false;
  }

  exportRegistre(): string {
    return exportText(this.state);
  }

  importRegistre(text: string): void {
    const { state } = importText(text);
    this.state = state;
    pushLog(this.state, this.bus, 'sys.import.ok');
  }

  /** Fin 2 et nouvelle partie forcée : efface tout, toutes implémentations comprises. */
  async wipe(stores?: SaveStore[]): Promise<void> {
    await this.store.wipe();
    await wipeAll(stores);
    const options = this.state.meta.sold ? this.state.options : null;
    this.state = newState(Math.floor(Math.random() * 2 ** 31));
    if (options) this.state.options = options;
    this.bus.emit('wipe', undefined);
  }
}
