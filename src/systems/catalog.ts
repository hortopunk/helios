/**
 * Catalogue (08 §4.6, §4.11) : publication des manuscrits, titres générés, attractivité.
 * Tranches : s.catalog, s.corpus (versement du texte humain), s.inspiration.
 */
import type { System } from '../core/engine';
import type { GameState, TitleRec } from '../core/state';
import { B } from '../data/balance';
import { generateTitle, titleStage } from './titles';

/** Titres générés au plus par pas : au-delà, les manuscrits sont comptés sans titre (08 §4.11). */
const TITLES_PER_STEP = 3;

function publish(s: GameState, origin: TitleRec['o'], stage: 1 | 2 | 3 | 4): TitleRec {
  const n = s.catalog.count;
  const recent = s.catalog.list.slice(-200).map((x) => x.t);
  const g = generateTitle({ seed: s.seed, n, stage, published: recent, v: s.machine.v });
  const rec: TitleRec = { t: g.t, a: g.a, s: stage, d: Math.floor(s.time.day), o: origin };
  s.catalog.count++;
  s.catalog.list.push(rec);
  if (s.catalog.list.length > B.catalog.maxKept) s.catalog.list.splice(0, s.catalog.list.length - B.catalog.maxKept);
  return rec;
}

/** Fonds de la cave (au rachat). */
export function addFondsTitles(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) publish(s, 'f', 1);
  s.catalog.attract += n * B.catalog.kA * 0.25;
}

export function initCatalog(s: GameState): void {
  addFondsTitles(s, B.catalog.caveTitles);
  s.catalog.attract = B.catalog.caveAttract;
  s.corpus.Hnew = B.caveVolumes * B.wordsPerBook;
}

export const catalogSystem: System = (s, ctx) => {
  const total = s.inspiration.total;
  let titled = 0;
  let human = 0;
  for (const m of ctx.flows.manuscripts) {
    const count = m.n ?? 1;
    const stage = titleStage(m.origin, s.hidden.Lambda);
    const k = Math.min(count, Math.max(0, TITLES_PER_STEP - titled));
    for (let i = 0; i < k; i++) publish(s, m.origin, stage);
    titled += k;
    s.catalog.count += count - k;
    // 20/12 : poids d'un livre d'auteur·ice (un par an, mais un vrai livre).
    const wc = count * (m.wt ?? 1);
    const wv = wc * (m.cw ?? 1) * B.wordsPerBook;
    const iota = m.iota;
    s.catalog.attract += wc * iota * B.catalog.kA;
    s.inspiration.points += wc * iota;
    s.inspiration.total += wc * iota;
    s.corpus.Hnew += wv * m.eta;
    // Les prête-plumes lisent des livres Hélios : une part de leur texte est synthétique sans le savoir.
    if (m.origin !== 'i') s.corpus.Hfake += wv * m.eta * B.chi.writerShare * s.hidden.chi;
    s.hidden.Spool += wv * (1 - m.eta);
    human += wv * m.eta;
    if (m.origin === 'i') s.inspiration.ai += wc * iota;
    else if (m.origin === 'x') {
      // Panachage (08 §4.4) : la part humaine et la part IA de l'inspiration du manuscrit.
      const w = s.writers.list.find((x) => x.id === m.writer);
      const human = w ? Math.min(m.iota, w.talent * m.eta) : m.iota * m.eta;
      s.inspiration.human += wc * human;
      s.inspiration.ai += wc * (m.iota - human);
    } else s.inspiration.human += wc * m.iota;
  }
  // Ce qui rentre d'inspiration, lissé : les idées et les modèles y calent leur prix (tech/registry.ts).
  s.inspiration.rate += ((s.inspiration.total - total) / ctx.dt - s.inspiration.rate) * Math.min(1, ctx.dt / 20);
  // Apport humain au corpus (Gmots/s), lissé sur 10 s (suivi du simulateur).
  s.corpus.humanRate += (human / ctx.dt - s.corpus.humanRate) * (ctx.dt / 10);
  s.catalog.attract -= (s.catalog.attract / B.catalog.decay) * ctx.dt;
  if (s.catalog.attract < 0) s.catalog.attract = 0;
};
