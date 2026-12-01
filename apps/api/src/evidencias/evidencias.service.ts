import { createHash, randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ACCION_ESTADOS_ABIERTOS,
  puedeGestionarAccion,
  ReglaNegocioError,
  ROLES_GESTION_SST,
  type Actor,
  type EvidenciaDto,
  type RegistrarEvidenciaInput,
} from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HallazgosService } from '../hallazgos/hallazgos.service';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  STORAGE_SERVICE,
  StorageNotFoundError,
  type StorageService,
} from '../storage/storage.service';
import { detectFileType, processFile, TIPOS_PERMITIDOS_TEXTO } from './file-processing';
import { signEvidenciaUrl } from './signed-url';

export const EVIDENCIA_NOT_FOUND = 'No encontramos esa evidencia. Puede que se haya eliminado.';
export const ARCHIVO_REQUERIDO = 'Adjunta el archivo de la evidencia (foto o documento).';
export const TIPO_NO_PERMITIDO = `Este tipo de archivo no se admite. Adjunta ${TIPOS_PERMITIDOS_TEXTO}.`;
export const ARCHIVO_DANADO =
  'No pudimos leer la imagen; puede estar dañada. Toma la foto de nuevo o adjunta otro archivo.';
export const ACCION_CERRADA_PARA_EVIDENCIA =
  'La acción ya fue marcada como ejecutada, así que no admite más evidencias. Si falta soporte, coméntalo en el hallazgo.';
export const EJECUCION_CERRADA_PARA_EVIDENCIA =
  'Esta auditoría o inspección ya está finalizada y no admite más evidencias.';
export const SIN_PERMISO_EVIDENCIA =
  'No tienes permiso para gestionar evidencias de este registro.';
export const SIN_PERMISO_VER_EVIDENCIA = 'No tienes permiso para ver esta evidencia.';

/** Roles that can see every evidence and manage any execution. */
const ROLES_SUPERVISION: readonly string[] = ['ADMIN', ...ROLES_GESTION_SST];

/** Clock tolerance for the device-provided capture time. */
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export interface UploadedEvidenceFile {
  buffer: Buffer;
  originalname: string;
  size: number;
}

const evidenciaInclude = {
  sede: { select: { id: true, nombre: true } },
  area: { select: { id: true, nombre: true } },
  subidaPor: { select: { id: true, nombre: true } },
} satisfies Prisma.EvidenciaInclude;

type EvidenciaRow = Prisma.EvidenciaGetPayload<{ include: typeof evidenciaInclude }>;

/** Accepted original names keep only safe characters (shown to users, never used as a path). */
const safeName = (name: string) =>
  name
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._()-]/gu, '_')
    .slice(0, 180) || 'evidencia';

const respuestaVisibilidad = {
  ejecucion: { select: { responsableId: true } },
  hallazgo: { select: { id: true, deletedAt: true } },
} as const;

interface RespuestaVisibilidad {
  ejecucion: { responsableId: string };
  hallazgo: { id: string; deletedAt: Date | null } | null;
}

@Injectable()
export class EvidenciasService {
  private readonly logger = new Logger(EvidenciasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
    private readonly hallazgos: HallazgosService,
    private readonly config: ConfigService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  protected now(): Date {
    return new Date();
  }

  toDto(e: EvidenciaRow): EvidenciaDto {
    return {
      id: e.id,
      nombreOriginal: e.nombreOriginal,
      mimeType: e.mimeType,
      tamanoBytes: e.tamanoBytes,
      esImagen: e.mimeType.startsWith('image/'),
      tomadaAt: e.tomadaAt.toISOString(),
      sede: e.sede,
      area: e.area,
      descripcion: e.descripcion,
      accionId: e.accionId,
      respuestaId: e.respuestaId,
      requisitoClave: e.requisitoClave,
      subidaPor: e.subidaPor,
      createdAt: e.createdAt.toISOString(),
      url: signEvidenciaUrl(this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), e.id),
    };
  }

  // ---------------------------------------------------------------- register

  /**
   * "Registrar evidencia". Validates the real file type, compresses photos and stores capture
   * date, time, site and area automatically. Attached to an open action or to an answer of an
   * execution in progress.
   */
  async registrar(
    file: UploadedEvidenceFile | undefined,
    input: RegistrarEvidenciaInput,
    actor: Actor,
  ): Promise<EvidenciaDto> {
    if (!file || file.size === 0) throw new UnprocessableEntityException(ARCHIVO_REQUERIDO);
    const destino = input.accionId
      ? await this.destinoAccion(input.accionId, actor)
      : await this.destinoRespuesta(input.respuestaId!, actor);

    const type = detectFileType(file.buffer, file.originalname);
    if (!type) throw new UnprocessableEntityException(TIPO_NO_PERMITIDO);
    let processed;
    try {
      processed = await processFile(file.buffer, type);
    } catch {
      throw new UnprocessableEntityException(ARCHIVO_DANADO);
    }

    const ahora = this.now();
    const tomadaAt =
      processed.capturedAt ?? this.capturaDelDispositivo(input.capturadaEn, ahora) ?? ahora;
    const key = `${ahora.getUTCFullYear()}/${String(ahora.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${processed.ext}`;
    const sha256 = createHash('sha256').update(processed.content).digest('hex');
    const nombreBase = safeName(file.originalname).replace(/\.[^.]+$/, '');

    await this.storage.put(key, processed.content, processed.mime);
    try {
      const evidencia = await this.prisma.$transaction(async (tx) => {
        const created = await tx.evidencia.create({
          data: {
            storageKey: key,
            nombreOriginal: `${nombreBase}.${processed.ext}`,
            mimeType: processed.mime,
            tamanoBytes: processed.content.length,
            sha256,
            tomadaAt,
            sedeId: destino.sedeId,
            areaId: destino.areaId,
            descripcion: input.descripcion ?? null,
            accionId: input.accionId ?? null,
            respuestaId: input.respuestaId ?? null,
            subidaPorId: actor.id,
          },
          include: evidenciaInclude,
        });
        await this.historial.record(
          {
            entidad: 'EVIDENCIA',
            entidadId: created.id,
            hallazgoId: destino.hallazgoId,
            accionId: input.accionId ?? null,
            tipo: 'EVIDENCIA_AGREGADA',
            userId: actor.id,
            datos: {
              nombre: created.nombreOriginal,
              mimeType: processed.mime,
              tamanoBytes: processed.content.length,
              comprimida: processed.compressed,
              respuestaId: input.respuestaId ?? null,
            },
          },
          tx,
        );
        return created;
      });
      return this.toDto(evidencia);
    } catch (error) {
      // The file stays in storage (files are never deleted); log it so it can be traced.
      this.logger.error(`Evidence stored as ${key} but the database insert failed`);
      throw error;
    }
  }

  private capturaDelDispositivo(value: string | undefined, ahora: Date): Date | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || date.getTime() > ahora.getTime() + MAX_FUTURE_SKEW_MS)
      return null;
    return date;
  }

  private async destinoAccion(accionId: string, actor: Actor) {
    const accion = await this.prisma.accion.findFirst({
      where: { id: accionId, deletedAt: null },
      select: {
        estado: true,
        responsableId: true,
        hallazgoId: true,
        hallazgo: { select: { sedeId: true, areaId: true } },
      },
    });
    if (!accion) throw new NotFoundException('No encontramos esa acción. Actualiza la página.');
    if (!puedeGestionarAccion(actor, accion)) throw new ForbiddenException(SIN_PERMISO_EVIDENCIA);
    if (!ACCION_ESTADOS_ABIERTOS.includes(accion.estado)) {
      throw new ReglaNegocioError('TRANSICION_INVALIDA', ACCION_CERRADA_PARA_EVIDENCIA);
    }
    return {
      sedeId: accion.hallazgo.sedeId,
      areaId: accion.hallazgo.areaId,
      hallazgoId: accion.hallazgoId,
    };
  }

  private async destinoRespuesta(respuestaId: string, actor: Actor) {
    const respuesta = await this.prisma.respuesta.findUnique({
      where: { id: respuestaId },
      select: {
        hallazgo: { select: { id: true } },
        ejecucion: {
          select: {
            estado: true,
            sedeId: true,
            areaId: true,
            responsableId: true,
            deletedAt: true,
          },
        },
      },
    });
    if (!respuesta || respuesta.ejecucion.deletedAt) {
      throw new NotFoundException('No encontramos esa respuesta. Actualiza la página.');
    }
    if (!this.puedeGestionarEjecucion(actor, respuesta.ejecucion.responsableId)) {
      throw new ForbiddenException(SIN_PERMISO_EVIDENCIA);
    }
    if (respuesta.ejecucion.estado !== 'EN_CURSO') {
      throw new ReglaNegocioError('TRANSICION_INVALIDA', EJECUCION_CERRADA_PARA_EVIDENCIA);
    }
    return {
      sedeId: respuesta.ejecucion.sedeId,
      areaId: respuesta.ejecucion.areaId,
      hallazgoId: respuesta.hallazgo?.id ?? null,
    };
  }

  private puedeGestionarEjecucion(actor: Actor, responsableId: string): boolean {
    return actor.id === responsableId || ROLES_SUPERVISION.includes(actor.role);
  }

  // -------------------------------------------------------------------- read

  async listarPorAccion(accionId: string, actor: Actor): Promise<EvidenciaDto[]> {
    const accion = await this.prisma.accion.findFirst({
      where: { id: accionId, deletedAt: null },
      select: { hallazgoId: true },
    });
    if (!accion) throw new NotFoundException('No encontramos esa acción. Actualiza la página.');
    await this.hallazgos.assertPuedeVer(accion.hallazgoId, actor);
    const rows = await this.prisma.evidencia.findMany({
      where: { accionId, deletedAt: null },
      include: evidenciaInclude,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async listarPorRespuesta(respuestaId: string, actor: Actor): Promise<EvidenciaDto[]> {
    const respuesta = await this.prisma.respuesta.findUnique({
      where: { id: respuestaId },
      select: respuestaVisibilidad,
    });
    if (!respuesta)
      throw new NotFoundException('No encontramos esa respuesta. Actualiza la página.');
    await this.assertPuedeVerRespuesta(respuesta, actor);
    const rows = await this.prisma.evidencia.findMany({
      where: { respuestaId, deletedAt: null },
      include: evidenciaInclude,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  /** Evidence that closed findings of a legal requirement (support for the next audit). */
  async listarPorRequisito(clave: string, actor: Actor): Promise<EvidenciaDto[]> {
    if (!ROLES_SUPERVISION.includes(actor.role))
      throw new ForbiddenException(SIN_PERMISO_VER_EVIDENCIA);
    const rows = await this.prisma.evidencia.findMany({
      where: { requisitoClave: clave, deletedAt: null },
      include: evidenciaInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  /** Opens the file. `actor` is null when access comes from a valid signed URL. */
  async abrir(
    id: string,
    actor: Actor | null,
  ): Promise<{ stream: Readable; mimeType: string; nombre: string; tamano: number }> {
    const evidencia = await this.prisma.evidencia.findFirst({
      where: { id, deletedAt: null },
      include: {
        accion: { select: { hallazgoId: true } },
        respuesta: { select: respuestaVisibilidad },
      },
    });
    if (!evidencia) throw new NotFoundException(EVIDENCIA_NOT_FOUND);
    if (actor) await this.assertPuedeVer(evidencia, actor);
    try {
      const stream = await this.storage.read(evidencia.storageKey);
      return {
        stream,
        mimeType: evidencia.mimeType,
        nombre: evidencia.nombreOriginal,
        tamano: evidencia.tamanoBytes,
      };
    } catch (error) {
      if (error instanceof StorageNotFoundError) {
        this.logger.error(`Evidence ${id} points to a missing file (${evidencia.storageKey})`);
        throw new NotFoundException(
          'El archivo de esta evidencia no está disponible. Avisa al administrador.',
        );
      }
      throw error;
    }
  }

  private async assertPuedeVer(
    evidencia: {
      subidaPorId: string;
      accion: { hallazgoId: string } | null;
      respuesta: RespuestaVisibilidad | null;
    },
    actor: Actor,
  ): Promise<void> {
    if (ROLES_SUPERVISION.includes(actor.role) || evidencia.subidaPorId === actor.id) return;
    if (evidencia.accion) return this.hallazgos.assertPuedeVer(evidencia.accion.hallazgoId, actor);
    if (evidencia.respuesta) return this.assertPuedeVerRespuesta(evidencia.respuesta, actor);
    throw new ForbiddenException(SIN_PERMISO_VER_EVIDENCIA);
  }

  /**
   * Answer evidence is visible to whoever runs the execution and to whoever can see the finding
   * it created (the responsible person needs the photo of the condition to fix it).
   */
  private async assertPuedeVerRespuesta(respuesta: RespuestaVisibilidad, actor: Actor) {
    if (this.puedeGestionarEjecucion(actor, respuesta.ejecucion.responsableId)) return;
    if (respuesta.hallazgo && !respuesta.hallazgo.deletedAt) {
      return this.hallazgos.assertPuedeVer(respuesta.hallazgo.id, actor);
    }
    throw new ForbiddenException(SIN_PERMISO_VER_EVIDENCIA);
  }

  // ------------------------------------------------------------------ remove

  /** Soft delete: the file and the row stay; the evidence stops counting and showing. */
  async eliminar(id: string, actor: Actor): Promise<void> {
    const evidencia = await this.prisma.evidencia.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, nombreOriginal: true, accionId: true, respuestaId: true },
    });
    if (!evidencia) throw new NotFoundException(EVIDENCIA_NOT_FOUND);
    const destino = evidencia.accionId
      ? await this.destinoAccion(evidencia.accionId, actor)
      : await this.destinoRespuesta(evidencia.respuestaId!, actor);

    await this.prisma.$transaction(async (tx) => {
      await tx.evidencia.update({ where: { id }, data: { deletedAt: this.now() } });
      await this.historial.record(
        {
          entidad: 'EVIDENCIA',
          entidadId: id,
          hallazgoId: destino.hallazgoId,
          accionId: evidencia.accionId,
          tipo: 'EVIDENCIA_ELIMINADA',
          userId: actor.id,
          datos: { nombre: evidencia.nombreOriginal },
        },
        tx,
      );
    });
  }
}
