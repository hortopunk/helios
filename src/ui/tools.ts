/**
 * Commandes de l'en-tête, à droite : la musique en cours, le mixeur, le mode cheat, le chapitre
 * avec ses deux flèches et la partie recommencée. Le mixeur reste ouvert pendant que l'on joue,
 * pour régler les sons en cliquant.
 */
import { h } from './dom';
import type { Binder } from './bind';
import { t } from '../i18n/t';
import { DIALS, topOf, type Dial, type Sound } from '../audio/sound';
import { CHAPTER_IDS, LAST_CHAPTER } from '../systems/chapters';

export interface ToolsCtx {
  bind: Binder;
  sound: Sound;
  /** Mixeur ouvert : il le reste quand l'écran se refait. */
  mixer: { open: boolean };
  chapter(): number;
  go(d: 1 | -1): void;
  cheat(): boolean;
  toggleCheat(): void;
  restart(): void;
}

const ICONS = {
  note: 'M6 12.5V3l7-1.5v9M6 12.5a2 1.6 0 1 1-4 0 2 1.6 0 0 1 4 0zM13 10.5a2 1.6 0 1 1-4 0 2 1.6 0 0 1 4 0z',
  speaker: 'M2 6h2.5L8 3v10L4.5 10H2zM10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.3 6.3 0 0 1 0 9',
  back: 'M10 3 5 8l5 5',
  next: 'M6 3l5 5-5 5',
  restart: 'M13 8a5 5 0 1 1-1.6-3.7M13.2 1.8v3.4H9.8',
};

function icon(name: keyof typeof ICONS): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

export function buildTools(c: ToolsCtx): HTMLElement {
  const b = c.bind;
  const button = (key: string, name: keyof typeof ICONS, onclick: () => void) =>
    h('button', { class: 'btn icon', 'aria-label': t(key), title: t(key), onclick }, icon(name));

  const title = h('span', { class: 'tool-name' });
  b.text(title, () => c.sound.title);
  const music = h('div', { class: 'tool-music', role: 'status', 'aria-label': t('ui.son.titre') }, icon('note'), title);
  b.attr(music, 'data-silent', () => (c.sound.title ? null : ''));

  const mixer = buildMixer(c);
  const speaker = button('ui.son.mixeur', 'speaker', () => {
    c.mixer.open = !c.mixer.open;
    sync();
  });
  const sync = () => {
    mixer.hidden = !c.mixer.open;
    speaker.classList.toggle('on', c.mixer.open);
    speaker.setAttribute('aria-expanded', String(c.mixer.open));
  };
  sync();

  const back = button('ui.chapitre.precedent', 'back', () => c.go(-1));
  const next = button('ui.chapitre.suivant', 'next', () => c.go(1));
  b.enabled(back, () => c.chapter() > 0);
  b.enabled(next, () => c.chapter() < LAST_CHAPTER);
  const chapter = h('span', { class: 'tool-name tool-chapter' });
  b.text(chapter, () => t(`ui.chapitre.${CHAPTER_IDS[c.chapter()]}`));

  const cheat = h('button', { class: 'btn', onclick: () => c.toggleCheat() }, t('ui.test.bouton'));
  b.each(() => {
    cheat.classList.toggle('on', c.cheat());
    cheat.setAttribute('aria-pressed', String(c.cheat()));
  });

  return h('div', { class: 'tools' },
    music,
    h('div', { class: 'tool-sound' }, speaker, mixer),
    h('div', { class: 'tool-chapters' }, back, chapter, next),
    cheat,
    button('ui.recommencer', 'restart', () => c.restart()),
  );
}

function buildMixer({ bind: b, sound }: ToolsCtx): HTMLElement {
  const slider = (key: string, k: 'music' | 'effects') => {
    const r = h('input', { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': t(key) });
    r.addEventListener('input', () => sound.setVolume(k, Number(r.value)));
    // Le curseur lâché fait entendre un bouton, à son nouveau volume.
    if (k === 'effects') r.addEventListener('change', () => sound.sample());
    const pct = h('output', {});
    b.text(pct, () => `${Math.round(sound.volumes[k] * 100)} %`);
    // Le même volume se règle aussi dans les Réglages.
    b.each(() => { if (Number(r.value) !== sound.volumes[k]) r.value = String(sound.volumes[k]); });
    return h('label', { class: 'mixer-row' }, h('span', {}, t(key)), r, pct);
  };
  /** Réglages d'essai : la musique change en jouant, 100 % est le son du jeu. */
  const dial = (k: Dial) => {
    const key = `ui.son.${k}`;
    const r = h('input', { type: 'range', min: 0, max: topOf(k), step: 0.05, 'aria-label': t(key) });
    r.addEventListener('input', () => sound.setDial(k, Number(r.value)));
    const pct = h('output', {});
    b.text(pct, () => `${Math.round(sound.dials[k] * 100)} %`);
    b.each(() => { if (Number(r.value) !== sound.dials[k]) r.value = String(sound.dials[k]); });
    return h('label', { class: 'mixer-row' }, h('span', {}, t(key)), r, pct);
  };
  const side = (key: string, mono: boolean) => {
    const x = h('button', { class: 'btn small', onclick: () => sound.setMono(mono) }, t(key));
    b.each(() => {
      x.classList.toggle('on', sound.mono === mono);
      x.setAttribute('aria-pressed', String(sound.mono === mono));
    });
    return x;
  };
  return h('div', { class: 'mixer', role: 'group', 'aria-label': t('ui.son.mixeur') },
    slider('ui.options.musique', 'music'),
    slider('ui.options.sons', 'effects'),
    h('div', { class: 'mixer-sides' }, side('ui.son.stereo', false), side('ui.son.mono', true)),
    ...(Object.keys(DIALS) as Dial[]).map(dial),
    h('button', { class: 'btn small', onclick: () => sound.resetDials() }, t('ui.son.origine')),
  );
}
