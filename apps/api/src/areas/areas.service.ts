import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AreaDto, CreateAreaInput, ListQuery, UpdateAreaInput } from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';

export const AREA_NOT_FOUND =
  'No encontramos esa área o sede. Puede que se haya eliminado; actualiza la lista.';
export const AREA_NAME_TAKEN =
  'Ya existe un área o sede con ese nombre. Usa otro nombre o edita la existente.';

type AreaRow = Prisma.AreaGetPayload<object>;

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

  async list(query: ListQuery): Promise<AreaDto[]> {
    const areas = await this.prisma.area.findMany({
      where: {
        deletedAt: null,
        ...(query.incluirInactivos ? {} : { activo: true }),
        ...(query.q ? { nombre: { contains: query.q, mode: 'insensitive' } } : {}),
      },
      orderBy: { nombre: 'asc' },
    });
    return areas.map(toDto);
  }

  async create(input: CreateAreaInput, actorId: string): Promise<AreaDto> {
    await this.assertNameFree(input.nombre);
    const area = await this.prisma.area.create({ data: input });
    await this.historial.record({
      entidad: 'AREA',
      entidadId: area.id,
      tipo: 'CREADO',
      userId: actorId,
      datos: { nombre: area.nombre, sede: area.sede },
    });
    return toDto(area);
  }

  async update(id: string, input: UpdateAreaInput, actorId: string): Promise<AreaDto> {
    const current = await this.findActive(id);
    if (input.nombre && input.nombre !== current.nombre)
      await this.assertNameFree(input.nombre, id);
    const area = await this.prisma.area.update({ where: { id }, data: input });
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

  private async findActive(id: string): Promise<AreaRow> {
    const area = await this.prisma.area.findFirst({ where: { id, deletedAt: null } });
    if (!area) throw new NotFoundException(AREA_NOT_FOUND);
    return area;
  }

  private async assertNameFree(nombre: string, excludingId?: string): Promise<void> {
    const existing = await this.prisma.area.findFirst({
      where: {
        nombre: { equals: nombre, mode: 'insensitive' },
        ...(excludingId ? { id: { not: excludingId } } : {}),
      },
    });
    if (existing) throw new ConflictException(AREA_NAME_TAKEN);
  }
}
