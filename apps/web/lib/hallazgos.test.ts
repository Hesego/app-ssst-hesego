import type { HallazgoListItem } from '@hesego/shared';
import { describe, expect, it } from 'vitest';
import { FILTROS_INICIALES, filtrarHallazgos, queryHallazgos } from './hallazgos';

const h = (over: Partial<HallazgoListItem>): HallazgoListItem =>
  ({
    id: 'h',
    codigo: 'H-0001',
    tipoFormato: 'INSPECCION',
    estado: 'ABIERTO',
    descripcion: 'Extintor sin recarga',
    item: { clave: 'INSP-12', texto: 'Extintores con carga vigente' },
    area: { id: 'a', nombre: 'Bodega Funza' },
    ejecucion: { id: 'e', codigo: 'INS-0001', fecha: '2026-11-27' },
    accionActual: null,
    createdAt: '2026-11-27T10:00:00Z',
    closedAt: null,
    ...over,
  }) as HallazgoListItem;

describe('findings filters', () => {
  it('builds the query string only with the server filters that are set', () => {
    expect(queryHallazgos(FILTROS_INICIALES)).toBe('');
    expect(
      queryHallazgos({ ...FILTROS_INICIALES, estado: 'ABIERTO', tipoFormato: 'AUDITORIA_LEGAL' }),
    ).toBe('?estado=ABIERTO&tipoFormato=AUDITORIA_LEGAL');
  });

  it('searches without accents or case across code, requirement and area', () => {
    const lista = [h({ id: '1' }), h({ id: '2', area: { id: 'b', nombre: 'Oficina' } })];
    expect(filtrarHallazgos(lista, { ...FILTROS_INICIALES, texto: 'FUNZA' })).toHaveLength(1);
    expect(filtrarHallazgos(lista, { ...FILTROS_INICIALES, texto: 'oficína' })).toHaveLength(1);
    expect(filtrarHallazgos(lista, { ...FILTROS_INICIALES, texto: 'insp-12' })).toHaveLength(2);
  });

  it('keeps only findings whose current action is overdue', () => {
    const vencida = h({
      id: 'v',
      accionActual: { vencida: true } as HallazgoListItem['accionActual'],
    });
    expect(
      filtrarHallazgos([h({}), vencida], { ...FILTROS_INICIALES, soloVencidos: true }),
    ).toEqual([vencida]);
  });
});
