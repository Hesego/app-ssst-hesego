/**
 * Executions: a legal audit (FO-GH-33) or a field inspection, filled with the version of the
 * catalog that was current when it started, plus its own adjustments (excluded / added criteria).
 */
import { z } from 'zod';
import type { NormaDto } from './catalogo';
import type { EjecucionEstado, RespuestaValor, Role, TipoFormato } from './enums';
import { ReglaNegocioError } from './workflow';

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

/** Who can start each kind of execution. */
export const ROLES_CREAN_EJECUCION: Record<TipoFormato, readonly Role[]> = {
  AUDITORIA_LEGAL: ['ADMIN', 'AUDITOR'],
  INSPECCION: ['ADMIN', 'AUDITOR'],
};

/** Roles that see and manage every execution (others only their own). */
export const ROLES_SUPERVISAN_EJECUCIONES: readonly Role[] = ['ADMIN', 'AUDITOR'];

export function puedeCrearEjecucion(role: Role, tipo: TipoFormato): boolean {
  return ROLES_CREAN_EJECUCION[tipo].includes(role);
}

export function puedeDiligenciarEjecucion(
  actor: { id: string; role: Role },
  ejecucion: { responsableId: string },
): boolean {
  return actor.id === ejecucion.responsableId || ROLES_SUPERVISAN_EJECUCIONES.includes(actor.role);
}

/** Only the administrator can delete an audit or inspection (soft delete, with its findings). */
export function puedeEliminarEjecucion(role: Role): boolean {
  return role === 'ADMIN';
}

/**
 * Whoever can fill it in can see it. The audited person and the responsibles of its requirements
 * can also see it (read only).
 */
export function puedeVerEjecucion(
  actor: { id: string; role: Role },
  ejecucion: { responsableId: string; auditadoId: string | null },
  esResponsableDeRequisito = false,
): boolean {
  return (
    puedeDiligenciarEjecucion(actor, ejecucion) ||
    actor.id === ejecucion.auditadoId ||
    esResponsableDeRequisito
  );
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export function assertEjecucionEnCurso(estado: EjecucionEstado): void {
  if (estado !== 'EN_CURSO') {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      'Esta auditoría o inspección ya está finalizada y no admite cambios.',
    );
  }
}

export function assertRespuestaValida(input: {
  valor: RespuestaValor;
  esAbierto: boolean;
  textoAbierto?: string | null;
}): void {
  if (input.esAbierto && input.valor === 'NO' && !input.textoAbierto?.trim()) {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      'Describe la condición encontrada en "Otros" antes de marcarla como NO.',
    );
  }
}

export interface Progreso {
  /** Applicable criteria (official not excluded + added to this execution). */
  total: number;
  respondidos: number;
  si: number;
  no: number;
  na: number;
  /** NO answers whose finding was closed as effective. */
  noCerrados: number;
  /**
   * Current compliance: (SI + NO with a closed finding) over SI + NO. A finding verified as
   * effective "suma al porcentaje de cumplimiento". N/A does not count. Null while nothing
   * applicable was answered.
   */
  cumplimiento: number | null;
  /** Compliance at the time of the audit or inspection: SI over SI + NO. */
  cumplimientoInicial: number | null;
}

const porcentaje = (parte: number, total: number) =>
  total === 0 ? null : Math.round((parte / total) * 1000) / 10;

export function calcularProgreso(valores: (RespuestaValor | null)[], noCerrados = 0): Progreso {
  const si = valores.filter((v) => v === 'SI').length;
  const no = valores.filter((v) => v === 'NO').length;
  const na = valores.filter((v) => v === 'NA').length;
  const cerrados = Math.min(noCerrados, no);
  return {
    total: valores.length,
    respondidos: si + no + na,
    si,
    no,
    na,
    noCerrados: cerrados,
    cumplimiento: porcentaje(si + cerrados, si + no),
    cumplimientoInicial: porcentaje(si, si + no),
  };
}

export function assertPuedeFinalizar(progreso: Progreso): void {
  const pendientes = progreso.total - progreso.respondidos;
  if (pendientes > 0) {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      pendientes === 1
        ? 'Falta 1 criterio por responder. Respóndelo antes de finalizar.'
        : `Faltan ${pendientes} criterios por responder. Respóndelos antes de finalizar.`,
    );
  }
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `El texto puede tener máximo ${max} caracteres.` })
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const crearEjecucionSchema = z.object({
  formatoId: z.uuid({ error: 'Elige el formato.' }),
  sedeId: z.uuid({ error: 'Elige la sede.' }),
  /** Optional; when present it must belong to the chosen site. */
  areaId: z.uuid({ error: 'Elige un área válida de la sede.' }).optional().nullable(),
  /**
   * Optional single audited person (kept for compatibility). The people who answer for the
   * audit are the responsibles of each requirement, one or many per audit.
   */
  auditadoId: z
    .uuid({ error: 'Elige una persona registrada con rol Auditado.' })
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  observaciones: textoOpcional(2000),
});
export type CrearEjecucionInput = z.infer<typeof crearEjecucionSchema>;

export const responderSchema = z.object({
  valor: z.enum(['SI', 'NO', 'NA'], { error: 'Elige SI, NO o N/A.' }),
  observaciones: textoOpcional(2000),
  textoAbierto: textoOpcional(1000),
  /** "Responsable" of a legal requirement: a registered user with role AUDITADO (never free text). */
  responsableId: z
    .uuid({ error: 'Elige un responsable de la lista.' })
    .optional()
    .nullable()
    .transform((v) => v ?? null),
});
export type ResponderInput = z.infer<typeof responderSchema>;

export const finalizarEjecucionSchema = z.object({ observaciones: textoOpcional(2000) });
export type FinalizarEjecucionInput = z.infer<typeof finalizarEjecucionSchema>;

const MOTIVO_ELIMINAR =
  'Explica por qué eliminas esta auditoría o inspección (mínimo 5 caracteres).';
export const eliminarEjecucionSchema = z.object({
  motivo: z
    .string({ error: MOTIVO_ELIMINAR })
    .trim()
    .min(5, { error: MOTIVO_ELIMINAR })
    .max(500, { error: 'El texto puede tener máximo 500 caracteres.' }),
});
export type EliminarEjecucionInput = z.infer<typeof eliminarEjecucionSchema>;

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface EjecucionResumenDto {
  id: string;
  codigo: string;
  tipo: TipoFormato;
  estado: EjecucionEstado;
  formato: { id: string; codigo: string; nombre: string };
  version: { id: string; version: number };
  sede: { id: string; nombre: string };
  area: { id: string; nombre: string } | null;
  responsable: { id: string; nombre: string };
  /** Person audited or inspected. Null only in executions created before it was required. */
  auditado: { id: string; nombre: string; email: string } | null;
  fecha: string;
  finalizadaAt: string | null;
  progreso: Progreso;
  hallazgos: number;
}

export interface RespuestaDto {
  id: string;
  valor: RespuestaValor;
  observaciones: string | null;
  textoAbierto: string | null;
  responsable: { id: string; nombre: string } | null;
  /** Legacy free-text responsible, read only (from before registered users were required). */
  responsableTexto: string | null;
  evidencias: number;
  hallazgo: { id: string; codigo: string; estado: string } | null;
  autor: { id: string; nombre: string };
  updatedAt: string;
}

export interface CriterioEjecucionDto {
  id: string;
  clave: string;
  orden: number;
  texto: string;
  evidenciasEsperadas: string | null;
  esAbierto: boolean;
  normas: NormaDto[];
  /** Added only to this execution. */
  adicional: boolean;
  /** Present when the criterion does not apply to this execution. */
  exclusion: {
    id: string;
    motivo: string;
    user: { id: string; nombre: string };
    createdAt: string;
  } | null;
  respuesta: RespuestaDto | null;
  /** Evidence that closed findings of this requirement before (legal audits). */
  evidenciasPrevias: number;
}

export interface BloqueEjecucionDto {
  id: string;
  clave: string;
  orden: number;
  titulo: string;
  criterios: CriterioEjecucionDto[];
  progreso: Progreso;
}

export interface EjecucionDetalleDto extends EjecucionResumenDto {
  observaciones: string | null;
  bloques: BloqueEjecucionDto[];
}
