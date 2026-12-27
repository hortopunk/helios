import type { SaveStore } from './types';
import { NativeStore } from './native';
import { IdbStore } from './idb';
import { LocalStore } from './local';
import { MemoryStore } from './memory';

export type { SaveStore } from './types';
export { MemoryStore, LocalStore, IdbStore, NativeStore };

/** Choisit la meilleure implémentation disponible : natif, puis IndexedDB, puis localStorage. */
export async function pickStore(candidates: SaveStore[] = [new NativeStore(), new IdbStore(), new LocalStore()]): Promise<SaveStore> {
  for (const s of candidates) {
    try {
      if (await s.available()) return s;
    } catch {
      /* suivant */
    }
  }
  return new MemoryStore();
}

/** Fin 2 : efface toutes les implémentations d'un coup, méta-progression comprise (04 §1.2). */
export async function wipeAll(stores: SaveStore[] = [new NativeStore(), new IdbStore(), new LocalStore()]): Promise<void> {
  await Promise.all(
    stores.map(async (s) => {
      try {
        await s.wipe();
      } catch {
        /* rien à effacer */
      }
    }),
  );
}
