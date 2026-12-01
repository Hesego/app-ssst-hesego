import {
  codigoEjecucion,
  codigoHallazgo,
  diasParaVencer,
  estaVencida,
  fechaDeColumnaDate,
  type AccionDto,
  type HallazgoDetalle,
  type HallazgoListItem,
  type HistorialDto,
} from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';

const userRef = { select: { id: true, nombre: true } } as const;

export const accionInclude = {
  responsable: userRef,
  ejecutadaPor: userRef,
  verificadaPor: userRef,
  _count: { select: { evidencias: { where: { deletedAt: null } } } },
} satisfies Prisma.AccionInclude;

export type AccionRow = Prisma.AccionGetPayload<{ include: typeof accionInclude }>;

export const hallazgoListInclude = {
  item: { select: { clave: true, texto: true } },
  sede: { select: { id: true, nombre: true } },
  area: { select: { id: true, nombre: true } },
  ejecucion: { select: { id: true, tipo: true, consecutivo: true, fecha: true } },
  acciones: {
    where: { deletedAt: null },
    orderBy: { numero: 'desc' },
    take: 1,
    include: accionInclude,
  },
} satisfies Prisma.HallazgoInclude;

export const hallazgoDetalleInclude = {
  ...hallazgoListInclude,
  acciones: { where: { deletedAt: null }, orderBy: { numero: 'asc' }, include: accionInclude },
  respuesta: { select: { id: true, observaciones: true, textoAbierto: true } },
  historial: { orderBy: { id: 'asc' }, include: { user: userRef } },
} satisfies Prisma.HallazgoInclude;

type HallazgoListRow = Prisma.HallazgoGetPayload<{ include: typeof hallazgoListInclude }>;
type HallazgoDetalleRow = Prisma.HallazgoGetPayload<{ include: typeof hallazgoDetalleInclude }>;

export function toAccionDto(a: AccionRow, ahora = new Date()): AccionDto {
  const fechaLimite = fechaDeColumnaDate(a.fechaLimite);
  return {
    id: a.id,
    hallazgoId: a.hallazgoId,
    numero: a.numero,
    descripcion: a.descripcion,
    responsable: a.responsable,
    fechaLimite,
    estado: a.estado,
    avance: a.avance,
    descripcionEjecucion: a.descripcionEjecucion,
    ejecutadaAt: a.ejecutadaAt?.toISOString() ?? null,
    ejecutadaPor: a.ejecutadaPor,
    aTiempo: a.aTiempo,
    verificadaAt: a.verificadaAt?.toISOString() ?? null,
    verificadaPor: a.verificadaPor,
    eficaz: a.eficaz,
    comentarioVerificacion: a.comentarioVerificacion,
    vencida: estaVencida(a.estado, fechaLimite, ahora),
    diasParaVencer: diasParaVencer(fechaLimite, ahora),
    evidencias: a._count.evidencias,
    createdAt: a.createdAt.toISOString(),
  };
}

export function toHallazgoListItem(h: HallazgoListRow, ahora = new Date()): HallazgoListItem {
  const ultima = h.acciones[h.acciones.length - 1] ?? h.acciones[0];
  return {
    id: h.id,
    codigo: codigoHallazgo(h.consecutivo),
    tipoFormato: h.tipoFormato,
    estado: h.estado,
    descripcion: h.descripcion,
    item: h.item,
    sede: h.sede,
    area: h.area,
    ejecucion: {
      id: h.ejecucion.id,
      codigo: codigoEjecucion(h.ejecucion.tipo, h.ejecucion.consecutivo),
      fecha: h.ejecucion.fecha.toISOString(),
    },
    accionActual: ultima ? toAccionDto(ultima, ahora) : null,
    createdAt: h.createdAt.toISOString(),
    closedAt: h.closedAt?.toISOString() ?? null,
  };
}

export function toHallazgoDetalle(h: HallazgoDetalleRow, ahora = new Date()): HallazgoDetalle {
  const historial: HistorialDto[] = h.historial.map((e) => ({
    id: e.id.toString(),
    tipo: e.tipo,
    entidad: e.entidad,
    estadoAnterior: e.estadoAnterior,
    estadoNuevo: e.estadoNuevo,
    comentario: e.comentario,
    datos: e.datos,
    accionId: e.accionId,
    user: e.user,
    createdAt: e.createdAt.toISOString(),
  }));
  return {
    ...toHallazgoListItem(h, ahora),
    acciones: h.acciones.map((a) => toAccionDto(a, ahora)),
    respuesta: h.respuesta,
    historial,
  };
}
