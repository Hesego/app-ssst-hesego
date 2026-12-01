import type { HallazgoEstado, HallazgoListItem, TipoFormato } from '@hesego/shared';

export interface FiltrosHallazgos {
  estado: HallazgoEstado | '';
  tipoFormato: TipoFormato | '';
  sedeId: string;
  areaId: string;
  texto: string;
  soloVencidos: boolean;
}

export const FILTROS_INICIALES: FiltrosHallazgos = {
  estado: '',
  tipoFormato: '',
  sedeId: '',
  areaId: '',
  texto: '',
  soloVencidos: false,
};

/** Query string for the server-side filters (state, format, site, area). */
export function queryHallazgos(f: FiltrosHallazgos): string {
  const params = new URLSearchParams();
  if (f.estado) params.set('estado', f.estado);
  if (f.tipoFormato) params.set('tipoFormato', f.tipoFormato);
  if (f.sedeId) params.set('sedeId', f.sedeId);
  if (f.areaId) params.set('areaId', f.areaId);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Client-side filters: free text (code, requirement, description, responsible) and overdue. */
export function filtrarHallazgos(lista: HallazgoListItem[], f: FiltrosHallazgos) {
  const texto = normalizar(f.texto.trim());
  return lista.filter((h) => {
    if (f.soloVencidos && !h.accionActual?.vencida) return false;
    if (!texto) return true;
    const campos = [
      h.codigo,
      h.item.clave,
      h.item.texto,
      h.descripcion,
      h.sede.nombre,
      h.area?.nombre ?? '',
      h.accionActual?.responsable.nombre ?? '',
      h.ejecucion.codigo,
    ];
    return campos.some((c) => normalizar(c).includes(texto));
  });
}
