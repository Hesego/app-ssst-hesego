import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  assertFechaLimiteValida,
  assertPuedeAsignarAccion,
  assertPuedeEjecutar,
  assertPuedeVerificar,
  assertTransition,
  ejecutadaATiempo,
  esVerificadorPermitido,
  fechaDeColumnaDate,
  puedeAsignarAcciones,
  puedeGestionarAccion,
  ReglaNegocioError,
  ROLES_GESTION_SST,
  type AccionDto,
  type AccionEstado,
  type Actor,
  type AsignarAccionInput,
  type EjecutarAccionInput,
  type RegistrarAvanceInput,
  type VerificarEficaciaInput,
} from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import { HALLAZGO_NOT_FOUND } from './hallazgos.service';
import { accionInclude, toAccionDto } from './mappers';

export const ACCION_NOT_FOUND =
  'No encontramos esa acción. Puede que se haya eliminado; actualiza la página.';
export const ACCION_CAMBIO_CONCURRENTE =
  'Otra persona actualizó esta acción al mismo tiempo. Actualiza la página y revisa su estado.';
export const RESPONSABLE_INVALIDO =
  'El responsable elegido no existe o está inactivo. Elige otro colaborador.';

const sinPermiso = (message: string) => new ReglaNegocioError('SIN_PERMISO', message);

type Tx = Prisma.TransactionClient;

/** `YYYY-MM-DD` → value for a Postgres DATE column. */
const toDateColumn = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

/**
 * Action plan lifecycle. Every change runs in a transaction together with its history entry,
 * and state changes use compare-and-set so two people cannot move the same action at once.
 */
@Injectable()
export class AccionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
  ) {}

  /** Clock injection point for tests. */
  protected now(): Date {
    return new Date();
  }

  // ------------------------------------------------------------------ assign

  async asignar(hallazgoId: string, input: AsignarAccionInput, actor: Actor): Promise<AccionDto> {
    if (!puedeAsignarAcciones(actor)) {
      throw sinPermiso('Solo un profesional SST puede asignar acciones.');
    }
    const id = await this.prisma.$transaction((tx) =>
      this.asignarEnTx(tx, hallazgoId, input, actor),
    );
    return this.getDto(id);
  }

  private async asignarEnTx(
    tx: Tx,
    hallazgoId: string,
    input: AsignarAccionInput,
    actor: Actor,
  ): Promise<string> {
    const hallazgo = await tx.hallazgo.findFirst({
      where: { id: hallazgoId, deletedAt: null },
      include: { acciones: { where: { deletedAt: null }, select: { estado: true, numero: true } } },
    });
    if (!hallazgo) throw new NotFoundException(HALLAZGO_NOT_FOUND);
    assertPuedeAsignarAccion({ hallazgoEstado: hallazgo.estado, acciones: hallazgo.acciones });
    assertFechaLimiteValida(input.fechaLimite, this.now());

    const responsable = await tx.user.findFirst({
      where: { id: input.responsableId, activo: true, deletedAt: null },
      select: { id: true, nombre: true },
    });
    if (!responsable) throw new BadRequestException(RESPONSABLE_INVALIDO);

    const numero = Math.max(0, ...hallazgo.acciones.map((a) => a.numero)) + 1;
    const accion = await tx.accion.create({
      data: {
        hallazgoId,
        numero,
        descripcion: input.descripcion,
        responsableId: responsable.id,
        fechaLimite: toDateColumn(input.fechaLimite),
        createdById: actor.id,
      },
    });
    await tx.hallazgo.update({ where: { id: hallazgoId }, data: { estado: 'EN_GESTION' } });

    await this.historial.record(
      {
        entidad: 'ACCION',
        entidadId: accion.id,
        hallazgoId,
        accionId: accion.id,
        tipo: 'ACCION_ASIGNADA',
        estadoNuevo: 'PENDIENTE',
        userId: actor.id,
        datos: { numero, responsableId: responsable.id, fechaLimite: input.fechaLimite },
      },
      tx,
    );
    if (hallazgo.estado !== 'EN_GESTION') {
      await this.historial.record(
        {
          entidad: 'HALLAZGO',
          entidadId: hallazgoId,
          hallazgoId,
          tipo: 'ESTADO_CAMBIADO',
          estadoAnterior: hallazgo.estado,
          estadoNuevo: 'EN_GESTION',
          userId: actor.id,
        },
        tx,
      );
    }
    await tx.alerta.create({
      data: {
        userId: responsable.id,
        tipo: 'ACCION_ASIGNADA',
        accionId: accion.id,
        titulo: 'Tienes una acción asignada',
        mensaje: `Revisa la acción y regístrala antes del ${input.fechaLimite}.`,
      },
    });
    return accion.id;
  }

  // ---------------------------------------------------------------- progress

  async registrarAvance(id: string, input: RegistrarAvanceInput, actor: Actor): Promise<AccionDto> {
    await this.prisma.$transaction(async (tx) => {
      const accion = await this.findForUpdate(tx, id);
      this.assertGestion(actor, accion);
      assertTransition(accion.estado, 'REGISTRAR_AVANCE');
      await this.cambiarEstado(tx, accion, 'EN_PROCESO', { avance: input.avance });
      await this.historial.record(
        {
          entidad: 'ACCION',
          entidadId: id,
          hallazgoId: accion.hallazgoId,
          accionId: id,
          tipo: 'AVANCE_REGISTRADO',
          estadoAnterior: accion.estado,
          estadoNuevo: 'EN_PROCESO',
          comentario: input.avance,
          userId: actor.id,
        },
        tx,
      );
    });
    return this.getDto(id);
  }

  // ----------------------------------------------------------------- execute

  /** Rule: requires a description of what was done and at least one evidence already attached. */
  async ejecutar(id: string, input: EjecutarAccionInput, actor: Actor): Promise<AccionDto> {
    await this.prisma.$transaction(async (tx) => {
      const accion = await this.findForUpdate(tx, id);
      this.assertGestion(actor, accion);
      const evidencias = await tx.evidencia.count({ where: { accionId: id, deletedAt: null } });
      assertPuedeEjecutar({
        estado: accion.estado,
        descripcionEjecucion: input.descripcionEjecucion,
        evidencias,
      });

      const ahora = this.now();
      const aTiempo = ejecutadaATiempo(ahora, fechaDeColumnaDate(accion.fechaLimite));
      await this.cambiarEstado(tx, accion, 'EJECUTADA', {
        descripcionEjecucion: input.descripcionEjecucion,
        ejecutadaAt: ahora,
        ejecutadaPorId: actor.id,
        aTiempo,
      });
      await this.historial.record(
        {
          entidad: 'ACCION',
          entidadId: id,
          hallazgoId: accion.hallazgoId,
          accionId: id,
          tipo: 'ACCION_EJECUTADA',
          estadoAnterior: accion.estado,
          estadoNuevo: 'EJECUTADA',
          comentario: input.descripcionEjecucion,
          userId: actor.id,
          datos: { aTiempo, evidencias },
        },
        tx,
      );

      // Notify every SST professional allowed to verify (never the executor or the responsible person).
      const verificadores = await tx.user.findMany({
        where: { role: { in: [...ROLES_GESTION_SST] }, activo: true, deletedAt: null },
        select: { id: true },
      });
      const destinatarios = verificadores.filter((v) =>
        esVerificadorPermitido({
          verificadorId: v.id,
          ejecutadaPorId: actor.id,
          responsableId: accion.responsableId,
        }),
      );
      if (destinatarios.length > 0) {
        await tx.alerta.createMany({
          data: destinatarios.map((d) => ({
            userId: d.id,
            tipo: 'VERIFICACION_PENDIENTE' as const,
            accionId: id,
            titulo: 'Acción lista para verificar',
            mensaje: 'Revisa la evidencia y verifica la eficacia de la acción.',
          })),
        });
      }
    });
    return this.getDto(id);
  }

  // ------------------------------------------------------------------ verify

  async iniciarVerificacion(id: string, actor: Actor): Promise<AccionDto> {
    await this.prisma.$transaction(async (tx) => {
      const accion = await this.findForUpdate(tx, id);
      this.assertVerificador(actor, accion);
      assertTransition(accion.estado, 'INICIAR_VERIFICACION');
      await this.cambiarEstado(tx, accion, 'EN_VERIFICACION', { verificadaPorId: actor.id });
      await this.historial.record(
        {
          entidad: 'ACCION',
          entidadId: id,
          hallazgoId: accion.hallazgoId,
          accionId: id,
          tipo: 'VERIFICACION_INICIADA',
          estadoAnterior: accion.estado,
          estadoNuevo: 'EN_VERIFICACION',
          userId: actor.id,
        },
        tx,
      );
    });
    return this.getDto(id);
  }

  /**
   * Effective → the finding closes (and legal evidence is linked to the requirement for the next audit).
   * Not effective → the finding goes back to planning; the old action stays in the history and a new
   * one can be assigned in the same step.
   */
  async verificar(id: string, input: VerificarEficaciaInput, actor: Actor): Promise<AccionDto> {
    if (!ROLES_GESTION_SST.includes(actor.role)) {
      throw sinPermiso('Solo un profesional SST puede verificar la eficacia de una acción.');
    }
    await this.prisma.$transaction(async (tx) => {
      const accion = await this.findForUpdate(tx, id);
      assertPuedeVerificar({
        estado: accion.estado,
        verificadorId: actor.id,
        ejecutadaPorId: accion.ejecutadaPorId,
        responsableId: accion.responsableId,
        eficaz: input.eficaz,
        comentario: input.comentario,
      });

      const ahora = this.now();
      const nuevoEstado: AccionEstado = input.eficaz ? 'EFICAZ' : 'NO_EFICAZ';
      await this.cambiarEstado(tx, accion, nuevoEstado, {
        eficaz: input.eficaz,
        verificadaAt: ahora,
        verificadaPorId: actor.id,
        comentarioVerificacion: input.comentario ?? null,
      });
      await this.historial.record(
        {
          entidad: 'ACCION',
          entidadId: id,
          hallazgoId: accion.hallazgoId,
          accionId: id,
          tipo: 'EFICACIA_VERIFICADA',
          estadoAnterior: accion.estado,
          estadoNuevo: nuevoEstado,
          comentario: input.comentario ?? null,
          userId: actor.id,
          datos: { eficaz: input.eficaz },
        },
        tx,
      );

      const hallazgo = accion.hallazgo;
      const hallazgoEstado = input.eficaz ? 'CERRADO' : 'ABIERTO';
      await tx.hallazgo.update({
        where: { id: hallazgo.id },
        data: input.eficaz
          ? { estado: 'CERRADO', closedAt: ahora, closedById: actor.id }
          : { estado: 'ABIERTO' },
      });
      await this.historial.record(
        {
          entidad: 'HALLAZGO',
          entidadId: hallazgo.id,
          hallazgoId: hallazgo.id,
          tipo: input.eficaz ? 'HALLAZGO_CERRADO' : 'ESTADO_CAMBIADO',
          estadoAnterior: hallazgo.estado,
          estadoNuevo: hallazgoEstado,
          userId: actor.id,
        },
        tx,
      );

      if (input.eficaz && hallazgo.tipoFormato === 'AUDITORIA_LEGAL') {
        // Rule: evidence that closes a legal finding supports the requirement in the next audit.
        await tx.evidencia.updateMany({
          where: { accionId: id, deletedAt: null },
          data: { requisitoClave: hallazgo.item.clave },
        });
      }

      if (!input.eficaz && input.nuevaAccion) {
        await this.asignarEnTx(tx, hallazgo.id, input.nuevaAccion, actor);
      }
    });
    return this.getDto(id);
  }

  // ----------------------------------------------------------------- queries

  async misAcciones(actor: Actor): Promise<AccionDto[]> {
    const rows = await this.prisma.accion.findMany({
      where: { responsableId: actor.id, deletedAt: null },
      include: accionInclude,
      orderBy: [{ fechaLimite: 'asc' }, { numero: 'asc' }],
    });
    return rows.map((r) => toAccionDto(r, this.now()));
  }

  async getDto(id: string): Promise<AccionDto> {
    const row = await this.prisma.accion.findFirst({
      where: { id, deletedAt: null },
      include: accionInclude,
    });
    if (!row) throw new NotFoundException(ACCION_NOT_FOUND);
    return toAccionDto(row, this.now());
  }

  // ----------------------------------------------------------------- helpers

  private async findForUpdate(tx: Tx, id: string) {
    const accion = await tx.accion.findFirst({
      where: { id, deletedAt: null },
      include: {
        hallazgo: {
          select: {
            id: true,
            estado: true,
            tipoFormato: true,
            item: { select: { clave: true } },
          },
        },
      },
    });
    if (!accion) throw new NotFoundException(ACCION_NOT_FOUND);
    return accion;
  }

  private assertGestion(actor: Actor, accion: { responsableId: string }): void {
    if (!puedeGestionarAccion(actor, accion)) {
      throw sinPermiso(
        'Esta acción está asignada a otra persona. Solo su responsable o un profesional SST pueden gestionarla.',
      );
    }
  }

  private assertVerificador(
    actor: Actor,
    accion: { responsableId: string; ejecutadaPorId: string | null },
  ): void {
    if (!ROLES_GESTION_SST.includes(actor.role)) {
      throw sinPermiso('Solo un profesional SST puede verificar la eficacia de una acción.');
    }
    if (!esVerificadorPermitido({ verificadorId: actor.id, ...accion })) {
      throw new ReglaNegocioError(
        'VERIFICADOR_ES_EJECUTOR',
        'No puedes verificar una acción que tú ejecutaste o que tienes asignada. Pide a otro profesional SST que verifique su eficacia.',
      );
    }
  }

  /** Compare-and-set on the state so concurrent changes fail instead of overwriting each other. */
  private async cambiarEstado(
    tx: Tx,
    accion: { id: string; estado: AccionEstado },
    estado: AccionEstado,
    data: Prisma.AccionUncheckedUpdateManyInput,
  ): Promise<void> {
    const result = await tx.accion.updateMany({
      where: { id: accion.id, estado: accion.estado },
      data: { ...data, estado },
    });
    if (result.count === 0) throw new ConflictException(ACCION_CAMBIO_CONCURRENTE);
  }
}
