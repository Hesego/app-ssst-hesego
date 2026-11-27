import { AccionEstado, HallazgoEstado, RespuestaValor, Role } from './enums';

/** Spanish (Colombia) UI labels for domain enums. */

export const roleLabel: Record<Role, string> = {
  ADMIN: 'Administrador',
  PROFESIONAL_SST: 'Profesional SST',
  INSPECTOR: 'Inspector',
  RESPONSABLE: 'Responsable de acción',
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
