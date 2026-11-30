import { describe, expect, it } from 'vitest';
import { queryReporte, rangoRapido } from './reportes';

describe('rangoRapido', () => {
  const HOY = '2026-11-30';

  it('covers the last 30 days including today, by day', () => {
    expect(rangoRapido('ULTIMOS_30', HOY)).toEqual({
      desde: '2026-11-01',
      hasta: HOY,
      agrupacion: 'DIA',
    });
  });

  it('builds month, year, previous year and five-year ranges', () => {
    expect(rangoRapido('ESTE_MES', HOY)).toMatchObject({ desde: '2026-11-01', agrupacion: 'DIA' });
    expect(rangoRapido('ESTE_ANIO', HOY)).toMatchObject({ desde: '2026-01-01', agrupacion: 'MES' });
    expect(rangoRapido('ANIO_ANTERIOR', HOY)).toEqual({
      desde: '2025-01-01',
      hasta: '2025-12-31',
      agrupacion: 'MES',
    });
    expect(rangoRapido('ULTIMOS_5', HOY)).toMatchObject({
      desde: '2022-01-01',
      agrupacion: 'ANIO',
    });
  });
});

describe('queryReporte', () => {
  it('leaves out empty filters', () => {
    expect(
      queryReporte({
        desde: '2026-01-01',
        hasta: '2026-11-30',
        agrupacion: 'MES',
        areaId: undefined,
      }),
    ).toBe('desde=2026-01-01&hasta=2026-11-30&agrupacion=MES');
  });
});
