/**
 * Checklist catalog management (criteria change over time because Colombian regulation changes).
 *
 * - Official lists are versioned: a draft (BORRADOR) is created from the current version, edited
 *   (add / edit / reorder / delete blocks, criteria and norms) and published. Publishing makes it
 *   VIGENTE and archives the previous one. Published versions never change.
 * - Each audit/inspection keeps the version it was filled with, and can also be adjusted on its own:
 *   exclude an official criterion that does not apply (with a reason) or add a criterion only for it.
 */
import { z } from 'zod';
import type { CatalogoVersionEstado, Role, TipoFormato } from './enums';
import type { UserRef } from './api-types';
import { ReglaNegocioError } from './workflow';

/** Who manages checklist criteria (official versions and per-execution adjustments). */
export const ROLES_CATALOGO: readonly Role[] = ['ADMIN', 'AUDITOR'];

export const puedeGestionarCatalogo = (role: Role) => ROLES_CATALOGO.includes(role);

/**
 * Who can confirm (or withdraw) the legal validation of a norm: every administrator, and only the
 * auditors an administrator granted the privilege to.
 */
export const puedeValidarNormas = (user: { role: Role; puedeValidarNormas: boolean }) =>
  user.role === 'ADMIN' || (user.role === 'AUDITOR' && user.puedeValidarNormas);

export function assertVersionEditable(estado: CatalogoVersionEstado): void {
  if (estado !== 'BORRADOR') {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      estado === 'VIGENTE'
        ? 'La versión vigente no se puede modificar porque hay auditorías que la usan. Crea un borrador, haz los cambios allí y publícalo.'
        : 'Esta versión está archivada y no se puede modificar. Crea un borrador a partir de la versión vigente.',
    );
  }
}

export function assertVersionPublicable(bloques: { titulo: string; items: number }[]): void {
  if (bloques.length === 0) {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      'El borrador no tiene bloques. Agrega al menos un bloque con sus criterios antes de publicarlo.',
    );
  }
  const vacio = bloques.find((b) => b.items === 0);
  if (vacio) {
    throw new ReglaNegocioError(
      'TRANSICION_INVALIDA',
      `El bloque "${vacio.titulo}" no tiene criterios. Agrégale criterios o elimínalo antes de publicar.`,
    );
  }
}

/** Collapses whitespace in a norm citation so "Ley  1010 de 2006 " and "Ley 1010 de 2006" are the same norm. */
export const normalizarNombreNorma = (nombre: string) => nombre.replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const texto = (min: number, max: number, vacio: string) =>
  z
    .string({ error: vacio })
    .trim()
    .min(min, { error: vacio })
    .max(max, { error: `El texto puede tener máximo ${max} caracteres.` });

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `El texto puede tener máximo ${max} caracteres.` })
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const normasSchema = z
  .array(texto(3, 200, 'Escribe el nombre de la norma, por ejemplo "Decreto 1072 de 2015".'))
  .max(50, { error: 'Un criterio puede tener máximo 50 normas.' })
  .transform((list) => [...new Set(list.map(normalizarNombreNorma))]);

export const crearFormatoSchema = z.object({
  codigo: texto(2, 40, 'Escribe el código del formato, por ejemplo FO-GH-33.'),
  nombre: texto(3, 200, 'Escribe el nombre del formato.'),
  tipo: z.enum(['AUDITORIA_LEGAL', 'INSPECCION'], {
    error: 'Elige si es auditoría legal o inspección.',
  }),
});
export type CrearFormatoInput = z.infer<typeof crearFormatoSchema>;

export const crearBorradorSchema = z.object({
  /** Version to copy. Defaults to the current VIGENTE version. */
  desdeVersionId: z.uuid().optional(),
  notas: textoOpcional(1000),
});
export type CrearBorradorInput = z.infer<typeof crearBorradorSchema>;

export const actualizarVersionSchema = z
  .object({ etiqueta: textoOpcional(20), notas: textoOpcional(1000) })
  .partial();
export type ActualizarVersionInput = z.infer<typeof actualizarVersionSchema>;

export const bloqueSchema = z.object({
  titulo: texto(3, 200, 'Escribe el título del bloque.'),
});
export type BloqueInput = z.infer<typeof bloqueSchema>;

export const criterioSchema = z.object({
  texto: texto(5, 1000, 'Escribe el criterio a verificar.'),
  evidenciasEsperadas: textoOpcional(4000),
  esAbierto: z.boolean().default(false),
  normas: normasSchema.default([]),
  requiereValidacionJuridica: z.boolean().default(false),
  notaValidacion: textoOpcional(1000),
});
export type CriterioInput = z.infer<typeof criterioSchema>;

export const actualizarCriterioSchema = z
  .object({
    texto: texto(5, 1000, 'Escribe el criterio a verificar.'),
    evidenciasEsperadas: textoOpcional(4000),
    esAbierto: z.boolean(),
    normas: normasSchema,
    requiereValidacionJuridica: z.boolean(),
    notaValidacion: textoOpcional(1000),
    /** Move the criterion to another block of the same draft. */
    bloqueId: z.uuid(),
  })
  .partial();
export type ActualizarCriterioInput = z.infer<typeof actualizarCriterioSchema>;

export const ordenSchema = z.object({
  ids: z.array(z.uuid()).min(1, { error: 'Envía el nuevo orden completo.' }),
});
export type OrdenInput = z.infer<typeof ordenSchema>;

/** Marks a norm as legally validated (`true`) or withdraws that validation (`false`). */
export const validarNormaSchema = z.object({
  validada: z.boolean({ error: 'Indica si la norma queda validada o no.' }),
});
export type ValidarNormaInput = z.infer<typeof validarNormaSchema>;

/** Per-execution: exclude an official criterion that does not apply. */
export const excluirCriterioSchema = z.object({
  itemId: z.uuid(),
  motivo: texto(5, 500, 'Explica por qué este criterio no aplica en esta auditoría.'),
});
export type ExcluirCriterioInput = z.infer<typeof excluirCriterioSchema>;

/** Per-execution: add a criterion only for this audit/inspection, inside one of its blocks. */
export const criterioAdicionalSchema = z.object({
  bloqueId: z.uuid(),
  texto: texto(5, 1000, 'Escribe el criterio a verificar.'),
  evidenciasEsperadas: textoOpcional(4000),
  normas: normasSchema.default([]),
});
export type CriterioAdicionalInput = z.infer<typeof criterioAdicionalSchema>;

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface NormaDto {
  id: string;
  nombre: string;
  requiereValidacionJuridica: boolean;
  notaValidacion: string | null;
  /** When and by whom the norm was validated from the app; null if never (or withdrawn). */
  validadaAt: string | null;
  validadaPor: UserRef | null;
}

export interface CriterioDto {
  id: string;
  clave: string;
  orden: number;
  texto: string;
  evidenciasEsperadas: string | null;
  esAbierto: boolean;
  requiereValidacionJuridica: boolean;
  notaValidacion: string | null;
  normas: NormaDto[];
}

export interface BloqueDto {
  id: string;
  clave: string;
  orden: number;
  titulo: string;
  criterios: CriterioDto[];
}

export interface VersionResumenDto {
  id: string;
  version: number;
  estado: CatalogoVersionEstado;
  etiqueta: string | null;
  notas: string | null;
  vigenteDesde: string | null;
  bloques: number;
  criterios: number;
  createdAt: string;
}

export interface FormatoDto {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoFormato;
  versiones: VersionResumenDto[];
}

export interface VersionDetalleDto extends VersionResumenDto {
  formato: { id: string; codigo: string; nombre: string; tipo: TipoFormato };
  bloquesDetalle: BloqueDto[];
}
