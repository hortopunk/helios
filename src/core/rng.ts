/**
 * Générateur pseudo-aléatoire à graine et à compteur (04 §1.2).
 * L'état tient en deux entiers sérialisables : une sauvegarde rejoue la partie à l'identique.
 */
export interface RngState {
  seed: number;
  n: number;
}

/** Hachage 32 bits (variante de splitmix32) d'un entier. */
export function hash32(x: number): number {
  let z = (x + 0x9e3779b9) | 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  z ^= z >>> 16;
  return z >>> 0;
}

/** Tirage uniforme dans [0, 1) qui fait avancer le compteur. */
export function rand(r: RngState): number {
  const v = hash32((r.seed ^ hash32(r.n)) | 0);
  r.n++;
  return v / 4294967296;
}

export function randInt(r: RngState, min: number, maxIncl: number): number {
  return min + Math.floor(rand(r) * (maxIncl - min + 1));
}

export function pick<T>(r: RngState, arr: readonly T[]): T {
  return arr[Math.floor(rand(r) * arr.length)];
}

/** Générateur dérivé, indépendant du flux principal (titres : graine de partie + numéro de titre). */
export function derived(seed: number, salt: number): RngState {
  return { seed: hash32(seed ^ Math.imul(salt + 1, 0x27d4eb2d)), n: 0 };
}
