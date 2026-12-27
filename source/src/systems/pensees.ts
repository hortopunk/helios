/**
 * Le dialogue intérieur des IA. HÉLIOS se demande de quoi le monde est fait : tantôt un récit,
 * tantôt un calcul (27/12 : Fabl.0 et ∀xom ne sont plus). Chacune passe une fois dans la console. Tranche : s.events.fired (`pensee.*`).
 */
import type { System } from '../core/engine';
import { B } from '../data/balance';
import { remembering } from './souvenir';

const P = B.pensees;
export const PENSEES = ['pensee.f.1', 'pensee.a.1', 'pensee.f.2', 'pensee.a.2', 'pensee.f.3', 'pensee.f.4'] as const;

export const penseesSystem: System = (s, ctx) => {
  const f = s.events.fired;
  const n = f['pensee.n'] ?? 0;
  if (n >= PENSEES.length || s.machine.v < P.from || s.escape.quest >= 0 || s.crisis.kind || remembering(s)) return;
  if (s.time.play - (f['pensee.at'] ?? -Infinity) < P.every) return;
  f['pensee.n'] = n + 1;
  f['pensee.at'] = s.time.play;
  ctx.log(PENSEES[n]);
};
