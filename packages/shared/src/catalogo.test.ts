import { describe, expect, it } from 'vitest';
import {
  assertVersionEditable,
  assertVersionPublicable,
  criterioSchema,
  excluirCriterioSchema,
  puedeGestionarCatalogo,
  puedeValidarNormas,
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

  it('admins and auditors manage the catalog', () => {
    expect(puedeGestionarCatalogo('ADMIN')).toBe(true);
    expect(puedeGestionarCatalogo('AUDITOR')).toBe(true);
    expect(puedeGestionarCatalogo('AUDITADO')).toBe(false);
  });

  it('admins always validate norms; auditors only with the privilege', () => {
    expect(puedeValidarNormas({ role: 'ADMIN', puedeValidarNormas: false })).toBe(true);
    expect(puedeValidarNormas({ role: 'AUDITOR', puedeValidarNormas: true })).toBe(true);
    expect(puedeValidarNormas({ role: 'AUDITOR', puedeValidarNormas: false })).toBe(false);
    // The flag alone is not enough: an audited user never validates.
    expect(puedeValidarNormas({ role: 'AUDITADO', puedeValidarNormas: true })).toBe(false);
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
