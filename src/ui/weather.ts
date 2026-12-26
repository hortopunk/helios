/**
 * Le carré météo (22/12) : l'état de la planète, dessiné en pixels noir et blanc comme sur un vieux
 * téléphone. Cinq ciels (view.weather.sky, de a à e) : les arbres et le fleuve y disparaissent peu à peu.
 */
import { h } from './dom';
import { t } from '../i18n/t';
import type { Binder } from './bind';
import type { View } from './view';

type Sky = NonNullable<View['weather']>['sky'];

const W = 36;
/** Un écran carré ; le ciel monte, le fleuve descend jusqu'en bas. */
const H = 36;

const SUN = ['......#......', '.#....#....#.', '..#.......#..', '....#####....', '...#######...', '...#######...', '##.#######.##', '...#######...', '...#######...', '....#####....', '..#.......#..', '.#....#....#.', '......#......'];
const DISC = ['...#####...', '.#########.', '...........', '###########', '...........', '###########', '...........', '###########', '...........', '.#########.', '...#####...'];
const HALF = ['...#.#.#...', '..#.#.#.#..', '.#.#.#.#.#.', '#.#.#.#.#.#', '.#.#.#.#.#.', '#.#.#.#.#.#', '.#.#.#.#.#.', '#.#.#.#.#.#', '.#.#.#.#.#.', '..#.#.#.#..', '...#.#.#...'];
const CLOUD = ['.....####.......', '...########.###.', '.###############', '################', '.##############.'];
const PUFF = ['...###....', '.#######..', '##########', '.########.'];
const TREE = ['....#....', '...###...', '..#####..', '...###...', '..#####..', '.#######.', '..#####..', '.#######.', '#########', '....#....', '....#....', '....#....'];
const SMALL = ['..#..', '.###.', '#####', '.###.', '#####', '..#..', '..#..'];
const BARE = ['#...#...#', '.#..#..#.', '..#.#.#..', '#..###..#', '.#..#..#.', '..#.#.#..', '...###...', '....#....', '....#....', '....#....', '....#....'];
const STUMP = ['#####', '.###.', '#####'];
const BIRD = ['#.....#', '.##.##.', '...#...'];
const PLANT = ['.##..##..##..', '.##..##..##..', '.............', '.##..##..##..', '.##..##..##..', '.##..##..##..', '.##..##..##..', '#############', '#############', '#.##.##.##.##', '#.##.##.##.##', '#############', '#############'];

const GROUND = 24;
type Put = [sprite: string[], x: number, y: number];
const stand = (s: string[], x: number): Put => [s, x, GROUND - s.length];

const SCENES: Record<Sky, Put[]> = {
  a: [[SUN, 2, 2], [CLOUD, 18, 3], [BIRD, 22, 9], stand(SMALL, 2), stand(SMALL, 9), stand(TREE, 16), stand(TREE, 26)],
  b: [[DISC, 3, 3], [PUFF, 22, 4], stand(TREE, 17), stand(BARE, 26)],
  c: [[HALF, 13, 3], stand(BARE, 3), stand(STUMP, 16), stand(STUMP, 28)],
  d: [[CLOUD, 1, 1], [CLOUD, 18, 3], stand(STUMP, 4), stand(PLANT, 20)],
  e: [stand(PLANT, 3), stand(PLANT, 20)],
};
/** Le fleuve, de l'horizon au bord du cadre : plein, puis bas, puis un filet, puis rien. Un creux : [rangées d'eau, longueur des vagues, vide entre elles]. */
const RIVER: Record<Sky, [rows: number, wave: number, gap: number]> = { a: [11, 4, 4], b: [7, 3, 6], c: [3, 2, 10], d: [0, 0, 1], e: [0, 0, 1] };
/** Une fois à sec, le lit du fleuve se fend. */
const CRACK = ['....#...........#..', '.....##........#...', '.......#......#....', '......#.######.....', '.....#........#....', '...##..........##..', '..#..............#.'];
const CRACKED: Partial<Record<Sky, [x: number, y: number][]>> = { c: [[9, 28]], d: [[1, 27], [18, 28]], e: [[1, 27], [18, 28]] };
/** Ce qui tombe : [largeur du pas, hauteur du pas, longueur du trait]. */
const FALL: Partial<Record<Sky, [number, number, number]>> = { d: [4, 6, 2], e: [5, 5, 1] };

const px = (x: number, y: number) => `M${x} ${y}h1v1h-1z`;

/** Tracé des pixels allumés d'un ciel (exporté pour les tests). */
export function scene(sky: Sky): string {
  const on = new Set<number>();
  for (const [s, x0, y0] of SCENES[sky]) {
    s.forEach((row, y) => [...row].forEach((c, x) => c === '#' && on.add((y0 + y) * W + x0 + x)));
  }
  const [rows, wave, gap] = RIVER[sky];
  for (let x = 0; x < W; x++) {
    on.add(GROUND * W + x);
    for (let r = 0; r < rows; r++) if ((x + r * 5) % (wave + gap) < wave) on.add((GROUND + 1 + r) * W + x);
  }
  for (const [x0, y0] of CRACKED[sky] ?? []) {
    CRACK.forEach((row, y) => [...row].forEach((c, x) => c === '#' && x0 + x < W && on.add((y0 + y) * W + x0 + x)));
  }
  return [...on].map((i) => px(i % W, Math.floor(i / W))).join('');
}

/** Pluie ou cendres : un motif qui se répète tous les `hauteur du pas`, pour défiler sans couture. */
function falling(sky: Sky): string {
  const f = FALL[sky];
  if (!f) return '';
  const [dx, dy, len] = f;
  let d = '';
  for (let y = -dy; y < GROUND; y += dy) {
    for (let x = 0; x < W; x += dx) {
      const y0 = y + ((x / dx) % 2) * Math.floor(dy / 2);
      for (let k = 0; k < len; k++) d += px(x + 1, y0 + k);
    }
  }
  return d;
}

const NS = 'http://www.w3.org/2000/svg';

export function weatherBox(bind: Binder, view: () => View): HTMLElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('aria-hidden', 'true');
  const land = document.createElementNS(NS, 'path');
  const fall = document.createElementNS(NS, 'path');
  fall.setAttribute('class', 'fall');
  // Un cadre à part, arrêté à l'horizon : rien ne tombe sous la terre.
  const air = document.createElementNS(NS, 'svg');
  air.setAttribute('width', String(W));
  air.setAttribute('height', String(GROUND));
  air.append(fall);
  svg.append(land, air);
  const temp = h('span', { class: 'weather-temp' });
  const word = h('span', { class: 'weather-word' });
  const box = h('div', { class: 'weather', role: 'img' });
  // 22/12 : un écran de contrôle : la vitre dans son boîtier, puis le bandeau de commandes. Sans pieds.
  const screen = h('div', { class: 'weather-screen' });
  screen.append(svg);
  box.append(
    h('div', { class: 'weather-case' }, screen,
      h('div', { class: 'weather-text' }, temp, word, h('span', { class: 'weather-vent' }), h('span', { class: 'weather-knob' }), h('span', { class: 'weather-knob turned' }))));
  let last = '';
  bind.each(() => {
    const w = view().weather;
    if (!w) return;
    const sig = w.sky + w.temp;
    if (sig === last) return;
    last = sig;
    if (box.dataset.sky !== w.sky) {
      box.dataset.sky = w.sky;
      land.setAttribute('d', scene(w.sky));
      fall.setAttribute('d', falling(w.sky));
    }
    temp.textContent = t('ui.meteo.temp', { n: w.temp });
    word.textContent = t(`ui.meteo.${w.sky}`);
    box.setAttribute('aria-label', `${t('ui.meteo.titre')} : ${word.textContent}, ${temp.textContent}`);
  });
  bind.show(box, () => view().weather !== null);
  return box;
}
