/**
 * Application : écran titre, écran de jeu (mises en page bureau et mobile), pause et réglages.
 */
import { h, clear } from './dom';
import { Binder } from './bind';
import { LogView, replyKey } from './console';
import { selectVisible, type View } from './view';
import { t } from '../i18n/t';
import { fmt, fmtEur, fmtSig, setNumberFormat } from '../core/format';
import type { Game } from '../core/game';
import { PANELS } from './panels';
import { ClickGuard } from './guard';
import { Sortie } from './sortie';
import { applyGlyphs } from './glyphs';
import { skipChapter, skipToDoor } from '../systems/chapters';
import type { PanelCtx, PanelDef } from './panels/types';
import { COLUMNS, techHome, type Column } from './layout';
import { isUpgrade } from '../tech/offer';
import type { Action } from '../systems/actions';
import { Sound } from '../audio/sound';

const WARNED_KEY = 'helios.avertissement';

export class App {
  readonly root: HTMLElement;
  private bind = new Binder();
  private view: View;
  /** Le dernier message seul ; les anciens se lisent derrière l'icône. */
  private consoleView = new LogView('console', 1, 'ui.panneau.console');
  private history: LogView | null = null;
  private journalView = new LogView('journal', 30, 'ui.panneau.journal');
  private overlay: HTMLElement | null = null;
  autoPaused = false;
  /** La musique et les sons, version 2. */
  readonly sound: Sound;

  constructor(
    root: HTMLElement,
    public game: Game,
  ) {
    this.root = root;
    this.view = selectVisible(game.state);
    this.sound = new Sound(game);
  }

  /** Appelé à chaque image : rafraîchit la vue et les liaisons (au plus 10 fois par seconde). */
  frame(now: number, force = false): void {
    if (!force && now - this.lastFrame < Binder.MIN_INTERVAL_MS) return;
    this.lastFrame = now;
    this.view = selectVisible(this.game.state);
    this.sound.frame(!!this.root.querySelector('.game'));
    this.consoleView.sync(this.view.log, this.view.logSeq);
    this.bind.update(now, true);
    this.history?.sync(this.view.log, this.view.logSeq);
    this.journalView.sync(this.view.log, this.view.logSeq);
    if (now - this.lastGlyphs > 1000 || force) {
      this.lastGlyphs = now;
      const g = this.root.querySelector('.game');
      if (g) applyGlyphs(this.root, this.view.glyphRate);
    }
    this.guard?.scan();
    // La porte d'Hélios pousse par-dessus tout ; ce qui était ouvert se ferme, le mode test ralentit.
    if (this.sortie?.sync(this.root) && !this.game.paused) {
      this.closeOverlay();
      this.setSpeed(1);
    }
    // Fin 2 : effacement de tout le stockage, puis retour à l'écran titre (« Racheter la maison »).
    // 24/12 : l'entreprise vendue, même chemin : on repart de zéro.
    if ((this.view.ending.wipe || this.view.sold) && !this.wiping) {
      this.wiping = true;
      const sold = this.view.sold;
      void this.game.wipe().then(() => {
        this.wiping = false;
        // On rejoue aussitôt après une vente : pas d'avertissement une deuxième fois.
        if (sold) {
          safeSet(WARNED_KEY, '1');
          this.sound.save();
        }
        return this.showTitle();
      });
    }
  }
  private wiping = false;
  private opened = 0;
  private lastGlyphs = -1e9;
  private lastFrame = -1e9;
  /** Les boutons qui viennent d'apparaître ou de bouger ignorent les clics un instant. */
  private guard: ClickGuard | null = null;
  private sortie: Sortie | null = null;

  // ── Écran titre ─────────────────────────────────────────────
  async showTitle(): Promise<void> {
    this.closeOverlay();
    this.sortie?.close();
    this.sortie = null;
    this.bind.clear();
    document.documentElement.classList.remove('dark');
    clear(this.root);
    const hasSave = !!(await this.game.store.load());
    const warned = safeGet(WARNED_KEY) === '1';
    const scr = h('main', { class: 'screen title' });
    scr.append(h('h1', { class: 'game-title' }, t('nom.jeu')), h('p', { class: 'subtitle' }, t('nom.jeu.soustitre')));
    if (!warned) {
      scr.append(
        h('p', { class: 'warning' }, t('ui.titre.avertissement')),
        h('button', {
          class: 'btn',
          onclick: () => {
            safeSet(WARNED_KEY, '1');
            void this.showTitle();
          },
        }, t('ui.titre.avertissement.ok')),
      );
    } else {
      const menu = h('nav', { class: 'menu' });
      if (hasSave) {
        menu.append(h('button', { class: 'btn primary', onclick: () => void this.continueGame() }, t('ui.titre.continuer')));
      }
      menu.append(
        h('button', { class: 'btn' + (hasSave ? '' : ' primary'), onclick: () => this.confirmNew(hasSave) }, t('ui.titre.nouvelle')),
        h('button', { class: 'btn', onclick: () => this.showOptions() }, t('ui.titre.options')),
        h('button', { class: 'btn', onclick: () => this.showCredits() }, t('ui.titre.credits')),
      );
      scr.append(menu);
    }
    this.root.append(scr);
  }

  private confirmNew(hasSave: boolean): void {
    if (!hasSave) return void this.startNew();
    this.openOverlay(
      h('p', {}, t('sys.nouvelle.confirmer')),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => this.startNew() }, t('sys.oui')),
        h('button', { class: 'btn', onclick: () => this.closeOverlay() }, t('sys.non')),
      ),
    );
  }

  /** Vendre l'entreprise : une seule question, puis tout s'efface. */
  private confirmSale(ctx: PanelCtx): void {
    this.openOverlay(
      h('p', {}, t('ui.vendre.confirmer')),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => { this.closeOverlay(); ctx.act({ type: 'sellHouse' }); } }, t('sys.oui')),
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

  private async continueGame(): Promise<void> {
    await this.game.load();
    this.showGame();
    this.game.resume();
  }

  private showCredits(): void {
    this.openOverlay(
      h('h2', {}, t('ui.titre.credits')),
      h('p', {}, t('sys.credits')),
      h('button', { class: 'btn', onclick: () => this.closeOverlay() }, t('ui.fermer')),
    );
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
    const pauseBtn = h('button', { class: 'btn icon', 'aria-label': t('ui.pause.titre'), onclick: () => this.pause(false) }, h('span', { class: 'pause-icon', 'aria-hidden': 'true' }));
    // 20/12 : plus de date ; le bandeau et le bouton pause partagent une ligne.
    // Dans le rouge, il ne reste que ce bouton ; il s'en va dès que la caisse remonte.
    const sell = h('button', { class: 'btn primary sell', onclick: () => this.confirmSale(ctx) }, t('ui.btn.vendre.entreprise'));
    b.show(sell, () => v().red);
    b.each(() => bandeau.classList.toggle('red', v().red));
    header.append(h('div', { class: 'top-row' }, bandeau, sell, pauseBtn));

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
    }
    // 21/12 : console deux fois moins haute, sans titre, texte plus gros.
    const consolePanel = h('section', { class: 'panel console-panel', 'data-panel': 'console', 'aria-label': t('ui.panneau.console') }, this.consoleView.el,
      h('button', { class: 'btn icon log-btn', 'aria-label': t('ui.console.historique'), onclick: () => this.showHistory(openAI) }, logIcon()));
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

    const shell = h('div', { class: 'shell' }, this.testPanel(), header, main);
    this.root.append(shell);
    this.guard = new ClickGuard(shell);
    this.sortie?.close();
    this.sortie = new Sortie(v, () => [shell], () => ctx.act({ type: 'openDoor' }));
    this.frame(performance.now(), true);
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
   * Mode test : ouvert depuis les réglages.
   * Il donne des ressources et accélère le temps ; il n'affiche aucune variable cachée.
   */
  private testPanel(): HTMLElement {
    const g = this.game;
    const s = () => g.state;
    const btn = (key: string, f: () => void, vars?: Record<string, string | number>) =>
      h('button', { class: 'btn small', onclick: () => { f(); this.frame(performance.now(), true); } }, t(key, vars));
    // 21/12 (lot B) : un tiroir dans le haut de l'écran ; ouvert, il pousse le jeu sans rien cacher.
    const body = h('div', { class: 'row wrap test-body' },
      btn('ui.test.chapitre', () => { skipChapter(s(), () => g.step(), (a) => g.dispatch(a)); }),
      ...([1, 2] as const).map((n) => btn('ui.test.fin', () => { skipToDoor(s(), n, () => g.step(), (a) => g.dispatch(a)); }, { n })),
      btn('ui.test.argent', () => (s().money.eur += 1000)),
      btn('ui.test.argent10', () => (s().money.eur = Math.max(1000, s().money.eur * 10))),
      btn('ui.test.inspiration', () => { s().inspiration.points += 10000; s().inspiration.total += 10000; }),
      btn('ui.test.romans', () => { s().house.written += 100; }),
      btn('ui.test.minute', () => { for (let i = 0; i < 600; i++) g.step(); }),
      ...[1, 5, 20].map((n) => btn('ui.test.vitesse', () => this.setSpeed(n), { n })),
    );
    let open = true;
    const toggle = h('button', { class: 'btn small test-toggle', 'aria-expanded': 'true', onclick: () => {
      open = !open;
      body.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    } }, t('ui.test.titre'));
    const box = h('aside', { class: 'test-panel', 'aria-label': t('ui.test.titre') }, toggle, body);
    this.bind.show(box, () => !!this.view.options.test);
    return box;
  }

  private syncBandeau(dl: HTMLElement): void {
    const items = this.view.bandeau;
    const sig = items.map((i) => i.key).join(',');
    if (dl.dataset.sig !== sig) {
      clear(dl);
      for (const it of items) dl.append(h('div', { class: 'stat' }, h('dt', {}, t(it.key)), h('dd', { 'data-k': it.key })));
      dl.dataset.sig = sig;
    }
    for (const it of items) {
      const dd = dl.querySelector<HTMLElement>(`dd[data-k="${it.key}"]`);
      if (!dd) continue;
      const s = it.kind === 'eur' ? fmtEur(it.value) : it.kind === 'sig' ? fmtSig(it.value) : fmt(it.value, it.kind === 'dec' ? 1 : 0);
      if (dd.textContent !== s) {
        dd.textContent = s;
        // Le chiffre « saute » à chaque hausse de 10 % : souvent au début, plus rarement ensuite.
        const last = Number(dd.dataset.bump ?? NaN);
        if (!(last > 0)) dd.dataset.bump = String(it.value);
        else if (it.value >= last * 1.1) {
          dd.dataset.bump = String(it.value);
          dd.classList.remove('bump');
          void dd.offsetWidth;
          dd.classList.add('bump');
        } else if (it.value < last * 0.5) dd.dataset.bump = String(it.value);
      }
    }
  }

  // ── Pause, réglages, fiches ─────────────────────────────────
  pause(auto: boolean): void {
    if (!this.game.state.meta.started) return;
    void this.game.suspend();
    this.autoPaused = auto;
    const imp = h('textarea', { class: 'registre', rows: 3, 'aria-label': t('ui.pause.importer') });
    const msg = h('p', { class: 'msg' });
    this.openOverlay(
      h('h2', {}, t('ui.pause.titre')),
      auto ? h('p', {}, t('ui.pause.auto')) : null,
      h('div', { class: 'menu' },
        h('button', { class: 'btn primary', onclick: () => { this.closeOverlay(); this.game.resume(); } }, t('ui.pause.reprendre')),
        h('button', {
          class: 'btn',
          onclick: async () => {
            const txt = this.game.exportRegistre();
            imp.value = txt;
            try { await navigator.clipboard?.writeText(txt); } catch { /* copie manuelle */ }
            msg.textContent = t('sys.export.ok');
          },
        }, t('ui.pause.exporter')),
        h('button', {
          class: 'btn',
          onclick: () => {
            try {
              this.game.importRegistre(imp.value);
              msg.textContent = t('sys.import.ok');
              void this.game.save();
              this.showGame();
              this.pause(false);
            } catch {
              msg.textContent = t('sys.import.erreur');
            }
          },
        }, t('ui.pause.importer')),
        imp,
        msg,
        h('button', { class: 'btn', onclick: () => this.showOptions() }, t('ui.titre.options')),
        h('button', { class: 'btn', onclick: () => this.quit() }, t(this.view.awake ? 'ui.pause.quitter.eveil' : 'ui.pause.quitter')),
      ),
    );
  }

  /** Quitter. Après l'éveil, la question change, et le jeu se ferme quand même. */
  private quit(): void {
    if (!this.view.awake) {
      void this.showTitle();
      return;
    }
    this.openOverlay(h('p', { class: 'msg', role: 'status' }, t('ui.pause.quitter.eveil.msg')));
    setTimeout(() => void this.showTitle(), 2500);
  }

  showOptions(): void {
    const o = this.game.state.options;
    const toggle = (labelKey: string, get: () => boolean, set: (b: boolean) => void) => {
      const btn = h('button', { class: 'btn toggle' });
      const sync = () => (btn.textContent = `${t(labelKey)} : ${get() ? t('ui.options.oui') : t('ui.options.non')}`);
      btn.addEventListener('click', () => { set(!get()); sync(); this.applyOptions(); });
      sync();
      return btn;
    };
    const nums = h('button', { class: 'btn toggle' });
    const syncN = () => (nums.textContent = `${t('ui.options.nombres')} : ${o.compact ? t('ui.options.nombres.compact') : t('ui.options.nombres.complet')}`);
    nums.addEventListener('click', () => { o.compact = !o.compact; syncN(); this.applyOptions(); });
    syncN();
    const size = h('input', { type: 'range', min: 0.85, max: 1.4, step: 0.05, value: o.textSize, 'aria-label': t('ui.options.texte') }) as HTMLInputElement;
    size.addEventListener('input', () => { o.textSize = Number(size.value); this.applyOptions(); });
    const volume = (labelKey: string, k: 'music' | 'effects') => {
      const r = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: this.sound.volumes[k], 'aria-label': t(labelKey) }) as HTMLInputElement;
      r.addEventListener('input', () => this.sound.setVolume(k, Number(r.value)));
      return h('label', { class: 'range' }, t(labelKey), r);
    };
    this.openOverlay(
      h('h2', {}, t('ui.options.titre')),
      h('div', { class: 'menu' },
        h('p', {}, `${t('ui.options.langue')} : Français`),
        volume('ui.options.musique', 'music'),
        volume('ui.options.sons', 'effects'),
        nums,
        toggle('ui.options.contraste', () => o.contrast, (b) => (o.contrast = b)),
        toggle('ui.options.clignotements', () => o.blink, (b) => (o.blink = b)),
        toggle('ui.options.glyphes', () => o.glyphs, (b) => (o.glyphs = b)),
        toggle('ui.options.vibrations', () => o.vibrate, (b) => (o.vibrate = b)),
        toggle('ui.options.test', () => !!o.test, (b) => (o.test = b)),
        h('label', { class: 'range text-size' }, t('ui.options.texte'), size),
        h('button', { class: 'btn', onclick: () => (this.game.state.meta.started && this.root.querySelector('.game') ? this.pause(this.autoPaused) : this.closeOverlay()) }, t('ui.fermer')),
      ),
    );
  }

  applyOptions(): void {
    const o = this.game.state.options;
    setNumberFormat({ compact: o.compact });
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

function safeGet(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function safeSet(k: string, v: string): void {
  try { localStorage.setItem(k, v); } catch { /* rien */ }
}
