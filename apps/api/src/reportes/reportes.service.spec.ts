import type { ReporteFiltros } from '@hesego/shared';
import ExcelJS from 'exceljs';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { reporteExcel } from './reporte-excel';
import { ReportesService } from './reportes.service';

const NOW = new Date('2026-11-30T15:00:00Z');
const AREA = '0190f0c0-0000-7000-8000-000000000001';
const SEDE = '0190a000-0000-7000-8000-0000000000c1';
const RESP = '0190f0c0-0000-7000-8000-000000000002';

class TestReportesService extends ReportesService {
  protected override now() {
    return NOW;
  }
}

const filtros = (f: Partial<ReporteFiltros> = {}): ReporteFiltros => ({
  desde: '2026-11-01',
  hasta: '2026-11-30',
  agrupacion: 'DIA',
  ...f,
});

describe('ReportesService', () => {
  let prisma: PrismaMock;
  let service: TestReportesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new TestReportesService(asPrismaService(prisma));
    prisma.ejecucion.findMany.mockResolvedValue([]);
    prisma.hallazgo.findMany.mockResolvedValue([]);
    prisma.accion.findMany.mockResolvedValue([]);
  });

  it('queries the Colombian calendar range and excludes soft-deleted rows', async () => {
    const r = await service.generar(filtros());
    expect(r.periodos).toHaveLength(30);
    const where = prisma.ejecucion.findMany.mock.calls[0][0].where;
    expect(where).toEqual({
      deletedAt: null,
      fecha: { gte: new Date('2026-11-01T05:00:00Z'), lt: new Date('2026-12-01T05:00:00Z') },
    });
    const [creados, cerrados] = prisma.hallazgo.findMany.mock.calls.map((c) => c[0].where);
    expect(creados).toMatchObject({ deletedAt: null, createdAt: { gte: expect.any(Date) } });
    expect(cerrados).toMatchObject({ deletedAt: null, estado: 'CERRADO' });
  });

  it('applies site, area, format type and responsible filters to every source', async () => {
    await service.generar(
      filtros({ sedeId: SEDE, areaId: AREA, tipoFormato: 'INSPECCION', responsableId: RESP }),
    );
    expect(prisma.ejecucion.findMany.mock.calls[0][0].where).toMatchObject({
      tipo: 'INSPECCION',
      sedeId: SEDE,
      areaId: AREA,
      responsableId: RESP,
    });
    expect(prisma.hallazgo.findMany.mock.calls[0][0].where).toMatchObject({
      tipoFormato: 'INSPECCION',
      sedeId: SEDE,
      areaId: AREA,
      acciones: { some: { responsableId: RESP, deletedAt: null } },
    });
    for (const [args] of prisma.accion.findMany.mock.calls) {
      expect(args.where).toMatchObject({
        deletedAt: null,
        responsableId: RESP,
        hallazgo: { deletedAt: null, tipoFormato: 'INSPECCION', sedeId: SEDE, areaId: AREA },
      });
    }
  });

  it('counts a NO as met only when its finding was closed and not deleted', async () => {
    const bloque = { clave: 'INSP-B01', titulo: 'Orden y aseo', orden: 1 };
    prisma.ejecucion.findMany.mockResolvedValue([
      {
        tipo: 'INSPECCION',
        fecha: new Date('2026-11-10T15:00:00Z'),
        sede: { id: SEDE, nombre: 'Jamundí' },
        area: { id: AREA, nombre: 'Almacén' },
        respuestas: [
          { valor: 'SI', hallazgo: null, item: { bloque } },
          { valor: 'NO', hallazgo: { estado: 'CERRADO', deletedAt: null }, item: { bloque } },
          { valor: 'NO', hallazgo: { estado: 'CERRADO', deletedAt: NOW }, item: { bloque } },
          { valor: 'NO', hallazgo: { estado: 'EN_GESTION', deletedAt: null }, item: { bloque } },
        ],
      },
    ]);
    const r = await service.generar(filtros());
    expect(r.resumen.cumplimiento).toBe(50);
    expect(r.series.find((s) => s.periodo === '2026-11-10')?.cumplimientoInspeccion).toBe(50);
  });

  it('marks open actions overdue only when their deadline has passed', async () => {
    const ana = { id: RESP, nombre: 'Ana' };
    prisma.accion.findMany
      .mockResolvedValueOnce([]) // executed
      .mockResolvedValueOnce([]) // assigned
      .mockResolvedValueOnce([
        { estado: 'PENDIENTE', fechaLimite: new Date('2026-11-20T00:00:00Z'), responsable: ana },
        { estado: 'EN_PROCESO', fechaLimite: new Date('2026-11-30T00:00:00Z'), responsable: ana },
      ]);
    const r = await service.generar(filtros());
    expect(r.resumen.accionesVencidas).toBe(1);
    expect(r.responsables).toEqual([expect.objectContaining({ responsable: ana, vencidas: 1 })]);
  });
});

describe('reporteExcel', () => {
  it('writes the filters, the summary and one sheet per indicator', async () => {
    const prisma = createPrismaMock();
    prisma.ejecucion.findMany.mockResolvedValue([]);
    prisma.hallazgo.findMany.mockResolvedValue([
      {
        createdAt: new Date('2026-11-05T15:00:00Z'),
        sede: { id: SEDE, nombre: 'Jamundí' },
        area: null,
      },
    ]);
    prisma.accion.findMany.mockResolvedValue([]);
    const reporte = await new TestReportesService(asPrismaService(prisma)).generar(
      filtros({ agrupacion: 'MES' }),
    );

    const buffer = await reporteExcel(reporte, { sede: 'Jamundí', area: 'Almacén' });
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(buffer as unknown as ArrayBuffer);

    expect(libro.worksheets.map((w) => w.name)).toEqual([
      'Resumen',
      'Por periodo',
      'Por sede y área',
      'Por bloque legal',
      'Por responsable',
    ]);
    const resumen = libro.getWorksheet('Resumen')!;
    const valores = resumen.getSheetValues().flat().filter(Boolean);
    expect(valores).toEqual(
      expect.arrayContaining(['Sede', 'Jamundí', 'Área', 'Almacén', 'Responsable', 'Todos']),
    );
    const periodo = libro.getWorksheet('Por periodo')!;
    expect(periodo.getRow(2).getCell(1).value).toBe('nov 2026');
    expect(periodo.getRow(2).getCell(4).value).toBe(1);
    expect(libro.getWorksheet('Por responsable')!.getRow(2).getCell(1).value).toBe(
      'Sin datos para los filtros elegidos.',
    );
  });
});
