/**
 * Générateur de titres et de signatures (08 §4.11). Tirage déterministe : graine de la partie
 * et numéro du titre. Aucun mot hors banque (05 §14).
 */
import { derived, pick, randInt, rand, type RngState } from '../core/rng';
import { bank, t, fill } from '../i18n/t';

export interface TitleInput {
  seed: number;
  /** Numéro du titre (rang dans le catalogue). */
  n: number;
  stage: 1 | 2 | 3 | 4;
  /** Titres déjà publiés (pour le recollage du stade 3 et l'unicité). */
  published: readonly string[];
  /** Version du modèle (HÉLIOS-v). */
  v: number;
}

/** Longueur au-delà de laquelle un titre n'est plus recollé dans un autre. */
const REUSED_MAX = 60;

/** Titres fixes du jeu, jamais produits par le générateur. */
export function fixedTitles(): string[] {
  return [t('nom.livre.atome')];
}

function slot(r: RngState, name: string, inp: TitleInput): string {
  switch (name) {
    case 'Lieu':
      return pick(r, bank('titres.s1.lieux'));
    case 'NomsP':
      return pick(r, bank('titres.s1.noms.p'));
    case 'NomF':
      return pick(r, bank('titres.s1.noms.f'));
    case 'NomM':
      return pick(r, bank('titres.s1.noms.m'));
    case 'Prénom':
      return pick(r, bank('titres.auteurs.prenoms'));
    case 'Nom':
      return pick(r, bank('titres.auteurs.noms'));
    case 'Verbe':
      return pick(r, bank('titres.s2.verbes'));
    case 'Infinitif':
      return pick(r, bank('titres.s2.infinitifs'));
    case 'Participe':
      return pick(r, bank('titres.s2.participes'));
    case 'Nombre':
      return pick(r, bank('titres.s2.nombres'));
    case 'Mot':
      return pick(r, bank(inp.stage === 4 ? 'titres.s3.mots' : 'titres.s3.mots'));
    case 'G':
      return pick(r, bank('titres.s4.glyphes'));
    case 'Initiale':
      return pick(r, bank('titres.auteurs.prenoms')).charAt(0);
    case 'n':
      return String(randInt(r, 2, 9));
    case 'v':
      return String(inp.v);
    case 'TitreA':
    case 'TitreB': {
      // Seuls les titres courts sont recollés : sinon chaque recollage double la longueur, jusqu'à figer le jeu.
      const short = inp.published.filter((x) => x.length <= REUSED_MAX);
      return pick(r, short.length ? short : bank('titres.s3.mots'));
    }
    default:
      return '';
  }
}

function render(r: RngState, template: string, inp: TitleInput): string {
  return template.replace(/\{([A-Za-zÀ-ÿ]+)\}/g, (_m, k: string) => slot(r, k, inp));
}

/** Gabarits d'un stade ; au stade 3 sans catalogue, on retombe sur les gabarits sans {TitreA}. */
function templates(inp: TitleInput): string[] {
  const all = bank(`titres.s${inp.stage}.gabarits`);
  if (inp.stage === 3 && inp.published.length < 2) return all.filter((g) => !g.includes('{Titre'));
  return all;
}

function signature(r: RngState, inp: TitleInput): string {
  switch (inp.stage) {
    case 1:
      return `${slot(r, 'Prénom', inp)} ${slot(r, 'Nom', inp)}`;
    case 2:
      return render(r, pick(r, bank('titres.auteurs.s2')), inp);
    case 3:
      return render(r, pick(r, bank('titres.auteurs.s3')), inp);
    case 4:
      return render(r, pick(r, bank('titres.auteurs.s4')), inp);
  }
}

export function generateTitle(inp: TitleInput): { t: string; a: string } {
  const r = derived(inp.seed, inp.n);
  const taken = new Set(inp.published);
  const fixed = new Set(fixedTitles());
  const tpl = templates(inp);
  let title = '';
  for (let i = 0; i < 4; i++) {
    title = render(r, pick(r, tpl), inp).replace(/\s+/g, ' ').trim();
    if (!taken.has(title) && !fixed.has(title)) break;
  }
  if (taken.has(title) || fixed.has(title)) {
    let k = 2;
    const base = title;
    while (taken.has(title) || fixed.has(title)) title = fill(t('titres.numerotation'), { Titre: base, n: k++ });
  }
  // Un tirage supplémentaire pour décorréler la signature du titre.
  rand(r);
  return { t: title, a: signature(r, inp) };
}

/** Stade de langue d'un manuscrit selon son origine et Λ (08 §4.11). */
export function titleStage(origin: 'h' | 'x' | 'i' | 'f', lambda: number, contaminated = false): 1 | 2 | 3 | 4 {
  const machine = origin === 'i' || contaminated;
  if (!machine) return origin === 'x' ? 2 : 1;
  if (lambda < 0.15) return 1;
  if (lambda < 0.4) return 2;
  if (lambda < 0.7) return 3;
  return 4;
}
