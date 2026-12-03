/**
 * Domain enums shared by web and api.
 * Values are stable identifiers stored in the database; UI labels live in `labels.ts`.
 */

export const Role = {
  ADMIN: 'ADMIN',
  /** Runs audits and inspections, manages criteria, assigns actions and verifies effectiveness. */
  AUDITOR: 'AUDITOR',
  /** Only sees and manages the actions assigned to them. */
  AUDITADO: 'AUDITADO',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Account status: an invited user has no password until they open the invitation link. */
export const EstadoCuenta = {
  INVITADO: 'INVITADO',
  ACTIVO: 'ACTIVO',
} as const;
export type EstadoCuenta = (typeof EstadoCuenta)[keyof typeof EstadoCuenta];

/** Answer to a checklist item (legal requirement or inspection condition). */
export const RespuestaValor = {
  SI: 'SI',
  NO: 'NO',
  NA: 'NA',
} as const;
export type RespuestaValor = (typeof RespuestaValor)[keyof typeof RespuestaValor];

/** Which source format a finding comes from. */
export const TipoFormato = {
  AUDITORIA_LEGAL: 'AUDITORIA_LEGAL',
  INSPECCION: 'INSPECCION',
} as const;
export type TipoFormato = (typeof TipoFormato)[keyof typeof TipoFormato];

export const HallazgoEstado = {
  ABIERTO: 'ABIERTO',
  EN_GESTION: 'EN_GESTION',
  CERRADO: 'CERRADO',
} as const;
export type HallazgoEstado = (typeof HallazgoEstado)[keyof typeof HallazgoEstado];

export const AccionEstado = {
  PENDIENTE: 'PENDIENTE',
  EN_PROCESO: 'EN_PROCESO',
  EJECUTADA: 'EJECUTADA',
  EN_VERIFICACION: 'EN_VERIFICACION',
  EFICAZ: 'EFICAZ',
  NO_EFICAZ: 'NO_EFICAZ',
} as const;
export type AccionEstado = (typeof AccionEstado)[keyof typeof AccionEstado];

export const CatalogoVersionEstado = {
  BORRADOR: 'BORRADOR',
  VIGENTE: 'VIGENTE',
  ARCHIVADA: 'ARCHIVADA',
} as const;
export type CatalogoVersionEstado =
  (typeof CatalogoVersionEstado)[keyof typeof CatalogoVersionEstado];

export const EjecucionEstado = {
  EN_CURSO: 'EN_CURSO',
  FINALIZADA: 'FINALIZADA',
} as const;
export type EjecucionEstado = (typeof EjecucionEstado)[keyof typeof EjecucionEstado];
