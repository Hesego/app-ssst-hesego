import type { BloqueEjecucionDto, CriterioEjecucionDto } from '@hesego/shared';
import { describe, expect, it } from 'vitest';
import { posicionInicial, siguientePendiente } from './navegacion';

const respondido = { valor: 'SI' } as CriterioEjecucionDto['respuesta'];
const excluido = { id: 'x' } as CriterioEjecucionDto['exclusion'];

function bloque(id: string, estados: ('pendiente' | 'respondido' | 'excluido')[]) {
  return {
    id,
    criterios: estados.map((e, i) => ({
      id: `${id}-${i}`,
      respuesta: e === 'respondido' ? respondido : null,
      exclusion: e === 'excluido' ? excluido : null,
    })),
  } as unknown as BloqueEjecucionDto;
}

describe('field inspection navigation', () => {
  it('starts on the first unanswered item', () => {
    const e = {
      bloques: [
        bloque('loc', ['respondido', 'excluido']),
        bloque('mec', ['respondido', 'pendiente']),
      ],
    };
    expect(posicionInicial(e)).toEqual({ bloqueId: 'mec', indice: 1 });
  });

  it('starts on the first item when everything is answered', () => {
    const e = { bloques: [bloque('loc', ['respondido'])] };
    expect(posicionInicial(e)).toEqual({ bloqueId: 'loc', indice: 0 });
  });

  it('jumps to the next pending item, skipping answered and excluded ones', () => {
    const e = {
      bloques: [
        bloque('loc', ['respondido', 'respondido', 'excluido']),
        bloque('mec', ['pendiente']),
      ],
    };
    expect(siguientePendiente(e, { bloqueId: 'loc', indice: 0 })).toEqual({
      bloqueId: 'mec',
      indice: 0,
    });
  });

  it('wraps around to pending items left behind', () => {
    const e = {
      bloques: [bloque('loc', ['pendiente', 'respondido']), bloque('mec', ['respondido'])],
    };
    expect(siguientePendiente(e, { bloqueId: 'mec', indice: 0 })).toEqual({
      bloqueId: 'loc',
      indice: 0,
    });
  });

  it('returns null when nothing is left to answer', () => {
    const e = { bloques: [bloque('loc', ['respondido', 'excluido'])] };
    expect(siguientePendiente(e, { bloqueId: 'loc', indice: 0 })).toBeNull();
  });
});
