import { AccionEstado, EstadoCuenta, HallazgoEstado, RespuestaValor, Role } from './enums';

/** Spanish (Colombia) UI labels for domain enums. */

export const roleLabel: Record<Role, string> = {
  ADMIN: 'Administrador',
  AUDITOR: 'Auditor',
  AUDITADO: 'Auditado',
};

export const estadoCuentaLabel: Record<EstadoCuenta, string> = {
  INVITADO: 'Invitado',
  ACTIVO: 'Activo',
};

export const respuestaLabel: Record<RespuestaValor, string> = {
  SI: 'SI',
  NO: 'NO',
  NA: 'N/A',
};

export const hallazgoEstadoLabel: Record<HallazgoEstado, string> = {
  ABIERTO: 'Abierto',
  EN_GESTION: 'En gestión',
  CERRADO: 'Cerrado',
};

export const accionEstadoLabel: Record<AccionEstado, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  EJECUTADA: 'Ejecutada',
  EN_VERIFICACION: 'En verificación',
  EFICAZ: 'Eficaz',
  NO_EFICAZ: 'No eficaz',
};

/** Display code for a finding, e.g. H-0007. */
export const codigoHallazgo = (consecutivo: number) => `H-${String(consecutivo).padStart(4, '0')}`;

/** Display code for an execution, e.g. AUD-0003 / INS-0012. */
export const codigoEjecucion = (tipo: 'AUDITORIA_LEGAL' | 'INSPECCION', consecutivo: number) =>
  `${tipo === 'AUDITORIA_LEGAL' ? 'AUD' : 'INS'}-${String(consecutivo).padStart(4, '0')}`;

export const tipoFormatoLabel: Record<'AUDITORIA_LEGAL' | 'INSPECCION', string> = {
  AUDITORIA_LEGAL: 'Auditoría legal',
  INSPECCION: 'Inspección en campo',
};

export const alertaTipoLabel: Record<
  'ACCION_VENCIDA' | 'ACCION_POR_VENCER' | 'ACCION_ASIGNADA' | 'VERIFICACION_PENDIENTE',
  string
> = {
  ACCION_VENCIDA: 'Acción vencida',
  ACCION_POR_VENCER: 'Acción por vencer',
  ACCION_ASIGNADA: 'Acción asignada',
  VERIFICACION_PENDIENTE: 'Verificación pendiente',
};

export const ejecucionEstadoLabel: Record<'EN_CURSO' | 'FINALIZADA', string> = {
  EN_CURSO: 'En curso',
  FINALIZADA: 'Finalizada',
};
