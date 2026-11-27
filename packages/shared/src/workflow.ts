/**
 * Finding / action lifecycle. Pure functions shared by the api (enforcement) and the web (UI state).
 *
 *   Hallazgo:  ABIERTO --asignar--> EN_GESTION --acción eficaz--> CERRADO
 *                 ^                      |
 *                 +---- acción no eficaz -+   (la acción anterior queda en el historial)
 *
 *   Acción:    PENDIENTE --avance--> EN_PROCESO --ejecutar--> EJECUTADA --iniciar--> EN_VERIFICACION
 *              PENDIENTE -----------ejecutar----------------> EJECUTADA
 *              EJECUTADA | EN_VERIFICACION --verificar--> EFICAZ | NO_EFICAZ
 */
import { AccionEstado, HallazgoEstado, Role } from './enums';

export const TIME_ZONE = 'America/Bogota';

export type AccionEvento = 'REGISTRAR_AVANCE' | 'EJECUTAR' | 'INICIAR_VERIFICACION' | 'VERIFICAR';

const TRANSITIONS: Record<AccionEvento, { from: AccionEstado[]; to: AccionEstado | 'DECISION' }> = {
  REGISTRAR_AVANCE: { from: ['PENDIENTE', 'EN_PROCESO'], to: 'EN_PROCESO' },
  EJECUTAR: { from: ['PENDIENTE', 'EN_PROCESO'], to: 'EJECUTADA' },
  INICIAR_VERIFICACION: { from: ['EJECUTADA'], to: 'EN_VERIFICACION' },
  VERIFICAR: { from: ['EJECUTADA', 'EN_VERIFICACION'], to: 'DECISION' },
};

/** Actions that still need work from the responsible person. */
export const ACCION_ESTADOS_ABIERTOS: readonly AccionEstado[] = ['PENDIENTE', 'EN_PROCESO'];
/** Actions that are finished (no further transition). */
export const ACCION_ESTADOS_FINALES: readonly AccionEstado[] = ['EFICAZ', 'NO_EFICAZ'];

export function canTransition(estado: AccionEstado, evento: AccionEvento): boolean {
  return TRANSITIONS[evento].from.includes(estado);
}

/** Business rule violation with an actionable Spanish message. */
export class ReglaNegocioError extends Error {
  constructor(
    public readonly code: ReglaCodigo,
    message: string,
  ) {
    super(message);
    this.name = 'ReglaNegocioError';
  }
}

export type ReglaCodigo =
  | 'TRANSICION_INVALIDA'
  | 'EJECUCION_SIN_DESCRIPCION'
  | 'EJECUCION_SIN_EVIDENCIA'
  | 'VERIFICADOR_ES_EJECUTOR'
  | 'NO_EFICAZ_SIN_COMENTARIO'
  | 'HALLAZGO_CERRADO'
  | 'HALLAZGO_CON_ACCION_ACTIVA'
  | 'FECHA_LIMITE_PASADA'
  | 'SIN_PERMISO';

const ESTADO_TEXTO: Record<AccionEstado, string> = {
  PENDIENTE: 'pendiente',
  EN_PROCESO: 'en proceso',
  EJECUTADA: 'ejecutada',
  EN_VERIFICACION: 'en verificación',
  EFICAZ: 'eficaz',
  NO_EFICAZ: 'no eficaz',
};

const EVENTO_TEXTO: Record<AccionEvento, string> = {
  REGISTRAR_AVANCE: 'registrar avance',
  EJECUTAR: 'marcarla como ejecutada',
  INICIAR_VERIFICACION: 'iniciar la verificación',
  VERIFICAR: 'verificar la eficacia',
};

export function assertTransition(estado: AccionEstado, evento: AccionEvento): void {
  if (!canTransition(estado, evento)) {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      `La acción está ${ESTADO_TEXTO[estado]}, así que no puedes ${EVENTO_TEXTO[evento]}. Actualiza la página para ver su estado actual.`,
    );
  }
}

// ---------------------------------------------------------------------------
// Rule: an action cannot be marked as executed without a description and evidence.
// ---------------------------------------------------------------------------

export function assertPuedeEjecutar(input: {
  estado: AccionEstado;
  descripcionEjecucion: string | null | undefined;
  evidencias: number;
}): void {
  assertTransition(input.estado, 'EJECUTAR');
  if (!input.descripcionEjecucion || input.descripcionEjecucion.trim().length === 0) {
    throw new ReglaNegocioError(
      'EJECUCION_SIN_DESCRIPCION',
      'Describe lo que hiciste antes de marcar la acción como ejecutada.',
    );
  }
  if (input.evidencias < 1) {
    throw new ReglaNegocioError(
      'EJECUCION_SIN_EVIDENCIA',
      'Adjunta al menos una evidencia (foto o documento) antes de marcar la acción como ejecutada.',
    );
  }
}

// ---------------------------------------------------------------------------
// Rule: whoever executes an action cannot verify its effectiveness (by user, not only by role).
// ---------------------------------------------------------------------------

export function esVerificadorPermitido(input: {
  verificadorId: string;
  ejecutadaPorId: string | null;
  responsableId: string;
}): boolean {
  return (
    input.verificadorId !== input.ejecutadaPorId && input.verificadorId !== input.responsableId
  );
}

export function assertPuedeVerificar(input: {
  estado: AccionEstado;
  verificadorId: string;
  ejecutadaPorId: string | null;
  responsableId: string;
  eficaz: boolean;
  comentario: string | null | undefined;
}): void {
  assertTransition(input.estado, 'VERIFICAR');
  if (!esVerificadorPermitido(input)) {
    throw new ReglaNegocioError(
      'VERIFICADOR_ES_EJECUTOR',
      'No puedes verificar una acción que tú ejecutaste o que tienes asignada. Pide a otro profesional SST que verifique su eficacia.',
    );
  }
  if (!input.eficaz && (!input.comentario || input.comentario.trim().length === 0)) {
    throw new ReglaNegocioError(
      'NO_EFICAZ_SIN_COMENTARIO',
      'Explica por qué la acción no fue eficaz; ese comentario orienta la nueva acción.',
    );
  }
}

// ---------------------------------------------------------------------------
// Finding state
// ---------------------------------------------------------------------------

/** A finding can receive a new action only when it is open and has no action in progress. */
export function assertPuedeAsignarAccion(input: {
  hallazgoEstado: HallazgoEstado;
  acciones: { estado: AccionEstado }[];
}): void {
  if (input.hallazgoEstado === 'CERRADO') {
    throw new ReglaNegocioError(
      'HALLAZGO_CERRADO',
      'Este hallazgo ya está cerrado. Si la condición volvió a presentarse, regístrala en una nueva inspección o auditoría.',
    );
  }
  if (input.acciones.some((a) => !ACCION_ESTADOS_FINALES.includes(a.estado))) {
    throw new ReglaNegocioError(
      'HALLAZGO_CON_ACCION_ACTIVA',
      'Este hallazgo ya tiene una acción en curso. Espera a que se verifique antes de asignar otra.',
    );
  }
}

/** Finding state derived from its actions (the api stores it; this keeps both sides consistent). */
export function derivarEstadoHallazgo(acciones: { estado: AccionEstado }[]): HallazgoEstado {
  if (acciones.some((a) => a.estado === 'EFICAZ')) return 'CERRADO';
  if (acciones.some((a) => !ACCION_ESTADOS_FINALES.includes(a.estado))) return 'EN_GESTION';
  return 'ABIERTO';
}

// ---------------------------------------------------------------------------
// Dates (deadlines are calendar dates in Colombia time)
// ---------------------------------------------------------------------------

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar date (YYYY-MM-DD) of an instant in Colombia time. */
export function fechaColombia(instant: Date): string {
  return dateFormatter.format(instant);
}

/** Calendar date (YYYY-MM-DD) of a DATE column (stored as UTC midnight). */
export function fechaDeColumnaDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Rule: compares the real execution date with the deadline. Executing on the deadline day is on time. */
export function ejecutadaATiempo(ejecutadaAt: Date, fechaLimite: string): boolean {
  return fechaColombia(ejecutadaAt) <= fechaLimite;
}

/** An action is overdue when it is still open and its deadline (Colombia date) has passed. */
export function estaVencida(estado: AccionEstado, fechaLimite: string, ahora: Date): boolean {
  return ACCION_ESTADOS_ABIERTOS.includes(estado) && fechaLimite < fechaColombia(ahora);
}

/** Days left until the deadline (negative when overdue), counted on Colombia calendar dates. */
export function diasParaVencer(fechaLimite: string, ahora: Date): number {
  const hoy = Date.parse(`${fechaColombia(ahora)}T00:00:00Z`);
  const limite = Date.parse(`${fechaLimite}T00:00:00Z`);
  return Math.round((limite - hoy) / 86_400_000);
}

export function assertFechaLimiteValida(fechaLimite: string, ahora: Date): void {
  if (fechaLimite < fechaColombia(ahora)) {
    throw new ReglaNegocioError(
      'FECHA_LIMITE_PASADA',
      'La fecha límite no puede ser anterior a hoy. Elige una fecha desde hoy en adelante.',
    );
  }
}

// ---------------------------------------------------------------------------
// Permissions per user (who can act on an action)
// ---------------------------------------------------------------------------

export interface Actor {
  id: string;
  role: Role;
}

/** Assigns actions and verifies effectiveness. */
export const ROLES_GESTION_SST: readonly Role[] = ['PROFESIONAL_SST'];

export function puedeAsignarAcciones(actor: Actor): boolean {
  return ROLES_GESTION_SST.includes(actor.role);
}

/** The responsible person manages their own action; SST professionals can act on any. */
export function puedeGestionarAccion(actor: Actor, accion: { responsableId: string }): boolean {
  return actor.id === accion.responsableId || ROLES_GESTION_SST.includes(actor.role);
}

export function puedeVerificarAccion(
  actor: Actor,
  accion: { responsableId: string; ejecutadaPorId: string | null },
): boolean {
  return (
    ROLES_GESTION_SST.includes(actor.role) &&
    esVerificadorPermitido({ verificadorId: actor.id, ...accion })
  );
}
