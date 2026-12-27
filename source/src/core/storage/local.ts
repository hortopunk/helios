import { PREFIX, SAVE_KEY, type SaveStore } from './types';

/** localStorage, en dernier recours (04 §1.2). */
export class LocalStore implements SaveStore {
  readonly name = 'localStorage';
  constructor(private ls: Storage | undefined = globalThis.localStorage) {}
  async available() {
    try {
      if (!this.ls) return false;
      this.ls.setItem(PREFIX + 'test', '1');
      this.ls.removeItem(PREFIX + 'test');
      return true;
    } catch {
      return false;
    }
  }
  async load() {
    return this.ls?.getItem(SAVE_KEY) ?? null;
  }
  async save(d: string) {
    this.ls?.setItem(SAVE_KEY, d);
  }
  /** Efface toutes les clés du jeu, réglages et méta-progression compris. */
  async wipe() {
    if (!this.ls) return;
    const keys: string[] = [];
    for (let i = 0; i < this.ls.length; i++) {
      const k = this.ls.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => this.ls!.removeItem(k));
  }
}
