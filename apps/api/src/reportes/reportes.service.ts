import { Injectable } from '@nestjs/common';
import {
  ACCION_ESTADOS_ABIERTOS,
  construirReporte,
  fechaDeColumnaDate,
  rangoColombia,
  rangoColumnaDate,
  type ReporteDto,
  type ReporteFiltros,
} from '@hesego/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const AREA = { select: { id: true, nombre: true } } as const;
const SEDE = AREA;
const USUARIO = { select: { id: true, nombre: true } } as const;

@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  protected now(): Date {
    return new Date();
  }

  /**
   * Indicators for a date range (Colombia calendar). Filters:
   * - site, area and format type apply to audits/inspections, findings and their actions;
   * - responsable is the person in charge of the audit/inspection, the person assigned to the
   *   action, and for findings, someone with an action assigned in that finding.
   */
  async generar(filtros: ReporteFiltros): Promise<ReporteDto> {
    const rango = rangoColombia(filtros.desde, filtros.hasta);
    const { sedeId, areaId, tipoFormato, responsableId } = filtros;

    const ejecucionWhere: Prisma.EjecucionWhereInput = {
      deletedAt: null,
      fecha: rango,
      ...(tipoFormato && { tipo: tipoFormato }),
      ...(sedeId && { sedeId }),
      ...(areaId && { areaId }),
      ...(responsableId && { responsableId }),
    };
    const hallazgoWhere: Prisma.HallazgoWhereInput = {
      deletedAt: null,
      ...(tipoFormato && { tipoFormato }),
      ...(sedeId && { sedeId }),
      ...(areaId && { areaId }),
      ...(responsableId && { acciones: { some: { responsableId, deletedAt: null } } }),
    };
    const accionWhere: Prisma.AccionWhereInput = {
      deletedAt: null,
      hallazgo: {
        deletedAt: null,
        ...(tipoFormato && { tipoFormato }),
        ...(sedeId && { sedeId }),
        ...(areaId && { areaId }),
      },
      ...(responsableId && { responsableId }),
    };

    const [ejecuciones, creados, cerrados, ejecutadas, asignadas, abiertas] = await Promise.all([
      this.prisma.ejecucion.findMany({
        where: ejecucionWhere,
        select: {
          tipo: true,
          fecha: true,
          sede: SEDE,
          area: AREA,
          respuestas: {
            select: {
              valor: true,
              hallazgo: { select: { estado: true, deletedAt: true } },
              item: { select: { bloque: { select: { clave: true, titulo: true, orden: true } } } },
            },
          },
        },
      }),
      this.prisma.hallazgo.findMany({
        where: { ...hallazgoWhere, createdAt: rango },
        select: { createdAt: true, sede: SEDE, area: AREA },
      }),
      this.prisma.hallazgo.findMany({
        where: { ...hallazgoWhere, estado: 'CERRADO', closedAt: rango },
        select: { createdAt: true, closedAt: true, sede: SEDE, area: AREA },
      }),
      this.prisma.accion.findMany({
        where: { ...accionWhere, ejecutadaAt: rango, aTiempo: { not: null } },
        select: { ejecutadaAt: true, aTiempo: true, responsable: USUARIO },
      }),
      this.prisma.accion.findMany({
        where: { ...accionWhere, createdAt: rango },
        select: { responsable: USUARIO },
      }),
      this.prisma.accion.findMany({
        where: {
          ...accionWhere,
          estado: { in: [...ACCION_ESTADOS_ABIERTOS] },
          fechaLimite: rangoColumnaDate(filtros.desde, filtros.hasta),
        },
        select: { estado: true, fechaLimite: true, responsable: USUARIO },
      }),
    ]);

    return construirReporte(
      {
        ejecuciones: ejecuciones.map((e) => ({
          tipo: e.tipo,
          fecha: e.fecha,
          sede: e.sede,
          area: e.area,
          respuestas: e.respuestas.map((r) => ({
            valor: r.valor,
            cerrado: r.valor === 'NO' && r.hallazgo?.estado === 'CERRADO' && !r.hallazgo.deletedAt,
            bloque: r.item.bloque,
          })),
        })),
        hallazgosCreados: creados,
        hallazgosCerrados: cerrados.flatMap((h) =>
          h.closedAt
            ? [{ createdAt: h.createdAt, closedAt: h.closedAt, sede: h.sede, area: h.area }]
            : [],
        ),
        accionesEjecutadas: ejecutadas.flatMap((a) =>
          a.ejecutadaAt && a.aTiempo !== null
            ? [{ ejecutadaAt: a.ejecutadaAt, aTiempo: a.aTiempo, responsable: a.responsable }]
            : [],
        ),
        accionesAsignadas: asignadas,
        accionesAbiertas: abiertas.map((a) => ({
          estado: a.estado,
          fechaLimite: fechaDeColumnaDate(a.fechaLimite),
          responsable: a.responsable,
        })),
      },
      filtros,
      this.now(),
    );
  }
}
