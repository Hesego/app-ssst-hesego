/**
 * Reports: indicators over a date range, grouped by day, month or year (Colombia calendar).
 * Filters, period helpers and the pure aggregation live here so the api (JSON and Excel) and
 * the web (charts) agree on every number.
 */
import { z } from 'zod';
import type { AreaRef, SedeRef, UserRef } from './api-types';
import type { AccionEstado, RespuestaValor, TipoFormato } from './enums';
import { calcularProgreso } from './ejecuciones';
import { cumplimientoPorGrupo, type CumplimientoGrupo } from './panel';
import { fechaSchema, uuidSchema } from './schemas';
import { estaVencida, fechaColombia } from './workflow';

export const AGRUPACIONES = ['DIA', 'MES', 'ANIO'] as const;
export type Agrupacion = (typeof AGRUPACIONES)[number];

export const agrupacionLabel: Record<Agrupacion, string> = {
  DIA: 'Por día',
  MES: 'Por mes',
  ANIO: 'Por año',
};

/** Maximum number of periods per grouping, so charts stay readable. */
export const MAX_PERIODOS: Record<Agrupacion, number> = { DIA: 366, MES: 120, ANIO: 30 };

// ---------------------------------------------------------------------------
// Periods (calendar dates as YYYY-MM-DD, Colombia has no daylight saving: UTC-5)
// ---------------------------------------------------------------------------

const MS_DIA = 86_400_000;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Period key of a calendar date: 2026-11-30 (day), 2026-11 (month) or 2026 (year). */
export function periodoDe(fecha: string, agrupacion: Agrupacion): string {
  if (agrupacion === 'DIA') return fecha.slice(0, 10);
  if (agrupacion === 'MES') return fecha.slice(0, 7);
  return fecha.slice(0, 4);
}

/** Every period between two dates (inclusive), so empty periods show as zero. */
export function periodosEntre(desde: string, hasta: string, agrupacion: Agrupacion): string[] {
  const periodos: string[] = [];
  if (agrupacion === 'DIA') {
    for (
      let t = Date.parse(`${desde}T00:00:00Z`);
      t <= Date.parse(`${hasta}T00:00:00Z`);
      t += MS_DIA
    ) {
      periodos.push(new Date(t).toISOString().slice(0, 10));
    }
    return periodos;
  }
  if (agrupacion === 'MES') {
    let y = Number(desde.slice(0, 4));
    let m = Number(desde.slice(5, 7));
    const fin = hasta.slice(0, 7);
    for (;;) {
      const p = `${y}-${String(m).padStart(2, '0')}`;
      if (p > fin) break;
      periodos.push(p);
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    return periodos;
  }
  for (let y = Number(desde.slice(0, 4)); y <= Number(hasta.slice(0, 4)); y++) {
    periodos.push(String(y));
  }
  return periodos;
}

export function contarPeriodos(desde: string, hasta: string, agrupacion: Agrupacion): number {
  if (agrupacion === 'DIA') {
    return (
      Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / MS_DIA) + 1
    );
  }
  const y1 = Number(desde.slice(0, 4));
  const y2 = Number(hasta.slice(0, 4));
  if (agrupacion === 'ANIO') return y2 - y1 + 1;
  return (y2 - y1) * 12 + Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7)) + 1;
}

/** Short label for chart axes: "30 nov", "nov 2026", "2026". */
export function etiquetaPeriodo(periodo: string, agrupacion: Agrupacion): string {
  if (agrupacion === 'DIA') {
    return `${Number(periodo.slice(8, 10))} ${MESES[Number(periodo.slice(5, 7)) - 1]}`;
  }
  if (agrupacion === 'MES')
    return `${MESES[Number(periodo.slice(5, 7)) - 1]} ${periodo.slice(0, 4)}`;
  return periodo;
}

/** Instants covering the calendar dates [desde, hasta] in Colombia time (for timestamp columns). */
export function rangoColombia(desde: string, hasta: string): { gte: Date; lt: Date } {
  const gte = new Date(`${desde}T00:00:00-05:00`);
  const lt = new Date(new Date(`${hasta}T00:00:00-05:00`).getTime() + MS_DIA);
  return { gte, lt };
}

/** Calendar dates [desde, hasta] for DATE columns (stored as UTC midnight). */
export function rangoColumnaDate(desde: string, hasta: string): { gte: Date; lte: Date } {
  return { gte: new Date(`${desde}T00:00:00Z`), lte: new Date(`${hasta}T00:00:00Z`) };
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export const reporteFiltrosSchema = z
  .object({
    desde: fechaSchema,
    hasta: fechaSchema,
    agrupacion: z
      .enum(AGRUPACIONES, { error: 'Elige si agrupar por día, mes o año.' })
      .default('MES'),
    sedeId: uuidSchema.optional(),
    areaId: uuidSchema.optional(),
    tipoFormato: z
      .enum(['AUDITORIA_LEGAL', 'INSPECCION'], { error: 'Elige auditoría legal o inspección.' })
      .optional(),
    responsableId: uuidSchema.optional(),
  })
  .refine((f) => !f.areaId || f.sedeId, {
    path: ['areaId'],
    error: 'Elige primero la sede del área.',
  })
  .refine((f) => f.desde <= f.hasta, {
    path: ['hasta'],
    error: 'La fecha final debe ser igual o posterior a la fecha inicial.',
  })
  .refine(
    (f) =>
      f.desde > f.hasta ||
      contarPeriodos(f.desde, f.hasta, f.agrupacion) <= MAX_PERIODOS[f.agrupacion],
    {
      path: ['agrupacion'],
      error:
        'El rango tiene demasiados periodos para esta agrupación. Acorta las fechas o agrupa por mes o año.',
    },
  );
export type ReporteFiltros = z.infer<typeof reporteFiltrosSchema>;

// ---------------------------------------------------------------------------
// Report DTO
// ---------------------------------------------------------------------------

export interface SerieReporte {
  periodo: string;
  auditorias: number;
  inspecciones: number;
  hallazgosCreados: number;
  hallazgosCerrados: number;
  /** Compliance of the legal audits done in the period (closed findings count as met). */
  cumplimientoAuditoria: number | null;
  /** Compliance of the inspections done in the period. */
  cumplimientoInspeccion: number | null;
  accionesATiempo: number;
  accionesTarde: number;
}

/** One row per site and area; area null groups what was recorded for the whole site. */
export interface ActividadArea {
  sede: SedeRef;
  area: AreaRef | null;
  auditorias: number;
  inspecciones: number;
  si: number;
  no: number;
  cumplimiento: number | null;
  hallazgosCreados: number;
  hallazgosCerrados: number;
}

export interface OportunidadResponsable {
  responsable: UserRef;
  /** Actions assigned in the range. */
  asignadas: number;
  ejecutadasATiempo: number;
  ejecutadasTarde: number;
  /** Still open with a deadline in the range that already passed. */
  vencidas: number;
  porcentajeATiempo: number | null;
}

export interface ReporteDto {
  filtros: ReporteFiltros;
  periodos: string[];
  generadoAt: string;
  resumen: {
    auditorias: number;
    inspecciones: number;
    cumplimiento: number | null;
    hallazgosCreados: number;
    hallazgosCerrados: number;
    /** Average days from creation to closure of the findings closed in the range. */
    diasPromedioCierre: number | null;
    accionesEjecutadas: number;
    accionesATiempo: number;
    porcentajeATiempo: number | null;
    accionesVencidas: number;
  };
  series: SerieReporte[];
  /** Legal audits of the range, compliance per block. */
  bloques: CumplimientoGrupo[];
  /** Lowest compliance first, then by site and area. */
  areas: ActividadArea[];
  /** Most overdue first. */
  responsables: OportunidadResponsable[];
}

// ---------------------------------------------------------------------------
// Aggregation (pure; the api loads rows already filtered by range and filters)
// ---------------------------------------------------------------------------

export interface DatosReporte {
  ejecuciones: {
    tipo: TipoFormato;
    fecha: Date;
    sede: SedeRef;
    area: AreaRef | null;
    respuestas: {
      valor: RespuestaValor;
      /** The NO created a finding that was closed as effective. */
      cerrado: boolean;
      bloque: { clave: string; titulo: string; orden: number };
    }[];
  }[];
  hallazgosCreados: { createdAt: Date; sede: SedeRef; area: AreaRef | null }[];
  hallazgosCerrados: { createdAt: Date; closedAt: Date; sede: SedeRef; area: AreaRef | null }[];
  accionesEjecutadas: { ejecutadaAt: Date; aTiempo: boolean; responsable: UserRef }[];
  accionesAsignadas: { responsable: UserRef }[];
  /** Open actions whose deadline (YYYY-MM-DD) falls in the range. */
  accionesAbiertas: { estado: AccionEstado; fechaLimite: string; responsable: UserRef }[];
}

const pct = (parte: number, total: number) =>
  total === 0 ? null : Math.round((parte / total) * 1000) / 10;

export function construirReporte(
  datos: DatosReporte,
  filtros: ReporteFiltros,
  ahora: Date,
): ReporteDto {
  const { agrupacion } = filtros;
  const periodos = periodosEntre(filtros.desde, filtros.hasta, agrupacion);
  const periodoDeInstante = (d: Date) => periodoDe(fechaColombia(d), agrupacion);

  // Per period ---------------------------------------------------------------
  const acumulado = new Map(
    periodos.map((p) => [
      p,
      {
        auditorias: 0,
        inspecciones: 0,
        hallazgosCreados: 0,
        hallazgosCerrados: 0,
        aud: { valores: [] as RespuestaValor[], cerrados: 0 },
        ins: { valores: [] as RespuestaValor[], cerrados: 0 },
        accionesATiempo: 0,
        accionesTarde: 0,
      },
    ]),
  );
  const en = (d: Date) => acumulado.get(periodoDeInstante(d));

  for (const e of datos.ejecuciones) {
    const fila = en(e.fecha);
    if (!fila) continue;
    const destino = e.tipo === 'AUDITORIA_LEGAL' ? fila.aud : fila.ins;
    if (e.tipo === 'AUDITORIA_LEGAL') fila.auditorias += 1;
    else fila.inspecciones += 1;
    for (const r of e.respuestas) {
      destino.valores.push(r.valor);
      if (r.valor === 'NO' && r.cerrado) destino.cerrados += 1;
    }
  }
  for (const h of datos.hallazgosCreados) {
    const fila = en(h.createdAt);
    if (fila) fila.hallazgosCreados += 1;
  }
  for (const h of datos.hallazgosCerrados) {
    const fila = en(h.closedAt);
    if (fila) fila.hallazgosCerrados += 1;
  }
  for (const a of datos.accionesEjecutadas) {
    const fila = en(a.ejecutadaAt);
    if (!fila) continue;
    if (a.aTiempo) fila.accionesATiempo += 1;
    else fila.accionesTarde += 1;
  }

  const series: SerieReporte[] = periodos.map((periodo) => {
    const f = acumulado.get(periodo)!;
    return {
      periodo,
      auditorias: f.auditorias,
      inspecciones: f.inspecciones,
      hallazgosCreados: f.hallazgosCreados,
      hallazgosCerrados: f.hallazgosCerrados,
      cumplimientoAuditoria: calcularProgreso(f.aud.valores, f.aud.cerrados).cumplimiento,
      cumplimientoInspeccion: calcularProgreso(f.ins.valores, f.ins.cerrados).cumplimiento,
      accionesATiempo: f.accionesATiempo,
      accionesTarde: f.accionesTarde,
    };
  });

  // Per site and area ----------------------------------------------------------
  const porArea = new Map<
    string,
    ActividadArea & { valores: RespuestaValor[]; cerrados: number }
  >();
  const filaArea = ({ sede, area }: { sede: SedeRef; area: AreaRef | null }) => {
    const clave = `${sede.id}:${area?.id ?? ''}`;
    let fila = porArea.get(clave);
    if (!fila) {
      fila = {
        sede,
        area,
        auditorias: 0,
        inspecciones: 0,
        si: 0,
        no: 0,
        cumplimiento: null,
        hallazgosCreados: 0,
        hallazgosCerrados: 0,
        valores: [],
        cerrados: 0,
      };
      porArea.set(clave, fila);
    }
    return fila;
  };
  for (const e of datos.ejecuciones) {
    const fila = filaArea(e);
    if (e.tipo === 'AUDITORIA_LEGAL') fila.auditorias += 1;
    else fila.inspecciones += 1;
    for (const r of e.respuestas) {
      fila.valores.push(r.valor);
      if (r.valor === 'NO' && r.cerrado) fila.cerrados += 1;
    }
  }
  for (const h of datos.hallazgosCreados) filaArea(h).hallazgosCreados += 1;
  for (const h of datos.hallazgosCerrados) filaArea(h).hallazgosCerrados += 1;

  const areas: ActividadArea[] = [...porArea.values()]
    .map(({ valores, cerrados, ...fila }) => {
      const p = calcularProgreso(valores, cerrados);
      return { ...fila, si: p.si, no: p.no, cumplimiento: p.cumplimiento };
    })
    .sort(
      (a, b) =>
        (a.cumplimiento ?? 101) - (b.cumplimiento ?? 101) ||
        a.sede.nombre.localeCompare(b.sede.nombre, 'es') ||
        (a.area?.nombre ?? '').localeCompare(b.area?.nombre ?? '', 'es'),
    );

  // Per responsible person -----------------------------------------------------
  const porResponsable = new Map<string, OportunidadResponsable>();
  const filaResponsable = (responsable: UserRef) => {
    let fila = porResponsable.get(responsable.id);
    if (!fila) {
      fila = {
        responsable,
        asignadas: 0,
        ejecutadasATiempo: 0,
        ejecutadasTarde: 0,
        vencidas: 0,
        porcentajeATiempo: null,
      };
      porResponsable.set(responsable.id, fila);
    }
    return fila;
  };
  for (const a of datos.accionesAsignadas) filaResponsable(a.responsable).asignadas += 1;
  for (const a of datos.accionesEjecutadas) {
    const fila = filaResponsable(a.responsable);
    if (a.aTiempo) fila.ejecutadasATiempo += 1;
    else fila.ejecutadasTarde += 1;
  }
  let accionesVencidas = 0;
  for (const a of datos.accionesAbiertas) {
    if (!estaVencida(a.estado, a.fechaLimite, ahora)) continue;
    filaResponsable(a.responsable).vencidas += 1;
    accionesVencidas += 1;
  }
  const responsables = [...porResponsable.values()]
    .map((r) => ({
      ...r,
      porcentajeATiempo: pct(r.ejecutadasATiempo, r.ejecutadasATiempo + r.ejecutadasTarde),
    }))
    .sort(
      (a, b) =>
        b.vencidas - a.vencidas ||
        b.ejecutadasTarde - a.ejecutadasTarde ||
        a.responsable.nombre.localeCompare(b.responsable.nombre, 'es'),
    );

  // Summary ------------------------------------------------------------------------
  const todas = datos.ejecuciones.flatMap((e) => e.respuestas);
  const legales = datos.ejecuciones.filter((e) => e.tipo === 'AUDITORIA_LEGAL');
  const aTiempo = datos.accionesEjecutadas.filter((a) => a.aTiempo).length;
  const diasCierre = datos.hallazgosCerrados.map(
    (h) => (h.closedAt.getTime() - h.createdAt.getTime()) / MS_DIA,
  );

  return {
    filtros,
    periodos,
    generadoAt: ahora.toISOString(),
    resumen: {
      auditorias: legales.length,
      inspecciones: datos.ejecuciones.length - legales.length,
      cumplimiento: calcularProgreso(
        todas.map((r) => r.valor),
        todas.filter((r) => r.valor === 'NO' && r.cerrado).length,
      ).cumplimiento,
      hallazgosCreados: datos.hallazgosCreados.length,
      hallazgosCerrados: datos.hallazgosCerrados.length,
      diasPromedioCierre:
        diasCierre.length === 0
          ? null
          : Math.round((diasCierre.reduce((s, d) => s + d, 0) / diasCierre.length) * 10) / 10,
      accionesEjecutadas: datos.accionesEjecutadas.length,
      accionesATiempo: aTiempo,
      porcentajeATiempo: pct(aTiempo, datos.accionesEjecutadas.length),
      accionesVencidas,
    },
    series,
    bloques: cumplimientoPorGrupo(
      legales.flatMap((e) =>
        e.respuestas.map((r) => ({ valor: r.valor, cerrado: r.cerrado, grupo: r.bloque })),
      ),
    ),
    areas,
    responsables,
  };
}
