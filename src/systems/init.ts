/** Mise en place d'une nouvelle partie : la maison au rachat (02 §1.2). */
import type { GameState } from '../core/state';
import { initWriters } from './writers';
import { initCatalog } from './catalog';

export function initGame(s: GameState): void {
  s.meta.started = true;
  initWriters(s);
  initCatalog(s);
}
