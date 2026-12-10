import { describe, expect, it } from 'vitest';
import {
  assertPuedeFinalizar,
  assertRespuestaValida,
  calcularProgreso,
  puedeCrearEjecucion,
  puedeEliminarEjecucion,
  puedeDiligenciarEjecucion,
  puedeVerEjecucion,
} from './ejecuciones';
import { activarCuentaSchema, invitarUsuarioSchema } from './schemas';
import { crearEjecucionSchema, responderSchema } from './ejecuciones';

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

describe('puedeVerEjecucion', () => {
  const ejecucion = { responsableId: 'aud-1', auditadoId: 'audt-1' };

  it('the audited person sees their own execution; other audited users do not', () => {
    expect(puedeVerEjecucion({ id: 'audt-1', role: 'AUDITADO' }, ejecucion)).toBe(true);
    expect(puedeVerEjecucion({ id: 'audt-2', role: 'AUDITADO' }, ejecucion)).toBe(false);
    expect(puedeVerEjecucion({ id: 'aud-1', role: 'AUDITOR' }, ejecucion)).toBe(true);
  });

  it('the responsible of any requirement sees the execution', () => {
    expect(puedeVerEjecucion({ id: 'resp-1', role: 'AUDITADO' }, ejecucion, true)).toBe(true);
  });
});

describe('registered people only', () => {
  const base = {
    formatoId: '0190a000-0000-7000-8000-000000000001',
    sedeId: '0190a000-0000-7000-8000-000000000002',
  };

  it('an execution does not need a single audited person (responsibles go per requirement)', () => {
    expect(crearEjecucionSchema.parse(base).auditadoId).toBeNull();
    expect(
      crearEjecucionSchema.safeParse({
        ...base,
        auditadoId: '0190a000-0000-7000-8000-000000000003',
      }).success,
    ).toBe(true);
  });

  it('the responsible of an answer is a user id, never a free-text name', () => {
    expect(responderSchema.safeParse({ valor: 'SI', responsableId: 'Juan Pérez' }).success).toBe(
      false,
    );
    const parsed = responderSchema.parse({ valor: 'SI', responsableTexto: 'Juan Pérez' });
    expect(parsed).not.toHaveProperty('responsableTexto');
    expect(parsed.responsableId).toBeNull();
  });

  it('an invitation defaults to role AUDITADO and needs a site', () => {
    const parsed = invitarUsuarioSchema.parse({
      email: ' Ana@Hesego.co ',
      nombre: 'Ana Gómez',
      sedeId: base.sedeId,
    });
    expect(parsed).toMatchObject({ email: 'ana@hesego.co', role: 'AUDITADO', areaId: null });
    expect(invitarUsuarioSchema.safeParse({ email: 'a@b.co', nombre: 'Ana' }).success).toBe(false);
  });

  it('activation needs a link token and a password of at least 10 characters', () => {
    const token = 'a'.repeat(43);
    expect(activarCuentaSchema.safeParse({ token, password: 'corta' }).success).toBe(false);
    expect(activarCuentaSchema.safeParse({ token, password: 'una-clave-larga' }).success).toBe(
      true,
    );
  });
});

describe('puedeEliminarEjecucion', () => {
  it('only the administrator can delete audits and inspections', () => {
    expect(puedeEliminarEjecucion('ADMIN')).toBe(true);
    expect(puedeEliminarEjecucion('AUDITOR')).toBe(false);
    expect(puedeEliminarEjecucion('AUDITADO')).toBe(false);
  });
});
