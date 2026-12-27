/**
 * Application : écran titre, écran de jeu (mises en page bureau et mobile), générique. Pas de pause.
 */
import { h, clear } from './dom';
import { Binder } from './bind';
import { LogView, replyKey } from './console';
import { selectVisible, type View } from './view';
import { t } from '../i18n/t';
import { fmtFull } from '../core/format';
import type { Game } from '../core/game';
import { PANELS } from './panels';
import { buildTools } from './tools';
import { buildSettings } from './settings';
import { credits } from './generique';
import { Sortie } from './sortie';
import { LastWords } from './derniers-mots';
import { Hold } from './emprise';
import { applyGlyphs } from './glyphs';
import { Chapters, skipToDemand } from '../systems/chapters';
import type { PanelCtx, PanelDef } from './panels/types';
import { dealOffer } from './panels/commande';
import { COLUMNS, techHome, type Column } from './layout';
import { isUpgrade } from '../tech/offer';
import type { Action } from '../systems/actions';
import type { GameState } from '../core/state';
import { Sound } from '../audio/sound';

/** Le générique, avant l'écran titre. */
const CREDITS_MS = 9000;

export class App {
  readonly root: HTMLElement;
  private bind = new Binder();
  private view: View;
  /** Le dernier message seul ; les anciens se lisent derrière l'icône. */
  private consoleView = new LogView('console', 1, 'ui.panneau.console');
  private history: LogView | null = null;
  private journalView = new LogView('journal', 30, 'ui.panneau.journal');
  private overlay: HTMLElement | null = null;
  /** Le chapitre en cours, et les flèches de l'en-tête. */
  private chapters = new Chapters();
  private chapter = 0;
  private mixer = { open: false };
  private settings = { open: false };
  /** Le générique est à l'écran. */
  private credits = false;
  private creditsTimer = 0;
  /** La musique et les sons, version 2. */
  readonly sound: Sound;

  constructor(
    root: HTMLElement,
    public game: Game,
  ) {
    this.root = root;
    // Pas de menu au clic droit, sauf dans un champ, pour y coller une sauvegarde.
    root.addEventListener('contextmenu', (e) => {
      if (!(e.target as Element).closest('textarea, input')) e.preventDefault();
    });
    document.addEventListener('keydown', this.onKey);
    this.fitLines();
    addEventListener('resize', this.fitLines);
    this.view = selectVisible(game.state);
    this.sound = new Sound(game);
  }

  /** Appelé à chaque image : rafraîchit la vue et les liaisons (au plus 10 fois par seconde). */
  frame(now: number, force = false): void {
    if (!force && now - this.lastFrame < Binder.MIN_INTERVAL_MS) return;
    this.lastFrame = now;
    this.view = selectVisible(this.game.state);
    this.hold?.lift();
    this.chapter = this.chapters.track(this.game.state);
    // Le générique reste muet : « La maison » reprend à l'écran titre.
    if (!this.credits) this.sound.frame(!!this.root.querySelector('.game'), !!this.sortie?.over);
    this.consoleView.sync(this.view.log, this.view.logSeq, this.view.day);
    this.bind.update(now, true);
    this.history?.sync(this.view.log, this.view.logSeq);
    this.journalView.sync(this.view.log, this.view.logSeq);
    if (now - this.lastGlyphs > 1000 || force) {
      this.lastGlyphs = now;
      const g = this.root.querySelector('.game');
      if (g) applyGlyphs(this.root, this.view.glyphRate);
    }
    this.hold?.sync(now);
    // La porte d'Hélios pousse par-dessus tout ; ce qui était ouvert se ferme, le mode test ralentit.
    if (this.sortie?.sync(this.root)) {
      this.closeOverlay();
      this.settings.open = false;
      this.setSpeed(1);
    }
    this.lastWords?.sync(this.root);
    if (this.view.ending.playing) this.closeOverlay();
    // Fins 2 et 3 : effacement de tout le stockage, puis le générique et l'écran titre.
    // 24/12 : l'entreprise vendue, même chemin : on repart de zéro.
    if ((this.view.ending.wipe || this.view.sold) && !this.wiping) {
      this.wiping = true;
      const sold = this.view.sold;
      void this.game.wipe().then(() => {
        this.wiping = false;
        if (sold) {
          this.sound.save();
          return this.showTitle();
        }
        this.showCredits();
      });
    }
  }
  private wiping = false;
  private opened = 0;
  private lastGlyphs = -1e9;
  private lastFrame = -1e9;
  private sortie: Sortie | null = null;
  private hold: Hold | null = null;
  private lastWords: LastWords | null = null;

  // ── Écran titre ─────────────────────────────────────────────
  async showTitle(): Promise<void> {
    this.leaveGame();
    // Le titre, une phrase et « Débuter », sans encadré. Pas d'avertissement.
    const go = h('button', {
      class: 'title-go',
      // Le second clic d'un double-clic sur le générique ne lance pas la partie.
      onclick: (e) => { if ((e as MouseEvent).detail < 2) void this.play(); },
    }, t('ui.titre.debuter'));
    this.root.append(h('main', { class: 'screen title' },
      h('h1', { class: 'game-title' }, t('nom.jeu')),
      h('p', { class: 'subtitle' }, t('nom.jeu.soustitre')),
      go,
    ));
    go.focus();
  }

  /** Quitte l'écran de jeu, s'il est là, et rend la page claire et vide. */
  private leaveGame(): void {
    this.closeOverlay();
    this.settings.open = false;
    this.sortie?.close();
    this.sortie = null;
    this.hold?.close();
    this.hold = null;
    this.lastWords?.close();
    this.lastWords = null;
    clearTimeout(this.creditsTimer);
    this.credits = false;
    this.bind.clear();
    document.documentElement.classList.remove('dark');
    clear(this.root);
  }

  /** La partie gardée reprend ; sinon, une neuve commence. */
  private async play(): Promise<void> {
    if (!(await this.game.load())) return this.startNew();
    this.showGame();
    this.game.resume();
  }

  /** Après les fins 2 et 3, le générique sur fond noir, puis l'écran titre. Un clic ou une touche le passe. */
  private showCredits(): void {
    this.leaveGame();
    this.credits = true;
    this.root.append(h('main', { class: 'mots generique-noir', onclick: () => void this.showTitle() }, ...credits()));
    this.creditsTimer = window.setTimeout(() => void this.showTitle(), CREDITS_MS);
  }

  /** Échap ferme ce qui est ouvert ; sinon, il propose de vendre et de recommencer. Le temps continue. */
  private onKey = (e: KeyboardEvent): void => {
    if (!this.root.isConnected || e.repeat) return;
    if (this.credits) return void this.showTitle();
    if (e.key !== 'Escape' || !this.root.querySelector('.game')) return;
    if (this.overlay) this.closeOverlay();
    else if (this.settings.open) this.settings.open = false;
    else if (!this.view.ending.playing) this.confirmSale();
    this.frame(performance.now(), true);
  };

  /** Vendre l'entreprise : une seule question, puis tout s'efface. */
  private confirmSale(): void {
    this.openOverlay(
      h('p', {}, t('ui.vendre.confirmer')),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => { this.closeOverlay(); this.game.dispatch({ type: 'sellHouse' }); this.frame(performance.now(), true); } }, t('ui.vendre.recommencer')),
        h('button', { class: 'btn', onclick: () => this.closeOverlay() }, t('sys.non')),
      ),
    );
  }

  private startNew(): void {
    this.closeOverlay();
    this.game.newGame();
    void this.game.save();
    this.showGame();
    this.game.resume();
  }

  // ── Écran de jeu ────────────────────────────────────────────
  showGame(): void {
    this.closeOverlay();
    this.bind.clear();
    clear(this.root);
    const b = this.bind;
    const v = () => this.view;

    const header = h('header', { class: 'top' });
    const bandeau = h('dl', { class: 'bandeau' });
    b.each(() => this.syncBandeau(bandeau));
    const settings = buildSettings({ bind: b, sound: this.sound, panel: this.settings, options: () => this.game.state.options, apply: () => this.applyOptions() });
    // 20/12 : plus de date ; le bandeau et le rouage des réglages partagent une ligne.
    // Dans le rouge, il ne reste que ce bouton ; il s'en va dès que la caisse remonte.
    const sell = h('button', { class: 'btn primary sell', onclick: () => this.confirmSale() }, t('ui.btn.vendre.entreprise'));
    b.show(sell, () => v().red);
    b.each(() => bandeau.classList.toggle('red', v().red));
    const tools = buildTools({
      bind: b,
      sound: this.sound,
      mixer: this.mixer,
      chapter: () => this.chapter,
      go: (d) => this.goChapter(d),
      cheat: () => !!v().options.test,
      toggleCheat: () => {
        const o = this.game.state.options;
        o.test = !o.test;
        this.frame(performance.now(), true);
      },
      // Sans question : la partie en cours est remplacée, les réglages restent.
      restart: () => {
        this.setSpeed(1);
        this.startNew();
      },
    });
    header.append(h('div', { class: 'top-row' }, bandeau, sell, tools, settings));

    const ctx: PanelCtx = {
      bind: b,
      view: v,
      act: (a: Action) => {
        const ok = this.game.dispatch(a);
        this.sound.action(a, ok);
        this.frame(performance.now(), true);
        return ok;
      },
    };
    // 22/12 : l'IA répond quand on ouvre son message.
    const openAI = (l: { key: string; vars?: Record<string, string | number> }) => {
      const reply = replyKey(l, this.opened++);
      this.openOverlay(
        h('p', { class: 'ai-said' }, t(l.key, l.vars)),
        reply ? h('p', { class: 'ai-reply' }, t(reply)) : null,
        h('button', { class: 'btn', onclick: () => this.closeOverlay() }, t('ui.fermer')),
      );
      this.overlay?.firstElementChild?.classList.add('ai');
    };
    this.consoleView.onAI = openAI;

    // Quatre colonnes (layout.ts) ; une colonne vide ne s'affiche pas.
    const grid = h('div', { class: 'panels' });
    const cols = new Map<Column, HTMLElement>();
    const parts = new Map<string, HTMLElement>([['haut', header]]);
    const shown = (def: PanelDef) => () =>
      def.visible(v()) || v().techs.some((x) => !isUpgrade(x.id) && techHome(x.id, x.group) === def.id);
    for (const c of COLUMNS) {
      const col = h('div', { class: `col col-${c.id}`, 'data-col': c.id });
      // 20/12 : plus de titre de colonne, les titres de blocs suffisent.
      const defs = PANELS.filter((d) => d.col === c.id);
      b.show(col, () => defs.some((d) => shown(d)()));
      cols.set(c.id, col);
      grid.append(col);
    }
    for (const def of PANELS) {
      const sec = h('section', { class: `panel panel-${def.id}`, 'data-panel': def.id });
      if (def.hideTitle) sec.setAttribute('aria-label', t(def.titleKey));
      else sec.append(h('h2', {}, t(def.titleKey)));
      sec.append(...def.build(ctx).filter((x): x is HTMLElement => !!x));
      b.show(sec, shown(def));
      // Le bloc passe en noir quand une IA le tient.
      if (def.dark) b.each(() => sec.classList.toggle('ai', def.dark!(v())));
      cols.get(def.col)!.append(sec);
      parts.set(def.id, sec);
    }
    // 21/12 : console deux fois moins haute, sans titre, texte plus gros.
    const consolePanel = h('section', { class: 'panel console-panel', 'data-panel': 'console', 'aria-label': t('ui.panneau.console') }, this.consoleView.el,
      h('button', { class: 'btn icon log-btn', 'aria-label': t('ui.console.historique'), onclick: () => this.showHistory(openAI) }, logIcon()));
    parts.set('console', consolePanel);
    // La console est noire quand une IA parle ; tout l'écran suit au départ du dernier lecteur.
    b.each(() => {
      consolePanel.classList.toggle('ai', this.consoleView.ai);
      document.documentElement.classList.toggle('dark', v().dark);
    });
    const journalPanel = h('section', { class: 'panel journal-panel', 'data-panel': 'journal' },
      h('h2', {}, t('ui.panneau.journal')), this.journalView.el);
    // 20/12 : plus de journal de production à l'écran ; la console prend toute la bande.
    b.show(journalPanel, () => false);

    // La console et le journal forment une bande fixée en bas de l'écran (PC).
    const main = h('main', { class: 'game' });
    const side = h('aside', { class: 'side' }, consolePanel, journalPanel);
    // 25/12 : la console partage la grille ; les colonnes de gauche et de droite descendent de chaque côté.
    grid.append(side);
    main.append(grid);

    // La grosse commande s'ouvre au centre de l'écran.
    const shell = h('div', { class: 'shell' }, header, this.testPanel(), main, dealOffer(ctx));
    this.root.append(shell);
    this.sortie?.close();
    this.sortie = new Sortie(v, () => [shell], (open) => ctx.act({ type: open ? 'openDoor' : 'refuse' }));
    this.hold?.close();
    this.hold = new Hold(v, parts);
    this.lastWords?.close();
    this.lastWords = new LastWords(v);
    this.frame(performance.now(), true);
  }

  /** Une flèche de l'en-tête : la partie passe au chapitre voisin, et l'écran se refait. */
  private goChapter(d: 1 | -1): void {
    this.become(this.chapters.go(this.game.state, d));
  }

  /** Une autre partie prend la place de celle-ci (outils d'essai). */
  private become(to: GameState | null): void {
    if (!to) return;
    this.game.state = to;
    void this.game.save();
    this.showGame();
  }

  /** Tous les messages de la console, du plus récent au plus ancien. */
  private showHistory(onAI: LogView['onAI']): void {
    const log = new LogView('console', 40, 'ui.console.historique', false);
    log.onAI = onAI;
    log.sync(this.view.log, this.view.logSeq);
    this.openOverlay(
      h('h2', {}, t('ui.console.historique')),
      log.el,
      h('button', { class: 'btn', onclick: () => this.closeOverlay() }, t('ui.fermer')),
    );
    this.history = log;
  }

  /** Vitesse de l'horloge, branchée par main.ts (mode test). */
  setSpeed: (n: number) => void = () => {};

  /**
   * Mode test : ouvert par « Cheat », dans l'en-tête, ou depuis les réglages.
   * Il donne des ressources et accélère le temps ; il n'affiche aucune variable cachée.
   */
  private testPanel(): HTMLElement {
    const g = this.game;
    const s = () => g.state;
    const btn = (key: string, f: () => void, vars?: Record<string, string | number>) =>
      h('button', { class: 'btn small', onclick: () => { f(); this.frame(performance.now(), true); } }, t(key, vars));
    // 21/12 (lot B) : un tiroir dans le haut de l'écran ; ouvert, il pousse le jeu sans rien cacher.
    const box = h('aside', { class: 'test-panel row wrap', 'aria-label': t('ui.test.titre') },
      ...([1, 2, 3] as const).map((n) => btn('ui.test.fin', () => this.become(skipToDemand(s(), n)), { n })),
      btn('ui.test.argent', () => (s().money.eur += 1000)),
      btn('ui.test.argent10', () => (s().money.eur = Math.max(1000, s().money.eur * 10))),
      btn('ui.test.romans', () => { s().house.written += 100; }),
      btn('ui.test.minute', () => { for (let i = 0; i < 600; i++) g.step(); }),
      ...[1, 5, 20].map((n) => btn('ui.test.vitesse', () => this.setSpeed(n), { n })),
    );
    this.bind.show(box, () => !!this.view.options.test);
    return box;
  }

  private syncBandeau(dl: HTMLElement): void {
    const items = this.view.bandeau;
    const sig = items.map((i) => i.key).join(',');
    if (dl.dataset.sig !== sig) {
      clear(dl);
      for (const it of items) dl.append(h('div', { class: 'stat', 'data-k': it.key, 'data-chute': it.falls }, h('dt', {}, t(it.key)), h('dd', { 'data-k': it.key })));
      dl.dataset.sig = sig;
    }
    for (const it of items) {
      const dd = dl.querySelector<HTMLElement>(`dd[data-k="${it.key}"]`);
      if (!dd) continue;
      // Tous les chiffres, sans effet quand ils montent. Jamais arrondis au-dessus : 699,60 € ne paient pas 700 €.
      const n = fmtFull(Math.floor(it.value));
      const s = it.kind === 'int' ? n : `${n} €${it.kind === 'min' ? t('ui.unite.min') : ''}`;
      if (dd.textContent !== s) dd.textContent = s;
      dd.parentElement!.classList.toggle('waits', !!it.waits);
    }
  }

  /** Un point d'écran, en px : il change avec le zoom, et les traits s'y calent. */
  private fitLines = (): void => {
    document.documentElement.style.setProperty('--point-ecran', `${1 / (window.devicePixelRatio || 1)}px`);
  };

  applyOptions(): void {
    const o = this.game.state.options;
    document.documentElement.classList.toggle('contrast', o.contrast);
    document.documentElement.classList.toggle('no-blink', !o.blink);
    document.documentElement.style.setProperty('--text-scale', String(o.textSize));
  }

  openOverlay(...children: (HTMLElement | null)[]): void {
    this.closeOverlay();
    const box = h('div', { class: 'overlay-box', role: 'dialog', 'aria-modal': 'true' });
    children.forEach((c) => c && box.append(c));
    this.overlay = h('div', { class: 'overlay' }, box);
    this.root.append(this.overlay);
  }

  closeOverlay(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.history = null;
  }
}

/** Trois lignes de texte : l'historique. */
function logIcon(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M2 3h12M2 8h12M2 13h8');
  svg.append(path);
  return svg;
}
