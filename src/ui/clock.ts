/** L'avance permise sur la vue, en secondes. */
const LEAD = 0.2;

/**
 * Une horloge lisse : la vue avance dix fois par seconde, l'image soixante. Elle comble l'écart entre deux vues,
 * s'arrête avec la partie, et suit les vrais sauts.
 */
export function smoothClock(): (target: number, now: number) => number {
  let at = NaN;
  let last = 0;
  return (target, now) => {
    const next = at + Math.max(0, now - last) / 1000;
    last = now;
    if (!(next >= target) || at > target + 2 * LEAD) at = target;
    else if (next <= target + LEAD) at = next;
    return at;
  };
}
