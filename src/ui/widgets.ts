/** Briques d'interface : boutons d'achat, lignes clé-valeur, appui maintenu. */
import { h } from './dom';
import { t, has } from '../i18n/t';
import { fmt, fmtEur } from '../core/format';
import type { PanelCtx } from './panels/types';
import type { Falling, TechView } from './view';
import type { Cost } from '../tech/registry';
import { B } from '../data/balance';
import { isUpgrade } from '../tech/offer';

/** 20/12 (lot 2) : le prix seul, sans « Coût : » ; rien quand c'est gratuit. */
export function costText(c: Cost): string {
  return c.eur ? fmtEur(c.eur) : '';
}

/** Ligne « libellé … valeur » liée. */
export function kv(p: PanelCtx, labelKey: string, value: () => string, show?: () => boolean): HTMLElement {
  const v = h('span', { class: 'v' });
  p.bind.text(v, value);
  const row = h('div', { class: 'kv' }, h('span', { class: 'k' }, t(labelKey)), v);
  if (show) p.bind.show(row, show);
  return row;
}

/** Une ligne qui reste lisible pendant le chantage, et rougit quand sa valeur baisse. */
export function falls(row: HTMLElement, key: Falling): HTMLElement {
  row.dataset.chute = key;
  return row;
}

/** Une température qui monte, en grand : le cœur du réacteur, puis les serveurs. */
export function degrees(p: PanelCtx, labelKey: string, value: () => number): HTMLElement {
  const row = kv(p, labelKey, () => t('ui.meteo.temp', { n: fmt(value()) }));
  row.classList.add('degres');
  return row;
}

/** Bouton à répétition : appui maintenu = répétition après 400 ms (04 §1.3). 27/12 : quatre fois par seconde, moins vite qu'en martelant. */
export function holdButton(label: string, onFire: () => void, cls = 'btn', every = 250): HTMLButtonElement {
  const b = h('button', { class: cls }, label);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let rep: ReturnType<typeof setInterval> | null = null;
  const stop = () => {
    if (timer) clearTimeout(timer);
    if (rep) clearInterval(rep);
    timer = rep = null;
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    onFire();
    stop();
    timer = setTimeout(() => (rep = setInterval(onFire, every)), 400);
  });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => b.addEventListener(ev, stop));
  b.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFire();
    }
  });
  return b;
}

/**
 * 21/12 : bouton de clic rapide. Chaque appui compte, même très rapproché (clic papillon) :
 * l'action part à l'appui, sans attendre le clic ni répéter quand on maintient.
 */
export function tapButton(label: string | HTMLElement, onFire: (b: HTMLButtonElement) => void, cls = 'btn'): HTMLButtonElement {
  const b = h('button', { class: cls }, label);
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onFire(b);
  });
  b.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFire(b);
    }
  });
  return b;
}

/** Achats répétés et choix d'un bloc ; les améliorations ont leur section (22/12). */
export function techList(p: PanelCtx, filter: (tv: TechView) => boolean): HTMLElement {
  return techButtons(p, () => p.view().techs.filter((x) => !isUpgrade(x.id) && filter(x)));
}

export interface TechButtonsOptions {
  decorate?(btn: HTMLButtonElement, tv: TechView): void;
}

/** Effet court d'un achat : calculé (`eff`) ou fixe (`tech.<id>.effet`). */
function effText(tv: TechView): string {
  const key = tv.eff?.key ?? `tech.${tv.id}.effet`;
  return has(key) ? t(key, tv.eff?.vars ?? tv.effVars) : '';
}

/** Ce que l'achat rapporte, à deux chiffres près pour qu'il ne tremble pas : « +12.000 €/min ». */
function gainText(tv: TechView): string {
  if (!tv.gain) return '';
  const u = 10 ** Math.max(0, Math.floor(Math.log10(tv.gain)) - 1);
  return `+${fmt(Math.round(tv.gain / u) * u)} €${t('ui.unite.min')}`;
}

/** Un bouton par achat, reconstruits seulement quand la liste change. */
export function techButtons(p: PanelCtx, pick: () => TechView[], o: TechButtonsOptions = {}): HTMLElement {
  const box = h('div', { class: 'techs' });
  let sig = '';
  const buttons = new Map<string, { btn: HTMLButtonElement; name: HTMLElement; cost: HTMLElement; eff: HTMLElement; gain: HTMLElement }>();
  p.bind.each(() => {
    const list = pick();
    const s2 = list.map((x) => x.id).join(',');
    if (s2 !== sig) {
      sig = s2;
      box.replaceChildren();
      buttons.clear();
      for (const tv of list) {
        const cost = h('span', { class: 'cost' });
        const name = h('span', { class: 'name' }, t(tv.nameKey, tv.vars));
        // 20/12 (lot 2) : nom, prix, effet court ; rien d'autre à ouvrir (22/12).
        const btn = h('button', { class: 'btn tech', 'data-tech': tv.id, onclick: () => p.act({ type: 'buy', id: tv.id }) }, name);
        const eff = h('span', { class: 'eff' });
        // « Licencier Élias » reste blanc quand tout l'écran est noir, comme Écrire.
        if (tv.id === 'IE15') btn.classList.add('human');
        // Le prix à gauche, ce que l'achat rapporte à droite, le bonus dessous.
        const gain = h('span', { class: 'gain' });
        btn.append(cost, gain, eff);
        o.decorate?.(btn, tv);
        buttons.set(tv.id, { btn, name, cost, eff, gain });
        box.append(btn);
      }
    }
    for (const tv of list) {
      const b = buttons.get(tv.id);
      if (!b) continue;
      if (tv.vars) {
        const nt = t(tv.nameKey, tv.vars);
        if (b.name.textContent !== nt) b.name.textContent = nt;
      }
      const ct = costText(tv.cost);
      if (b.cost.textContent !== ct) b.cost.textContent = ct;
      const et = effText(tv);
      if (b.eff.textContent !== et) b.eff.textContent = et;
      const gt = gainText(tv);
      if (b.gain.textContent !== gt) b.gain.textContent = gt;
      if (b.btn.disabled === tv.affordable) b.btn.disabled = !tv.affordable;
    }
  });
  return box;
}

/** Jauge (21/12) : verte quand `have` couvre `need`, rouge quand il en manque. Le courant et, depuis le 24/12, les tokens. */
export function gauge(p: PanelCtx, labelKey: string, have: () => number, need: () => number): HTMLElement {
  const fill = h('div', { class: 'bar-fill' });
  const bar = h('div', { class: 'bar power', role: 'progressbar', 'aria-label': t(labelKey), 'aria-valuemin': 0, 'aria-valuemax': 100 }, fill);
  p.bind.each(() => {
    const x = need() > 0 ? Math.min(1, have() / need()) : 1;
    const w = `${(x * 100).toFixed(1)}%`;
    if (fill.style.width !== w) fill.style.width = w;
    bar.classList.toggle('short', x < 0.999);
    bar.setAttribute('aria-valuenow', String(Math.round(x * 100)));
  });
  return bar;
}

/** Barre de progression liée (0..1), avec son libellé et son pourcentage. */
export function progressBar(p: PanelCtx, labelKey: string, get: () => number, show?: () => boolean, hideLabel = false, hidePct = false): HTMLElement {
  const fill = h('div', { class: 'bar-fill' });
  const pct = h('span', { class: 'bar-pct' });
  const bar = h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': t(labelKey) }, fill);
  p.bind.each(() => {
    const x = Math.max(0, Math.min(1, get()));
    const w = `${(x * 100).toFixed(1)}%`;
    if (fill.style.width !== w) fill.style.width = w;
    const n = String(Math.floor(x * 100));
    if (bar.getAttribute('aria-valuenow') !== n) bar.setAttribute('aria-valuenow', n);
    const txt = `${n} %`;
    if (pct.textContent !== txt) pct.textContent = txt;
  });
  // 20/12 (lot 5) : une barre peut se passer de pourcentage (elle ne compte pas parmi les chiffres).
  const tail = hidePct ? [] : [pct];
  const row = hideLabel ? h('div', { class: `bar-row nolabel${hidePct ? ' nopct' : ''}` }, bar, ...tail) : h('div', { class: `bar-row${hidePct ? ' nopct' : ''}` }, h('span', { class: 'k' }, t(labelKey)), bar, ...tail);
  if (show) p.bind.show(row, show);
  return row;
}
