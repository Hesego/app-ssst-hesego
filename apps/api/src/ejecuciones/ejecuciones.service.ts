import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  assertEjecucionEnCurso,
  assertPuedeFinalizar,
  assertRespuestaValida,
  calcularProgreso,
  codigoEjecucion,
  codigoHallazgo,
  puedeCrearEjecucion,
  puedeDiligenciarEjecucion,
  puedeEliminarEjecucion,
  puedeGestionarCatalogo,
  puedeVerEjecucion,
  ReglaNegocioError,
  ROLES_SUPERVISAN_EJECUCIONES,
  type Actor,
  type BloqueEjecucionDto,
  type CrearEjecucionInput,
  type CriterioAdicionalInput,
  type CriterioEjecucionDto,
  type EjecucionDetalleDto,
  type EjecucionResumenDto,
  type ExcluirCriterioInput,
  type ResponderInput,
  type RespuestaValor,
  type TipoFormato,
} from '@hesego/shared';
import { CatalogoService } from '../catalogo/catalogo.service';
import { normaSelect, toNormaDto } from '../catalogo/mappers';
import { Prisma } from '../generated/prisma/client';
import { HallazgosService } from '../hallazgos/hallazgos.service';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertUbicacion } from '../sedes/ubicacion';

export const EJECUCION_NOT_FOUND =
  'No encontramos esa auditoría o inspección. Puede que se haya eliminado; actualiza la lista.';
export const SIN_VERSION_VIGENTE =
  'Este formato no tiene una versión vigente. Publica una versión del catálogo antes de empezar.';
export const CRITERIO_NO_PERTENECE =
  'Ese criterio no pertenece a esta auditoría o inspección. Actualiza la página.';
export const CRITERIO_EXCLUIDO =
  'Este criterio está marcado como "no aplica" en esta auditoría. Vuelve a incluirlo si quieres responderlo.';
export const CRITERIO_YA_RESPONDIDO =
  'Este criterio ya tiene respuesta. Si no aplica, márcalo como N/A en lugar de excluirlo.';
export const AUDITADO_INVALIDO =
  'La persona auditada debe estar registrada con rol Auditado y activa. Elígela de la lista o regístrala.';
export const RESPONSABLE_INVALIDO =
  'El responsable debe ser una persona registrada con rol Auditado y activa. Elígela de la lista.';
export const SIN_PERMISO_AJUSTES =
  'Solo un administrador o un auditor puede ajustar los criterios de una auditoría.';

export const SIN_PERMISO_ELIMINAR =
  'Solo el administrador puede eliminar auditorías e inspecciones.';

const sinPermiso = (message: string) => new ReglaNegocioError('SIN_PERMISO', message);

type Tx = Prisma.TransactionClient;

const resumenInclude = {
  version: {
    select: {
      id: true,
      version: true,
      formato: { select: { id: true, codigo: true, nombre: true } },
    },
  },
  sede: { select: { id: true, nombre: true } },
  area: { select: { id: true, nombre: true } },
  responsable: { select: { id: true, nombre: true } },
  auditado: { select: { id: true, nombre: true, email: true } },
  _count: { select: { hallazgos: { where: { deletedAt: null } } } },
} satisfies Prisma.EjecucionInclude;

/**
 * Legal audits and field inspections. An execution uses the catalog version current at its start
 * plus its own adjustments; every "NO" creates (or restores) its finding in the same transaction.
 */
@Injectable()
export class EjecucionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
    private readonly hallazgos: HallazgosService,
    private readonly catalogo: CatalogoService,
  ) {}

  // ------------------------------------------------------------------ create

  async crear(input: CrearEjecucionInput, actor: Actor): Promise<EjecucionDetalleDto> {
    const formato = await this.prisma.formato.findUnique({
      where: { id: input.formatoId },
      include: {
        versiones: { where: { estado: 'VIGENTE', deletedAt: null }, select: { id: true } },
      },
    });
    if (!formato) throw new NotFoundException('No encontramos ese formato. Actualiza la página.');
    if (!puedeCrearEjecucion(actor.role, formato.tipo)) {
      throw sinPermiso(
        formato.tipo === 'AUDITORIA_LEGAL'
          ? 'Solo un administrador o un auditor puede crear auditorías legales.'
          : 'Tu rol no puede crear inspecciones. Pídeselo a un auditor.',
      );
    }
    const vigente = formato.versiones[0];
    if (!vigente) throw new ReglaNegocioError('TRANSICION_INVALIDA', SIN_VERSION_VIGENTE);
    // Site required, area optional; the area must belong to the site.
    await assertUbicacion(this.prisma, input.sedeId, input.areaId);
    // Optional single audited person: a registered AUDITADO (an invited one is fine).
    if (input.auditadoId) {
      const auditado = await this.prisma.user.findFirst({
        where: { id: input.auditadoId, role: 'AUDITADO', activo: true, deletedAt: null },
        select: { id: true },
      });
      if (!auditado) throw new BadRequestException(AUDITADO_INVALIDO);
    }

    const id = await this.prisma.$transaction(async (tx) => {
      const ejecucion = await tx.ejecucion.create({
        data: {
          tipo: formato.tipo,
          versionId: vigente.id,
          sedeId: input.sedeId,
          areaId: input.areaId ?? null,
          responsableId: actor.id,
          auditadoId: input.auditadoId,
          observaciones: input.observaciones,
        },
      });
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: ejecucion.id,
          tipo: 'CREADA',
          estadoNuevo: 'EN_CURSO',
          userId: actor.id,
          datos: {
            formato: formato.codigo,
            versionId: vigente.id,
            sedeId: input.sedeId,
            areaId: input.areaId ?? null,
            auditadoId: input.auditadoId,
          },
        },
        tx,
      );
      return ejecucion.id;
    });
    return this.get(id, actor);
  }

  // -------------------------------------------------------------------- read

  async list(actor: Actor, filtros: { tipo?: TipoFormato; estado?: 'EN_CURSO' | 'FINALIZADA' }) {
    const rows = await this.prisma.ejecucion.findMany({
      where: {
        deletedAt: null,
        ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
        ...(filtros.estado ? { estado: filtros.estado } : {}),
        // Others see the ones they run, and the ones where they are the audited person or answer
        // for a requirement.
        ...(ROLES_SUPERVISAN_EJECUCIONES.includes(actor.role)
          ? {}
          : {
              OR: [
                { responsableId: actor.id },
                { auditadoId: actor.id },
                { respuestas: { some: { responsableId: actor.id } } },
              ],
            }),
      },
      include: resumenInclude,
      orderBy: { consecutivo: 'desc' },
      take: 200,
    });
    return Promise.all(
      rows.map(async (r) => this.toResumen(r, await this.progresoDe(r.id, r.versionId))),
    );
  }

  async get(id: string, actor: Actor): Promise<EjecucionDetalleDto> {
    const ejecucion = await this.prisma.ejecucion.findFirst({
      where: { id, deletedAt: null },
      include: resumenInclude,
    });
    if (!ejecucion) throw new NotFoundException(EJECUCION_NOT_FOUND);
    const esResponsableDeRequisito =
      !puedeVerEjecucion(actor, ejecucion) &&
      (await this.prisma.respuesta.count({ where: { ejecucionId: id, responsableId: actor.id } })) >
        0;
    if (!puedeVerEjecucion(actor, ejecucion, esResponsableDeRequisito)) {
      throw new ForbiddenException('Esta auditoría o inspección es de otra persona.');
    }

    const [bloques, exclusiones, respuestas] = await Promise.all([
      this.prisma.bloque.findMany({
        where: { versionId: ejecucion.versionId, deletedAt: null },
        orderBy: { orden: 'asc' },
        include: {
          items: {
            where: { deletedAt: null, OR: [{ ejecucionId: null }, { ejecucionId: id }] },
            orderBy: [{ ejecucionId: { sort: 'asc', nulls: 'first' } }, { orden: 'asc' }],
            include: { normas: { include: { norma: { select: normaSelect } } } },
          },
        },
      }),
      this.prisma.ejecucionExclusion.findMany({
        where: { ejecucionId: id, deletedAt: null },
        include: { user: { select: { id: true, nombre: true } } },
      }),
      this.prisma.respuesta.findMany({
        where: { ejecucionId: id },
        include: {
          autor: { select: { id: true, nombre: true } },
          responsable: { select: { id: true, nombre: true } },
          hallazgo: { select: { id: true, consecutivo: true, estado: true, deletedAt: true } },
          _count: { select: { evidencias: { where: { deletedAt: null } } } },
        },
      }),
    ]);

    const claves = bloques.flatMap((b) => b.items.map((i) => i.clave));
    const previas =
      ejecucion.tipo === 'AUDITORIA_LEGAL'
        ? await this.prisma.evidencia.groupBy({
            by: ['requisitoClave'],
            where: { requisitoClave: { in: claves }, deletedAt: null },
            _count: { _all: true },
          })
        : [];
    const previasPorClave = new Map(previas.map((p) => [p.requisitoClave, p._count._all]));
    const exclusionPorItem = new Map(exclusiones.map((e) => [e.itemId, e]));
    const respuestaPorItem = new Map(respuestas.map((r) => [r.itemId, r]));

    const todos: (RespuestaValor | null)[] = [];

    let totalCerrados = 0;
    const bloquesDto: BloqueEjecucionDto[] = bloques.map((b) => {
      const criterios: CriterioEjecucionDto[] = b.items.map((i) => {
        const exclusion = exclusionPorItem.get(i.id);
        const r = respuestaPorItem.get(i.id);
        return {
          id: i.id,
          clave: i.clave,
          orden: i.orden,
          texto: i.texto,
          evidenciasEsperadas: i.evidenciasEsperadas,
          esAbierto: i.esAbierto,
          normas: i.normas.map((n) => toNormaDto(n.norma)),
          adicional: i.ejecucionId !== null,
          exclusion: exclusion
            ? {
                id: exclusion.id,
                motivo: exclusion.motivo,
                user: exclusion.user,
                createdAt: exclusion.createdAt.toISOString(),
              }
            : null,
          respuesta: r
            ? {
                id: r.id,
                valor: r.valor,
                observaciones: r.observaciones,
                textoAbierto: r.textoAbierto,
                responsable: r.responsable,
                responsableTexto: r.responsableTexto,
                evidencias: r._count.evidencias,
                hallazgo:
                  r.hallazgo && !r.hallazgo.deletedAt
                    ? {
                        id: r.hallazgo.id,
                        codigo: codigoHallazgo(r.hallazgo.consecutivo),
                        estado: r.hallazgo.estado,
                      }
                    : null,
                autor: r.autor,
                updatedAt: r.updatedAt.toISOString(),
              }
            : null,
          evidenciasPrevias: previasPorClave.get(i.clave) ?? 0,
        };
      });
      const aplicables = criterios.filter((c) => !c.exclusion);
      const valores = aplicables.map((c) => c.respuesta?.valor ?? null);
      const cerrados = aplicables.filter(
        (c) => c.respuesta?.valor === 'NO' && c.respuesta.hallazgo?.estado === 'CERRADO',
      ).length;
      todos.push(...valores);
      totalCerrados += cerrados;
      return {
        id: b.id,
        clave: b.clave,
        orden: b.orden,
        titulo: b.titulo,
        criterios,
        progreso: calcularProgreso(valores, cerrados),
      };
    });

    return {
      ...this.toResumen(ejecucion, calcularProgreso(todos, totalCerrados)),
      observaciones: ejecucion.observaciones,
      bloques: bloquesDto,
    };
  }

  // ------------------------------------------------------------------ answer

  /** Saves the answer to a criterion. NO creates (or restores) its finding; leaving NO voids it. */
  async responder(
    ejecucionId: string,
    itemId: string,
    input: ResponderInput,
    actor: Actor,
  ): Promise<EjecucionDetalleDto> {
    await this.prisma.$transaction(async (tx) => {
      const ejecucion = await this.findParaDiligenciar(tx, ejecucionId, actor);
      const item = await this.findItemAplicable(tx, ejecucion, itemId);
      assertRespuestaValida({
        valor: input.valor,
        esAbierto: item.esAbierto,
        textoAbierto: input.textoAbierto,
      });

      if (input.responsableId) {
        const responsable = await tx.user.findFirst({
          where: { id: input.responsableId, role: 'AUDITADO', activo: true, deletedAt: null },
          select: { id: true },
        });
        if (!responsable) throw new BadRequestException(RESPONSABLE_INVALIDO);
      }

      const anterior = await tx.respuesta.findUnique({
        where: { ejecucionId_itemId: { ejecucionId, itemId } },
      });
      if (anterior && anterior.valor === 'NO' && input.valor !== 'NO') {
        await this.hallazgos.anularPorCambioDeRespuesta(anterior.id, actor.id, tx);
      }
      const data = {
        valor: input.valor,
        observaciones: input.observaciones,
        textoAbierto: item.esAbierto ? input.textoAbierto : null,
        // The legacy free-text responsible is never written again; it stays as history.
        responsableId: input.responsableId,
        autorId: actor.id,
      };
      const respuesta = anterior
        ? await tx.respuesta.update({ where: { id: anterior.id }, data })
        : await tx.respuesta.create({ data: { ...data, ejecucionId, itemId } });

      await this.historial.record(
        {
          entidad: 'RESPUESTA',
          entidadId: respuesta.id,
          tipo: anterior ? 'RESPUESTA_CAMBIADA' : 'RESPUESTA_REGISTRADA',
          estadoAnterior: anterior?.valor ?? null,
          estadoNuevo: input.valor,
          comentario: input.observaciones,
          userId: actor.id,
          datos: { ejecucionId, itemId, clave: item.clave },
        },
        tx,
      );
      if (input.valor === 'NO') {
        await this.hallazgos.crearDesdeRespuesta(respuesta.id, actor.id, tx);
      }
    });
    return this.get(ejecucionId, actor);
  }

  // ------------------------------------------------------- per-execution criteria

  async excluirCriterio(ejecucionId: string, input: ExcluirCriterioInput, actor: Actor) {
    this.assertAjustes(actor);
    await this.prisma.$transaction(async (tx) => {
      const ejecucion = await this.findParaDiligenciar(tx, ejecucionId, actor);
      const item = await tx.item.findFirst({
        where: {
          id: input.itemId,
          deletedAt: null,
          ejecucionId: null,
          bloque: { versionId: ejecucion.versionId },
        },
      });
      if (!item) throw new BadRequestException(CRITERIO_NO_PERTENECE);
      const ya = await tx.ejecucionExclusion.findFirst({
        where: { ejecucionId, itemId: input.itemId, deletedAt: null },
      });
      if (ya) return;
      const respuesta = await tx.respuesta.findUnique({
        where: { ejecucionId_itemId: { ejecucionId, itemId: input.itemId } },
      });
      if (respuesta) throw new ConflictException(CRITERIO_YA_RESPONDIDO);

      const exclusion = await tx.ejecucionExclusion.create({
        data: { ejecucionId, itemId: input.itemId, motivo: input.motivo, userId: actor.id },
      });
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: ejecucionId,
          tipo: 'CRITERIO_EXCLUIDO',
          comentario: input.motivo,
          userId: actor.id,
          datos: { exclusionId: exclusion.id, itemId: item.id, clave: item.clave },
        },
        tx,
      );
    });
    return this.get(ejecucionId, actor);
  }

  async incluirCriterio(ejecucionId: string, exclusionId: string, actor: Actor) {
    this.assertAjustes(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findParaDiligenciar(tx, ejecucionId, actor);
      const exclusion = await tx.ejecucionExclusion.findFirst({
        where: { id: exclusionId, ejecucionId, deletedAt: null },
      });
      if (!exclusion)
        throw new NotFoundException('Ese criterio ya está incluido. Actualiza la página.');
      await tx.ejecucionExclusion.update({
        where: { id: exclusionId },
        data: { deletedAt: new Date() },
      });
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: ejecucionId,
          tipo: 'CRITERIO_INCLUIDO',
          userId: actor.id,
          datos: { exclusionId, itemId: exclusion.itemId },
        },
        tx,
      );
    });
    return this.get(ejecucionId, actor);
  }

  async agregarCriterio(ejecucionId: string, input: CriterioAdicionalInput, actor: Actor) {
    this.assertAjustes(actor);
    await this.prisma.$transaction(async (tx) => {
      const ejecucion = await this.findParaDiligenciar(tx, ejecucionId, actor);
      const bloque = await tx.bloque.findFirst({
        where: { id: input.bloqueId, versionId: ejecucion.versionId, deletedAt: null },
      });
      if (!bloque) throw new BadRequestException('Elige un bloque de esta auditoría.');
      const orden = (await tx.item.count({ where: { bloqueId: bloque.id, deletedAt: null } })) + 1;
      const clave = await this.catalogo.nuevaClaveItem(
        tx,
        bloque.id,
        `${codigoEjecucion(ejecucion.tipo, ejecucion.consecutivo)}-A`,
      );
      const item = await tx.item.create({
        data: {
          bloqueId: bloque.id,
          ejecucionId,
          clave,
          orden,
          texto: input.texto,
          evidenciasEsperadas: input.evidenciasEsperadas,
        },
      });
      await this.catalogo.asignarNormas(tx, item.id, input.normas);
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: ejecucionId,
          tipo: 'CRITERIO_AGREGADO',
          userId: actor.id,
          datos: {
            itemId: item.id,
            clave,
            texto: input.texto,
            bloqueId: bloque.id,
            normas: input.normas,
          },
        },
        tx,
      );
    });
    return this.get(ejecucionId, actor);
  }

  async quitarCriterioAdicional(ejecucionId: string, itemId: string, actor: Actor) {
    this.assertAjustes(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findParaDiligenciar(tx, ejecucionId, actor);
      const item = await tx.item.findFirst({ where: { id: itemId, ejecucionId, deletedAt: null } });
      if (!item) throw new NotFoundException(CRITERIO_NO_PERTENECE);
      const respuesta = await tx.respuesta.findUnique({
        where: { ejecucionId_itemId: { ejecucionId, itemId } },
      });
      if (respuesta) {
        throw new ConflictException(
          'Este criterio ya tiene respuesta y no se puede quitar. Márcalo como N/A si no aplica.',
        );
      }
      await tx.item.update({ where: { id: itemId }, data: { deletedAt: new Date() } });
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: ejecucionId,
          tipo: 'CRITERIO_ADICIONAL_QUITADO',
          userId: actor.id,
          datos: { itemId, clave: item.clave, texto: item.texto },
        },
        tx,
      );
    });
    return this.get(ejecucionId, actor);
  }

  // ------------------------------------------------------------------ finish

  async finalizar(
    id: string,
    observaciones: string | null,
    actor: Actor,
  ): Promise<EjecucionDetalleDto> {
    await this.prisma.$transaction(async (tx) => {
      const ejecucion = await this.findParaDiligenciar(tx, id, actor);
      assertPuedeFinalizar(await this.progresoDe(id, ejecucion.versionId, tx));
      const updated = await tx.ejecucion.updateMany({
        where: { id, estado: 'EN_CURSO' },
        data: {
          estado: 'FINALIZADA',
          finalizadaAt: new Date(),
          ...(observaciones ? { observaciones } : {}),
        },
      });
      if (updated.count === 0) {
        throw new ConflictException(
          'Otra persona finalizó esta auditoría al mismo tiempo. Actualiza la página.',
        );
      }
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: id,
          tipo: 'FINALIZADA',
          estadoAnterior: 'EN_CURSO',
          estadoNuevo: 'FINALIZADA',
          userId: actor.id,
        },
        tx,
      );
    });
    return this.get(id, actor);
  }

  // ------------------------------------------------------------------ delete

  /**
   * Soft-deletes an audit or inspection (ADMIN only) together with its findings and their actions,
   * so they stop appearing in the findings table, the panel, alerts and reports. Nothing is
   * physically deleted and every step is recorded in the history.
   */
  async eliminar(id: string, motivo: string, actor: Actor): Promise<void> {
    if (!puedeEliminarEjecucion(actor.role)) throw sinPermiso(SIN_PERMISO_ELIMINAR);
    await this.prisma.$transaction(async (tx) => {
      const ejecucion = await tx.ejecucion.findFirst({ where: { id, deletedAt: null } });
      if (!ejecucion) throw new NotFoundException(EJECUCION_NOT_FOUND);
      const ahora = new Date();
      const hallazgos = await tx.hallazgo.findMany({
        where: { ejecucionId: id, deletedAt: null },
        select: { id: true },
      });
      const hallazgoIds = hallazgos.map((h) => h.id);
      if (hallazgoIds.length > 0) {
        await tx.accion.updateMany({
          where: { hallazgoId: { in: hallazgoIds }, deletedAt: null },
          data: { deletedAt: ahora },
        });
        await tx.hallazgo.updateMany({
          where: { id: { in: hallazgoIds } },
          data: { deletedAt: ahora },
        });
      }
      const updated = await tx.ejecucion.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: ahora },
      });
      if (updated.count === 0) throw new NotFoundException(EJECUCION_NOT_FOUND);

      for (const hallazgoId of hallazgoIds) {
        await this.historial.record(
          {
            entidad: 'HALLAZGO',
            entidadId: hallazgoId,
            hallazgoId,
            tipo: 'HALLAZGO_ANULADO',
            comentario: `Se eliminó ${codigoEjecucion(ejecucion.tipo, ejecucion.consecutivo)}: ${motivo}`,
            userId: actor.id,
          },
          tx,
        );
      }
      await this.historial.record(
        {
          entidad: 'EJECUCION',
          entidadId: id,
          tipo: 'ELIMINADO',
          estadoAnterior: ejecucion.estado,
          comentario: motivo,
          userId: actor.id,
          datos: { hallazgosAnulados: hallazgoIds.length },
        },
        tx,
      );
    });
  }

  // ----------------------------------------------------------------- helpers

  private assertAjustes(actor: Actor): void {
    if (!puedeGestionarCatalogo(actor.role)) throw sinPermiso(SIN_PERMISO_AJUSTES);
  }

  private async findParaDiligenciar(tx: Tx, id: string, actor: Actor) {
    const ejecucion = await tx.ejecucion.findFirst({ where: { id, deletedAt: null } });
    if (!ejecucion) throw new NotFoundException(EJECUCION_NOT_FOUND);
    if (!puedeDiligenciarEjecucion(actor, ejecucion)) {
      throw new ForbiddenException('Esta auditoría o inspección es de otra persona.');
    }
    assertEjecucionEnCurso(ejecucion.estado);
    return ejecucion;
  }

  /** The criterion must be official in the execution's version (not excluded) or added to it. */
  private async findItemAplicable(
    tx: Tx,
    ejecucion: { id: string; versionId: string },
    itemId: string,
  ) {
    const item = await tx.item.findFirst({
      where: {
        id: itemId,
        deletedAt: null,
        bloque: { versionId: ejecucion.versionId, deletedAt: null },
        OR: [{ ejecucionId: null }, { ejecucionId: ejecucion.id }],
      },
    });
    if (!item) throw new BadRequestException(CRITERIO_NO_PERTENECE);
    if (item.ejecucionId === null) {
      const excluido = await tx.ejecucionExclusion.findFirst({
        where: { ejecucionId: ejecucion.id, itemId, deletedAt: null },
      });
      if (excluido) throw new ReglaNegocioError('TRANSICION_INVALIDA', CRITERIO_EXCLUIDO);
    }
    return item;
  }

  /** Progress over applicable criteria (official not excluded + added). */
  private async progresoDe(
    ejecucionId: string,
    versionId: string,
    db: Tx | PrismaService = this.prisma,
  ) {
    const [items, exclusiones, respuestas] = await Promise.all([
      db.item.findMany({
        where: {
          deletedAt: null,
          bloque: { versionId, deletedAt: null },
          OR: [{ ejecucionId: null }, { ejecucionId }],
        },
        select: { id: true },
      }),
      db.ejecucionExclusion.findMany({
        where: { ejecucionId, deletedAt: null },
        select: { itemId: true },
      }),
      db.respuesta.findMany({
        where: { ejecucionId },
        select: {
          itemId: true,
          valor: true,
          hallazgo: { select: { estado: true, deletedAt: true } },
        },
      }),
    ]);
    const excluidos = new Set(exclusiones.map((e) => e.itemId));
    const porItem = new Map(respuestas.map((r) => [r.itemId, r]));
    const aplicables = items.filter((i) => !excluidos.has(i.id)).map((i) => porItem.get(i.id));
    const cerrados = aplicables.filter(
      (r) => r?.valor === 'NO' && r.hallazgo?.estado === 'CERRADO' && !r.hallazgo.deletedAt,
    ).length;
    return calcularProgreso(
      aplicables.map((r) => r?.valor ?? null),
      cerrados,
    );
  }

  private toResumen(
    e: Prisma.EjecucionGetPayload<{ include: typeof resumenInclude }>,
    progreso: ReturnType<typeof calcularProgreso>,
  ): EjecucionResumenDto {
    return {
      id: e.id,
      codigo: codigoEjecucion(e.tipo, e.consecutivo),
      tipo: e.tipo,
      estado: e.estado,
      formato: e.version.formato,
      version: { id: e.version.id, version: e.version.version },
      sede: e.sede,
      area: e.area,
      responsable: e.responsable,
      auditado: e.auditado,
      fecha: e.fecha.toISOString(),
      finalizadaAt: e.finalizadaAt?.toISOString() ?? null,
      progreso,
      hallazgos: e._count.hallazgos,
    };
  }
}
