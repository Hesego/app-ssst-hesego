/**
 * Main dashboard: compliance by block and area, open vs closed findings, overdue actions by
 * responsible person, and in-app alerts. Pure aggregation helpers live here so web and api agree.
 */
import type { UserRef } from './api-types';
import type { EjecucionEstado, RespuestaValor, TipoFormato } from './enums';
import { calcularProgreso } from './ejecuciones';

export type AlertaTipo =
  'ACCION_VENCIDA' | 'ACCION_POR_VENCER' | 'ACCION_ASIGNADA' | 'VERIFICACION_PENDIENTE';

export interface AlertaDto {
  id: string;
  tipo: AlertaTipo;
  titulo: string;
  mensaje: string;
  /** Finding to open when the alert is clicked. */
  hallazgoId: string | null;
  leida: boolean;
  createdAt: string;
}

export interface CumplimientoGrupo {
  clave: string;
  titulo: string;
  si: number;
  no: number;
  na: number;
  /** Current compliance (closed findings count as met); null when nothing applicable was answered. */
  cumplimiento: number | null;
  /** SI over SI + NO when the audit was filled. */
  cumplimientoInicial: number | null;
}

/** Inspections per site and area; area null groups inspections of the whole site. */
export interface CumplimientoArea {
  sede: { id: string; nombre: string };
  area: { id: string; nombre: string } | null;
  inspecciones: number;
  si: number;
  no: number;
  cumplimiento: number | null;
  ultimaFecha: string;
}

export interface VencidasPorResponsable {
  responsable: UserRef;
  vencidas: number;
  porVencer: number;
  abiertas: number;
}

export interface PanelDto {
  /** Latest legal audit, with compliance per block. */
  auditoriaLegal: {
    ejecucion: { id: string; codigo: string; fecha: string; estado: EjecucionEstado };
    cumplimiento: number | null;
    bloques: CumplimientoGrupo[];
  } | null;
  /** Inspections of the last `diasInspecciones` days, aggregated per site and area. */
  areas: CumplimientoArea[];
  diasInspecciones: number;
  hallazgos: {
    abiertos: number;
    enGestion: number;
    cerrados: number;
    porTipo: Record<TipoFormato, { sinCerrar: number; cerrados: number }>;
  };
  acciones: {
    abiertas: number;
    vencidas: number;
    porVencer: number;
    ejecutadasATiempo: number;
    ejecutadasTarde: number;
    porResponsable: VencidasPorResponsable[];
  };
}

/** Groups answers by block (in block order) and computes compliance for each one. */
export function cumplimientoPorGrupo(
  respuestas: {
    valor: RespuestaValor;
    /** The NO created a finding that was closed as effective. */
    cerrado?: boolean;
    grupo: { clave: string; titulo: string; orden: number };
  }[],
): CumplimientoGrupo[] {
  const grupos = new Map<
    string,
    { titulo: string; orden: number; valores: RespuestaValor[]; cerrados: number }
  >();
  for (const r of respuestas) {
    const g = grupos.get(r.grupo.clave) ?? {
      titulo: r.grupo.titulo,
      orden: r.grupo.orden,
      valores: [],
      cerrados: 0,
    };
    g.valores.push(r.valor);
    if (r.valor === 'NO' && r.cerrado) g.cerrados += 1;
    grupos.set(r.grupo.clave, g);
  }
  return [...grupos.entries()]
    .sort(([, a], [, b]) => a.orden - b.orden)
    .map(([clave, g]) => {
      const p = calcularProgreso(g.valores, g.cerrados);
      return {
        clave,
        titulo: g.titulo,
        si: p.si,
        no: p.no,
        na: p.na,
        cumplimiento: p.cumplimiento,
        cumplimientoInicial: p.cumplimientoInicial,
      };
    });
}

/** Open actions per responsible person, most overdue first. */
export function vencidasPorResponsable(
  acciones: { responsable: UserRef; vencida: boolean; diasParaVencer: number }[],
  diasAviso: number,
): VencidasPorResponsable[] {
  const porId = new Map<string, VencidasPorResponsable>();
  for (const a of acciones) {
    const fila = porId.get(a.responsable.id) ?? {
      responsable: a.responsable,
      vencidas: 0,
      porVencer: 0,
      abiertas: 0,
    };
    fila.abiertas += 1;
    if (a.vencida) fila.vencidas += 1;
    else if (a.diasParaVencer <= diasAviso) fila.porVencer += 1;
    porId.set(a.responsable.id, fila);
  }
  return [...porId.values()].sort(
    (a, b) =>
      b.vencidas - a.vencidas ||
      b.porVencer - a.porVencer ||
      a.responsable.nombre.localeCompare(b.responsable.nombre, 'es'),
  );
}

export interface AlertasResumenDto {
  noLeidas: number;
  alertas: AlertaDto[];
}
