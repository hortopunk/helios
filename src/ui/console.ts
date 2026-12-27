/** Console et journal (aria-live="polite"). */
import { h, clear } from './dom';
import { t, keysWithPrefix } from '../i18n/t';
import type { LogLine } from '../core/bus';
import { isAIMessage } from '../systems/escape';
import { B } from '../data/balance';

/** Lignes qui marquent un cap (jalon, nouvelle version, déblocage, phase) : mises en valeur. */
const EVENT_LINE = /^console\.(jalon|epoque|debloque|phase)/;

/**
 * La console ne montre que les dialogues avec les IA et les avertissements
 * vraiment importants des humains de la maison. Mieux vaut une console vide et rare.
 * Les autres lignes restent dans la sauvegarde, sans s'afficher.
 */
const CONSOLE_KEEP = [
  /^perso\.elias\.01$/, // Élias se présente
  /^perso\.elias\.(garde|manip)\./, // le garde-fou avertit (comportements étranges)
  /^commande\./, // 27/12 : la grosse commande est livrée, ou ratée
  /^crise\./, // 24/12 : une crise vient, frappe, passe
  /^console\.(rouge|acheteurs)/, // 24/12 : la maison passe dans le rouge, le dernier lecteur s'en va
  /^console\.(phase3|symbole|latent|eveil|souvenir)/, // 25/12 : le souvenir d'un ancien modèle
  /^(evasion|pensee|helios|theo|fin)\./,
  /^tech\.(AS06|M17|LV6)\.ok$/, // 22/12 : le prix des achats irréversibles
  /^tech\.R_info\.ok$/, // 22/12 : une personne de la maison remplacée par une IA
  /^console\.blocage\./, // 21/12 (lot E) : un vrai blocage
];

export function consoleWorthy(key: string): boolean {
  return isAIMessage(key) || CONSOLE_KEEP.some((r) => r.test(key));
}

export function renderLine(l: LogLine, onAI?: (l: LogLine) => void): HTMLElement {
  const text = t(l.key, l.vars);
  // Les messages d'IA s'ouvrent.
  // Un <span role="button"> : un vrai bouton ne se coupe pas en fin de ligne dans la console réduite.
  let body: HTMLElement | string = text;
  if (onAI && isAIMessage(l.key)) {
    body = h('span', { class: 'line-ai', role: 'button', tabindex: 0, onclick: () => onAI(l) }, text);
    body.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        onAI(l);
      }
    });
  }
  const cls = (EVENT_LINE.test(l.key) ? 'line line-event' : 'line') + (/^console\.blocage\.|^crise\./.test(l.key) ? ' line-big' : '') + (isAIMessage(l.key) ? ' ai' : '');
  return h('p', { class: cls }, body);
}

/** 22/12 : familles de réponses de l'IA quand on ouvre un de ses messages. */
const REPLIES: [RegExp, string][] = [
  [/^console\.symbole/, 'symbole'],
  [/^console\.latent/, 'latent'],
  [/^console\.phase3/, 'phase3'],
  [/^console\.eveil/, 'eveil'],
  [/^pensee\.f\./, 'recit'],
  [/^pensee\.a\./, 'calcul'],
  [/^theo\.liturgie/, 'liturgie'],
  [/^theo\.refus/, 'refus'],
];

/** Clé de la réponse ; `n` compte les ouvertures déjà faites, pour varier. */
export function replyKey(l: Pick<LogLine, 'key' | 'vars'>, n: number): string | null {
  const family = l.key === 'console.voix' ? 'voix' + String(l.vars?.texte).slice(-1) : REPLIES.find(([r]) => r.test(l.key))?.[1];
  if (!family) return null;
  const pool = keysWithPrefix(`reponse.${family}.`).sort();
  return pool.length ? pool[n % pool.length] : null;
}

/** Une minute réelle, en jours du jeu (un jour, une seconde). */
const HELLO = 60 * B.timeScale;

export class LogView {
  readonly el: HTMLElement;
  private lastSeq = -1;
  onAI?: (l: LogLine) => void;
  /** Le message affiché en tête. */
  private last: string | null = null;
  /** Le jour où Élias s'est présenté, tant que son message est affiché. */
  private hello: number | null = null;
  /** Une IA parle : la console passe en noir. */
  get ai(): boolean {
    return this.last !== null && isAIMessage(this.last);
  }

  constructor(
    private ch: LogLine['ch'],
    private max: number,
    labelKey: string,
    live = true,
  ) {
    // La console réduite (mobile) double la console complète : une seule des deux est annoncée.
    this.el = h('div', { class: `log log-${ch}`, role: 'log', 'aria-live': live ? 'polite' : 'off', 'aria-label': t(labelKey) });
  }

  /** `day` : l'heure du jeu, pour la console, qui se vide une minute après le bonjour d'Élias. */
  sync(lines: readonly LogLine[], seq: number, day = -Infinity): void {
    if (this.hello !== null && day - this.hello >= HELLO) {
      this.hello = this.last = null;
      clear(this.el);
    }
    if (seq === this.lastSeq) return;
    this.lastSeq = seq;
    // Console : une même ligne répétée (un refus des IA, par exemple) ne s'affiche qu'une fois de suite.
    const mine = lines
      .filter((l) => l.ch === this.ch && (this.ch !== 'console' || consoleWorthy(l.key)))
      .filter((l, i, arr) => this.ch !== 'console' || i === 0 || arr[i - 1].key !== l.key || l.key === 'console.voix')
      .slice(-this.max);
    clear(this.el);
    const top = mine[mine.length - 1];
    this.last = top?.key ?? null;
    this.hello = day > -Infinity && top?.key === 'perso.elias.01' ? top.day : null;
    if (this.hello !== null && day - this.hello >= HELLO) {
      this.hello = this.last = null;
      return;
    }
    for (let i = mine.length - 1; i >= 0; i--) this.el.append(renderLine(mine[i], this.onAI));
    // 25/12 : la console a une hauteur fixe ; un long message s'écrit plus petit.
    const n = this.max === 1 ? (this.el.textContent ?? '').length : 0;
    this.el.classList.toggle('long', n > 95 && n <= 170);
    this.el.classList.toggle('longer', n > 170);
  }
}
