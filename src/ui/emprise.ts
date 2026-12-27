/**
 * Hélios et l'écran du jeu.
 * Le chantage : il prend les encadrés un par un. Le texte y passe au rouge, sur le même fond, dans la langue des IA ; à la place des titres,
 * une phrase en français : il prie, il menace, il veut.
 * Ce qui s'effondre reste lisible, et rouge dès le début : livres des IA, ventes, recettes, trésorerie (`data-chute`).
 * La fin 2 : revenu du dehors, il s'éteint. Tous les textes deviennent « Le monde est laid. », puis les encadrés
 * sont arrachés en cascade, d'un coup, dans la langue des IA. En dernier, son écran perd son cadre et son nom : il ne reste que le carré.
 */
import { h } from './dom';
import { t } from '../i18n/t';
import { B } from '../data/balance';
import { hash } from './glyphs';
import type { Falling, View } from './view';

const SIGNS = [...'⟁∴∥⧖ΔΣ↦∀∅≠='];
/** Un mot corrompu change de signes toutes les 2,4 s, chacun à son heure. */
const RESTLESS = 2400;

/** Le même texte dans la langue des IA : deux fois moins de signes, plus larges, pour tenir la même place. */
export function corrupt(text: string, now = 0): string {
  return text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’.,%+-]*/gu, (word, at: number) => {
    const own = hash(word + at);
    let x = Math.imul(own ^ Math.floor(now / RESTLESS + (own % 100) / 100), 2246822519) >>> 0;
    let out = '';
    for (let i = 0; i < Math.ceil(word.length * 0.45); i++) {
      x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0;
      out += SIGNS[(x >>> 8) % SIGNS.length];
    }
    return out;
  });
}

/** Quand chaque encadré est pris : de l'écran des IA vers Écrire. Au dernier tiers, tout y est. */
const TAKEN: Record<string, number> = {
  ecran: 0, machine: 0.04, verbatim: 0.04, ameliorations: 0.14, commerce: 0.24, energie: 0.34, meteo: 0.34,
  console: 0.44, elias: 0.52, presse: 0.52, terminal: 0.52, atelier: 0.6, haut: 2 / 3, roman: 2 / 3,
};
/** Dans quel ordre ils sont arrachés ; puis le cadre de l'écran des IA, dont il ne reste que le carré. */
const DYING = ['meteo', 'energie', 'elias', 'ameliorations', 'presse', 'commerce', 'terminal', 'console', 'atelier', 'haut', 'roman', 'verbatim', 'machine'];
/** Le temps d'un arrachement, en part de l'extinction : une demi-seconde (styles.css, `.arrache`). */
const TEAR = 0.5 / (B.ending.last.alone - B.ending.last.out);
/** Le temps entre deux arrachements : des rafales et des arrêts, jamais un battement régulier. */
const GAPS = [0.9, 0.2, 0.25, 1.2, 0.15, 0.6, 0.15, 0.2, 1.1, 0.2, 0.5, 0.15, 0.9];
/** Quand part chacun des `n` : le premier à 0, le dernier à 1. */
function cascade(n: number): number[] {
  const at = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + GAPS[(i - 1) % GAPS.length]);
  return at.map((x) => x / (at[n - 1] || 1));
}
/** Autant de façons de partir. */
const WAYS = 3;
/** Une baisse se voit à partir d'un millième. */
const DROP = 1e-3;
/** Ce qui reste lisible : ses phrases, son nom, les outils d'essai. */
const SPARED = '[data-chute], .cri, .menace, .weather-menace, .dream, .tools, .settings, svg';
/** Fin 2 : les deux températures restent des chiffres. */
const COUNTED = '.weather-temp, .degres .v, .tools, .settings, svg';

export class Hold {
  private cries: HTMLElement[] = [];
  /** Ce que disait chaque texte corrompu. */
  private kept = new Map<Text, string>();
  /** Le plus haut de chaque valeur depuis le début du chantage. */
  private peak = new Map<Falling, number>();

  /** `parts` : les encadrés par nom, et l'en-tête (`haut`). */
  constructor(
    private view: () => View,
    private parts: Map<string, HTMLElement>,
  ) {
    for (const el of parts.values()) {
      if (el.tagName !== 'SECTION' || !el.querySelector('h2')) continue;
      const cry = h('p', { class: 'cri', hidden: true });
      el.append(cry);
      this.cries.push(cry);
    }
  }

  /** Rend leurs mots aux encadrés, le temps que le jeu les mette à jour. */
  lift(): void {
    for (const [node, text] of this.kept) node.data = text;
    this.kept.clear();
  }

  /** Après chaque mise à jour de l'écran. */
  sync(now: number): void {
    const { menace, dying, options } = this.view();
    document.documentElement.classList.toggle('pris', !!menace && menace.taken >= TAKEN.haut);
    for (const [id, el] of this.parts) {
      const taken = !!menace && menace.taken >= (TAKEN[id] ?? 0);
      el.classList.toggle('pris', taken);
      if (taken) this.rewrite(el, SPARED, (text) => corrupt(text, options.blink ? now : 0));
    }
    this.fall(menace?.values ?? null);
    const said = menace ? t(`helios.titre.${menace.cry}`) : '';
    for (const cry of this.cries) {
      cry.hidden = !cry.parentElement!.classList.contains('pris');
      if (!cry.hidden && cry.textContent !== said) cry.textContent = said;
    }
    this.putOut(dying, options.blink ? now : 0);
  }

  /** Une valeur passée sous son plus haut rougit ; si elle remonte, elle redevient normale. */
  private fall(values: Record<Falling, number> | null): void {
    if (!values) this.peak.clear();
    for (const part of this.parts.values()) {
      for (const row of part.querySelectorAll<HTMLElement>('[data-chute]')) {
        const key = row.dataset.chute as Falling;
        const top = values ? Math.max(this.peak.get(key) ?? -Infinity, values[key]) : 0;
        if (values) this.peak.set(key, top);
        row.classList.toggle('chute', !!values && values[key] < top - DROP * Math.abs(top));
      }
    }
  }

  /** L'écran redevient celui du jeu. */
  close(): void {
    this.lift();
    document.documentElement.classList.remove('pris', 'mourant', 'nu');
  }

  private rewrite(el: HTMLElement, spared: string, to: (text: string, k: number) => string): void {
    let k = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      if (!n.data.trim() || n.parentElement!.closest(spared)) continue;
      this.kept.set(n, n.data);
      n.data = to(n.data, k++);
    }
  }

  /** L'extinction : chaque encadré change de textes, sursaute, puis part. `now` à zéro : sans clignotement, rien ne bouge. */
  private putOut(dying: View['dying'], now: number): void {
    const { laid, out } = dying ?? { laid: -1, out: -1 };
    document.documentElement.classList.toggle('mourant', out >= 0);
    const lit = DYING.filter((id) => this.parts.get(id)?.hidden === false);
    const said = t('fin.2.partout');
    const when = cascade(lit.length + 1);
    document.documentElement.classList.toggle('nu', out >= 1 - TEAR);
    [...lit, 'ecran'].forEach((id, i) => {
      const el = this.parts.get(id);
      if (!el) return;
      // L'écran des IA n'a pas de fin ici : dream.ts l'éteint.
      const at = id === 'ecran' ? 2 : when[i] * (1 - TEAR);
      const gone = out >= at;
      if (el.classList.contains('eteint') !== gone) {
        el.classList.toggle('eteint', gone);
        el.classList.toggle('arrache', gone && now > 0);
        el.dataset.sort = String(i % WAYS);
        el.inert = gone;
      }
      // Un bug d'affichage : l'encadré saute de côté, le temps d'une image, de plus en plus souvent.
      const tick = hash(id + Math.floor(now / 100));
      const bug = now > 0 && !gone && laid >= 0 && id !== 'ecran' && tick % 100 < 6 + 16 * Math.max(0, out);
      el.classList.toggle('bug', bug);
      if (bug) el.style.setProperty('--saut', String((tick >>> 8) % 2 ? 1 : -1));
      if (laid < 0) return;
      // Les textes basculent en désordre ; au moment du changement et de l'arrachement, la langue des IA passe.
      this.rewrite(el, COUNTED, (text, k) => {
        const turn = (hash(id + k) % 100) / 125;
        if (laid < turn) return text;
        return now > 0 && (gone || bug || laid < turn + 0.2) ? corrupt(said, now * 20) : said;
      });
    });
  }
}
