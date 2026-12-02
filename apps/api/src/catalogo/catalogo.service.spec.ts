import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { ReglaNegocioError, type VersionDetalleDto } from '@hesego/shared';
import { HistorialService } from '../historial/historial.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import {
  BORRADOR_EXISTENTE,
  CatalogoService,
  NOTA_NORMA_NUEVA,
  NORMA_SIN_VALIDACION,
  ORDEN_INCOMPLETO,
  SIN_PERMISO_VALIDAR_NORMAS,
} from './catalogo.service';

const ACTOR = 'sst-1';
const version = (estado: string, overrides: Record<string, unknown> = {}) => ({
  id: 'v-1',
  formatoId: 'f-1',
  version: 2,
  estado,
  etiqueta: '01',
  deletedAt: null,
  ...overrides,
});

class TestCatalogoService extends CatalogoService {
  override async getVersion(): Promise<VersionDetalleDto> {
    return {} as VersionDetalleDto;
  }
}

describe('CatalogoService', () => {
  let prisma: PrismaMock;
  let service: TestCatalogoService;

  beforeEach(() => {
    prisma = createPrismaMock();
    const p = asPrismaService(prisma);
    service = new TestCatalogoService(p, new HistorialService(p));
  });

  const historialTipos = () =>
    prisma.historialEvento.create.mock.calls.map(
      (c) => (c[0] as { data: { tipo: string } }).data.tipo,
    );

  describe('published versions are immutable', () => {
    it.each(['VIGENTE', 'ARCHIVADA'])('rejects adding a block to a %s version', async (estado) => {
      prisma.formatoVersion.findFirst.mockResolvedValue(version(estado));
      await expect(service.crearBloque('v-1', { titulo: 'Nuevo' }, ACTOR)).rejects.toBeInstanceOf(
        ReglaNegocioError,
      );
      expect(prisma.bloque.create).not.toHaveBeenCalled();
    });

    it('rejects editing a criterion of the current version, telling the user to create a draft', async () => {
      prisma.item.findFirst.mockResolvedValue({
        id: 'i-1',
        bloqueId: 'b-1',
        clave: 'LEGAL-B01-I01',
        texto: 'x',
        bloque: {
          deletedAt: null,
          versionId: 'v-1',
          version: { estado: 'VIGENTE', deletedAt: null },
        },
      });
      await expect(
        service.actualizarCriterio('i-1', { texto: 'Nuevo texto' }, ACTOR),
      ).rejects.toThrow(/Crea un borrador/);
      expect(prisma.item.update).not.toHaveBeenCalled();
    });

    it('rejects publishing something that is not a draft', async () => {
      prisma.formatoVersion.findFirst.mockResolvedValue(version('VIGENTE'));
      await expect(service.publicar('v-1', ACTOR)).rejects.toBeInstanceOf(ReglaNegocioError);
    });
  });

  describe('drafts', () => {
    it('copies the current version into a new draft with the next number', async () => {
      prisma.formato.findUnique.mockResolvedValue({
        id: 'f-1',
        versiones: [version('VIGENTE', { id: 'v-vig', version: 1 })],
      });
      prisma.formatoVersion.aggregate.mockResolvedValue({ _max: { version: 2 } });
      prisma.formatoVersion.create.mockResolvedValue({ id: 'v-new' });
      prisma.bloque.findMany.mockResolvedValue([
        {
          clave: 'LEGAL-B01',
          titulo: 'Recursos',
          items: [
            {
              clave: 'LEGAL-B01-I01',
              texto: 'Existe responsable',
              numeroOrigen: null,
              evidenciasEsperadas: null,
              esAbierto: false,
              requiereValidacionJuridica: false,
              notaValidacion: null,
              normas: [{ normaId: 'n-1' }],
            },
          ],
        },
      ]);

      await service.crearBorrador('f-1', { notas: 'Cambio normativo 2027' }, ACTOR);

      expect(prisma.formatoVersion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ formatoId: 'f-1', version: 3, estado: 'BORRADOR' }),
      });
      expect(prisma.bloque.findMany.mock.calls[0][0].where).toEqual({
        versionId: 'v-vig',
        deletedAt: null,
      });
      const copy = prisma.bloque.create.mock.calls[0][0].data;
      expect(copy).toEqual(
        expect.objectContaining({ versionId: 'v-new', clave: 'LEGAL-B01', orden: 1 }),
      );
      expect(copy.items.create[0]).toEqual(
        expect.objectContaining({
          clave: 'LEGAL-B01-I01',
          normas: { create: [{ normaId: 'n-1' }] },
        }),
      );
      expect(historialTipos()).toEqual(['BORRADOR_CREADO']);
    });

    it('allows only one draft per format', async () => {
      prisma.formato.findUnique.mockResolvedValue({
        id: 'f-1',
        versiones: [version('BORRADOR'), version('VIGENTE', { id: 'v-0' })],
      });
      await expect(service.crearBorrador('f-1', { notas: null }, ACTOR)).rejects.toThrow(
        new ConflictException(BORRADOR_EXISTENTE),
      );
    });

    it('discarding a draft is a soft delete', async () => {
      prisma.formatoVersion.findFirst.mockResolvedValue(version('BORRADOR'));
      await service.descartarBorrador('v-1', ACTOR);
      expect(prisma.formatoVersion.update).toHaveBeenCalledWith({
        where: { id: 'v-1' },
        data: { deletedAt: expect.any(Date) },
      });
      expect(prisma.formatoVersion.delete).not.toHaveBeenCalled();
    });
  });

  describe('publishing', () => {
    it('archives the current version and makes the draft current', async () => {
      prisma.formatoVersion.findFirst
        .mockResolvedValueOnce(version('BORRADOR', { id: 'v-2', version: 2 }))
        .mockResolvedValueOnce(version('VIGENTE', { id: 'v-1', version: 1 }));
      prisma.bloque.findMany.mockResolvedValue([{ titulo: 'A', _count: { items: 3 } }]);

      await service.publicar('v-2', ACTOR);

      expect(prisma.formatoVersion.update).toHaveBeenNthCalledWith(1, {
        where: { id: 'v-1' },
        data: { estado: 'ARCHIVADA' },
      });
      expect(prisma.formatoVersion.update).toHaveBeenNthCalledWith(2, {
        where: { id: 'v-2' },
        data: { estado: 'VIGENTE', vigenteDesde: expect.any(Date), publicadaPorId: ACTOR },
      });
      expect(historialTipos()).toEqual(['VERSION_ARCHIVADA', 'VERSION_PUBLICADA']);
    });

    it('refuses to publish a draft with an empty block', async () => {
      prisma.formatoVersion.findFirst.mockResolvedValue(version('BORRADOR'));
      prisma.bloque.findMany.mockResolvedValue([
        { titulo: 'A', _count: { items: 2 } },
        { titulo: 'Equipos de emergencia', _count: { items: 0 } },
      ]);
      await expect(service.publicar('v-1', ACTOR)).rejects.toThrow(
        /"Equipos de emergencia" no tiene criterios/,
      );
      expect(prisma.formatoVersion.update).not.toHaveBeenCalled();
    });
  });

  describe('criteria in a draft', () => {
    const bloqueEnBorrador = {
      id: 'b-1',
      clave: 'LEGAL-B11',
      versionId: 'v-1',
      titulo: 'Ley 2466',
      deletedAt: null,
      version: { estado: 'BORRADOR', deletedAt: null },
    };

    it('creates a criterion with a new stable key and flags new norms for legal validation', async () => {
      prisma.bloque.findFirst.mockResolvedValue(bloqueEnBorrador);
      prisma.item.count.mockResolvedValue(8);
      prisma.item.findFirst.mockResolvedValue(null);
      prisma.item.create.mockResolvedValue({ id: 'i-new' });
      prisma.norma.upsert.mockResolvedValue({ id: 'n-new' });

      await service.crearCriterio(
        'b-1',
        {
          texto: 'Se reconoce el nuevo beneficio',
          evidenciasEsperadas: null,
          esAbierto: false,
          normas: ['Ley 9999 de 2027'],
          requiereValidacionJuridica: true,
          notaValidacion: null,
        },
        ACTOR,
      );

      expect(prisma.item.create.mock.calls[0][0].data).toEqual(
        expect.objectContaining({ bloqueId: 'b-1', clave: 'LEGAL-B11-N09', orden: 9 }),
      );
      expect(prisma.norma.upsert).toHaveBeenCalledWith({
        where: { nombre: 'Ley 9999 de 2027' },
        update: {},
        create: {
          nombre: 'Ley 9999 de 2027',
          requiereValidacionJuridica: true,
          notaValidacion: NOTA_NORMA_NUEVA,
        },
      });
      expect(historialTipos()).toEqual(['CRITERIO_CREADO']);
    });

    it('deleting a criterion is a soft delete and renumbers the rest', async () => {
      prisma.item.findFirst.mockResolvedValue({
        id: 'i-2',
        bloqueId: 'b-1',
        clave: 'LEGAL-B11-I02',
        texto: 'Recargo dominical',
        bloque: { ...bloqueEnBorrador },
      });
      prisma.item.findMany.mockResolvedValue([{ id: 'i-1' }, { id: 'i-3' }]);

      await service.eliminarCriterio('i-2', ACTOR);

      expect(prisma.item.update).toHaveBeenCalledWith({
        where: { id: 'i-2' },
        data: { deletedAt: expect.any(Date) },
      });
      expect(prisma.item.update).toHaveBeenCalledWith({ where: { id: 'i-3' }, data: { orden: 2 } });
      expect(prisma.item.delete).not.toHaveBeenCalled();
      expect(prisma.item.deleteMany).not.toHaveBeenCalled();
    });

    it('reordering requires the complete set of criteria', async () => {
      prisma.bloque.findFirst.mockResolvedValue(bloqueEnBorrador);
      prisma.item.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      await expect(service.ordenarCriterios('b-1', ['c', 'a'], ACTOR)).rejects.toThrow(
        new BadRequestException(ORDEN_INCOMPLETO),
      );
      await service.ordenarCriterios('b-1', ['c', 'a', 'b'], ACTOR);
      expect(prisma.item.update).toHaveBeenCalledWith({ where: { id: 'c' }, data: { orden: 1 } });
    });
  });

  describe('norm validation', () => {
    const ADMIN = { id: 'adm-1', role: 'ADMIN' as const, puedeValidarNormas: false };
    const VALIDADOR = { id: 'aud-1', role: 'AUDITOR' as const, puedeValidarNormas: true };
    const AUDITOR = { id: 'aud-2', role: 'AUDITOR' as const, puedeValidarNormas: false };
    const norma = (overrides: Record<string, unknown> = {}) => ({
      id: 'n-1',
      nombre: 'Resolución 4272 de 2021',
      requiereValidacionJuridica: true,
      notaValidacion: 'Reemplaza a Resolución 1409 de 2012.',
      validadaAt: null,
      validadaPor: null,
      ...overrides,
    });

    it('an auditor without the privilege cannot validate', async () => {
      await expect(service.validarNorma('n-1', { validada: true }, AUDITOR)).rejects.toThrow(
        new ForbiddenException(SIN_PERMISO_VALIDAR_NORMAS),
      );
      expect(prisma.norma.update).not.toHaveBeenCalled();
    });

    it.each([
      ['an auditor with the privilege', VALIDADOR],
      ['an administrator', ADMIN],
    ])('%s validates a norm, recording who and when', async (_label, actor) => {
      prisma.norma.findUnique.mockResolvedValue(norma());
      prisma.norma.update.mockResolvedValue(
        norma({
          requiereValidacionJuridica: false,
          validadaAt: new Date('2026-12-02T15:00:00Z'),
          validadaPor: { id: actor.id, nombre: 'Quien valida' },
        }),
      );

      const dto = await service.validarNorma('n-1', { validada: true }, actor);

      expect(prisma.norma.update.mock.calls[0][0].data).toEqual({
        requiereValidacionJuridica: false,
        validadaAt: expect.any(Date),
        validadaPorId: actor.id,
      });
      expect(dto).toMatchObject({
        requiereValidacionJuridica: false,
        validadaAt: '2026-12-02T15:00:00.000Z',
        validadaPor: { id: actor.id },
      });
      expect(historialTipos()).toEqual(['NORMA_VALIDADA']);
    });

    it('withdrawing a validation flags the norm again', async () => {
      prisma.norma.findUnique.mockResolvedValue(
        norma({
          requiereValidacionJuridica: false,
          validadaAt: new Date('2026-12-01T00:00:00Z'),
          validadaPor: { id: 'aud-1', nombre: 'Validador' },
        }),
      );
      prisma.norma.update.mockResolvedValue(norma());

      await service.validarNorma('n-1', { validada: false }, VALIDADOR);

      expect(prisma.norma.update.mock.calls[0][0].data).toEqual({
        requiereValidacionJuridica: true,
        validadaAt: null,
        validadaPorId: null,
      });
      expect(historialTipos()).toEqual(['NORMA_VALIDACION_RETIRADA']);
    });

    it('asking for the current state changes nothing', async () => {
      prisma.norma.findUnique.mockResolvedValue(norma());
      await service.validarNorma('n-1', { validada: false }, VALIDADOR);
      expect(prisma.norma.update).not.toHaveBeenCalled();
      expect(historialTipos()).toEqual([]);
    });

    it('a norm that never needed validation has nothing to withdraw', async () => {
      prisma.norma.findUnique.mockResolvedValue(norma({ requiereValidacionJuridica: false }));
      await expect(service.validarNorma('n-1', { validada: false }, VALIDADOR)).rejects.toThrow(
        new ConflictException(NORMA_SIN_VALIDACION),
      );
      expect(prisma.norma.update).not.toHaveBeenCalled();
    });
  });
});
