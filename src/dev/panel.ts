/**
 * HELIOS_DEV_PANEL — panneau de développement : variables cachées, vitesse ×10, sauts.
 * Présent seulement en mode dev (import dynamique sous import.meta.env.DEV) ;
 * Absent du build de production.
 */
import type { Game } from '../core/game';
import type { Clock } from '../core/clock';

export function installDevPanel(game: Game, clock: Clock): void {
  const box = document.createElement('div');
  box.id = 'dev-panel';
  box.style.cssText =
    'position:fixed;right:4px;top:4.5em;z-index:999;background:#111;color:#9f9;font:11px EB Garamond;padding:6px;max-width:260px;opacity:.85;white-space:pre;pointer-events:auto';
  const out = document.createElement('div');
  const mk = (label: string, f: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'font:11px EB Garamond;margin:1px';
    b.onclick = f;
    box.append(b);
  };
  mk('x1', () => (clock.speed = 1));
  mk('x10', () => (clock.speed = 10));
  mk('x50', () => (clock.speed = 50));
  mk('+1000€', () => (game.state.money.eur += 1000));
  mk('+100 I', () => (game.state.inspiration.points += 100));
  mk('hide', () => (out.hidden = !out.hidden));
  box.append(out);
  document.body.append(box);
  (window as unknown as { __helios: unknown }).__helios = { game, clock };
  setInterval(() => {
    const h = game.state.hidden;
    out.textContent = [
      `t=${game.state.time.play.toFixed(0)}s ${game.state.meta.phase}`,
      `E=${h.E.toFixed(1)} Λ=${h.Lambda.toFixed(3)} Π=${h.Pi.toFixed(3)} ρ=${h.rho.toFixed(3)}`,
      `χ=${h.chi.toFixed(3)} Φ=${h.Phi.toFixed(2)} Ω=${h.Omega.toFixed(1)}`,
      `Hnew=${game.state.corpus.Hnew.toFixed(4)} Spool=${h.Spool.toFixed(4)}`,
      `Pr L=${h.pr.L.toFixed(1)} N=${h.pr.N.toFixed(1)}`,
    ].join('\n');
  }, 250);
}
