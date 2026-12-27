import type { SaveStore } from './types';

/**
 * Fichier natif via Tauri 2 (configuré au jalon M11). Le pont est injecté par l'application
 * native (`window.__HELIOS_NATIVE__`) ; en web, ce stockage est indisponible.
 */
export interface NativeBridge {
  read(): Promise<string | null>;
  write(d: string): Promise<void>;
  remove(): Promise<void>;
}

export class NativeStore implements SaveStore {
  readonly name = 'native';
  constructor(private bridge: NativeBridge | undefined = (globalThis as { __HELIOS_NATIVE__?: NativeBridge }).__HELIOS_NATIVE__) {}
  async available() {
    return !!this.bridge;
  }
  async load() {
    return this.bridge ? this.bridge.read() : null;
  }
  async save(d: string) {
    await this.bridge?.write(d);
  }
  async wipe() {
    await this.bridge?.remove();
  }
}
