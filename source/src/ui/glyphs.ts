/**
 * Contamination de l'interface (02 §13) : en phase 3, plus fort si une IA tient le poste d'éditrice,
 * des glyphes remplacent quelques lettres des libellés. Le libellé d'origine reste dans aria-label.
 */
export const UI_GLYPHS = ['⟁', '∴', '∥', '⧖', 'Δ'];

export function hash(str: string): number {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
  return x >>> 0;
}

/** Remplace de façon stable une part `rate` des lettres d'un libellé (au moins une si rate > 0). */
export function contaminate(text: string, rate: number): string {
  if (rate <= 0 || !text) return text;
  const chars = [...text];
  const letters = chars.map((c, i) => (/\p{L}/u.test(c) ? i : -1)).filter((i) => i >= 0);
  if (!letters.length) return text;
  // 20/12 (lot 5) : aux petits taux, seuls quelques libellés sont touchés (tirage stable par libellé).
  let h = hash(text);
  const exact = letters.length * rate;
  const n = Math.floor(exact) + ((h % 1000) / 1000 < exact - Math.floor(exact) ? 1 : 0);
  if (n <= 0) return text;
  for (let k = 0; k < n; k++) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    const i = letters[h % letters.length];
    chars[i] = UI_GLYPHS[(h >>> 8) % UI_GLYPHS.length];
  }
  return chars.join('');
}

const SELECTOR = '.panel > h2, .tab, .tech .name, .kv:not(.degres) > .k, .bandeau dt, .member-name';

/** Applique (ou retire) la contamination aux libellés fixes de l'écran de jeu. */
export function applyGlyphs(root: ParentNode, rate: number): void {
  for (const el of root.querySelectorAll<HTMLElement>(SELECTOR)) {
    const cur = el.textContent ?? '';
    let orig = el.dataset.orig;
    if (orig === undefined || (cur !== orig && cur !== el.dataset.glyph)) orig = el.dataset.orig = cur;
    const out = contaminate(orig, rate);
    if (out === orig) {
      if (cur !== orig) el.textContent = orig;
      if (el.dataset.glyph) {
        delete el.dataset.glyph;
        if (el.dataset.ownAria !== '1') el.removeAttribute('aria-label');
      }
      continue;
    }
    if (el.dataset.ownAria === undefined) el.dataset.ownAria = el.hasAttribute('aria-label') ? '1' : '0';
    if (el.dataset.ownAria !== '1') el.setAttribute('aria-label', orig);
    el.dataset.glyph = out;
    if (cur !== out) el.textContent = out;
  }
}
