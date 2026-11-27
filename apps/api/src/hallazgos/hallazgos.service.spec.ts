import { ForbiddenException } from '@nestjs/common';
import { HistorialService } from '../historial/historial.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { HALLAZGO_FORBIDDEN, HallazgosService } from './hallazgos.service';

const respuesta = (overrides: Record<string, unknown> = {}) => ({
  id: 'r-1',
  valor: 'NO',
  itemId: 'item-1',
  observaciones: 'Baranda suelta en la escalera',
  textoAbierto: null,
  hallazgo: null,
  item: { texto: 'Existen barandas que protejan al personal' },
  ejecucion: { id: 'e-1', tipo: 'INSPECCION', areaId: 'area-1' },
  ...overrides,
});

describe('HallazgosService', () => {
  let prisma: PrismaMock;
  let service: HallazgosService;

  beforeEach(() => {
    prisma = createPrismaMock();
    const p = asPrismaService(prisma);
    service = new HallazgosService(p, new HistorialService(p));
    prisma.hallazgo.create.mockResolvedValue({ id: 'h-1' });
  });

  describe('rule: every "NO" creates a finding linked to its origin', () => {
    it('creates it with format, item, execution and area of the answer', async () => {
      prisma.respuesta.findUniqueOrThrow.mockResolvedValue(respuesta());

      const id = await service.crearDesdeRespuesta('r-1', 'insp-1', asPrismaService(prisma));

      expect(id).toBe('h-1');
      expect(prisma.hallazgo.create).toHaveBeenCalledWith({
        data: {
          tipoFormato: 'INSPECCION',
          ejecucionId: 'e-1',
          itemId: 'item-1',
          respuestaId: 'r-1',
          areaId: 'area-1',
          descripcion: 'Baranda suelta en la escalera',
          createdById: 'insp-1',
        },
      });
      expect(prisma.historialEvento.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entidad: 'HALLAZGO',
          tipo: 'CREADO',
          estadoNuevo: 'ABIERTO',
          userId: 'insp-1',
        }),
      });
    });

    it('uses the item text when there are no observations', async () => {
      prisma.respuesta.findUniqueOrThrow.mockResolvedValue(respuesta({ observaciones: '  ' }));
      await service.crearDesdeRespuesta('r-1', 'insp-1', asPrismaService(prisma));
      expect(prisma.hallazgo.create.mock.calls[0][0].data.descripcion).toBe(
        'Existen barandas que protejan al personal',
      );
    });

    it('does nothing for SI or N/A answers', async () => {
      for (const valor of ['SI', 'NA']) {
        prisma.respuesta.findUniqueOrThrow.mockResolvedValue(respuesta({ valor }));
        await expect(
          service.crearDesdeRespuesta('r-1', 'u', asPrismaService(prisma)),
        ).resolves.toBeNull();
      }
      expect(prisma.hallazgo.create).not.toHaveBeenCalled();
    });

    it('is idempotent: an answer never creates two findings', async () => {
      prisma.respuesta.findUniqueOrThrow.mockResolvedValue(
        respuesta({ hallazgo: { id: 'h-existente' } }),
      );
      await expect(service.crearDesdeRespuesta('r-1', 'u', asPrismaService(prisma))).resolves.toBe(
        'h-existente',
      );
      expect(prisma.hallazgo.create).not.toHaveBeenCalled();
    });
  });

  describe('visibility', () => {
    it('SST professionals see every finding (no ownership filter)', async () => {
      prisma.hallazgo.findMany.mockResolvedValue([]);
      await service.list({ id: 'sst', role: 'PROFESIONAL_SST' });
      expect(prisma.hallazgo.findMany.mock.calls[0][0].where).not.toHaveProperty('OR');
    });

    it('a responsible person only sees findings with actions assigned to them', async () => {
      prisma.hallazgo.findMany.mockResolvedValue([]);
      await service.list({ id: 'resp-1', role: 'RESPONSABLE' });
      expect(prisma.hallazgo.findMany.mock.calls[0][0].where.OR).toEqual([
        { acciones: { some: { responsableId: 'resp-1', deletedAt: null } } },
        { ejecucion: { responsableId: 'resp-1' } },
      ]);
    });

    it('rejects opening a finding that does not involve the user', async () => {
      prisma.hallazgo.count.mockResolvedValue(0);
      await expect(
        service.assertPuedeVer('h-1', { id: 'resp-9', role: 'RESPONSABLE' }),
      ).rejects.toThrow(new ForbiddenException(HALLAZGO_FORBIDDEN));
    });
  });
});
