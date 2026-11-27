import { describe, expect, it } from 'vitest';
import { cumplimientoPorGrupo, vencidasPorResponsable } from './panel';

const B1 = { clave: 'LEGAL-B01', titulo: 'SG-SST', orden: 1 };
const B2 = { clave: 'LEGAL-B02', titulo: 'Nómina', orden: 2 };

describe('cumplimientoPorGrupo', () => {
  it('computes SI over SI + NO per block, in block order, ignoring N/A', () => {
    const r = cumplimientoPorGrupo([
      { valor: 'NO', grupo: B2 },
      { valor: 'SI', grupo: B1 },
      { valor: 'SI', grupo: B1 },
      { valor: 'NO', grupo: B1 },
      { valor: 'NA', grupo: B1 },
      { valor: 'NA', grupo: B2 },
    ]);
    expect(r.map((g) => g.clave)).toEqual(['LEGAL-B01', 'LEGAL-B02']);
    expect(r[0]).toMatchObject({ si: 2, no: 1, na: 1, cumplimiento: 66.7 });
    expect(r[1]).toMatchObject({ si: 0, no: 1, cumplimiento: 0 });
  });

  it('counts NO answers with a closed finding as met, keeping the initial figure', () => {
    const [g] = cumplimientoPorGrupo([
      { valor: 'SI', grupo: B1 },
      { valor: 'NO', cerrado: true, grupo: B1 },
      { valor: 'NO', grupo: B1 },
      { valor: 'SI', cerrado: true, grupo: B1 },
    ]);
    expect(g).toMatchObject({ cumplimiento: 75, cumplimientoInicial: 50 });
  });

  it('returns null compliance when a block only has N/A', () => {
    expect(cumplimientoPorGrupo([{ valor: 'NA', grupo: B1 }])[0]!.cumplimiento).toBeNull();
  });
});

describe('vencidasPorResponsable', () => {
  const ana = { id: 'a', nombre: 'Ana' };
  const beto = { id: 'b', nombre: 'Beto' };
  it('counts overdue and due-soon actions per person, most overdue first', () => {
    const r = vencidasPorResponsable(
      [
        { responsable: ana, vencida: false, diasParaVencer: 1 },
        { responsable: beto, vencida: true, diasParaVencer: -3 },
        { responsable: ana, vencida: false, diasParaVencer: 10 },
        { responsable: beto, vencida: true, diasParaVencer: -1 },
      ],
      2,
    );
    expect(r).toEqual([
      { responsable: beto, vencidas: 2, porVencer: 0, abiertas: 2 },
      { responsable: ana, vencidas: 0, porVencer: 1, abiertas: 2 },
    ]);
  });
});
