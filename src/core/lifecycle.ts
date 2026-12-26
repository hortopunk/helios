/**
 * Cycle de vie (04 §1.1) : pause automatique et sauvegarde immédiate quand l'application
 * passe en arrière-plan. Pas de gains hors ligne.
 */
export interface LifecycleHooks {
  onHide(): void;
  onShow(): void;
}

export function installLifecycle(hooks: LifecycleHooks, doc: Document = document, win: Window = window): () => void {
  const vis = () => (doc.visibilityState === 'hidden' ? hooks.onHide() : hooks.onShow());
  const hide = () => hooks.onHide();
  doc.addEventListener('visibilitychange', vis);
  win.addEventListener('pagehide', hide);
  win.addEventListener('blur', hide);
  // Événements natifs (Tauri, M11) relayés sous forme d'événements DOM.
  win.addEventListener('helios:native-pause', hide);
  return () => {
    doc.removeEventListener('visibilitychange', vis);
    win.removeEventListener('pagehide', hide);
    win.removeEventListener('blur', hide);
    win.removeEventListener('helios:native-pause', hide);
  };
}
