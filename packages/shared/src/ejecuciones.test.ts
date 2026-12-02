import { describe, expect, it } from 'vitest';
import {
  assertPuedeFinalizar,
  assertRespuestaValida,
  calcularProgreso,
  puedeCrearEjecucion,
  puedeDiligenciarEjecucion,
} from './ejecuciones';

describe('calcularProgreso', () => {
  it('counts answers and computes compliance over SI + NO (N/A excluded)', () => {
    expect(calcularProgreso(['SI', 'SI', 'SI', 'NO', 'NA', null])).toEqual({
      total: 6,
      respondidos: 5,
      si: 3,
      no: 1,
      na: 1,
      noCerrados: 0,
      cumplimiento: 75,
      cumplimientoInicial: 75,
    });
  });

  it('a NO whose finding was closed as effective adds to compliance; the initial figure is kept', () => {
    const p = calcularProgreso(['SI', 'NO', 'NO', 'NO', 'NA'], 2);
    expect(p).toMatchObject({ noCerrados: 2, cumplimiento: 75, cumplimientoInicial: 25 });
    expect(calcularProgreso(['SI', 'NO'], 5).noCerrados).toBe(1);
  });

  it('has no compliance figure until something applicable is answered', () => {
    expect(calcularProgreso([null, 'NA']).cumplimiento).toBeNull();
  });

  it('rounds to one decimal', () => {
    expect(calcularProgreso(['SI', 'SI', 'NO']).cumplimiento).toBe(66.7);
  });
});

describe('finishing', () => {
  it('requires every applicable criterion to be answered', () => {
    expect(() => assertPuedeFinalizar(calcularProgreso(['SI', null, null]))).toThrow(
      'Faltan 2 criterios por responder',
    );
    expect(() => assertPuedeFinalizar(calcularProgreso(['SI', null]))).toThrow('Falta 1 criterio');
    expect(() => assertPuedeFinalizar(calcularProgreso(['SI', 'NA']))).not.toThrow();
  });
});

describe('answers', () => {
  it('an open "(Otros)" criterion marked NO needs a description', () => {
    expect(() =>
      assertRespuestaValida({ valor: 'NO', esAbierto: true, textoAbierto: ' ' }),
    ).toThrow(/Otros/);
    expect(() =>
      assertRespuestaValida({ valor: 'NO', esAbierto: true, textoAbierto: 'Cable suelto' }),
    ).not.toThrow();
    expect(() => assertRespuestaValida({ valor: 'SI', esAbierto: true })).not.toThrow();
  });
});

describe('permissions', () => {
  it('auditors and admins start audits and inspections; audited users do not', () => {
    expect(puedeCrearEjecucion('AUDITOR', 'INSPECCION')).toBe(true);
    expect(puedeCrearEjecucion('AUDITOR', 'AUDITORIA_LEGAL')).toBe(true);
    expect(puedeCrearEjecucion('ADMIN', 'AUDITORIA_LEGAL')).toBe(true);
    expect(puedeCrearEjecucion('AUDITADO', 'INSPECCION')).toBe(false);
    expect(puedeCrearEjecucion('AUDITADO', 'AUDITORIA_LEGAL')).toBe(false);
  });

  it('only the owner or an auditor/admin fills an execution', () => {
    const ejecucion = { responsableId: 'aud-1' };
    expect(puedeDiligenciarEjecucion({ id: 'aud-1', role: 'AUDITOR' }, ejecucion)).toBe(true);
    expect(puedeDiligenciarEjecucion({ id: 'aud-2', role: 'AUDITOR' }, ejecucion)).toBe(true);
    expect(puedeDiligenciarEjecucion({ id: 'adm', role: 'ADMIN' }, ejecucion)).toBe(true);
    expect(puedeDiligenciarEjecucion({ id: 'x', role: 'AUDITADO' }, ejecucion)).toBe(false);
  });
});
