import type { Agrupacion, ReporteFiltros } from '@hesego/shared';

export type RangoRapido = 'ULTIMOS_30' | 'ESTE_MES' | 'ESTE_ANIO' | 'ANIO_ANTERIOR' | 'ULTIMOS_5';

export const RANGOS_RAPIDOS: { valor: RangoRapido; etiqueta: string }[] = [
  { valor: 'ULTIMOS_30', etiqueta: 'Últimos 30 días' },
  { valor: 'ESTE_MES', etiqueta: 'Este mes' },
  { valor: 'ESTE_ANIO', etiqueta: 'Este año' },
  { valor: 'ANIO_ANTERIOR', etiqueta: 'Año anterior' },
  { valor: 'ULTIMOS_5', etiqueta: 'Últimos 5 años' },
];

const restarDias = (fecha: string, dias: number) =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);

/** Dates and a sensible grouping for each quick range, from today's Colombian date. */
export function rangoRapido(
  rango: RangoRapido,
  hoy: string,
): { desde: string; hasta: string; agrupacion: Agrupacion } {
  const anio = Number(hoy.slice(0, 4));
  switch (rango) {
    case 'ULTIMOS_30':
      return { desde: restarDias(hoy, 29), hasta: hoy, agrupacion: 'DIA' };
    case 'ESTE_MES':
      return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, agrupacion: 'DIA' };
    case 'ESTE_ANIO':
      return { desde: `${anio}-01-01`, hasta: hoy, agrupacion: 'MES' };
    case 'ANIO_ANTERIOR':
      return { desde: `${anio - 1}-01-01`, hasta: `${anio - 1}-12-31`, agrupacion: 'MES' };
    case 'ULTIMOS_5':
      return { desde: `${anio - 4}-01-01`, hasta: hoy, agrupacion: 'ANIO' };
  }
}

/** Query string for /reportes and /reportes/excel; empty filters are left out. */
export function queryReporte(filtros: ReporteFiltros): string {
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor) params.set(clave, String(valor));
  }
  return params.toString();
}
