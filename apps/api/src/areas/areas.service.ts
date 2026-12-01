import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AreaDto, CreateAreaInput, ListAreasQuery, UpdateAreaInput } from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertUbicacion } from '../sedes/ubicacion';

export const AREA_NOT_FOUND =
  'No encontramos esa área. Puede que se haya eliminado; actualiza la lista.';
export const AREA_NAME_TAKEN =
  'Esta sede ya tiene un área con ese nombre. Usa otro nombre o edita la existente.';

const areaInclude = { sede: { select: { id: true, nombre: true } } } satisfies Prisma.AreaInclude;

type AreaRow = Prisma.AreaGetPayload<{ include: typeof areaInclude }>;

const toDto = (a: AreaRow): AreaDto => ({
  id: a.id,
  nombre: a.nombre,
  sede: a.sede,
  descripcion: a.descripcion,
  activo: a.activo,
  createdAt: a.createdAt.toISOString(),
});

@Injectable()
export class AreasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
  ) {}

  async list(query: ListAreasQuery): Promise<AreaDto[]> {
    const areas = await this.prisma.area.findMany({
      where: {
        deletedAt: null,
        sede: { deletedAt: null, ...(query.incluirInactivos ? {} : { activo: true }) },
        ...(query.sedeId ? { sedeId: query.sedeId } : {}),
        ...(query.incluirInactivos ? {} : { activo: true }),
        ...(query.q ? { nombre: { contains: query.q, mode: 'insensitive' } } : {}),
      },
      include: areaInclude,
      orderBy: [{ sede: { nombre: 'asc' } }, { nombre: 'asc' }],
    });
    return areas.map(toDto);
  }

  async create(input: CreateAreaInput, actorId: string): Promise<AreaDto> {
    await assertUbicacion(this.prisma, input.sedeId);
    await this.assertNameFree(input.sedeId, input.nombre);
    const area = await this.prisma.area.create({ data: input, include: areaInclude });
    await this.historial.record({
      entidad: 'AREA',
      entidadId: area.id,
      tipo: 'CREADO',
      userId: actorId,
      datos: { nombre: area.nombre, sedeId: area.sedeId },
    });
    return toDto(area);
  }

  /** The site of an area never changes (also enforced by a database trigger). */
  async update(id: string, input: UpdateAreaInput, actorId: string): Promise<AreaDto> {
    const current = await this.findActive(id);
    if (input.nombre && input.nombre !== current.nombre)
      await this.assertNameFree(current.sedeId, input.nombre, id);
    const area = await this.prisma.area.update({
      where: { id },
      data: input,
      include: areaInclude,
    });
    await this.historial.record({
      entidad: 'AREA',
      entidadId: id,
      tipo: input.activo === false ? 'DESACTIVADO' : 'ACTUALIZADO',
      userId: actorId,
      datos: input as Prisma.InputJsonObject,
    });
    return toDto(area);
  }

  /** Soft delete: past inspections and findings keep pointing to the area. */
  async remove(id: string, actorId: string): Promise<void> {
    await this.findActive(id);
    await this.prisma.area.update({
      where: { id },
      data: { deletedAt: new Date(), activo: false },
    });
    await this.historial.record({
      entidad: 'AREA',
      entidadId: id,
      tipo: 'ELIMINADO',
      userId: actorId,
    });
  }

  private async findActive(id: string) {
    const area = await this.prisma.area.findFirst({ where: { id, deletedAt: null } });
    if (!area) throw new NotFoundException(AREA_NOT_FOUND);
    return area;
  }

  private async assertNameFree(sedeId: string, nombre: string, excludingId?: string) {
    const existing = await this.prisma.area.findFirst({
      where: {
        sedeId,
        nombre: { equals: nombre, mode: 'insensitive' },
        ...(excludingId ? { id: { not: excludingId } } : {}),
      },
    });
    if (existing) throw new ConflictException(AREA_NAME_TAKEN);
  }
}
