import { Readable } from 'node:stream';
import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReglaNegocioError, type Actor } from '@hesego/shared';
import sharp from 'sharp';
import type { HallazgosService } from '../hallazgos/hallazgos.service';
import { HistorialService } from '../historial/historial.service';
import type { StorageService } from '../storage/storage.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import {
  ACCION_CERRADA_PARA_EVIDENCIA,
  EvidenciasService,
  TIPO_NO_PERMITIDO,
} from './evidencias.service';

const RESP: Actor = { id: 'resp-1', role: 'RESPONSABLE' };
const OTRO: Actor = { id: 'resp-2', role: 'RESPONSABLE' };
const NOW = new Date('2026-11-27T15:00:00Z');
const ACCION_ID = '0190a000-0000-7000-8000-0000000000a1';

class MemoryStorage implements StorageService {
  files = new Map<string, Buffer>();
  async put(key: string, content: Buffer) {
    this.files.set(key, content);
  }
  async read(key: string) {
    return Readable.from(this.files.get(key)!);
  }
  async exists(key: string) {
    return this.files.has(key);
  }
}

class TestEvidenciasService extends EvidenciasService {
  protected override now() {
    return NOW;
  }
}

const accion = (estado = 'EN_PROCESO') => ({
  estado,
  responsableId: RESP.id,
  hallazgoId: 'h-1',
  hallazgo: { areaId: 'area-bodega' },
});

describe('EvidenciasService', () => {
  let prisma: PrismaMock;
  let storage: MemoryStorage;
  let service: TestEvidenciasService;
  let hallazgos: { assertPuedeVer: jest.Mock };
  let photo: Buffer;

  beforeAll(async () => {
    photo = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#0A7D8C' },
    })
      .jpeg()
      .toBuffer();
  });

  beforeEach(() => {
    prisma = createPrismaMock();
    storage = new MemoryStorage();
    const p = asPrismaService(prisma);
    hallazgos = { assertPuedeVer: jest.fn() };
    service = new TestEvidenciasService(
      p,
      new HistorialService(p),
      hallazgos as unknown as HallazgosService,
      new ConfigService({ JWT_ACCESS_SECRET: 'test-secret' }),
      storage,
    );
    prisma.evidencia.create.mockImplementation(({ data }) =>
      Promise.resolve({
        ...data,
        id: 'ev-1',
        createdAt: NOW,
        requisitoClave: null,
        area: { id: data.areaId, nombre: 'Bodega' },
        subidaPor: { id: data.subidaPorId, nombre: 'Responsable' },
      }),
    );
  });

  const upload = (buffer: Buffer, originalname = 'IMG_0001.jpg') => ({
    buffer,
    originalname,
    size: buffer.length,
  });

  describe('Registrar evidencia on an action', () => {
    it('compresses the photo, stores it and records date, time and area automatically', async () => {
      prisma.accion.findFirst.mockResolvedValue(accion());

      const dto = await service.registrar(
        upload(photo),
        { accionId: ACCION_ID, capturadaEn: '2026-11-27T14:10:00Z' },
        RESP,
      );

      const data = prisma.evidencia.create.mock.calls[0][0].data;
      expect(data).toEqual(
        expect.objectContaining({
          mimeType: 'image/jpeg',
          areaId: 'area-bodega',
          accionId: ACCION_ID,
          subidaPorId: RESP.id,
          tomadaAt: new Date('2026-11-27T14:10:00Z'),
          nombreOriginal: 'IMG_0001.jpg',
        }),
      );
      expect(data.storageKey).toMatch(/^2026\/11\/[0-9a-f-]{36}\.jpg$/);
      expect(data.sha256).toMatch(/^[0-9a-f]{64}$/);
      const stored = storage.files.get(data.storageKey)!;
      expect(stored.length).toBe(data.tamanoBytes);
      expect((await sharp(stored).metadata()).width).toBe(2048);

      expect(prisma.historialEvento.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tipo: 'EVIDENCIA_AGREGADA',
          hallazgoId: 'h-1',
          accionId: ACCION_ID,
          userId: RESP.id,
        }),
      });
      expect(dto.url).toMatch(/^\/api\/evidencias\/ev-1\/archivo\?exp=\d+&sig=/);
      expect(dto.esImagen).toBe(true);
    });

    it('uses the upload time when the device gives no capture time (or a future one)', async () => {
      prisma.accion.findFirst.mockResolvedValue(accion());
      await service.registrar(
        upload(photo),
        { accionId: ACCION_ID, capturadaEn: '2030-01-01T00:00:00Z' },
        RESP,
      );
      expect(prisma.evidencia.create.mock.calls[0][0].data.tomadaAt).toEqual(NOW);
    });

    it('rejects evidence once the action was executed', async () => {
      prisma.accion.findFirst.mockResolvedValue(accion('EJECUTADA'));
      const promise = service.registrar(upload(photo), { accionId: ACCION_ID }, RESP);
      await expect(promise).rejects.toBeInstanceOf(ReglaNegocioError);
      await expect(promise).rejects.toThrow(ACCION_CERRADA_PARA_EVIDENCIA);
      expect(storage.files.size).toBe(0);
    });

    it('only the responsible person or SST can add evidence', async () => {
      prisma.accion.findFirst.mockResolvedValue(accion());
      await expect(
        service.registrar(upload(photo), { accionId: ACCION_ID }, OTRO),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects files that are not allowed, whatever their name says', async () => {
      prisma.accion.findFirst.mockResolvedValue(accion());
      await expect(
        service.registrar(
          upload(Buffer.from('MZ ejecutable'), 'foto.jpg'),
          { accionId: ACCION_ID },
          RESP,
        ),
      ).rejects.toThrow(new UnprocessableEntityException(TIPO_NO_PERMITIDO));
      expect(storage.files.size).toBe(0);
    });

    it('requires a file', async () => {
      await expect(service.registrar(undefined, { accionId: ACCION_ID }, RESP)).rejects.toThrow(
        'Adjunta el archivo',
      );
    });
  });

  describe('Registrar evidencia on an answer', () => {
    const respuesta = (estado = 'EN_CURSO') => ({
      hallazgo: null,
      ejecucion: { estado, areaId: 'area-sede', responsableId: 'insp-1', deletedAt: null },
    });

    it('is allowed to the inspector of the execution while it is in progress', async () => {
      prisma.respuesta.findUnique.mockResolvedValue(respuesta());
      await service.registrar(
        upload(Buffer.from('%PDF-1.7 acta'), 'acta.pdf'),
        { respuestaId: '0190a000-0000-7000-8000-0000000000b1' },
        { id: 'insp-1', role: 'INSPECTOR' },
      );
      expect(prisma.evidencia.create.mock.calls[0][0].data).toEqual(
        expect.objectContaining({ mimeType: 'application/pdf', areaId: 'area-sede' }),
      );
    });

    it('is rejected once the execution is finished', async () => {
      prisma.respuesta.findUnique.mockResolvedValue(respuesta('FINALIZADA'));
      await expect(
        service.registrar(
          upload(photo),
          { respuestaId: '0190a000-0000-7000-8000-0000000000b1' },
          { id: 'insp-1', role: 'INSPECTOR' },
        ),
      ).rejects.toBeInstanceOf(ReglaNegocioError);
    });
  });

  describe('viewing the evidence of an answer', () => {
    const RESPUESTA_ID = '0190a000-0000-7000-8000-0000000000b1';

    it('is allowed to the responsible person of the finding that answer created', async () => {
      prisma.respuesta.findUnique.mockResolvedValue({
        ejecucion: { responsableId: 'inspector-1' },
        hallazgo: { id: 'h-1', deletedAt: null },
      });
      prisma.evidencia.findMany.mockResolvedValue([]);
      await expect(service.listarPorRespuesta(RESPUESTA_ID, RESP)).resolves.toEqual([]);
      expect(hallazgos.assertPuedeVer).toHaveBeenCalledWith('h-1', RESP);
    });

    it('is forbidden when the answer created no finding and the user does not run the execution', async () => {
      prisma.respuesta.findUnique.mockResolvedValue({
        ejecucion: { responsableId: 'inspector-1' },
        hallazgo: null,
      });
      await expect(service.listarPorRespuesta(RESPUESTA_ID, RESP)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('removal', () => {
    it('is a soft delete recorded in the history', async () => {
      prisma.evidencia.findFirst.mockResolvedValue({
        id: 'ev-1',
        nombreOriginal: 'foto.jpg',
        accionId: ACCION_ID,
        respuestaId: null,
      });
      prisma.accion.findFirst.mockResolvedValue(accion());

      await service.eliminar('ev-1', RESP);

      expect(prisma.evidencia.update).toHaveBeenCalledWith({
        where: { id: 'ev-1' },
        data: { deletedAt: NOW },
      });
      expect(prisma.evidencia.delete).not.toHaveBeenCalled();
      expect(prisma.historialEvento.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ tipo: 'EVIDENCIA_ELIMINADA' }),
      });
    });
  });
});
