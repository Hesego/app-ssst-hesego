import { describe, expect, it } from 'vitest';
import {
  construirReporte,
  contarPeriodos,
  etiquetaPeriodo,
  periodoDe,
  periodosEntre,
  rangoColombia,
  reporteFiltrosSchema,
  type DatosReporte,
  type ReporteFiltros,
} from './reportes';

const AHORA = new Date('2026-11-30T15:00:00Z');
const B1 = { clave: 'LEGAL-B01', titulo: 'Recursos', orden: 1 };
const JAMUNDI = { id: 's1', nombre: 'Jamundí' };
const NORTE = { id: 'a1', nombre: 'Almacén' };
const ANA = { id: 'u1', nombre: 'Ana' };
const LUIS = { id: 'u2', nombre: 'Luis' };

const vacio = (): DatosReporte => ({
  ejecuciones: [],
  hallazgosCreados: [],
  hallazgosCerrados: [],
  accionesEjecutadas: [],
  accionesAsignadas: [],
  accionesAbiertas: [],
});

const filtros = (f: Partial<ReporteFiltros> = {}): ReporteFiltros => ({
  desde: '2026-01-01',
  hasta: '2026-12-31',
  agrupacion: 'MES',
  ...f,
});

describe('periods', () => {
  it('builds period keys per grouping', () => {
    expect(periodoDe('2026-11-30', 'DIA')).toBe('2026-11-30');
    expect(periodoDe('2026-11-30', 'MES')).toBe('2026-11');
    expect(periodoDe('2026-11-30', 'ANIO')).toBe('2026');
  });

  it('lists every period in the range, crossing month and year boundaries', () => {
    expect(periodosEntre('2026-12-30', '2027-01-02', 'DIA')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(periodosEntre('2026-11-15', '2027-02-01', 'MES')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(periodosEntre('2024-06-01', '2026-01-01', 'ANIO')).toEqual(['2024', '2025', '2026']);
  });

  it('counts periods without building them', () => {
    expect(contarPeriodos('2026-01-01', '2026-12-31', 'DIA')).toBe(365);
    expect(contarPeriodos('2025-11-15', '2026-02-01', 'MES')).toBe(4);
    expect(contarPeriodos('2020-01-01', '2026-01-01', 'ANIO')).toBe(7);
  });

  it('labels periods in Spanish', () => {
    expect(etiquetaPeriodo('2026-11-03', 'DIA')).toBe('3 nov');
    expect(etiquetaPeriodo('2026-01', 'MES')).toBe('ene 2026');
    expect(etiquetaPeriodo('2026', 'ANIO')).toBe('2026');
  });

  it('covers whole Colombian calendar days (UTC-5)', () => {
    const r = rangoColombia('2026-11-01', '2026-11-30');
    expect(r.gte.toISOString()).toBe('2026-11-01T05:00:00.000Z');
    expect(r.lt.toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });
});

describe('reporteFiltrosSchema', () => {
  it('defaults to monthly grouping', () => {
    const r = reporteFiltrosSchema.parse({ desde: '2026-01-01', hasta: '2026-03-31' });
    expect(r.agrupacion).toBe('MES');
  });

  it('rejects an end date before the start date', () => {
    const r = reporteFiltrosSchema.safeParse({ desde: '2026-03-01', hasta: '2026-01-01' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['hasta']);
  });

  it('rejects daily grouping over more than a year', () => {
    const r = reporteFiltrosSchema.safeParse({
      desde: '2025-01-01',
      hasta: '2026-06-30',
      agrupacion: 'DIA',
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['agrupacion']);
  });

  it('only filters by area within a site', () => {
    const areaId = '0193f0a0-0000-7000-8000-000000000002';
    const sedeId = '0193f0a0-0000-7000-8000-000000000001';
    const base = { desde: '2026-01-01', hasta: '2026-03-31' };
    const r = reporteFiltrosSchema.safeParse({ ...base, areaId });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['areaId']);
    expect(reporteFiltrosSchema.safeParse({ ...base, sedeId, areaId }).success).toBe(true);
  });
});

describe('construirReporte', () => {
  it('returns every period with zeros when there is no data', () => {
    const r = construirReporte(vacio(), filtros(), AHORA);
    expect(r.periodos).toHaveLength(12);
    expect(r.series[0]).toMatchObject({
      periodo: '2026-01',
      hallazgosCreados: 0,
      cumplimientoAuditoria: null,
    });
    expect(r.resumen).toMatchObject({
      cumplimiento: null,
      porcentajeATiempo: null,
      diasPromedioCierre: null,
    });
    expect(r.areas).toEqual([]);
  });

  it('places records in the Colombian calendar period, not the UTC one', () => {
    const datos = vacio();
    // 2026-12-01 02:00 UTC is still 30 November in Colombia.
    datos.hallazgosCreados.push({
      createdAt: new Date('2026-12-01T02:00:00Z'),
      sede: JAMUNDI,
      area: null,
    });
    const r = construirReporte(datos, filtros(), AHORA);
    expect(r.series.find((s) => s.periodo === '2026-11')?.hallazgosCreados).toBe(1);
    expect(r.series.find((s) => s.periodo === '2026-12')?.hallazgosCreados).toBe(0);
  });

  it('computes compliance per period and type, counting closed findings as met', () => {
    const datos = vacio();
    datos.ejecuciones.push(
      {
        tipo: 'AUDITORIA_LEGAL',
        fecha: new Date('2026-03-10T15:00:00Z'),
        sede: JAMUNDI,
        area: null,
        respuestas: [
          { valor: 'SI', cerrado: false, bloque: B1 },
          { valor: 'NO', cerrado: true, bloque: B1 },
          { valor: 'NO', cerrado: false, bloque: B1 },
          { valor: 'NA', cerrado: false, bloque: B1 },
        ],
      },
      {
        tipo: 'INSPECCION',
        fecha: new Date('2026-03-20T15:00:00Z'),
        sede: JAMUNDI,
        area: NORTE,
        respuestas: [
          { valor: 'SI', cerrado: false, bloque: B1 },
          { valor: 'NO', cerrado: false, bloque: B1 },
        ],
      },
    );
    const r = construirReporte(datos, filtros(), AHORA);
    const marzo = r.series.find((s) => s.periodo === '2026-03');
    expect(marzo).toMatchObject({
      auditorias: 1,
      inspecciones: 1,
      cumplimientoAuditoria: 66.7,
      cumplimientoInspeccion: 50,
    });
    expect(r.resumen).toMatchObject({ auditorias: 1, inspecciones: 1, cumplimiento: 60 });
    expect(r.bloques).toHaveLength(1);
    expect(r.bloques[0]).toMatchObject({ clave: 'LEGAL-B01', cumplimiento: 66.7 });
  });

  it('groups activity per site and area, lowest compliance first', () => {
    const datos = vacio();
    const sur = { id: 'a2', nombre: 'Taller' };
    datos.ejecuciones.push(
      {
        tipo: 'INSPECCION',
        fecha: new Date('2026-05-01T15:00:00Z'),
        sede: JAMUNDI,
        area: NORTE,
        respuestas: [{ valor: 'SI', cerrado: false, bloque: B1 }],
      },
      {
        tipo: 'INSPECCION',
        fecha: new Date('2026-05-02T15:00:00Z'),
        sede: JAMUNDI,
        area: sur,
        respuestas: [{ valor: 'NO', cerrado: false, bloque: B1 }],
      },
      {
        tipo: 'AUDITORIA_LEGAL',
        fecha: new Date('2026-05-03T15:00:00Z'),
        sede: JAMUNDI,
        area: null,
        respuestas: [{ valor: 'NO', cerrado: false, bloque: B1 }],
      },
    );
    datos.hallazgosCreados.push({
      createdAt: new Date('2026-05-02T15:00:00Z'),
      sede: JAMUNDI,
      area: sur,
    });
    const r = construirReporte(datos, filtros(), AHORA);
    expect(r.areas.map((a) => [a.sede.nombre, a.area?.nombre ?? null])).toEqual([
      ['Jamundí', null],
      ['Jamundí', 'Taller'],
      ['Jamundí', 'Almacén'],
    ]);
    expect(r.areas[1]).toMatchObject({ inspecciones: 1, cumplimiento: 0, hallazgosCreados: 1 });
  });

  it('measures action timeliness per person and the average days to close findings', () => {
    const datos = vacio();
    datos.accionesAsignadas.push({ responsable: ANA }, { responsable: ANA }, { responsable: LUIS });
    datos.accionesEjecutadas.push(
      { ejecutadaAt: new Date('2026-06-01T15:00:00Z'), aTiempo: true, responsable: ANA },
      { ejecutadaAt: new Date('2026-06-02T15:00:00Z'), aTiempo: false, responsable: ANA },
      { ejecutadaAt: new Date('2026-07-02T15:00:00Z'), aTiempo: true, responsable: LUIS },
    );
    datos.accionesAbiertas.push(
      { estado: 'PENDIENTE', fechaLimite: '2026-11-01', responsable: LUIS },
      // Due in the future: not overdue yet.
      { estado: 'EN_PROCESO', fechaLimite: '2026-12-15', responsable: ANA },
    );
    datos.hallazgosCerrados.push(
      {
        createdAt: new Date('2026-06-01T15:00:00Z'),
        closedAt: new Date('2026-06-11T15:00:00Z'),
        sede: JAMUNDI,
        area: null,
      },
      {
        createdAt: new Date('2026-06-01T15:00:00Z'),
        closedAt: new Date('2026-06-06T15:00:00Z'),
        sede: JAMUNDI,
        area: null,
      },
    );
    const r = construirReporte(datos, filtros(), AHORA);
    expect(r.resumen).toMatchObject({
      accionesEjecutadas: 3,
      accionesATiempo: 2,
      porcentajeATiempo: 66.7,
      accionesVencidas: 1,
      hallazgosCerrados: 2,
      diasPromedioCierre: 7.5,
    });
    expect(r.series.find((s) => s.periodo === '2026-06')).toMatchObject({
      accionesATiempo: 1,
      accionesTarde: 1,
    });
    expect(r.responsables).toEqual([
      {
        responsable: LUIS,
        asignadas: 1,
        ejecutadasATiempo: 1,
        ejecutadasTarde: 0,
        vencidas: 1,
        porcentajeATiempo: 100,
      },
      {
        responsable: ANA,
        asignadas: 2,
        ejecutadasATiempo: 1,
        ejecutadasTarde: 1,
        vencidas: 0,
        porcentajeATiempo: 50,
      },
    ]);
  });
});
