import { BadRequestException, ConflictException } from '@nestjs/common';
import { AreasService, AREA_NAME_TAKEN } from '../areas/areas.service';
import type { HistorialService } from '../historial/historial.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { SEDE_CON_AREAS, SEDE_NAME_TAKEN, SedesService } from './sedes.service';
import { SEDE_INVALIDA } from './ubicacion';

const ADMIN_ID = '0190a000-0000-7000-8000-00000000000a';
const SEDE_ID = '0190a000-0000-7000-8000-0000000000c1';

const sedeRow = (overrides: Record<string, unknown> = {}) => ({
  id: SEDE_ID,
  nombre: 'Jamundí',
  descripcion: null,
  activo: true,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  deletedAt: null,
  _count: { areas: 0 },
  ...overrides,
});

describe('SedesService', () => {
  let prisma: PrismaMock;
  let historial: { record: jest.Mock };
  let service: SedesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    historial = { record: jest.fn() };
    service = new SedesService(asPrismaService(prisma), historial as unknown as HistorialService);
  });

  it('creates a site and records the history', async () => {
    prisma.sede.findFirst.mockResolvedValue(null);
    prisma.sede.create.mockResolvedValue(sedeRow());
    const sede = await service.create({ nombre: 'Jamundí', descripcion: null }, ADMIN_ID);
    expect(sede).toMatchObject({ nombre: 'Jamundí', areas: 0 });
    expect(historial.record).toHaveBeenCalledWith(
      expect.objectContaining({ entidad: 'SEDE', tipo: 'CREADO', userId: ADMIN_ID }),
    );
  });

  it('rejects a repeated name, ignoring case', async () => {
    prisma.sede.findFirst.mockResolvedValue(sedeRow());
    await expect(
      service.create({ nombre: 'JAMUNDÍ', descripcion: null }, ADMIN_ID),
    ).rejects.toThrow(new ConflictException(SEDE_NAME_TAKEN));
  });

  it('does not remove or deactivate a site that still has active areas', async () => {
    prisma.sede.findFirst.mockResolvedValue(sedeRow());
    prisma.area.count.mockResolvedValue(2);
    await expect(service.remove(SEDE_ID, ADMIN_ID)).rejects.toThrow(
      new ConflictException(SEDE_CON_AREAS),
    );
    await expect(service.update(SEDE_ID, { activo: false }, ADMIN_ID)).rejects.toThrow(
      new ConflictException(SEDE_CON_AREAS),
    );
    expect(prisma.sede.update).not.toHaveBeenCalled();
  });

  it('removes an empty site with a soft delete', async () => {
    prisma.sede.findFirst.mockResolvedValue(sedeRow());
    prisma.area.count.mockResolvedValue(0);
    await service.remove(SEDE_ID, ADMIN_ID);
    expect(prisma.sede.update).toHaveBeenCalledWith({
      where: { id: SEDE_ID },
      data: { deletedAt: expect.any(Date), activo: false },
    });
    expect(prisma.sede.delete).not.toHaveBeenCalled();
  });
});

describe('AreasService', () => {
  let prisma: PrismaMock;
  let service: AreasService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new AreasService(asPrismaService(prisma), {
      record: jest.fn(),
    } as unknown as HistorialService);
  });

  it('needs an active site', async () => {
    prisma.sede.findFirst.mockResolvedValue(null);
    await expect(
      service.create({ sedeId: SEDE_ID, nombre: 'Almacén', descripcion: null }, ADMIN_ID),
    ).rejects.toThrow(new BadRequestException(SEDE_INVALIDA));
    expect(prisma.area.create).not.toHaveBeenCalled();
  });

  it('checks the name only within the same site', async () => {
    prisma.sede.findFirst.mockResolvedValue({ id: SEDE_ID });
    prisma.area.findFirst.mockResolvedValue({ id: 'otra' });
    await expect(
      service.create({ sedeId: SEDE_ID, nombre: 'Almacén', descripcion: null }, ADMIN_ID),
    ).rejects.toThrow(new ConflictException(AREA_NAME_TAKEN));
    expect(prisma.area.findFirst).toHaveBeenCalledWith({
      where: { sedeId: SEDE_ID, nombre: { equals: 'Almacén', mode: 'insensitive' } },
    });
  });
});
