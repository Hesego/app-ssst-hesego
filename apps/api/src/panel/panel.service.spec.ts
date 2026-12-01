import { ConfigService } from '@nestjs/config';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { PanelService } from './panel.service';

const NOW = new Date('2026-11-27T15:00:00Z');

class TestPanelService extends PanelService {
  protected override now() {
    return NOW;
  }
}

const bloque = (n: number) => ({ clave: `LEGAL-B0${n}`, titulo: `Bloque ${n}`, orden: n });

describe('PanelService', () => {
  let prisma: PrismaMock;
  let service: TestPanelService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new TestPanelService(
      asPrismaService(prisma),
      new ConfigService({ ALERTAS_DIAS_AVISO: 2 }),
    );
    prisma.ejecucion.findFirst.mockResolvedValue(null);
    prisma.ejecucion.findMany.mockResolvedValue([]);
    prisma.hallazgo.groupBy.mockResolvedValue([]);
    prisma.accion.findMany.mockResolvedValue([]);
    prisma.accion.count.mockResolvedValue(0);
  });

  it('works with no data yet', async () => {
    const r = await service.resumen();
    expect(r.auditoriaLegal).toBeNull();
    expect(r.areas).toEqual([]);
    expect(r.hallazgos).toMatchObject({ abiertos: 0, enGestion: 0, cerrados: 0 });
    expect(r.acciones).toMatchObject({ abiertas: 0, vencidas: 0, porResponsable: [] });
  });

  it('computes compliance per block of the latest legal audit', async () => {
    prisma.ejecucion.findFirst.mockResolvedValue({
      id: 'aud-1',
      consecutivo: 3,
      fecha: NOW,
      estado: 'EN_CURSO',
    });
    prisma.respuesta.findMany.mockResolvedValue([
      { valor: 'SI', item: { bloque: bloque(1) } },
      { valor: 'NO', item: { bloque: bloque(1) } },
      {
        valor: 'NO',
        hallazgo: { estado: 'CERRADO', deletedAt: null },
        item: { bloque: bloque(1) },
      },
      { valor: 'SI', item: { bloque: bloque(2) } },
      { valor: 'NA', item: { bloque: bloque(2) } },
    ]);
    const { auditoriaLegal } = await service.resumen();
    expect(auditoriaLegal?.ejecucion.codigo).toBe('AUD-0003');
    // 2 SI + 1 NO closed as effective over 4 evaluated.
    expect(auditoriaLegal?.cumplimiento).toBe(75);
    expect(auditoriaLegal?.bloques.map((b) => b.cumplimiento)).toEqual([66.7, 100]);
    expect(auditoriaLegal?.bloques[0]?.cumplimientoInicial).toBe(33.3);
  });

  it('aggregates inspections per site and area, lowest compliance first', async () => {
    const sede = { id: 's1', nombre: 'Jamundí' };
    const bodega = { id: 'a1', nombre: 'Bodega' };
    const oficina = { id: 'a2', nombre: 'Oficina' };
    prisma.ejecucion.findMany.mockResolvedValue([
      {
        fecha: new Date('2026-11-01T12:00:00Z'),
        sede,
        area: oficina,
        respuestas: [{ valor: 'SI' }],
      },
      {
        fecha: new Date('2026-11-10T12:00:00Z'),
        sede,
        area: bodega,
        respuestas: [{ valor: 'NO' }, { valor: 'SI' }],
      },
      {
        fecha: new Date('2026-11-20T12:00:00Z'),
        sede,
        area: bodega,
        respuestas: [{ valor: 'NO' }],
      },
      // Inspection of the whole site, without an area.
      { fecha: new Date('2026-11-21T12:00:00Z'), sede, area: null, respuestas: [{ valor: 'SI' }] },
    ]);
    const { areas } = await service.resumen();
    expect(areas).toEqual([
      {
        sede,
        area: bodega,
        inspecciones: 2,
        si: 1,
        no: 2,
        cumplimiento: 33.3,
        ultimaFecha: '2026-11-20T12:00:00.000Z',
      },
      {
        sede,
        area: oficina,
        inspecciones: 1,
        si: 1,
        no: 0,
        cumplimiento: 100,
        ultimaFecha: '2026-11-01T12:00:00.000Z',
      },
      {
        sede,
        area: null,
        inspecciones: 1,
        si: 1,
        no: 0,
        cumplimiento: 100,
        ultimaFecha: '2026-11-21T12:00:00.000Z',
      },
    ]);
    expect(prisma.ejecucion.findMany.mock.calls[0][0].where.fecha.gte).toEqual(
      new Date('2026-08-29T15:00:00Z'),
    );
  });

  it('counts findings by state and format, and overdue actions by responsible person', async () => {
    prisma.hallazgo.groupBy.mockResolvedValue([
      { estado: 'ABIERTO', tipoFormato: 'INSPECCION', _count: { _all: 2 } },
      { estado: 'EN_GESTION', tipoFormato: 'AUDITORIA_LEGAL', _count: { _all: 1 } },
      { estado: 'CERRADO', tipoFormato: 'INSPECCION', _count: { _all: 4 } },
    ]);
    const ana = { id: 'u1', nombre: 'Ana' };
    prisma.accion.findMany.mockResolvedValue([
      { estado: 'PENDIENTE', fechaLimite: new Date('2026-11-20T00:00:00Z'), responsable: ana },
      { estado: 'EN_PROCESO', fechaLimite: new Date('2026-11-28T00:00:00Z'), responsable: ana },
    ]);
    prisma.accion.count.mockResolvedValueOnce(5).mockResolvedValueOnce(1);
    const { hallazgos, acciones } = await service.resumen();
    expect(hallazgos).toEqual({
      abiertos: 2,
      enGestion: 1,
      cerrados: 4,
      porTipo: {
        AUDITORIA_LEGAL: { sinCerrar: 1, cerrados: 0 },
        INSPECCION: { sinCerrar: 2, cerrados: 4 },
      },
    });
    expect(acciones).toEqual({
      abiertas: 2,
      vencidas: 1,
      porVencer: 1,
      ejecutadasATiempo: 5,
      ejecutadasTarde: 1,
      porResponsable: [{ responsable: ana, vencidas: 1, porVencer: 1, abiertas: 2 }],
    });
  });
});
