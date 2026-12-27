/**
 * L'écran météo (22/12) : l'état de la planète, sans chiffre autre que la température. Le paysage en gris de
 * paysage.ts, qui change à chaque achat qui pollue ; la température sur l'image, le temps qu'il fait dessous.
 */
import { h } from './dom';
import { t } from '../i18n/t';
import type { Binder } from './bind';
import type { View } from './view';
import { GREYS, landscape, SIDE, type Outside } from './paysage';

const STEP = 64;
/** Vitesse des changements, par seconde : l'eau baisse plus lentement que la brume ne monte. */
const PACE: Record<Exclude<keyof Outside, 'sky'>, number> = { haze: 0.35, water: 0.18, harm: 0.35, night: 0.35 };
/** L'instant montré quand rien ne doit bouger. */
const STILL = 3;

const INKS = GREYS.map((c) => [...c, 255]);

function target(v: View): Outside | null {
  const w = v.weather;
  return w && { sky: 'abcde'.indexOf(w.sky), haze: w.haze, water: w.water, harm: w.harm, night: v.dark ? 1 : 0 };
}

/** Le paysage s'anime seul tant qu'il est visible. */
function play(canvas: HTMLCanvasElement, view: () => View): void {
  const small = document.createElement('canvas');
  small.width = small.height = SIDE;
  let now: Outside | null = null;
  let drawnAt = -1e9;
  let last = '';
  const draw = (ms: number): void => {
    requestAnimationFrame(draw);
    if (ms - drawnAt < STEP - 2) return;
    const dt = Math.min(0.2, (ms - drawnAt) / 1000);
    drawnAt = ms;
    const v = view();
    const goal = target(v);
    if (!goal) now = null;
    const wide = canvas.clientWidth;
    // Caché, ou recouvert par le message d'Hélios : rien à dessiner.
    if (!goal || !wide || (v.menace?.cry ?? 0) > 1) return;
    const still = !v.options.blink || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!now || still) now = { ...goal };
    now.sky = goal.sky;
    for (const k of Object.keys(PACE) as (keyof typeof PACE)[]) {
      const gap = goal[k] - now[k];
      now[k] += Math.sign(gap) * Math.min(Math.abs(gap), dt * PACE[k]);
    }
    // Un nombre entier de pixels par point, au moins autant que l'écran en a : le dessin reste net à toutes les tailles.
    const zoom = Math.min(8, Math.max(1, Math.ceil((wide * (window.devicePixelRatio || 1)) / SIDE)));
    const sig = still ? `${zoom}|${Object.values(now).map((x) => x.toFixed(2))}` : '';
    if (sig && sig === last) return;
    const g = canvas.getContext('2d');
    const dots = small.getContext('2d');
    if (!g || !dots) return;
    last = sig;
    const image = dots.createImageData(SIDE, SIDE);
    landscape(now, still ? STILL : ms / 1000).forEach((k, i) => image.data.set(INKS[k], i * 4));
    dots.putImageData(image, 0, 0);
    if (canvas.width !== SIDE * zoom) canvas.width = canvas.height = SIDE * zoom;
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, SIDE * zoom, SIDE * zoom);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(draw);
}

export function weatherBox(bind: Binder, view: () => View): HTMLElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const temp = h('span', { class: 'weather-temp' });
  const word = h('span', { class: 'weather-word' });
  // Quand Hélios tient la centrale, il prend aussi cet écran.
  const threat = h('div', { class: 'weather-menace', role: 'alert' }, h('p', {}, t('helios.menace.1')));
  bind.show(threat, () => (view().menace?.cry ?? 0) > 1);
  const screen = h('div', { class: 'weather-screen land-screen' });
  screen.append(canvas, temp, threat);
  const box = h('div', { class: 'weather', role: 'img' },
    h('div', { class: 'weather-case' }, screen,
      h('div', { class: 'weather-text' }, word, h('span', { class: 'weather-vent' }))));
  let last = '';
  bind.each(() => {
    const w = view().weather;
    if (!w) return;
    const sig = w.sky + w.temp;
    if (sig === last) return;
    last = sig;
    temp.textContent = t('ui.meteo.temp', { n: w.temp });
    word.textContent = t(`ui.meteo.${w.sky}`);
    box.setAttribute('aria-label', `${t('ui.meteo.titre')} : ${word.textContent}, ${temp.textContent}`);
  });
  bind.show(box, () => view().weather !== null);
  play(canvas, view);
  return box;
}
