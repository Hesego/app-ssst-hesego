import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  assertVersionEditable,
  assertVersionPublicable,
  normalizarNombreNorma,
  puedeValidarNormas,
  type ActualizarCriterioInput,
  type ActualizarVersionInput,
  type BloqueInput,
  type CrearBorradorInput,
  type CrearFormatoInput,
  type CriterioInput,
  type FormatoDto,
  type NormaDto,
  type Role,
  type ValidarNormaInput,
  type VersionDetalleDto,
} from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  normaSelect,
  toNormaDto,
  toVersionDetalle,
  toVersionResumen,
  versionDetalleInclude,
} from './mappers';

export const FORMATO_NOT_FOUND = 'No encontramos ese formato. Actualiza la página.';
export const VERSION_NOT_FOUND =
  'No encontramos esa versión. Puede que el borrador se haya descartado.';
export const BLOQUE_NOT_FOUND =
  'No encontramos ese bloque. Puede que se haya eliminado; actualiza la página.';
export const CRITERIO_NOT_FOUND =
  'No encontramos ese criterio. Puede que se haya eliminado; actualiza la página.';
export const NORMA_NOT_FOUND = 'No encontramos esa norma. Actualiza la página.';
export const SIN_PERMISO_VALIDAR_NORMAS =
  'No tienes permiso para validar normas. Pídele al administrador que te lo active.';
export const NORMA_SIN_VALIDACION =
  'Esta norma no se validó desde la aplicación, así que no hay validación que quitar.';
export const BORRADOR_EXISTENTE =
  'Este formato ya tiene un borrador en edición. Continúa con ese borrador o descártalo antes de crear otro.';
export const CODIGO_FORMATO_EXISTENTE = 'Ya existe un formato con ese código. Usa otro código.';
export const SIN_VERSION_BASE =
  'Este formato no tiene una versión para copiar. Crea el borrador desde cero.';
export const ORDEN_INCOMPLETO =
  'El nuevo orden debe incluir todos los elementos del grupo, sin repetir. Actualiza la página e intenta de nuevo.';

/** Default note for norms typed by users: legal must confirm them. */
export const NOTA_NORMA_NUEVA = 'Agregada desde la aplicación. Pendiente de validación jurídica.';

type Tx = Prisma.TransactionClient;

/**
 * Official checklist versions. Only drafts are editable; publishing archives the previous version.
 * Every change is recorded in the append-only history (entidad CATALOGO, entidadId = version).
 * Deletions are soft (deletedAt). Published versions are also protected by DB triggers.
 */
@Injectable()
export class CatalogoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
  ) {}

  // ------------------------------------------------------------------ read

  async listFormatos(): Promise<FormatoDto[]> {
    const formatos = await this.prisma.formato.findMany({
      orderBy: { codigo: 'asc' },
      include: {
        versiones: {
          where: { deletedAt: null },
          orderBy: { version: 'desc' },
          include: {
            bloques: {
              where: { deletedAt: null },
              select: {
                _count: { select: { items: { where: { deletedAt: null, ejecucionId: null } } } },
              },
            },
          },
        },
      },
    });
    return formatos.map((f) => ({
      id: f.id,
      codigo: f.codigo,
      nombre: f.nombre,
      tipo: f.tipo,
      versiones: f.versiones.map((v) =>
        toVersionResumen(
          v,
          v.bloques.length,
          v.bloques.reduce((n, b) => n + b._count.items, 0),
        ),
      ),
    }));
  }

  async getVersion(id: string): Promise<VersionDetalleDto> {
    const version = await this.prisma.formatoVersion.findFirst({
      where: { id, deletedAt: null },
      include: versionDetalleInclude,
    });
    if (!version) throw new NotFoundException(VERSION_NOT_FOUND);
    return toVersionDetalle(version);
  }

  async listNormas(): Promise<NormaDto[]> {
    const normas = await this.prisma.norma.findMany({
      orderBy: { nombre: 'asc' },
      select: normaSelect,
    });
    return normas.map(toNormaDto);
  }

  // ---------------------------------------------------------------- formats

  async crearFormato(input: CrearFormatoInput, actorId: string): Promise<VersionDetalleDto> {
    const existing = await this.prisma.formato.findUnique({ where: { codigo: input.codigo } });
    if (existing) throw new ConflictException(CODIGO_FORMATO_EXISTENTE);
    const versionId = await this.prisma.$transaction(async (tx) => {
      const formato = await tx.formato.create({ data: input });
      const version = await tx.formatoVersion.create({
        data: { formatoId: formato.id, version: 1, estado: 'BORRADOR' },
      });
      await this.log(tx, version.id, 'FORMATO_CREADO', actorId, { codigo: input.codigo });
      return version.id;
    });
    return this.getVersion(versionId);
  }

  // ---------------------------------------------------------------- versions

  /** Creates a draft copying the current version (or the one given), keeping stable keys. */
  async crearBorrador(
    formatoId: string,
    input: CrearBorradorInput,
    actorId: string,
  ): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(
      async (tx) => {
        const formato = await tx.formato.findUnique({
          where: { id: formatoId },
          include: { versiones: { where: { deletedAt: null }, orderBy: { version: 'desc' } } },
        });
        if (!formato) throw new NotFoundException(FORMATO_NOT_FOUND);
        if (formato.versiones.some((v) => v.estado === 'BORRADOR')) {
          throw new ConflictException(BORRADOR_EXISTENTE);
        }
        const base = input.desdeVersionId
          ? formato.versiones.find((v) => v.id === input.desdeVersionId)
          : (formato.versiones.find((v) => v.estado === 'VIGENTE') ?? formato.versiones[0]);
        if (!base) throw new BadRequestException(SIN_VERSION_BASE);

        const maxVersion = await tx.formatoVersion.aggregate({
          where: { formatoId },
          _max: { version: true },
        });
        const draft = await tx.formatoVersion.create({
          data: {
            formatoId,
            version: (maxVersion._max.version ?? 0) + 1,
            estado: 'BORRADOR',
            etiqueta: base.etiqueta,
            notas: input.notas ?? null,
          },
        });
        await this.copiarContenido(tx, base.id, draft.id);
        await this.log(tx, draft.id, 'BORRADOR_CREADO', actorId, {
          desdeVersion: base.version,
          desdeVersionId: base.id,
        });
        return draft.id;
      },
      { timeout: 60_000 },
    );
    return this.getVersion(versionId);
  }

  async actualizarVersion(
    id: string,
    input: ActualizarVersionInput,
    actorId: string,
  ): Promise<VersionDetalleDto> {
    await this.prisma.$transaction(async (tx) => {
      await this.findDraft(tx, id);
      await tx.formatoVersion.update({ where: { id }, data: input });
      await this.log(tx, id, 'VERSION_ACTUALIZADA', actorId, input as Prisma.InputJsonObject);
    });
    return this.getVersion(id);
  }

  async descartarBorrador(id: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.findDraft(tx, id);
      await tx.formatoVersion.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.log(tx, id, 'BORRADOR_DESCARTADO', actorId);
    });
  }

  /** Draft → VIGENTE; the previous VIGENTE becomes ARCHIVADA. Executions keep their own version. */
  async publicar(id: string, actorId: string): Promise<VersionDetalleDto> {
    await this.prisma.$transaction(async (tx) => {
      const draft = await this.findDraft(tx, id);
      const bloques = await tx.bloque.findMany({
        where: { versionId: id, deletedAt: null },
        select: {
          titulo: true,
          _count: { select: { items: { where: { deletedAt: null, ejecucionId: null } } } },
        },
      });
      assertVersionPublicable(bloques.map((b) => ({ titulo: b.titulo, items: b._count.items })));

      const vigente = await tx.formatoVersion.findFirst({
        where: { formatoId: draft.formatoId, estado: 'VIGENTE', deletedAt: null },
      });
      if (vigente) {
        await tx.formatoVersion.update({
          where: { id: vigente.id },
          data: { estado: 'ARCHIVADA' },
        });
        await this.log(tx, vigente.id, 'VERSION_ARCHIVADA', actorId, {
          reemplazadaPor: draft.version,
        });
      }
      await tx.formatoVersion.update({
        where: { id },
        data: { estado: 'VIGENTE', vigenteDesde: new Date(), publicadaPorId: actorId },
      });
      await this.log(tx, id, 'VERSION_PUBLICADA', actorId, {
        version: draft.version,
        reemplaza: vigente?.version ?? null,
      });
    });
    return this.getVersion(id);
  }

  // ------------------------------------------------------------------ blocks

  async crearBloque(
    versionId: string,
    input: BloqueInput,
    actorId: string,
  ): Promise<VersionDetalleDto> {
    await this.prisma.$transaction(async (tx) => {
      const version = await this.findDraft(tx, versionId);
      const formato = await tx.formato.findUniqueOrThrow({ where: { id: version.formatoId } });
      const orden = (await tx.bloque.count({ where: { versionId, deletedAt: null } })) + 1;
      const clave = await this.nuevaClaveBloque(tx, version.formatoId, formato.codigo);
      const bloque = await tx.bloque.create({
        data: { versionId, clave, orden, titulo: input.titulo },
      });
      await this.log(tx, versionId, 'BLOQUE_CREADO', actorId, {
        bloqueId: bloque.id,
        clave,
        titulo: input.titulo,
      });
    });
    return this.getVersion(versionId);
  }

  async actualizarBloque(
    id: string,
    input: BloqueInput,
    actorId: string,
  ): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(async (tx) => {
      const bloque = await this.findBloqueEnBorrador(tx, id);
      await tx.bloque.update({ where: { id }, data: { titulo: input.titulo } });
      await this.log(tx, bloque.versionId, 'BLOQUE_ACTUALIZADO', actorId, {
        bloqueId: id,
        antes: bloque.titulo,
        despues: input.titulo,
      });
      return bloque.versionId;
    });
    return this.getVersion(versionId);
  }

  async eliminarBloque(id: string, actorId: string): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(async (tx) => {
      const bloque = await this.findBloqueEnBorrador(tx, id);
      const ahora = new Date();
      await tx.item.updateMany({
        where: { bloqueId: id, deletedAt: null },
        data: { deletedAt: ahora },
      });
      await tx.bloque.update({ where: { id }, data: { deletedAt: ahora } });
      await this.renumerarBloques(tx, bloque.versionId);
      await this.log(tx, bloque.versionId, 'BLOQUE_ELIMINADO', actorId, {
        bloqueId: id,
        titulo: bloque.titulo,
      });
      return bloque.versionId;
    });
    return this.getVersion(versionId);
  }

  async ordenarBloques(
    versionId: string,
    ids: string[],
    actorId: string,
  ): Promise<VersionDetalleDto> {
    await this.prisma.$transaction(async (tx) => {
      await this.findDraft(tx, versionId);
      const actuales = await tx.bloque.findMany({
        where: { versionId, deletedAt: null },
        select: { id: true },
      });
      assertMismoConjunto(
        actuales.map((b) => b.id),
        ids,
      );
      for (const [index, id] of ids.entries()) {
        await tx.bloque.update({ where: { id }, data: { orden: index + 1 } });
      }
      await this.log(tx, versionId, 'BLOQUES_REORDENADOS', actorId, { ids });
    });
    return this.getVersion(versionId);
  }

  // ---------------------------------------------------------------- criteria

  async crearCriterio(
    bloqueId: string,
    input: CriterioInput,
    actorId: string,
  ): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(async (tx) => {
      const bloque = await this.findBloqueEnBorrador(tx, bloqueId);
      const orden =
        (await tx.item.count({ where: { bloqueId, deletedAt: null, ejecucionId: null } })) + 1;
      const clave = await this.nuevaClaveItem(tx, bloqueId, `${bloque.clave}-N`);
      const item = await tx.item.create({
        data: {
          bloqueId,
          clave,
          orden,
          texto: input.texto,
          evidenciasEsperadas: input.evidenciasEsperadas,
          esAbierto: input.esAbierto,
          requiereValidacionJuridica: input.requiereValidacionJuridica,
          notaValidacion: input.notaValidacion,
        },
      });
      await this.asignarNormas(tx, item.id, input.normas);
      await this.log(tx, bloque.versionId, 'CRITERIO_CREADO', actorId, {
        itemId: item.id,
        clave,
        texto: input.texto,
        normas: input.normas,
      });
      return bloque.versionId;
    });
    return this.getVersion(versionId);
  }

  async actualizarCriterio(
    id: string,
    input: ActualizarCriterioInput,
    actorId: string,
  ): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(async (tx) => {
      const item = await this.findItemEnBorrador(tx, id);
      const { normas, bloqueId, ...campos } = input;
      const data: Prisma.ItemUncheckedUpdateInput = { ...campos };

      if (bloqueId && bloqueId !== item.bloqueId) {
        const destino = await this.findBloqueEnBorrador(tx, bloqueId);
        if (destino.versionId !== item.bloque.versionId) {
          throw new BadRequestException(
            'Solo puedes mover el criterio a otro bloque del mismo borrador.',
          );
        }
        data.bloqueId = bloqueId;
        data.orden =
          (await tx.item.count({ where: { bloqueId, deletedAt: null, ejecucionId: null } })) + 1;
      }
      await tx.item.update({ where: { id }, data });
      if (bloqueId && bloqueId !== item.bloqueId) await this.renumerarItems(tx, item.bloqueId);
      if (normas) {
        await tx.itemNorma.deleteMany({ where: { itemId: id } });
        await this.asignarNormas(tx, id, normas);
      }
      await this.log(tx, item.bloque.versionId, 'CRITERIO_ACTUALIZADO', actorId, {
        itemId: id,
        clave: item.clave,
        antes: { texto: item.texto, bloqueId: item.bloqueId },
        cambios: input as Prisma.InputJsonObject,
      });
      return item.bloque.versionId;
    });
    return this.getVersion(versionId);
  }

  async eliminarCriterio(id: string, actorId: string): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(async (tx) => {
      const item = await this.findItemEnBorrador(tx, id);
      await tx.item.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.renumerarItems(tx, item.bloqueId);
      await this.log(tx, item.bloque.versionId, 'CRITERIO_ELIMINADO', actorId, {
        itemId: id,
        clave: item.clave,
        texto: item.texto,
      });
      return item.bloque.versionId;
    });
    return this.getVersion(versionId);
  }

  async ordenarCriterios(
    bloqueId: string,
    ids: string[],
    actorId: string,
  ): Promise<VersionDetalleDto> {
    const versionId = await this.prisma.$transaction(async (tx) => {
      const bloque = await this.findBloqueEnBorrador(tx, bloqueId);
      const actuales = await tx.item.findMany({
        where: { bloqueId, deletedAt: null, ejecucionId: null },
        select: { id: true },
      });
      assertMismoConjunto(
        actuales.map((i) => i.id),
        ids,
      );
      for (const [index, id] of ids.entries()) {
        await tx.item.update({ where: { id }, data: { orden: index + 1 } });
      }
      await this.log(tx, bloque.versionId, 'CRITERIOS_REORDENADOS', actorId, { bloqueId, ids });
      return bloque.versionId;
    });
    return this.getVersion(versionId);
  }

  // ------------------------------------------------------------------- norms

  /**
   * Confirms (`validada: true`) or withdraws (`false`) the legal validation of a norm. Only for
   * administrators and the auditors they granted the privilege to. Who and when are kept on the
   * norm and in the history. Asking for the state the norm already has changes nothing.
   */
  async validarNorma(
    id: string,
    input: ValidarNormaInput,
    actor: { id: string; role: Role; puedeValidarNormas: boolean },
  ): Promise<NormaDto> {
    if (!puedeValidarNormas(actor)) throw new ForbiddenException(SIN_PERMISO_VALIDAR_NORMAS);
    return this.prisma.$transaction(async (tx) => {
      const norma = await tx.norma.findUnique({ where: { id }, select: normaSelect });
      if (!norma) throw new NotFoundException(NORMA_NOT_FOUND);

      // Already in the requested state (e.g. someone else just did it): nothing to change.
      if (input.validada !== norma.requiereValidacionJuridica) return toNormaDto(norma);
      // Only a validation made from the app can be withdrawn; norms that never needed one stay.
      if (!input.validada && !norma.validadaAt) throw new ConflictException(NORMA_SIN_VALIDACION);

      const updated = await tx.norma.update({
        where: { id },
        data: input.validada
          ? { requiereValidacionJuridica: false, validadaAt: new Date(), validadaPorId: actor.id }
          : { requiereValidacionJuridica: true, validadaAt: null, validadaPorId: null },
        select: normaSelect,
      });
      await this.historial.record(
        {
          entidad: 'CATALOGO',
          entidadId: id,
          tipo: input.validada ? 'NORMA_VALIDADA' : 'NORMA_VALIDACION_RETIRADA',
          estadoAnterior: input.validada ? 'POR_VALIDAR' : 'VALIDADA',
          estadoNuevo: input.validada ? 'VALIDADA' : 'POR_VALIDAR',
          userId: actor.id,
          datos: { nombre: norma.nombre },
        },
        tx,
      );
      return toNormaDto(updated);
    });
  }

  // ----------------------------------------------------------------- helpers

  /** Attaches norms by name, creating unknown ones flagged for legal validation. */
  async asignarNormas(tx: Tx, itemId: string, nombres: string[]): Promise<void> {
    for (const raw of nombres) {
      const nombre = normalizarNombreNorma(raw);
      const norma = await tx.norma.upsert({
        where: { nombre },
        update: {},
        create: { nombre, requiereValidacionJuridica: true, notaValidacion: NOTA_NORMA_NUEVA },
      });
      await tx.itemNorma.create({ data: { itemId, normaId: norma.id } });
    }
  }

  async nuevaClaveItem(tx: Tx, bloqueId: string, prefijo: string): Promise<string> {
    let n = (await tx.item.count({ where: { bloqueId } })) + 1;
    for (;;) {
      const clave = `${prefijo}${String(n).padStart(2, '0')}`;
      const usada = await tx.item.findFirst({ where: { bloqueId, clave }, select: { id: true } });
      if (!usada) return clave;
      n++;
    }
  }

  private async nuevaClaveBloque(tx: Tx, formatoId: string, codigo: string): Promise<string> {
    const prefijo = codigo.replace(/[^A-Za-z0-9]+/g, '-').toUpperCase();
    let n = (await tx.bloque.count({ where: { version: { formatoId } } })) + 1;
    for (;;) {
      const clave = `${prefijo}-B${String(n).padStart(2, '0')}`;
      const usada = await tx.bloque.findFirst({
        where: { clave, version: { formatoId } },
        select: { id: true },
      });
      if (!usada) return clave;
      n++;
    }
  }

  private async copiarContenido(
    tx: Tx,
    desdeVersionId: string,
    haciaVersionId: string,
  ): Promise<void> {
    const bloques = await tx.bloque.findMany({
      where: { versionId: desdeVersionId, deletedAt: null },
      orderBy: { orden: 'asc' },
      include: {
        items: {
          where: { deletedAt: null, ejecucionId: null },
          orderBy: { orden: 'asc' },
          include: { normas: { select: { normaId: true } } },
        },
      },
    });
    for (const [bi, bloque] of bloques.entries()) {
      await tx.bloque.create({
        data: {
          versionId: haciaVersionId,
          clave: bloque.clave,
          orden: bi + 1,
          titulo: bloque.titulo,
          items: {
            create: bloque.items.map((item, ii) => ({
              clave: item.clave,
              orden: ii + 1,
              numeroOrigen: item.numeroOrigen,
              texto: item.texto,
              evidenciasEsperadas: item.evidenciasEsperadas,
              esAbierto: item.esAbierto,
              requiereValidacionJuridica: item.requiereValidacionJuridica,
              notaValidacion: item.notaValidacion,
              normas: { create: item.normas.map((n) => ({ normaId: n.normaId })) },
            })),
          },
        },
      });
    }
  }

  private async findDraft(tx: Tx, id: string) {
    const version = await tx.formatoVersion.findFirst({ where: { id, deletedAt: null } });
    if (!version) throw new NotFoundException(VERSION_NOT_FOUND);
    assertVersionEditable(version.estado);
    return version;
  }

  private async findBloqueEnBorrador(tx: Tx, id: string) {
    const bloque = await tx.bloque.findFirst({
      where: { id, deletedAt: null },
      include: { version: { select: { estado: true, deletedAt: true } } },
    });
    if (!bloque || bloque.version.deletedAt) throw new NotFoundException(BLOQUE_NOT_FOUND);
    assertVersionEditable(bloque.version.estado);
    return bloque;
  }

  private async findItemEnBorrador(tx: Tx, id: string) {
    const item = await tx.item.findFirst({
      where: { id, deletedAt: null, ejecucionId: null },
      include: { bloque: { include: { version: { select: { estado: true, deletedAt: true } } } } },
    });
    if (!item || item.bloque.deletedAt || item.bloque.version.deletedAt) {
      throw new NotFoundException(CRITERIO_NOT_FOUND);
    }
    assertVersionEditable(item.bloque.version.estado);
    return item;
  }

  private async renumerarBloques(tx: Tx, versionId: string): Promise<void> {
    const bloques = await tx.bloque.findMany({
      where: { versionId, deletedAt: null },
      orderBy: { orden: 'asc' },
      select: { id: true },
    });
    for (const [index, b] of bloques.entries()) {
      await tx.bloque.update({ where: { id: b.id }, data: { orden: index + 1 } });
    }
  }

  private async renumerarItems(tx: Tx, bloqueId: string): Promise<void> {
    const items = await tx.item.findMany({
      where: { bloqueId, deletedAt: null, ejecucionId: null },
      orderBy: { orden: 'asc' },
      select: { id: true },
    });
    for (const [index, i] of items.entries()) {
      await tx.item.update({ where: { id: i.id }, data: { orden: index + 1 } });
    }
  }

  private log(
    tx: Tx,
    versionId: string,
    tipo: string,
    userId: string,
    datos?: Prisma.InputJsonValue,
  ) {
    return this.historial.record(
      { entidad: 'CATALOGO', entidadId: versionId, tipo, userId, datos },
      tx,
    );
  }
}

function assertMismoConjunto(actuales: string[], nuevos: string[]): void {
  const a = new Set(actuales);
  const b = new Set(nuevos);
  if (a.size !== b.size || nuevos.length !== b.size || [...a].some((id) => !b.has(id))) {
    throw new BadRequestException(ORDEN_INCOMPLETO);
  }
}
