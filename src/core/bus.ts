/**
 * Bus d'événements typé. Les systèmes y publient les effets croisés (04 §1.2) :
 * un système n'écrit que dans sa tranche ; ce qu'il veut faire aux autres passe par ici.
 * Le bus est vidé à chaque pas de simulation ; l'interface s'abonne aux messages.
 */
export interface LogLine {
  /** Clé de texte (05) et variables. */
  key: string;
  vars?: Record<string, string | number>;
  /** Canal d'affichage. */
  ch: 'console' | 'journal';
  day: number;
}

type Handler<T> = (payload: T) => void;

export class Bus<Events extends Record<string, unknown>> {
  private handlers: { [K in keyof Events]?: Handler<Events[K]>[] } = {};

  on<K extends keyof Events>(type: K, h: Handler<Events[K]>): () => void {
    (this.handlers[type] ??= []).push(h);
    return () => {
      this.handlers[type] = this.handlers[type]!.filter((x) => x !== h);
    };
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    for (const h of this.handlers[type] ?? []) h(payload);
  }

  clear(): void {
    this.handlers = {};
  }
}
