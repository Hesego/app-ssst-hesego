import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  codigoHallazgo,
  ReglaNegocioError,
  ROLES_GESTION_SST,
  type Actor,
  type HallazgoDetalle,
  type HallazgoEstado,
  type HallazgoListItem,
  type TipoFormato,
} from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  hallazgoDetalleInclude,
  hallazgoListInclude,
  toHallazgoDetalle,
  toHallazgoListItem,
} from './mappers';

export const HALLAZGO_NOT_FOUND =
  'No encontramos ese hallazgo. Puede que se haya eliminado; actualiza la lista.';
export const HALLAZGO_FORBIDDEN =
  'Este hallazgo no tiene acciones asignadas a ti. Si debes gestionarlo, pídelo al profesional SST.';

export interface HallazgoFiltros {
  estado?: HallazgoEstado;
  tipoFormato?: TipoFormato;
  sedeId?: string;
  areaId?: string;
}

/** Roles that see every finding. Everyone else sees only what involves them. */
const ROLES_VEN_TODO: readonly string[] = ['ADMIN', ...ROLES_GESTION_SST];

type Db = PrismaService | Prisma.TransactionClient;

@Injectable()
export class HallazgosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
  ) {}

  /**
   * Rule: every "NO" answer creates a finding linked to its origin (format, item, execution).
   * Idempotent: an answer has at most one finding. Call it inside the transaction that saves the answer.
   */
  async crearDesdeRespuesta(respuestaId: string, actorId: string, tx: Db): Promise<string | null> {
    const respuesta = await tx.respuesta.findUniqueOrThrow({
      where: { id: respuestaId },
      include: {
        hallazgo: { select: { id: true, deletedAt: true } },
        item: { select: { texto: true } },
        ejecucion: { select: { id: true, tipo: true, sedeId: true, areaId: true } },
      },
    });
    if (respuesta.valor !== 'NO') return null;
    if (respuesta.hallazgo && !respuesta.hallazgo.deletedAt) return respuesta.hallazgo.id;
    if (respuesta.hallazgo) {
      // The answer went NO -> SI/N/A -> NO again: restore the same finding (one per answer).
      await tx.hallazgo.update({ where: { id: respuesta.hallazgo.id }, data: { deletedAt: null } });
      await this.historial.record(
        {
          entidad: 'HALLAZGO',
          entidadId: respuesta.hallazgo.id,
          hallazgoId: respuesta.hallazgo.id,
          tipo: 'HALLAZGO_RESTAURADO',
          estadoNuevo: 'ABIERTO',
          userId: actorId,
        },
        tx,
      );
      return respuesta.hallazgo.id;
    }

    const descripcion = [respuesta.textoAbierto, respuesta.observaciones]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(' · ');
    const hallazgo = await tx.hallazgo.create({
      data: {
        tipoFormato: respuesta.ejecucion.tipo,
        ejecucionId: respuesta.ejecucion.id,
        itemId: respuesta.itemId,
        respuestaId: respuesta.id,
        sedeId: respuesta.ejecucion.sedeId,
        areaId: respuesta.ejecucion.areaId,
        descripcion: descripcion || respuesta.item.texto,
        createdById: actorId,
      },
    });
    await this.historial.record(
      {
        entidad: 'HALLAZGO',
        entidadId: hallazgo.id,
        hallazgoId: hallazgo.id,
        tipo: 'CREADO',
        estadoNuevo: 'ABIERTO',
        userId: actorId,
        datos: { ejecucionId: respuesta.ejecucion.id, itemId: respuesta.itemId },
      },
      tx,
    );
    return hallazgo.id;
  }

  /**
   * The answer stopped being NO. A finding without actions is voided (soft delete, kept in the
   * history); one that already has actions must be managed from the findings table instead.
   */
  async anularPorCambioDeRespuesta(respuestaId: string, actorId: string, tx: Db): Promise<void> {
    const hallazgo = await tx.hallazgo.findFirst({
      where: { respuestaId, deletedAt: null },
      select: {
        id: true,
        consecutivo: true,
        _count: { select: { acciones: { where: { deletedAt: null } } } },
      },
    });
    if (!hallazgo) return;
    if (hallazgo._count.acciones > 0) {
      throw new ReglaNegocioError(
        'TRANSICION_INVALIDA',
        `Esta respuesta ya generó el hallazgo ${codigoHallazgo(hallazgo.consecutivo)} con acciones asignadas, así que no puedes cambiarla. Gestiónalo desde la tabla de hallazgos.`,
      );
    }
    await tx.hallazgo.update({ where: { id: hallazgo.id }, data: { deletedAt: new Date() } });
    await this.historial.record(
      {
        entidad: 'HALLAZGO',
        entidadId: hallazgo.id,
        hallazgoId: hallazgo.id,
        tipo: 'HALLAZGO_ANULADO',
        comentario: 'La respuesta dejó de ser NO.',
        userId: actorId,
      },
      tx,
    );
  }

  /** Visibility: ADMIN and SST see all; others see findings with actions assigned to them or from their executions. */
  private visibilidad(actor: Actor): Prisma.HallazgoWhereInput {
    if (ROLES_VEN_TODO.includes(actor.role)) return {};
    return {
      OR: [
        { acciones: { some: { responsableId: actor.id, deletedAt: null } } },
        { ejecucion: { responsableId: actor.id } },
      ],
    };
  }

  async list(actor: Actor, filtros: HallazgoFiltros = {}): Promise<HallazgoListItem[]> {
    const rows = await this.prisma.hallazgo.findMany({
      where: {
        deletedAt: null,
        ...(filtros.estado ? { estado: filtros.estado } : {}),
        ...(filtros.tipoFormato ? { tipoFormato: filtros.tipoFormato } : {}),
        ...(filtros.sedeId ? { sedeId: filtros.sedeId } : {}),
        ...(filtros.areaId ? { areaId: filtros.areaId } : {}),
        ...this.visibilidad(actor),
      },
      include: hallazgoListInclude,
      orderBy: { consecutivo: 'desc' },
    });
    return rows.map((r) => toHallazgoListItem(r));
  }

  async get(id: string, actor: Actor): Promise<HallazgoDetalle> {
    const row = await this.prisma.hallazgo.findFirst({
      where: { id, deletedAt: null },
      include: hallazgoDetalleInclude,
    });
    if (!row) throw new NotFoundException(HALLAZGO_NOT_FOUND);
    await this.assertPuedeVer(id, actor);
    return toHallazgoDetalle(row);
  }

  async assertPuedeVer(id: string, actor: Actor): Promise<void> {
    if (ROLES_VEN_TODO.includes(actor.role)) return;
    const visible = await this.prisma.hallazgo.count({
      where: { id, deletedAt: null, ...this.visibilidad(actor) },
    });
    if (visible === 0) throw new ForbiddenException(HALLAZGO_FORBIDDEN);
  }

  async comentar(id: string, comentario: string, actor: Actor): Promise<void> {
    const exists = await this.prisma.hallazgo.count({ where: { id, deletedAt: null } });
    if (!exists) throw new NotFoundException(HALLAZGO_NOT_FOUND);
    await this.assertPuedeVer(id, actor);
    await this.historial.record({
      entidad: 'HALLAZGO',
      entidadId: id,
      hallazgoId: id,
      tipo: 'COMENTARIO',
      comentario,
      userId: actor.id,
    });
  }
}
