import { SAVE_KEY, type SaveStore } from './types';

const DB = 'helios';
const STORE = 'registre';

/** IndexedDB, avec demande de stockage persistant (PWA). */
export class IdbStore implements SaveStore {
  readonly name = 'indexedDB';
  constructor(private idb: IDBFactory | undefined = globalThis.indexedDB) {}

  private open(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      const req = this.idb!.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }

  private async tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    try {
      return await new Promise<T>((res, rej) => {
        const t = db.transaction(STORE, mode);
        const r = f(t.objectStore(STORE));
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    } finally {
      db.close();
    }
  }

  async available() {
    if (!this.idb) return false;
    try {
      await this.tx('readonly', (s) => s.count());
      try {
        await globalThis.navigator?.storage?.persist?.();
      } catch {
        /* facultatif */
      }
      return true;
    } catch {
      return false;
    }
  }
  async load() {
    const v = await this.tx<unknown>('readonly', (s) => s.get(SAVE_KEY));
    return typeof v === 'string' ? v : null;
  }
  async save(d: string) {
    await this.tx('readwrite', (s) => s.put(d, SAVE_KEY));
  }
  async wipe() {
    if (!this.idb) return;
    await this.tx('readwrite', (s) => s.clear());
  }
}
