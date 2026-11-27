import { describe, expect, it } from 'vitest';
import type { AccionEstado } from './enums';
import { verificarEficaciaSchema } from './schemas';
import {
  assertFechaLimiteValida,
  assertPuedeAsignarAccion,
  assertPuedeEjecutar,
  assertPuedeVerificar,
  canTransition,
  derivarEstadoHallazgo,
  diasParaVencer,
  ejecutadaATiempo,
  estaVencida,
  fechaColombia,
  puedeGestionarAccion,
  puedeVerificarAccion,
  ReglaNegocioError,
} from './workflow';

const codeOf = (fn: () => void) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ReglaNegocioError) return error.code;
    throw error;
  }
  return undefined;
};

describe('action transitions', () => {
  it.each<[AccionEstado, boolean]>([
    ['PENDIENTE', true],
    ['EN_PROCESO', true],
    ['EJECUTADA', false],
    ['EN_VERIFICACION', false],
    ['EFICAZ', false],
    ['NO_EFICAZ', false],
  ])('execute from %s → %s', (estado, allowed) => {
    expect(canTransition(estado, 'EJECUTAR')).toBe(allowed);
  });

  it('verification starts only from EJECUTADA and decides from EJECUTADA or EN_VERIFICACION', () => {
    expect(canTransition('EJECUTADA', 'INICIAR_VERIFICACION')).toBe(true);
    expect(canTransition('EN_PROCESO', 'INICIAR_VERIFICACION')).toBe(false);
    expect(canTransition('EJECUTADA', 'VERIFICAR')).toBe(true);
    expect(canTransition('EN_VERIFICACION', 'VERIFICAR')).toBe(true);
    expect(canTransition('PENDIENTE', 'VERIFICAR')).toBe(false);
  });

  it('final states accept no event', () => {
    for (const evento of [
      'REGISTRAR_AVANCE',
      'EJECUTAR',
      'INICIAR_VERIFICACION',
      'VERIFICAR',
    ] as const) {
      expect(canTransition('EFICAZ', evento)).toBe(false);
      expect(canTransition('NO_EFICAZ', evento)).toBe(false);
    }
  });
});

describe('rule: executing requires a description and at least one evidence', () => {
  it('rejects a missing description', () => {
    expect(
      codeOf(() =>
        assertPuedeEjecutar({ estado: 'EN_PROCESO', descripcionEjecucion: '  ', evidencias: 2 }),
      ),
    ).toBe('EJECUCION_SIN_DESCRIPCION');
  });

  it('rejects zero evidence', () => {
    expect(
      codeOf(() =>
        assertPuedeEjecutar({
          estado: 'EN_PROCESO',
          descripcionEjecucion: 'Se instaló',
          evidencias: 0,
        }),
      ),
    ).toBe('EJECUCION_SIN_EVIDENCIA');
  });

  it('accepts a description with one evidence', () => {
    expect(() =>
      assertPuedeEjecutar({
        estado: 'PENDIENTE',
        descripcionEjecucion: 'Se instaló',
        evidencias: 1,
      }),
    ).not.toThrow();
  });

  it('rejects executing an action that is already executed', () => {
    expect(
      codeOf(() =>
        assertPuedeEjecutar({ estado: 'EJECUTADA', descripcionEjecucion: 'x', evidencias: 1 }),
      ),
    ).toBe('TRANSICION_INVALIDA');
  });
});

describe('rule: whoever executes cannot verify (per user, not per role)', () => {
  const base = {
    estado: 'EJECUTADA' as const,
    ejecutadaPorId: 'u-ejecutor',
    responsableId: 'u-responsable',
    eficaz: true,
    comentario: undefined,
  };

  it('rejects the executor', () => {
    expect(codeOf(() => assertPuedeVerificar({ ...base, verificadorId: 'u-ejecutor' }))).toBe(
      'VERIFICADOR_ES_EJECUTOR',
    );
  });

  it('rejects the assigned responsible person even if someone else marked it executed', () => {
    expect(codeOf(() => assertPuedeVerificar({ ...base, verificadorId: 'u-responsable' }))).toBe(
      'VERIFICADOR_ES_EJECUTOR',
    );
  });

  it('accepts a different user', () => {
    expect(() => assertPuedeVerificar({ ...base, verificadorId: 'u-otro' })).not.toThrow();
  });

  it('requires a comment when the action was not effective', () => {
    expect(
      codeOf(() => assertPuedeVerificar({ ...base, verificadorId: 'u-otro', eficaz: false })),
    ).toBe('NO_EFICAZ_SIN_COMENTARIO');
  });

  it('applies even to two SST professionals: role alone is not enough', () => {
    const accion = { responsableId: 'sst-1', ejecutadaPorId: 'sst-1' };
    expect(puedeVerificarAccion({ id: 'sst-1', role: 'PROFESIONAL_SST' }, accion)).toBe(false);
    expect(puedeVerificarAccion({ id: 'sst-2', role: 'PROFESIONAL_SST' }, accion)).toBe(true);
    expect(puedeVerificarAccion({ id: 'insp', role: 'INSPECTOR' }, accion)).toBe(false);
  });
});

describe('finding state', () => {
  it('derives ABIERTO, EN_GESTION and CERRADO from its actions', () => {
    expect(derivarEstadoHallazgo([])).toBe('ABIERTO');
    expect(derivarEstadoHallazgo([{ estado: 'EN_PROCESO' }])).toBe('EN_GESTION');
    expect(derivarEstadoHallazgo([{ estado: 'NO_EFICAZ' }])).toBe('ABIERTO');
    expect(derivarEstadoHallazgo([{ estado: 'NO_EFICAZ' }, { estado: 'PENDIENTE' }])).toBe(
      'EN_GESTION',
    );
    expect(derivarEstadoHallazgo([{ estado: 'NO_EFICAZ' }, { estado: 'EFICAZ' }])).toBe('CERRADO');
  });

  it('allows a new action only when the finding is open with no action in progress', () => {
    expect(() =>
      assertPuedeAsignarAccion({ hallazgoEstado: 'ABIERTO', acciones: [] }),
    ).not.toThrow();
    expect(() =>
      assertPuedeAsignarAccion({ hallazgoEstado: 'ABIERTO', acciones: [{ estado: 'NO_EFICAZ' }] }),
    ).not.toThrow();
    expect(
      codeOf(() =>
        assertPuedeAsignarAccion({
          hallazgoEstado: 'EN_GESTION',
          acciones: [{ estado: 'EJECUTADA' }],
        }),
      ),
    ).toBe('HALLAZGO_CON_ACCION_ACTIVA');
    expect(
      codeOf(() => assertPuedeAsignarAccion({ hallazgoEstado: 'CERRADO', acciones: [] })),
    ).toBe('HALLAZGO_CERRADO');
  });
});

describe('rule: real execution date vs deadline (Colombia calendar)', () => {
  it('uses Colombia time, not UTC', () => {
    // 2026-11-28 03:00 UTC is still 2026-11-27 in Colombia (UTC-5).
    expect(fechaColombia(new Date('2026-11-28T03:00:00Z'))).toBe('2026-11-27');
  });

  it('executing on the deadline day is on time; the day after is late', () => {
    expect(ejecutadaATiempo(new Date('2026-11-28T04:59:00Z'), '2026-11-27')).toBe(true);
    expect(ejecutadaATiempo(new Date('2026-11-28T05:00:00Z'), '2026-11-27')).toBe(false);
  });

  it('marks open actions as overdue after the deadline only', () => {
    const ahora = new Date('2026-11-27T15:00:00Z');
    expect(estaVencida('PENDIENTE', '2026-11-26', ahora)).toBe(true);
    expect(estaVencida('EN_PROCESO', '2026-11-27', ahora)).toBe(false);
    expect(estaVencida('EJECUTADA', '2026-11-01', ahora)).toBe(false);
  });

  it('counts days to the deadline', () => {
    const ahora = new Date('2026-11-27T15:00:00Z');
    expect(diasParaVencer('2026-11-30', ahora)).toBe(3);
    expect(diasParaVencer('2026-11-25', ahora)).toBe(-2);
  });

  it('rejects deadlines in the past', () => {
    const ahora = new Date('2026-11-27T15:00:00Z');
    expect(codeOf(() => assertFechaLimiteValida('2026-11-26', ahora))).toBe('FECHA_LIMITE_PASADA');
    expect(() => assertFechaLimiteValida('2026-11-27', ahora)).not.toThrow();
  });
});

describe('permissions', () => {
  it('the responsible person manages only their own action', () => {
    const accion = { responsableId: 'u-1' };
    expect(puedeGestionarAccion({ id: 'u-1', role: 'RESPONSABLE' }, accion)).toBe(true);
    expect(puedeGestionarAccion({ id: 'u-2', role: 'RESPONSABLE' }, accion)).toBe(false);
    expect(puedeGestionarAccion({ id: 'u-3', role: 'PROFESIONAL_SST' }, accion)).toBe(true);
  });
});

describe('verificarEficaciaSchema', () => {
  it('requires a comment when not effective', () => {
    expect(verificarEficaciaSchema.safeParse({ eficaz: false }).success).toBe(false);
    expect(
      verificarEficaciaSchema.safeParse({ eficaz: false, comentario: 'Persiste' }).success,
    ).toBe(true);
  });

  it('does not accept a new action when effective', () => {
    const nuevaAccion = {
      descripcion: 'Reinstalar',
      responsableId: '0190a000-0000-7000-8000-000000000001',
      fechaLimite: '2026-12-15',
    };
    expect(verificarEficaciaSchema.safeParse({ eficaz: true, nuevaAccion }).success).toBe(false);
  });
});
