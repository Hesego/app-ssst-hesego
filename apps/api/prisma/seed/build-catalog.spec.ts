import { buildCatalog } from './build-catalog';
import { parseInspectionChecklist, parseLegalChecklist } from './parse-excel';
import { INSPECCION_XLSX, LEGAL_XLSX } from './sources';
import type { BuildResult, CatalogFormato, CatalogItem, RawFormato } from './types';

const countItems = (raw: RawFormato) => raw.bloques.reduce((n, b) => n + b.items.length, 0);
const versionItems = (formato: CatalogFormato, version: number): CatalogItem[] =>
  formato.versiones.find((v) => v.version === version)!.bloques.flatMap((b) => b.items);

describe('catalog seed', () => {
  let legalRaw: RawFormato;
  let inspeccionRaw: RawFormato;
  let result: BuildResult;
  let legal: CatalogFormato;
  let inspeccion: CatalogFormato;

  beforeAll(async () => {
    legalRaw = await parseLegalChecklist(LEGAL_XLSX);
    inspeccionRaw = await parseInspectionChecklist(INSPECCION_XLSX);
    result = buildCatalog(legalRaw, inspeccionRaw);
    legal = result.catalog.formatos.find((f) => f.codigo === 'FO-GH-33')!;
    inspeccion = result.catalog.formatos.find((f) => f.tipo === 'INSPECCION')!;
  });

  describe('parsing the Excel sources', () => {
    it('reads the 76 legal requirements in 13 blocks', () => {
      expect(legalRaw.bloques).toHaveLength(13);
      expect(countItems(legalRaw)).toBe(76);
    });

    it('reads the 72 inspection items in 3 groups (locativa 1-43, mecánica 44-59, eléctrica 60-72)', () => {
      expect(inspeccionRaw.bloques.map((b) => b.items.length)).toEqual([43, 16, 13]);
      expect(inspeccionRaw.bloques[1]!.items[0]!.numeroOrigen).toBe(44);
      expect(inspeccionRaw.bloques[2]!.items[0]!.numeroOrigen).toBe(60);
    });
  });

  describe('legal checklist', () => {
    it('removes the 3 duplicated requirements (73 remain)', () => {
      const items = versionItems(legal, 1);
      expect(items).toHaveLength(73);
      const claves = items.map((i) => i.clave);
      expect(claves).not.toContain('LEGAL-B01-I05');
      expect(claves).not.toContain('LEGAL-B11-I08');
      expect(claves).not.toContain('LEGAL-B11-I10');
    });

    it('keeps Ley 2466 de 2025 on the harassment policies kept in the human rights block', () => {
      const items = versionItems(legal, 1);
      for (const clave of ['LEGAL-B13-I01', 'LEGAL-B13-I02']) {
        expect(items.find((i) => i.clave === clave)!.normas).toContain('Ley 2466 de 2025');
      }
    });

    it('fixes the known text errors', () => {
      const text = JSON.stringify(versionItems(legal, 1));
      for (const wrong of ['y+I40', 'inst , itución', 'D E ACOSO', 'Poltica']) {
        expect(text).not.toContain(wrong);
      }
      const epp = versionItems(legal, 1).find((i) => i.clave === 'LEGAL-B08-I05')!;
      expect(epp.texto).toMatch(/que se requieren$/);
      expect(epp.notaValidacion).toBeDefined();
    });

    it('replaces outdated norms and flags the new ones for legal validation', () => {
      const allNormas = new Set(versionItems(legal, 1).flatMap((i) => i.normas));
      for (const old of [
        'Resolución 2346 de 2007',
        'Resolución 1918 de 2009',
        'Resolución 4502 de 2012',
        'Resolución 1409 de 2012',
      ]) {
        expect(allNormas.has(old)).toBe(false);
      }
      for (const nueva of [
        'Resolución 1843 de 2025',
        'Resolución 908 de 2025',
        'Resolución 4272 de 2021',
        'Resolución 0312 de 2019',
        'Ley 2101 de 2021',
        'Ley 1233 de 2008',
      ]) {
        const norma = result.catalog.normas.find((n) => n.nombre === nueva);
        expect(norma?.requiereValidacionJuridica).toBe(true);
      }
    });

    it('lists Decreto 2090 de 2003 only once per item', () => {
      for (const item of versionItems(legal, 1)) {
        expect(item.normas.filter((n) => n === 'Decreto 2090 de 2003').length).toBeLessThanOrEqual(
          1,
        );
      }
    });

    it('adds Resolución 0312 de 2019 only to the SG-SST blocks', () => {
      const bloques = legal.versiones[0]!.bloques;
      const withRes = bloques
        .filter((b) => b.items.every((i) => i.normas.includes('Resolución 0312 de 2019')))
        .map((b) => b.clave);
      expect(withRes).toEqual([
        'LEGAL-B01',
        'LEGAL-B03',
        'LEGAL-B04',
        'LEGAL-B05',
        'LEGAL-B06',
        'LEGAL-B07',
        'LEGAL-B08',
        'LEGAL-B09',
        'LEGAL-B10',
      ]);
    });

    it('updates the 42-hour workweek and Sunday surcharge requirements and flags them', () => {
      const items = versionItems(legal, 1);
      const jornada = items.find((i) => i.clave === 'LEGAL-B11-I01')!;
      expect(jornada.texto).toContain('15 de julio de 2026');
      expect(jornada.normas).toEqual(
        expect.arrayContaining(['Ley 2466 de 2025', 'Ley 2101 de 2021']),
      );
      expect(jornada.requiereValidacionJuridica).toBe(true);

      const recargo = items.find((i) => i.clave === 'LEGAL-B11-I02')!;
      expect(recargo.texto).toContain('90 %');
      expect(recargo.texto).toContain('100 %');
      expect(recargo.texto).not.toContain('80');
      expect(recargo.requiereValidacionJuridica).toBe(true);
    });

    it('keeps item order contiguous within each block', () => {
      for (const bloque of legal.versiones[0]!.bloques) {
        expect(bloque.items.map((i) => i.orden)).toEqual(bloque.items.map((_, idx) => idx + 1));
      }
    });
  });

  describe('inspection checklist', () => {
    it('merges the 3 duplicated conditions in the current version (69 remain)', () => {
      const items = versionItems(inspeccion, 1);
      expect(items).toHaveLength(69);
      const claves = items.map((i) => i.clave);
      for (const removed of ['INSP-24', 'INSP-23', 'INSP-33'])
        expect(claves).not.toContain(removed);
      for (const kept of ['INSP-12', 'INSP-13', 'INSP-16']) expect(claves).toContain(kept);
    });

    it('marks "(Otros)" items as open', () => {
      const open = versionItems(inspeccion, 1)
        .filter((i) => i.esAbierto)
        .map((i) => i.clave);
      expect(open).toEqual(['INSP-43', 'INSP-59', 'INSP-72']);
    });

    it('adds the emergency equipment group only to the draft version 2', () => {
      expect(inspeccion.versiones.map((v) => [v.version, v.estado])).toEqual([
        [1, 'VIGENTE'],
        [2, 'BORRADOR'],
      ]);
      expect(inspeccion.versiones[0]!.bloques.map((b) => b.clave)).not.toContain('INSP-EME');
      const draft = inspeccion.versiones[1]!.bloques;
      expect(draft.map((b) => b.clave)).toEqual(['INSP-LOC', 'INSP-MEC', 'INSP-ELE', 'INSP-EME']);
      expect(draft[3]!.items.every((i) => i.normas.length === 0)).toBe(true);
    });
  });

  it('reports every adjustment', () => {
    const categorias = new Set(result.report.map((e) => e.categoria));
    for (const c of [
      'duplicado-eliminado',
      'correccion-texto',
      'actualizacion-normativa',
      'norma-agregada',
      'revision-pendiente',
      'borrador',
    ] as const) {
      expect(categorias.has(c)).toBe(true);
    }
  });
});
