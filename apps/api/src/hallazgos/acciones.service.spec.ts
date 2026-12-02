import { ConflictException, NotFoundException } from '@nestjs/common';
import { ReglaNegocioError, type AccionDto, type Actor } from '@hesego/shared';
import { HistorialService } from '../historial/historial.service';
import type { PrismaService } from '../prisma/prisma.service';
import { AccionesService } from './acciones.service';
import { FakeDb } from './testing/fake-db';

const SST_1: Actor = { id: 'sst-1', role: 'AUDITOR' };
const SST_2: Actor = { id: 'sst-2', role: 'AUDITOR' };
const RESP: Actor = { id: 'resp-1', role: 'AUDITADO' };
const OTRO: Actor = { id: 'resp-2', role: 'AUDITADO' };
/** An audited user with no action assigned: cannot assign nor verify. */
const INSP: Actor = { id: 'insp-1', role: 'AUDITADO' };

/** Fixed clock: 2026-11-27 10:00 in Colombia. */
const NOW = new Date('2026-11-27T15:00:00Z');

class TestAccionesService extends AccionesService {
  clock = NOW;
  constructor(private readonly db: FakeDb) {
    const prisma = db.asPrisma() as PrismaService;
    super(prisma, new HistorialService(prisma));
  }
  protected override now(): Date {
    return this.clock;
  }
  override async getDto(id: string): Promise<AccionDto> {
    return this.db.accion(id) as unknown as AccionDto;
  }
}

async function expectRegla(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ReglaNegocioError);
  await promise.catch((e: ReglaNegocioError) => expect(e.code).toBe(code));
}

describe('AccionesService · finding lifecycle', () => {
  let db: FakeDb;
  let service: TestAccionesService;
  const asignacion = {
    descripcion: 'Instalar barandas',
    responsableId: RESP.id,
    fechaLimite: '2026-12-10',
  };

  beforeEach(() => {
    db = new FakeDb();
    for (const a of [SST_1, SST_2, RESP, OTRO, INSP]) db.addUser(a.id, a.role);
    db.addHallazgo('h-legal', 'AUDITORIA_LEGAL', 'LEGAL-B08-I05');
    db.addHallazgo('h-insp', 'INSPECCION', 'INSP-27');
    service = new TestAccionesService(db);
  });

  const historialTipos = () => db.historial.map((e) => e.tipo);

  describe('assign (Abierto → acción pendiente)', () => {
    it('creates action #1, moves the finding to EN_GESTION, records history and alerts the responsible', async () => {
      const accion = await service.asignar('h-insp', asignacion, SST_1);

      expect(accion).toEqual(
        expect.objectContaining({ numero: 1, estado: 'PENDIENTE', responsableId: RESP.id }),
      );
      expect(db.hallazgo('h-insp').estado).toBe('EN_GESTION');
      expect(historialTipos()).toEqual(['ACCION_ASIGNADA', 'ESTADO_CAMBIADO']);
      expect(db.alertas).toEqual([
        expect.objectContaining({ userId: RESP.id, tipo: 'ACCION_ASIGNADA' }),
      ]);
    });

    it('only SST professionals can assign', async () => {
      await expectRegla(service.asignar('h-insp', asignacion, RESP), 'SIN_PERMISO');
      await expectRegla(service.asignar('h-insp', asignacion, INSP), 'SIN_PERMISO');
    });

    it('rejects a deadline in the past (Colombia calendar)', async () => {
      await expectRegla(
        service.asignar('h-insp', { ...asignacion, fechaLimite: '2026-11-26' }, SST_1),
        'FECHA_LIMITE_PASADA',
      );
    });

    it('rejects a second action while one is in progress', async () => {
      await service.asignar('h-insp', asignacion, SST_1);
      await expectRegla(service.asignar('h-insp', asignacion, SST_1), 'HALLAZGO_CON_ACCION_ACTIVA');
    });

    it('rejects inactive responsible users', async () => {
      db.users.find((u) => u.id === RESP.id)!.activo = false;
      await expect(service.asignar('h-insp', asignacion, SST_1)).rejects.toThrow(
        'El responsable elegido',
      );
    });

    it('fails clearly for an unknown finding', async () => {
      await expect(service.asignar('nope', asignacion, SST_1)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('progress and execution', () => {
    let accionId: string;
    beforeEach(async () => {
      accionId = (await service.asignar('h-insp', asignacion, SST_1)).id;
    });

    it('the responsible registers progress (pendiente → en proceso)', async () => {
      await service.registrarAvance(accionId, { avance: 'Se compraron materiales' }, RESP);
      expect(db.accion(accionId)).toEqual(
        expect.objectContaining({ estado: 'EN_PROCESO', avance: 'Se compraron materiales' }),
      );
    });

    it('other collaborators cannot manage an action that is not theirs', async () => {
      await expectRegla(service.registrarAvance(accionId, { avance: 'x' }, OTRO), 'SIN_PERMISO');
      await expectRegla(
        service.ejecutar(accionId, { descripcionEjecucion: 'x' }, OTRO),
        'SIN_PERMISO',
      );
    });

    it('rule: cannot be marked executed without at least one evidence', async () => {
      await expectRegla(
        service.ejecutar(accionId, { descripcionEjecucion: 'Barandas instaladas' }, RESP),
        'EJECUCION_SIN_EVIDENCIA',
      );
      expect(db.accion(accionId).estado).toBe('PENDIENTE');
    });

    it('rule: compares the real execution date with the deadline', async () => {
      db.addEvidencia(accionId);
      await service.ejecutar(accionId, { descripcionEjecucion: 'Barandas instaladas' }, RESP);
      expect(db.accion(accionId)).toEqual(
        expect.objectContaining({ estado: 'EJECUTADA', ejecutadaPorId: RESP.id, aTiempo: true }),
      );
    });

    it('marks late execution when done after the deadline', async () => {
      db.addEvidencia(accionId);
      service.clock = new Date('2026-12-11T15:00:00Z');
      await service.ejecutar(accionId, { descripcionEjecucion: 'Barandas instaladas' }, RESP);
      expect(db.accion(accionId).aTiempo).toBe(false);
    });

    it('notifies SST professionals allowed to verify', async () => {
      db.addEvidencia(accionId);
      await service.ejecutar(accionId, { descripcionEjecucion: 'Barandas instaladas' }, RESP);
      const verificacion = db.alertas
        .filter((a) => a.tipo === 'VERIFICACION_PENDIENTE')
        .map((a) => a.userId);
      expect(verificacion.sort()).toEqual([SST_1.id, SST_2.id]);
    });

    it('detects concurrent changes instead of overwriting', async () => {
      db.addEvidencia(accionId);
      const original = db.accionModel.updateMany;
      db.accionModel.updateMany = async () => ({ count: 0 });
      await expect(
        service.ejecutar(accionId, { descripcionEjecucion: 'Barandas instaladas' }, RESP),
      ).rejects.toBeInstanceOf(ConflictException);
      db.accionModel.updateMany = original;
    });
  });

  describe('verification', () => {
    let accionId: string;
    beforeEach(async () => {
      accionId = (await service.asignar('h-legal', asignacion, SST_1)).id;
      db.addEvidencia(accionId);
    });

    it('rule: the executor cannot verify, even being an SST professional', async () => {
      await service.ejecutar(accionId, { descripcionEjecucion: 'Hecho por SST' }, SST_2);
      await expectRegla(
        service.verificar(accionId, { eficaz: true }, SST_2),
        'VERIFICADOR_ES_EJECUTOR',
      );
      await expectRegla(service.iniciarVerificacion(accionId, SST_2), 'VERIFICADOR_ES_EJECUTOR');
    });

    it('only SST professionals verify', async () => {
      await service.ejecutar(accionId, { descripcionEjecucion: 'Hecho' }, RESP);
      await expectRegla(service.verificar(accionId, { eficaz: true }, INSP), 'SIN_PERMISO');
    });

    it('cannot verify before execution', async () => {
      await expectRegla(
        service.verificar(accionId, { eficaz: true }, SST_2),
        'TRANSICION_INVALIDA',
      );
    });

    it('effective: closes the finding and links legal evidence to the requirement', async () => {
      await service.ejecutar(
        accionId,
        { descripcionEjecucion: 'Procedimiento EPP actualizado' },
        RESP,
      );
      await service.iniciarVerificacion(accionId, SST_2);
      expect(db.accion(accionId).estado).toBe('EN_VERIFICACION');

      await service.verificar(accionId, { eficaz: true }, SST_2);

      expect(db.accion(accionId)).toEqual(
        expect.objectContaining({ estado: 'EFICAZ', eficaz: true, verificadaPorId: SST_2.id }),
      );
      expect(db.hallazgo('h-legal')).toEqual(
        expect.objectContaining({ estado: 'CERRADO', closedById: SST_2.id }),
      );
      expect(db.evidencias.every((e) => e.requisitoClave === 'LEGAL-B08-I05')).toBe(true);
      expect(historialTipos()).toContain('HALLAZGO_CERRADO');
    });

    it('inspection evidence is not linked to a legal requirement', async () => {
      const id = (await service.asignar('h-insp', asignacion, SST_1)).id;
      db.addEvidencia(id);
      await service.ejecutar(id, { descripcionEjecucion: 'Hecho' }, RESP);
      await service.verificar(id, { eficaz: true }, SST_2);
      expect(
        db.evidencias.filter((e) => e.accionId === id).every((e) => e.requisitoClave === null),
      ).toBe(true);
    });

    it('not effective: the finding goes back to planning and the old action stays in the history', async () => {
      await service.ejecutar(accionId, { descripcionEjecucion: 'Intento 1' }, RESP);
      await service.verificar(
        accionId,
        { eficaz: false, comentario: 'La condición persiste' },
        SST_1,
      );

      expect(db.accion(accionId).estado).toBe('NO_EFICAZ');
      expect(db.hallazgo('h-legal').estado).toBe('ABIERTO');
      expect(db.acciones).toHaveLength(1);

      const segunda = await service.asignar(
        'h-legal',
        { ...asignacion, descripcion: 'Intento 2' },
        SST_1,
      );
      expect(segunda).toEqual(expect.objectContaining({ numero: 2, estado: 'PENDIENTE' }));
      expect(db.hallazgo('h-legal').estado).toBe('EN_GESTION');
      expect(db.acciones.map((a) => a.estado)).toEqual(['NO_EFICAZ', 'PENDIENTE']);
    });

    it('not effective with a new action assigns it in the same step', async () => {
      await service.ejecutar(accionId, { descripcionEjecucion: 'Intento 1' }, RESP);
      await service.verificar(
        accionId,
        {
          eficaz: false,
          comentario: 'La condición persiste',
          nuevaAccion: {
            descripcion: 'Intento 2',
            responsableId: OTRO.id,
            fechaLimite: '2026-12-20',
          },
        },
        SST_1,
      );

      expect(db.acciones.map((a) => [a.numero, a.estado, a.responsableId])).toEqual([
        [1, 'NO_EFICAZ', RESP.id],
        [2, 'PENDIENTE', OTRO.id],
      ]);
      expect(db.hallazgo('h-legal').estado).toBe('EN_GESTION');
    });

    it('full cycle twice: not effective, then effective, closes the finding', async () => {
      await service.ejecutar(accionId, { descripcionEjecucion: 'Intento 1' }, RESP);
      await service.verificar(accionId, { eficaz: false, comentario: 'Persiste' }, SST_1);
      const segunda = (await service.asignar('h-legal', asignacion, SST_1)).id;
      db.addEvidencia(segunda);
      await service.registrarAvance(segunda, { avance: 'En curso' }, RESP);
      await service.ejecutar(segunda, { descripcionEjecucion: 'Intento 2' }, RESP);
      await service.verificar(segunda, { eficaz: true }, SST_2);

      expect(db.hallazgo('h-legal').estado).toBe('CERRADO');
      await expectRegla(service.asignar('h-legal', asignacion, SST_1), 'HALLAZGO_CERRADO');
    });
  });

  describe('history', () => {
    it('is append-only: every step adds an entry with user and timestamp, nothing is updated', async () => {
      const id = (await service.asignar('h-insp', asignacion, SST_1)).id;
      db.addEvidencia(id);
      await service.registrarAvance(id, { avance: 'Avance' }, RESP);
      await service.ejecutar(id, { descripcionEjecucion: 'Hecho' }, RESP);
      await service.verificar(id, { eficaz: true }, SST_2);

      expect(historialTipos()).toEqual([
        'ACCION_ASIGNADA',
        'ESTADO_CAMBIADO',
        'AVANCE_REGISTRADO',
        'ACCION_EJECUTADA',
        'EFICACIA_VERIFICADA',
        'HALLAZGO_CERRADO',
      ]);
      expect(db.historial.every((e) => typeof e.userId === 'string')).toBe(true);
      expect(db.historial.map((e) => e.userId)).toEqual([
        SST_1.id,
        SST_1.id,
        RESP.id,
        RESP.id,
        SST_2.id,
        SST_2.id,
      ]);
    });
  });
});
