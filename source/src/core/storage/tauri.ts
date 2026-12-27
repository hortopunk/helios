import type { NativeBridge } from './native';

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/**
 * Sous Tauri 2 (`withGlobalTauri`), branche le registre natif (src-tauri/src/lib.rs).
 * En web, ne fait rien : le jeu garde IndexedDB ou localStorage.
 */
export function installTauriBridge(g: typeof globalThis = globalThis): boolean {
  const w = g as unknown as { __TAURI__?: { core?: { invoke?: Invoke } }; __HELIOS_NATIVE__?: NativeBridge };
  const invoke = w.__TAURI__?.core?.invoke;
  if (!invoke) return false;
  w.__HELIOS_NATIVE__ = {
    read: async () => ((await invoke('registre_lire')) as string | null) ?? null,
    write: async (data) => void (await invoke('registre_ecrire', { data })),
    remove: async () => void (await invoke('registre_effacer')),
  };
  return true;
}
