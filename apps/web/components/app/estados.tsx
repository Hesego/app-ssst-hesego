import {
  accionEstadoLabel,
  hallazgoEstadoLabel,
  type AccionDto,
  type AccionEstado,
  type HallazgoEstado,
} from '@hesego/shared';
import { Chip } from '@/components/ui/chip';

const HALLAZGO_VARIANTE = {
  ABIERTO: 'naranja',
  EN_GESTION: 'teal',
  CERRADO: 'verde',
} as const satisfies Record<HallazgoEstado, string>;

const ACCION_VARIANTE = {
  PENDIENTE: 'neutro',
  EN_PROCESO: 'naranja',
  EJECUTADA: 'teal',
  EN_VERIFICACION: 'navy',
  EFICAZ: 'verde',
  NO_EFICAZ: 'danger',
} as const satisfies Record<AccionEstado, string>;

export function EstadoHallazgo({ estado }: { estado: HallazgoEstado }) {
  return <Chip variante={HALLAZGO_VARIANTE[estado]}>{hallazgoEstadoLabel[estado]}</Chip>;
}

export function EstadoAccion({ estado }: { estado: AccionEstado }) {
  return <Chip variante={ACCION_VARIANTE[estado]}>{accionEstadoLabel[estado]}</Chip>;
}

/** Deadline status of an open action (orange = time; red only when overdue). */
export function PlazoAccion({ accion }: { accion: AccionDto }) {
  if (accion.ejecutadaAt) {
    return accion.aTiempo ? (
      <Chip variante="verde">Ejecutada a tiempo</Chip>
    ) : (
      <Chip variante="naranja">Ejecutada fuera de plazo</Chip>
    );
  }
  if (accion.vencida) return <Chip variante="danger">Vencida</Chip>;
  return (
    <Chip variante="naranja">
      {accion.diasParaVencer === 0
        ? 'Vence hoy'
        : accion.diasParaVencer === 1
          ? 'Falta 1 día'
          : `Faltan ${accion.diasParaVencer} días`}
    </Chip>
  );
}
