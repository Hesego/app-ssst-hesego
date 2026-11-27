import { describe, expect, it } from 'vitest';
import {
  assertVersionEditable,
  assertVersionPublicable,
  criterioSchema,
  excluirCriterioSchema,
  puedeGestionarCatalogo,
} from './catalogo';
import { ReglaNegocioError } from './workflow';

describe('catalog rules', () => {
  it('only drafts can be edited', () => {
    expect(() => assertVersionEditable('BORRADOR')).not.toThrow();
    expect(() => assertVersionEditable('VIGENTE')).toThrow(/Crea un borrador/);
    expect(() => assertVersionEditable('ARCHIVADA')).toThrow(ReglaNegocioError);
  });

  it('a draft needs at least one block and no empty blocks to be published', () => {
    expect(() => assertVersionPublicable([])).toThrow(/no tiene bloques/);
    expect(() =>
      assertVersionPublicable([
        { titulo: 'A', items: 2 },
        { titulo: 'Vacío', items: 0 },
      ]),
    ).toThrow(/"Vacío" no tiene criterios/);
    expect(() => assertVersionPublicable([{ titulo: 'A', items: 1 }])).not.toThrow();
  });

  it('admin and SST professionals manage the catalog', () => {
    expect(puedeGestionarCatalogo('ADMIN')).toBe(true);
    expect(puedeGestionarCatalogo('PROFESIONAL_SST')).toBe(true);
    expect(puedeGestionarCatalogo('INSPECTOR')).toBe(false);
    expect(puedeGestionarCatalogo('RESPONSABLE')).toBe(false);
  });
});

describe('criterioSchema', () => {
  it('normalizes and de-duplicates norms', () => {
    const result = criterioSchema.parse({
      texto: 'Existe matriz legal actualizada',
      normas: ['Decreto  1072 de 2015 ', 'Decreto 1072 de 2015'],
    });
    expect(result.normas).toEqual(['Decreto 1072 de 2015']);
    expect(result.esAbierto).toBe(false);
  });
});

describe('excluirCriterioSchema', () => {
  it('requires a reason', () => {
    const result = excluirCriterioSchema.safeParse({
      itemId: '0190a000-0000-7000-8000-000000000001',
      motivo: '',
    });
    expect(result.success).toBe(false);
  });
});
