/** Les réglages : un rouage en haut à droite de l'écran de jeu. Le panneau s'ouvre dessous, et la partie continue. */
import { h } from './dom';
import type { Binder } from './bind';
import { t } from '../i18n/t';
import type { GameState } from '../core/state';
import type { Sound } from '../audio/sound';

export interface SettingsCtx {
  bind: Binder;
  sound: Sound;
  /** Ouvert : il le reste quand l'écran se refait. */
  panel: { open: boolean };
  options(): GameState['options'];
  /** Applique les réglages à la page. */
  apply(): void;
}

export function buildSettings({ bind: b, sound, panel, options, apply }: SettingsCtx): HTMLElement {
  const slider = (key: string, min: number, max: number, get: () => number, set: (n: number) => void) => {
    const r = h('input', { type: 'range', min, max, step: 0.05, 'aria-label': t(key) });
    r.addEventListener('input', () => set(Number(r.value)));
    b.each(() => { if (Number(r.value) !== get()) r.value = String(get()); });
    return h('label', { class: 'settings-row' }, h('span', {}, t(key)), r);
  };
  const toggle = (key: string, k: 'contrast' | 'blink' | 'glyphs') => {
    const box = h('input', { type: 'checkbox' });
    box.addEventListener('change', () => { options()[k] = box.checked; apply(); });
    b.each(() => { box.checked = options()[k]; });
    return h('label', { class: 'settings-row' }, h('span', {}, t(key)), box);
  };
  const box = h('div', { class: 'settings-panel', role: 'group', 'aria-label': t('ui.options.titre') },
    slider('ui.options.musique', 0, 1, () => sound.volumes.music, (n) => sound.setVolume('music', n)),
    slider('ui.options.sons', 0, 1, () => sound.volumes.effects, (n) => sound.setVolume('effects', n)),
    slider('ui.options.texte', 0.85, 1.4, () => options().textSize, (n) => { options().textSize = n; apply(); }),
    toggle('ui.options.contraste', 'contrast'),
    toggle('ui.options.clignotements', 'blink'),
    toggle('ui.options.glyphes', 'glyphs'),
  );
  const gear = h('button', { class: 'btn icon', 'aria-label': t('ui.options.titre'), title: t('ui.options.titre'), onclick: () => { panel.open = !panel.open; sync(); } }, gearIcon());
  const sync = () => {
    box.hidden = !panel.open;
    gear.classList.toggle('on', panel.open);
    gear.setAttribute('aria-expanded', String(panel.open));
  };
  b.each(sync);
  return h('div', { class: 'settings' }, gear, box);
}

/** Un rouage à huit dents. */
function gearIcon(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const at = (r: number, a: number) => `${(8 + r * Math.cos(a)).toFixed(2)} ${(8 + r * Math.sin(a)).toFixed(2)}`;
  const teeth = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return [at(5, a - 0.27), at(7, a - 0.17), at(7, a + 0.17), at(5, a + 0.27)].join('L');
  });
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', `M${teeth.join('L')}ZM10.2 8a2.2 2.2 0 1 1-4.4 0a2.2 2.2 0 0 1 4.4 0Z`);
  svg.append(path);
  return svg;
}
