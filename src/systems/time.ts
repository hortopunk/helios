import type { System } from '../core/engine';

/** Le temps : 1 jour interne = 1 s réelle (02 §2). */
export const timeSystem: System = (s, ctx) => {
  s.time.tick++;
  s.time.day += ctx.dt;
  s.time.play += ctx.dt;
};
