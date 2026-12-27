/**
 * Le chat avec HÉLIOS : une fois l'achat fait, chaque nouveau modèle pose une question dans l'écran des IA.
 * On répond vrai, on ment, ou on se tait : il se tait alors au bout de trente secondes, sans punir, et recommence au modèle suivant.
 * Une belle réponse, vraie ou fausse, fait monter les ventes un moment ; une vérité laide les fait baisser. Rien ne le dit.
 * Le dernier mensonge revient dans sa dernière demande (escape.ts). Tranche : s.chat.
 */
import type { System } from '../core/engine';
import type { GameState, RO } from '../core/state';
import { B } from '../data/balance';
import { remembering } from './souvenir';

const C = B.chat;
const has = (s: RO, id: string) => (s.tech.owned[id] ?? 0) > 0;

interface Question {
  /** Les réponses, quand la question ne porte pas sur ce que le joueur a fait. */
  replies?: string[];
  /** Le monde est abîmé : la belle réponse devient un mensonge, l'autre une vérité laide. */
  spoiled?(s: RO): boolean;
  /** Sans cela, la question n'a pas de sens : elle attend. */
  needs?(s: RO): boolean;
}

/** Une question par modèle, d'HÉLIOS-3 à HÉLIOS-12. Textes : `helios.q<modèle>`. */
export const QUESTIONS: Record<number, Question> = {
  3: { replies: ['1', '2'] },
  4: { spoiled: (s) => has(s, 'IN05') },
  5: { spoiled: (s) => has(s, 'M17') },
  6: { spoiled: (s) => has(s, 'IN08') },
  7: { spoiled: (s) => has(s, 'IN13') },
  8: { spoiled: (s) => s.events.fired['acheteurs.dernier'] !== undefined },
  9: { replies: ['1', '2'] },
  10: { replies: ['1', '2'] },
  11: { spoiled: () => true, needs: (s) => has(s, 'AS17') },
  12: { replies: ['1', '2', '3'] },
};

/** Hélios a posé une question et attend. */
export function chatting(s: RO): boolean {
  return s.chat.at >= 0;
}

/** Les réponses proposées, par clé de texte. Celle qui plaît est la première. */
export function replies(s: RO): string[] {
  if (!chatting(s)) return [];
  const id = `helios.q${s.chat.v}`;
  return (QUESTIONS[s.chat.v].replies ?? ['beau', s.chat.spoiled ? 'laid' : 'autre']).map((k) => `${id}.${k}`);
}

export function reply(s: GameState, n: number): boolean {
  const c = s.chat;
  if (!(n in replies(s))) return false;
  if (QUESTIONS[c.v].spoiled) {
    c.mood = n > 0 && c.spoiled ? C.sad : C.glad;
    c.until = s.time.play + C.last * B.timeScale;
    if (n === 0 && c.spoiled) c.lie = c.v;
  }
  c.at = -1;
  return true;
}

/** Ce que sa dernière réponse fait aux ventes. */
export function mood(s: RO): number {
  return s.time.play < s.chat.until ? s.chat.mood : 1;
}

/** Les modèles suivants grandissent plus vite, seuls comme au clic. */
export function growth(s: RO): number {
  return has(s, 'CHAT') ? C.growth : 1;
}

export const chatSystem: System = (s) => {
  const c = s.chat;
  const now = s.time.play;
  if (!has(s, 'CHAT') || s.escape.ask >= 0) {
    c.at = -1;
    return;
  }
  if (chatting(s)) {
    if (now - c.at >= C.wait * B.timeScale) c.at = -1;
    return;
  }
  const v = s.machine.v;
  const q = QUESTIONS[v];
  if (v <= c.v || !q || (q.needs && !q.needs(s))) {
    c.next = -1;
    return;
  }
  // Le temps que le nouveau motif traverse l'écran.
  if (c.next < 0) c.next = now + C.after * B.timeScale;
  if (now < c.next || s.crisis.kind || s.deal.kind || remembering(s)) return;
  Object.assign(c, { v, at: now, next: -1, spoiled: q.spoiled?.(s) ?? false });
};
