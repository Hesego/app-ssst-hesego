import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateSedeInput, ListQuery, SedeDto, UpdateSedeInput } from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';

export const SEDE_NOT_FOUND =
  'No encontramos esa sede. Puede que se haya eliminado; actualiza la lista.';
export const SEDE_NAME_TAKEN =
  'Ya existe una sede con ese nombre. Usa otro nombre o edita la existente.';
export const SEDE_CON_AREAS =
  'Esta sede todavía tiene áreas activas. Elimina o desactiva sus áreas antes de quitar la sede.';

const sedeInclude = {
  _count: { select: { areas: { where: { deletedAt: null, activo: true } } } },
} satisfies Prisma.SedeInclude;

type SedeRow = Prisma.SedeGetPayload<{ include: typeof sedeInclude }>;

const toDto = (s: SedeRow): SedeDto => ({
  id: s.id,
  nombre: s.nombre,
  descripcion: s.descripcion,
  activo: s.activo,
  areas: s._count.areas,
  createdAt: s.createdAt.toISOString(),
});

@Injectable()
export class SedesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
  ) {}

  async list(query: ListQuery): Promise<SedeDto[]> {
    const sedes = await this.prisma.sede.findMany({
      where: {
        deletedAt: null,
        ...(query.incluirInactivos ? {} : { activo: true }),
        ...(query.q ? { nombre: { contains: query.q, mode: 'insensitive' } } : {}),
      },
      include: sedeInclude,
      orderBy: { nombre: 'asc' },
    });
    return sedes.map(toDto);
  }

  async create(input: CreateSedeInput, actorId: string): Promise<SedeDto> {
    await this.assertNameFree(input.nombre);
    const sede = await this.prisma.sede.create({ data: input, include: sedeInclude });
    await this.historial.record({
      entidad: 'SEDE',
      entidadId: sede.id,
      tipo: 'CREADO',
      userId: actorId,
      datos: { nombre: sede.nombre },
    });
    return toDto(sede);
  }

  async update(id: string, input: UpdateSedeInput, actorId: string): Promise<SedeDto> {
    const current = await this.findActive(id);
    if (input.nombre && input.nombre !== current.nombre)
      await this.assertNameFree(input.nombre, id);
    if (input.activo === false) await this.assertSinAreas(id);
    const sede = await this.prisma.sede.update({
      where: { id },
      data: input,
      include: sedeInclude,
    });
    await this.historial.record({
      entidad: 'SEDE',
      entidadId: id,
      tipo: input.activo === false ? 'DESACTIVADO' : 'ACTUALIZADO',
      userId: actorId,
      datos: input as Prisma.InputJsonObject,
    });
    return toDto(sede);
  }

  /** Soft delete: past audits, findings and areas keep pointing to the site. */
  async remove(id: string, actorId: string): Promise<void> {
    await this.findActive(id);
    await this.assertSinAreas(id);
    await this.prisma.sede.update({
      where: { id },
      data: { deletedAt: new Date(), activo: false },
    });
    await this.historial.record({
      entidad: 'SEDE',
      entidadId: id,
      tipo: 'ELIMINADO',
      userId: actorId,
    });
  }

  private async findActive(id: string) {
    const sede = await this.prisma.sede.findFirst({ where: { id, deletedAt: null } });
    if (!sede) throw new NotFoundException(SEDE_NOT_FOUND);
    return sede;
  }

  /** A site with active areas cannot be deactivated or removed: its areas would be orphaned. */
  private async assertSinAreas(id: string): Promise<void> {
    const areas = await this.prisma.area.count({
      where: { sedeId: id, deletedAt: null, activo: true },
    });
    if (areas > 0) throw new ConflictException(SEDE_CON_AREAS);
  }

  private async assertNameFree(nombre: string, excludingId?: string): Promise<void> {
    const existing = await this.prisma.sede.findFirst({
      where: {
        nombre: { equals: nombre, mode: 'insensitive' },
        ...(excludingId ? { id: { not: excludingId } } : {}),
      },
    });
    if (existing) throw new ConflictException(SEDE_NAME_TAKEN);
  }
}
