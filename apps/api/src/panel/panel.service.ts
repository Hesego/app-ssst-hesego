import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ACCION_ESTADOS_ABIERTOS,
  calcularProgreso,
  codigoEjecucion,
  cumplimientoPorGrupo,
  diasParaVencer,
  estaVencida,
  fechaDeColumnaDate,
  vencidasPorResponsable,
  type CumplimientoArea,
  type PanelDto,
  type RespuestaValor,
  type TipoFormato,
} from '@hesego/shared';
import { PrismaService } from '../prisma/prisma.service';

/** Inspections considered for compliance per area. */
export const DIAS_INSPECCIONES = 90;

interface GrupoHallazgos {
  estado: string;
  tipoFormato: TipoFormato;
  _count: { _all: number };
}

@Injectable()
export class PanelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  protected now(): Date {
    return new Date();
  }

  async resumen(): Promise<PanelDto> {
    const ahora = this.now();
    const [auditoriaLegal, areas, hallazgos, acciones] = await Promise.all([
      this.auditoriaLegal(),
      this.cumplimientoPorArea(ahora),
      this.hallazgos(),
      this.acciones(ahora),
    ]);
    return { auditoriaLegal, areas, diasInspecciones: DIAS_INSPECCIONES, hallazgos, acciones };
  }

  private async auditoriaLegal(): Promise<PanelDto['auditoriaLegal']> {
    const ejecucion = await this.prisma.ejecucion.findFirst({
      where: { tipo: 'AUDITORIA_LEGAL', deletedAt: null },
      orderBy: { fecha: 'desc' },
      select: { id: true, consecutivo: true, fecha: true, estado: true },
    });
    if (!ejecucion) return null;
    const respuestas = await this.prisma.respuesta.findMany({
      where: { ejecucionId: ejecucion.id },
      select: {
        valor: true,
        hallazgo: { select: { estado: true, deletedAt: true } },
        item: { select: { bloque: { select: { clave: true, titulo: true, orden: true } } } },
      },
    });
    const cerrado = (r: (typeof respuestas)[number]) =>
      r.valor === 'NO' && r.hallazgo?.estado === 'CERRADO' && !r.hallazgo.deletedAt;
    return {
      ejecucion: {
        id: ejecucion.id,
        codigo: codigoEjecucion('AUDITORIA_LEGAL', ejecucion.consecutivo),
        fecha: ejecucion.fecha.toISOString(),
        estado: ejecucion.estado,
      },
      cumplimiento: calcularProgreso(
        respuestas.map((r) => r.valor),
        respuestas.filter(cerrado).length,
      ).cumplimiento,
      bloques: cumplimientoPorGrupo(
        respuestas.map((r) => ({ valor: r.valor, cerrado: cerrado(r), grupo: r.item.bloque })),
      ),
    };
  }

  /**
   * Per site and area (area null = inspections of the whole site). Lowest compliance first, so
   * the places that need attention come up.
   */
  private async cumplimientoPorArea(ahora: Date): Promise<CumplimientoArea[]> {
    const desde = new Date(ahora.getTime() - DIAS_INSPECCIONES * 86_400_000);
    const inspecciones = await this.prisma.ejecucion.findMany({
      where: { tipo: 'INSPECCION', deletedAt: null, fecha: { gte: desde } },
      select: {
        fecha: true,
        sede: { select: { id: true, nombre: true } },
        area: { select: { id: true, nombre: true } },
        respuestas: {
          select: { valor: true, hallazgo: { select: { estado: true, deletedAt: true } } },
        },
      },
    });
    const porArea = new Map<
      string,
      {
        sede: { id: string; nombre: string };
        area: { id: string; nombre: string } | null;
        n: number;
        valores: RespuestaValor[];
        cerrados: number;
        ultima: Date;
      }
    >();
    for (const i of inspecciones) {
      const clave = `${i.sede.id}:${i.area?.id ?? ''}`;
      const fila = porArea.get(clave) ?? {
        sede: i.sede,
        area: i.area,
        n: 0,
        valores: [],
        cerrados: 0,
        ultima: i.fecha,
      };
      fila.n += 1;
      fila.valores.push(...i.respuestas.map((r) => r.valor));
      fila.cerrados += i.respuestas.filter(
        (r) => r.valor === 'NO' && r.hallazgo?.estado === 'CERRADO' && !r.hallazgo.deletedAt,
      ).length;
      if (i.fecha > fila.ultima) fila.ultima = i.fecha;
      porArea.set(clave, fila);
    }
    return [...porArea.values()]
      .map((f) => {
        const p = calcularProgreso(f.valores, f.cerrados);
        return {
          sede: f.sede,
          area: f.area,
          inspecciones: f.n,
          si: p.si,
          no: p.no,
          cumplimiento: p.cumplimiento,
          ultimaFecha: f.ultima.toISOString(),
        };
      })
      .sort((a, b) => (a.cumplimiento ?? 101) - (b.cumplimiento ?? 101));
  }

  private async hallazgos(): Promise<PanelDto['hallazgos']> {
    const filas = await this.prisma.hallazgo.groupBy({
      by: ['estado', 'tipoFormato'],
      where: { deletedAt: null },
      _count: { _all: true },
    });
    const grupos: GrupoHallazgos[] = filas;
    const r: PanelDto['hallazgos'] = {
      abiertos: 0,
      enGestion: 0,
      cerrados: 0,
      porTipo: {
        AUDITORIA_LEGAL: { sinCerrar: 0, cerrados: 0 },
        INSPECCION: { sinCerrar: 0, cerrados: 0 },
      },
    };
    for (const g of grupos) {
      const n = g._count._all;
      if (g.estado === 'ABIERTO') r.abiertos += n;
      else if (g.estado === 'EN_GESTION') r.enGestion += n;
      else r.cerrados += n;
      if (g.estado === 'CERRADO') r.porTipo[g.tipoFormato].cerrados += n;
      else r.porTipo[g.tipoFormato].sinCerrar += n;
    }
    return r;
  }

  private async acciones(ahora: Date): Promise<PanelDto['acciones']> {
    const diasAviso = this.config.get<number>('ALERTAS_DIAS_AVISO') ?? 2;
    const [abiertas, aTiempo, tarde] = await Promise.all([
      this.prisma.accion.findMany({
        where: {
          estado: { in: [...ACCION_ESTADOS_ABIERTOS] },
          deletedAt: null,
          hallazgo: { deletedAt: null },
        },
        select: {
          estado: true,
          fechaLimite: true,
          responsable: { select: { id: true, nombre: true } },
        },
      }),
      this.prisma.accion.count({ where: { deletedAt: null, aTiempo: true } }),
      this.prisma.accion.count({ where: { deletedAt: null, aTiempo: false } }),
    ]);
    const filas = abiertas.map((a) => {
      const fecha = fechaDeColumnaDate(a.fechaLimite);
      return {
        responsable: a.responsable,
        vencida: estaVencida(a.estado, fecha, ahora),
        diasParaVencer: diasParaVencer(fecha, ahora),
      };
    });
    return {
      abiertas: filas.length,
      vencidas: filas.filter((f) => f.vencida).length,
      porVencer: filas.filter((f) => !f.vencida && f.diasParaVencer <= diasAviso).length,
      ejecutadasATiempo: aTiempo,
      ejecutadasTarde: tarde,
      porResponsable: vencidasPorResponsable(filas, diasAviso),
    };
  }
}
