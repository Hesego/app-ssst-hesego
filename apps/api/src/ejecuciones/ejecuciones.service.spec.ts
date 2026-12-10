import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { ReglaNegocioError, type Actor, type EjecucionDetalleDto } from '@hesego/shared';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type { HallazgosService } from '../hallazgos/hallazgos.service';
import { HistorialService } from '../historial/historial.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import {
  AUDITADO_INVALIDO,
  CRITERIO_EXCLUIDO,
  CRITERIO_YA_RESPONDIDO,
  EjecucionesService,
  RESPONSABLE_INVALIDO,
  SIN_PERMISO_ELIMINAR,
  SIN_VERSION_VIGENTE,
} from './ejecuciones.service';
import { AREA_FUERA_DE_SEDE, SEDE_INVALIDA } from '../sedes/ubicacion';

const SST: Actor = { id: 'sst-1', role: 'AUDITOR' };
const ADMIN: Actor = { id: 'admin-1', role: 'ADMIN' };
const INSP: Actor = { id: 'insp-1', role: 'AUDITOR' };
/** Neither the owner of the execution nor an auditor. */
const AUDITADO: Actor = { id: 'audt-1', role: 'AUDITADO' };

class TestEjecucionesService extends EjecucionesService {
  override async get(): Promise<EjecucionDetalleDto> {
    return {} as EjecucionDetalleDto;
  }
}

const ejecucion = (overrides: Record<string, unknown> = {}) => ({
  id: 'e-1',
  tipo: 'INSPECCION',
  consecutivo: 7,
  versionId: 'v-1',
  responsableId: INSP.id,
  estado: 'EN_CURSO',
  deletedAt: null,
  ...overrides,
});

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'i-1',
  clave: 'INSP-27',
  esAbierto: false,
  ejecucionId: null,
  texto: 'Existen barandas',
  ...overrides,
});

describe('EjecucionesService', () => {
  let prisma: PrismaMock;
  let hallazgos: { crearDesdeRespuesta: jest.Mock; anularPorCambioDeRespuesta: jest.Mock };
  let service: TestEjecucionesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    hallazgos = { crearDesdeRespuesta: jest.fn(), anularPorCambioDeRespuesta: jest.fn() };
    const p = asPrismaService(prisma);
    service = new TestEjecucionesService(
      p,
      new HistorialService(p),
      hallazgos as unknown as HallazgosService,
      {
        nuevaClaveItem: jest.fn().mockResolvedValue('INS-0007-A01'),
        asignarNormas: jest.fn(),
      } as unknown as CatalogoService,
    );
  });

  const historialTipos = () =>
    prisma.historialEvento.create.mock.calls.map(
      (c) => (c[0] as { data: { tipo: string } }).data.tipo,
    );

  describe('crear', () => {
    beforeEach(() => {
      // The audited person exists, is active and has role AUDITADO.
      prisma.user.findFirst.mockResolvedValue({ id: AUDITADO.id });
    });

    const formato = (tipo: string, versiones = [{ id: 'v-vig' }]) => ({
      id: 'f-1',
      codigo: 'X',
      tipo,
      versiones,
    });

    it('uses the current version of the format and records the history', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('INSPECCION'));
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.area.findFirst.mockResolvedValue({ id: 'area-1' });
      prisma.ejecucion.create.mockResolvedValue({ id: 'e-new' });

      await service.crear(
        {
          formatoId: 'f-1',
          sedeId: 'sede-1',
          areaId: 'area-1',
          observaciones: null,
          auditadoId: AUDITADO.id,
        },
        INSP,
      );

      expect(prisma.area.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'area-1', sedeId: 'sede-1' }),
        }),
      );
      expect(prisma.ejecucion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tipo: 'INSPECCION',
          versionId: 'v-vig',
          sedeId: 'sede-1',
          areaId: 'area-1',
          responsableId: INSP.id,
          auditadoId: AUDITADO.id,
        }),
      });
      expect(historialTipos()).toEqual(['CREADA']);
    });

    it('audited users cannot create legal audits', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('AUDITORIA_LEGAL'));
      await expect(
        service.crear(
          { formatoId: 'f-1', sedeId: 'sede-1', observaciones: null, auditadoId: AUDITADO.id },
          AUDITADO,
        ),
      ).rejects.toBeInstanceOf(ReglaNegocioError);
    });

    it('the area is optional: an audit can cover the whole site', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('AUDITORIA_LEGAL'));
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.ejecucion.create.mockResolvedValue({ id: 'e-new' });

      await service.crear(
        { formatoId: 'f-1', sedeId: 'sede-1', observaciones: null, auditadoId: AUDITADO.id },
        SST,
      );

      expect(prisma.area.findFirst).not.toHaveBeenCalled();
      expect(prisma.ejecucion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ sedeId: 'sede-1', areaId: null }),
      });
    });

    it('rejects an inactive site', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('INSPECCION'));
      prisma.sede.findFirst.mockResolvedValue(null);
      await expect(
        service.crear(
          { formatoId: 'f-1', sedeId: 'sede-x', observaciones: null, auditadoId: AUDITADO.id },
          INSP,
        ),
      ).rejects.toThrow(new BadRequestException(SEDE_INVALIDA));
      expect(prisma.ejecucion.create).not.toHaveBeenCalled();
    });

    it('rejects an area of another site', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('INSPECCION'));
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.area.findFirst.mockResolvedValue(null);
      await expect(
        service.crear(
          {
            formatoId: 'f-1',
            sedeId: 'sede-1',
            areaId: 'area-otra-sede',
            observaciones: null,
            auditadoId: AUDITADO.id,
          },
          INSP,
        ),
      ).rejects.toThrow(new BadRequestException(AREA_FUERA_DE_SEDE));
      expect(prisma.ejecucion.create).not.toHaveBeenCalled();
    });

    it('creates the execution without a single audited person', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('AUDITORIA_LEGAL'));
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.ejecucion.create.mockResolvedValue({ id: 'e-new' });

      await service.crear(
        { formatoId: 'f-1', sedeId: 'sede-1', observaciones: null, auditadoId: null },
        SST,
      );

      expect(prisma.user.findFirst).not.toHaveBeenCalled();
      expect(prisma.ejecucion.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ auditadoId: null }),
      });
    });

    it('an optional audited person must be a registered, active user with role AUDITADO', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('INSPECCION'));
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.crear(
          { formatoId: 'f-1', sedeId: 'sede-1', observaciones: null, auditadoId: SST.id },
          INSP,
        ),
      ).rejects.toThrow(new BadRequestException(AUDITADO_INVALIDO));
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SST.id, role: 'AUDITADO', activo: true, deletedAt: null },
        }),
      );
      expect(prisma.ejecucion.create).not.toHaveBeenCalled();
    });

    it('needs a published version', async () => {
      prisma.formato.findUnique.mockResolvedValue(formato('AUDITORIA_LEGAL', []));
      await expect(
        service.crear(
          { formatoId: 'f-1', sedeId: 'sede-1', observaciones: null, auditadoId: AUDITADO.id },
          SST,
        ),
      ).rejects.toThrow(SIN_VERSION_VIGENTE);
    });
  });

  describe('responder', () => {
    beforeEach(() => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion());
      prisma.item.findFirst.mockResolvedValue(item());
      prisma.ejecucionExclusion.findFirst.mockResolvedValue(null);
      prisma.respuesta.create.mockResolvedValue({ id: 'r-1' });
      prisma.respuesta.update.mockResolvedValue({ id: 'r-1' });
    });

    it('a NO creates the finding in the same transaction', async () => {
      prisma.respuesta.findUnique.mockResolvedValue(null);

      await service.responder(
        'e-1',
        'i-1',
        {
          valor: 'NO',
          observaciones: 'Baranda suelta',
          textoAbierto: null,
          responsableId: null,
        },
        INSP,
      );

      expect(prisma.respuesta.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          ejecucionId: 'e-1',
          itemId: 'i-1',
          valor: 'NO',
          autorId: INSP.id,
        }),
      });
      expect(hallazgos.crearDesdeRespuesta).toHaveBeenCalledWith('r-1', INSP.id, expect.anything());
      expect(historialTipos()).toEqual(['RESPUESTA_REGISTRADA']);
    });

    it('stores a registered user as the responsible, never free text', async () => {
      prisma.respuesta.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue({ id: 'resp-1' });

      await service.responder(
        'e-1',
        'i-1',
        { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: 'resp-1' },
        INSP,
      );

      const data = (prisma.respuesta.create.mock.calls[0]![0] as { data: Record<string, unknown> })
        .data;
      expect(data.responsableId).toBe('resp-1');
      expect(data).not.toHaveProperty('responsableTexto');
    });

    it('rejects a responsible who is not a registered, active user with role AUDITADO', async () => {
      prisma.respuesta.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.responder(
          'e-1',
          'i-1',
          { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: 'nadie' },
          INSP,
        ),
      ).rejects.toThrow(new BadRequestException(RESPONSABLE_INVALIDO));
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'nadie', role: 'AUDITADO', activo: true, deletedAt: null },
        }),
      );
      expect(prisma.respuesta.create).not.toHaveBeenCalled();
    });

    it('the audited person can see the execution but not answer it', async () => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion({ auditadoId: AUDITADO.id }));
      await expect(
        service.responder(
          'e-1',
          'i-1',
          { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: null },
          AUDITADO,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('a SI does not create a finding', async () => {
      prisma.respuesta.findUnique.mockResolvedValue(null);
      await service.responder(
        'e-1',
        'i-1',
        { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: null },
        INSP,
      );
      expect(hallazgos.crearDesdeRespuesta).not.toHaveBeenCalled();
    });

    it('changing NO to SI voids the finding (or fails if it already has actions)', async () => {
      prisma.respuesta.findUnique.mockResolvedValue({ id: 'r-1', valor: 'NO' });

      await service.responder(
        'e-1',
        'i-1',
        { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: null },
        INSP,
      );

      expect(hallazgos.anularPorCambioDeRespuesta).toHaveBeenCalledWith(
        'r-1',
        INSP.id,
        expect.anything(),
      );
      expect(historialTipos()).toEqual(['RESPUESTA_CAMBIADA']);
    });

    it('rejects answers on a finished execution', async () => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion({ estado: 'FINALIZADA' }));
      await expect(
        service.responder(
          'e-1',
          'i-1',
          { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: null },
          INSP,
        ),
      ).rejects.toBeInstanceOf(ReglaNegocioError);
    });

    it('rejects answers from someone who is neither the owner nor an auditor', async () => {
      await expect(
        service.responder(
          'e-1',
          'i-1',
          { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: null },
          AUDITADO,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects answering an excluded criterion', async () => {
      prisma.ejecucionExclusion.findFirst.mockResolvedValue({ id: 'x-1' });
      await expect(
        service.responder(
          'e-1',
          'i-1',
          { valor: 'SI', observaciones: null, textoAbierto: null, responsableId: null },
          INSP,
        ),
      ).rejects.toThrow(CRITERIO_EXCLUIDO);
    });

    it('an "(Otros)" criterion marked NO needs a description', async () => {
      prisma.item.findFirst.mockResolvedValue(item({ esAbierto: true }));
      await expect(
        service.responder(
          'e-1',
          'i-1',
          { valor: 'NO', observaciones: null, textoAbierto: null, responsableId: null },
          INSP,
        ),
      ).rejects.toThrow(/Otros/);
    });
  });

  describe('per-execution adjustments', () => {
    beforeEach(() => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion({ responsableId: SST.id }));
    });

    it('excludes an official criterion with its reason, without touching the catalog', async () => {
      prisma.item.findFirst.mockResolvedValue(item());
      prisma.ejecucionExclusion.findFirst.mockResolvedValue(null);
      prisma.respuesta.findUnique.mockResolvedValue(null);
      prisma.ejecucionExclusion.create.mockResolvedValue({ id: 'x-1' });

      await service.excluirCriterio(
        'e-1',
        { itemId: 'i-1', motivo: 'La sede no tiene tanques' },
        SST,
      );

      expect(prisma.ejecucionExclusion.create).toHaveBeenCalledWith({
        data: {
          ejecucionId: 'e-1',
          itemId: 'i-1',
          motivo: 'La sede no tiene tanques',
          userId: SST.id,
        },
      });
      expect(prisma.item.update).not.toHaveBeenCalled();
      expect(historialTipos()).toEqual(['CRITERIO_EXCLUIDO']);
    });

    it('cannot exclude a criterion that was already answered', async () => {
      prisma.item.findFirst.mockResolvedValue(item());
      prisma.ejecucionExclusion.findFirst.mockResolvedValue(null);
      prisma.respuesta.findUnique.mockResolvedValue({ id: 'r-1' });
      await expect(
        service.excluirCriterio('e-1', { itemId: 'i-1', motivo: 'No aplica aquí' }, SST),
      ).rejects.toThrow(new ConflictException(CRITERIO_YA_RESPONDIDO));
    });

    it('adds a criterion only for this execution', async () => {
      prisma.bloque.findFirst.mockResolvedValue({ id: 'b-1' });
      prisma.item.count.mockResolvedValue(40);
      prisma.item.create.mockResolvedValue({ id: 'i-extra' });

      await service.agregarCriterio(
        'e-1',
        {
          bloqueId: 'b-1',
          texto: 'Escalera portátil en buen estado',
          evidenciasEsperadas: null,
          normas: [],
        },
        SST,
      );

      expect(prisma.item.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          bloqueId: 'b-1',
          ejecucionId: 'e-1',
          clave: 'INS-0007-A01',
          orden: 41,
        }),
      });
      expect(historialTipos()).toEqual(['CRITERIO_AGREGADO']);
    });

    it('audited users cannot adjust criteria', async () => {
      await expect(
        service.excluirCriterio('e-1', { itemId: 'i-1', motivo: 'No aplica aquí' }, AUDITADO),
      ).rejects.toBeInstanceOf(ReglaNegocioError);
    });
  });

  describe('finalizar', () => {
    it('requires every applicable criterion to be answered', async () => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion());
      prisma.item.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      prisma.ejecucionExclusion.findMany.mockResolvedValue([{ itemId: 'c' }]);
      prisma.respuesta.findMany.mockResolvedValue([{ itemId: 'a', valor: 'SI' }]);

      await expect(service.finalizar('e-1', null, INSP)).rejects.toThrow('Falta 1 criterio');
      expect(prisma.ejecucion.updateMany).not.toHaveBeenCalled();
    });

    it('finishes when everything applicable is answered (excluded criteria do not count)', async () => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion());
      prisma.item.findMany.mockResolvedValue([{ id: 'a' }, { id: 'c' }]);
      prisma.ejecucionExclusion.findMany.mockResolvedValue([{ itemId: 'c' }]);
      prisma.respuesta.findMany.mockResolvedValue([{ itemId: 'a', valor: 'NA' }]);
      prisma.ejecucion.updateMany.mockResolvedValue({ count: 1 });

      await service.finalizar('e-1', null, INSP);

      expect(prisma.ejecucion.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1', estado: 'EN_CURSO' },
        data: { estado: 'FINALIZADA', finalizadaAt: expect.any(Date) },
      });
      expect(historialTipos()).toEqual(['FINALIZADA']);
    });
  });

  describe('eliminar', () => {
    it('only the administrator can delete an audit (not even an auditor)', async () => {
      await expect(service.eliminar('e-1', 'Creada por error', SST)).rejects.toThrow(
        SIN_PERMISO_ELIMINAR,
      );
      await expect(service.eliminar('e-1', 'Creada por error', AUDITADO)).rejects.toThrow(
        ReglaNegocioError,
      );
      expect(prisma.ejecucion.updateMany).not.toHaveBeenCalled();
    });

    it('soft-deletes the execution with its findings and actions, and records the history', async () => {
      prisma.ejecucion.findFirst.mockResolvedValue(ejecucion({ estado: 'FINALIZADA' }));
      prisma.hallazgo.findMany.mockResolvedValue([{ id: 'h-1' }, { id: 'h-2' }]);
      prisma.ejecucion.updateMany.mockResolvedValue({ count: 1 });

      await service.eliminar('e-1', 'Creada por error', ADMIN);

      expect(prisma.accion.updateMany).toHaveBeenCalledWith({
        where: { hallazgoId: { in: ['h-1', 'h-2'] }, deletedAt: null },
        data: { deletedAt: expect.any(Date) },
      });
      expect(prisma.hallazgo.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['h-1', 'h-2'] } },
        data: { deletedAt: expect.any(Date) },
      });
      expect(prisma.ejecucion.updateMany).toHaveBeenCalledWith({
        where: { id: 'e-1', deletedAt: null },
        data: { deletedAt: expect.any(Date) },
      });
      expect(prisma.ejecucion.delete).not.toHaveBeenCalled();
      expect(historialTipos()).toEqual(['HALLAZGO_ANULADO', 'HALLAZGO_ANULADO', 'ELIMINADO']);
    });

    it('fails when the execution does not exist or was already deleted', async () => {
      prisma.ejecucion.findFirst.mockResolvedValue(null);
      await expect(service.eliminar('e-1', 'Creada por error', ADMIN)).rejects.toThrow(
        'No encontramos esa auditoría',
      );
    });
  });
});
