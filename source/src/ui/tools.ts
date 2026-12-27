/** Commande de l'en-tête, à droite : la partie recommencée. */
import { h } from './dom';
import { t } from '../i18n/t';

export interface ToolsCtx {
  restart(): void;
}

const ICONS = {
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
  const button = (key: string, name: keyof typeof ICONS, onclick: () => void) =>
    h('button', { class: 'btn icon', 'aria-label': t(key), title: t(key), onclick }, icon(name));

  return h('div', { class: 'tools' },
    button('ui.recommencer', 'restart', () => c.restart()),
  );
}
