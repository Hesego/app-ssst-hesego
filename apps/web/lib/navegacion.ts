import type { CriterioEjecucionDto, EjecucionDetalleDto } from '@hesego/shared';

/** Where the inspector is: a group (bloque) and the item index inside it. */
export interface Posicion {
  bloqueId: string;
  indice: number;
}

type ConBloques = Pick<EjecucionDetalleDto, 'bloques'>;

/** An item still to answer: no answer and not excluded from this execution. */
export const esPendiente = (c: Pick<CriterioEjecucionDto, 'respuesta' | 'exclusion'>) =>
  !c.respuesta && !c.exclusion;

/** First unanswered item, or the first item when everything is answered. */
export function posicionInicial(ejecucion: ConBloques): Posicion {
  for (const b of ejecucion.bloques) {
    const indice = b.criterios.findIndex(esPendiente);
    if (indice >= 0) return { bloqueId: b.id, indice };
  }
  return { bloqueId: ejecucion.bloques[0]?.id ?? '', indice: 0 };
}

/**
 * Next unanswered item after `desde`, scanning the following groups and wrapping around.
 * Returns null when everything applicable is answered.
 */
export function siguientePendiente(ejecucion: ConBloques, desde: Posicion): Posicion | null {
  const plano = ejecucion.bloques.flatMap((b) =>
    b.criterios.map((c, indice) => ({ bloqueId: b.id, indice, c })),
  );
  const actual = plano.findIndex((p) => p.bloqueId === desde.bloqueId && p.indice === desde.indice);
  for (let paso = 1; paso <= plano.length; paso++) {
    const p = plano[(actual + paso) % plano.length];
    if (p && esPendiente(p.c)) return { bloqueId: p.bloqueId, indice: p.indice };
  }
  return null;
}
