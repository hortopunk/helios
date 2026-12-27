import type { SaveStore } from './types';

/** Stockage en mémoire : tests, simulateur, et repli ultime. */
export class MemoryStore implements SaveStore {
  readonly name = 'memory';
  data: string | null = null;
  async available() {
    return true;
  }
  async load() {
    return this.data;
  }
  async save(d: string) {
    this.data = d;
  }
  async wipe() {
    this.data = null;
  }
}
