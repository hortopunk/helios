/** Amorçage : stockage, chargement, boucle, cycle de vie. */
import './ui/styles.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/600.css';
import '@fontsource/montserrat/latin-700.css';
import './ui/quantificateur.css';
import { Game } from './core/game';
import { Clock } from './core/clock';
import { finale } from './core/engine';
import { pickStore } from './core/storage';
import { installTauriBridge } from './core/storage/tauri';
import { installLifecycle } from './core/lifecycle';
import { App } from './ui/app';
import { t } from './i18n/t';

async function boot() {
  document.title = t('nom.jeu');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('nom.jeu.soustitre'));
  installTauriBridge();
  const store = await pickStore();
  const game = new Game(store);
  const root = document.getElementById('app')!;
  const app = new App(root, game);
  app.applyOptions();
  app.sound.install();

  const clock = new Clock({
    step: (dt) => game.step(dt),
    frame: (now) => app.frame(now),
    hold: () => finale(game.state),
  });
  // Aide aux essais (démo) : ?vitesse=10 accélère le temps, de 1 à 20. Aucune trace dans le jeu.
  const v = Number(new URLSearchParams(location.search).get('vitesse'));
  if (v > 1) clock.speed = Math.min(20, v);
  clock.start();
  app.setSpeed = (n) => (clock.speed = Math.max(1, Math.min(20, n)));

  installLifecycle({
    // 20/12 : quitter la page ne met plus le jeu en pause ; on sauvegarde, et le temps continue.
    onHide: () => {
      if (game.state.meta.started) void game.save();
    },
    onShow: () => {
      /* l'horloge rattrape le temps passé hors de la page */
    },
  });

  await app.showTitle();
  registerServiceWorker();

  if (import.meta.env.DEV) {
    const { installDevPanel } = await import('./dev/panel');
    installDevPanel(game, clock);
  }
}

void boot();

/** Hors ligne (PWA) : seulement en http(s), jamais sous Tauri ni depuis la démo en file://. */
function registerServiceWorker(): void {
  const w = window as unknown as { __TAURI__?: unknown; __TAURI_INTERNALS__?: unknown };
  if (import.meta.env.DEV || w.__TAURI__ || w.__TAURI_INTERNALS__ || !location.protocol.startsWith('http') || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => {
    /* pas de service worker : le jeu fonctionne quand même */
  });
}
