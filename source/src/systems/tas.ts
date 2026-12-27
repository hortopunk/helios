/**
 * Les manuscrits refusés (IE09) : achetés d'un coup, donnés aux IA, ils comptent comme humains. Tranche : s.corpus.
 */
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';

/** Livres humains déjà lus par les IA, donc passés à la machine à découper. */
export function archives(s: RO): number {
  return Math.max(0, s.corpus.Hread / B.wordsPerBook);
}

/** Les manuscrits refusés : du texte « humain », dont une part χ est synthétique. */
export function openTas(s: GameState): void {
  const w = B.tas.lot * B.wordsPerBook;
  s.corpus.Hnew += w;
  s.corpus.Hfake += w * s.hidden.chi;
}
