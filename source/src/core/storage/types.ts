/** Couche de stockage abstraite (04 §1.2). */
export interface SaveStore {
  readonly name: string;
  available(): Promise<boolean>;
  load(): Promise<string | null>;
  save(data: string): Promise<void>;
  wipe(): Promise<void>;
}

export const SAVE_KEY = 'helios.registre';
export const PREFIX = 'helios.';
