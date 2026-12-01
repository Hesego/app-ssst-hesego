import {
  agrupacionLabel,
  etiquetaPeriodo,
  fechaColombia,
  tipoFormatoLabel,
  type ReporteDto,
} from '@hesego/shared';
import ExcelJS from 'exceljs';

/** Names of the filtered entities, shown in the summary sheet. */
export interface NombresFiltros {
  sede?: string;
  area?: string;
  responsable?: string;
}

interface Columna {
  header: string;
  key: string;
  width: number;
  /** Percentages arrive as 0-100 (or null) and are written as Excel percentages. */
  porcentaje?: boolean;
}

// Brand tokens (Manual de Marca Hesego): navy header with light text, ink body.
const NAVY = 'FF0E4A57';
const TEXTO_NAVY = 'FFEAF6F8';
const INK = 'FF14313B';
const LINEA = 'FFE2EAED';

const porcentaje = (v: number | null) => (v === null ? null : v / 100);

function hoja(
  libro: ExcelJS.Workbook,
  nombre: string,
  columnas: Columna[],
  filas: Record<string, unknown>[],
): void {
  const ws = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columnas.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  for (const fila of filas) {
    const valores: Record<string, unknown> = { ...fila };
    for (const c of columnas) {
      if (c.porcentaje) valores[c.key] = porcentaje((fila[c.key] as number | null) ?? null);
    }
    ws.addRow(valores);
  }
  for (const c of columnas) {
    if (c.porcentaje) ws.getColumn(c.key).numFmt = '0.0%';
  }
  const encabezado = ws.getRow(1);
  encabezado.font = { bold: true, color: { argb: TEXTO_NAVY } };
  encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  encabezado.alignment = { vertical: 'middle', wrapText: true };
  encabezado.height = 30;
  ws.eachRow((row, n) => {
    if (n === 1) return;
    row.font = { color: { argb: INK } };
    row.border = { bottom: { style: 'thin', color: { argb: LINEA } } };
  });
  if (filas.length === 0) {
    ws.addRow([]).getCell(1).value = 'Sin datos para los filtros elegidos.';
  }
}

/** Excel with the summary and one sheet per indicator; same numbers as the screen. */
export async function reporteExcel(reporte: ReporteDto, nombres: NombresFiltros): Promise<Buffer> {
  const { filtros, resumen } = reporte;
  const libro = new ExcelJS.Workbook();
  libro.creator = 'App SST Hesego';
  libro.created = new Date(reporte.generadoAt);

  // Summary --------------------------------------------------------------------
  const ws = libro.addWorksheet('Resumen');
  ws.columns = [
    { key: 'a', width: 46 },
    { key: 'b', width: 40 },
  ];
  const titulo = ws.addRow(['Reporte SST · Hesego Ingeniería S.A.S.']);
  titulo.font = { bold: true, size: 14, color: { argb: INK } };
  ws.addRow([]);
  const filtrosFilas: [string, string][] = [
    ['Desde', filtros.desde],
    ['Hasta', filtros.hasta],
    ['Agrupación', agrupacionLabel[filtros.agrupacion]],
    ['Sede', nombres.sede ?? 'Todas'],
    ['Área', nombres.area ?? 'Todas'],
    ['Tipo de formato', filtros.tipoFormato ? tipoFormatoLabel[filtros.tipoFormato] : 'Todos'],
    ['Responsable', nombres.responsable ?? 'Todos'],
    ['Generado', `${fechaColombia(new Date(reporte.generadoAt))} (hora de Colombia)`],
  ];
  for (const [k, v] of filtrosFilas) ws.addRow([k, v]).getCell(1).font = { bold: true };
  ws.addRow([]);
  const indicadores: [string, number | null, boolean?][] = [
    ['Auditorías legales', resumen.auditorias],
    ['Inspecciones de seguridad', resumen.inspecciones],
    [
      'Cumplimiento (auditorías e inspecciones del periodo)',
      porcentaje(resumen.cumplimiento),
      true,
    ],
    ['Hallazgos creados', resumen.hallazgosCreados],
    ['Hallazgos cerrados', resumen.hallazgosCerrados],
    ['Días promedio para cerrar un hallazgo', resumen.diasPromedioCierre],
    ['Acciones ejecutadas', resumen.accionesEjecutadas],
    ['Acciones ejecutadas a tiempo', resumen.accionesATiempo],
    ['Acciones a tiempo (%)', porcentaje(resumen.porcentajeATiempo), true],
    ['Acciones vencidas sin ejecutar', resumen.accionesVencidas],
  ];
  const cabecera = ws.addRow(['Indicador', 'Valor']);
  cabecera.font = { bold: true, color: { argb: TEXTO_NAVY } };
  cabecera.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  for (const [k, v, esPct] of indicadores) {
    const fila = ws.addRow([k, v]);
    if (esPct) fila.getCell(2).numFmt = '0.0%';
  }

  // Indicator sheets ---------------------------------------------------------------
  hoja(
    libro,
    'Por periodo',
    [
      { header: 'Periodo', key: 'periodo', width: 14 },
      { header: 'Auditorías legales', key: 'auditorias', width: 12 },
      { header: 'Inspecciones', key: 'inspecciones', width: 13 },
      { header: 'Hallazgos creados', key: 'hallazgosCreados', width: 12 },
      { header: 'Hallazgos cerrados', key: 'hallazgosCerrados', width: 12 },
      {
        header: 'Cumplimiento auditoría legal',
        key: 'cumplimientoAuditoria',
        width: 14,
        porcentaje: true,
      },
      {
        header: 'Cumplimiento inspecciones',
        key: 'cumplimientoInspeccion',
        width: 14,
        porcentaje: true,
      },
      { header: 'Acciones a tiempo', key: 'accionesATiempo', width: 11 },
      { header: 'Acciones tarde', key: 'accionesTarde', width: 11 },
    ],
    reporte.series.map((s) => ({ ...s, periodo: etiquetaPeriodo(s.periodo, filtros.agrupacion) })),
  );
  hoja(
    libro,
    'Por sede y área',
    [
      { header: 'Sede', key: 'sede', width: 24 },
      { header: 'Área', key: 'area', width: 28 },
      { header: 'Auditorías legales', key: 'auditorias', width: 12 },
      { header: 'Inspecciones', key: 'inspecciones', width: 13 },
      { header: 'Respuestas SI', key: 'si', width: 11 },
      { header: 'Respuestas NO', key: 'no', width: 11 },
      { header: 'Cumplimiento', key: 'cumplimiento', width: 14, porcentaje: true },
      { header: 'Hallazgos creados', key: 'hallazgosCreados', width: 12 },
      { header: 'Hallazgos cerrados', key: 'hallazgosCerrados', width: 12 },
    ],
    reporte.areas.map((a) => ({
      ...a,
      sede: a.sede.nombre,
      area: a.area?.nombre ?? 'Toda la sede',
    })),
  );
  hoja(
    libro,
    'Por bloque legal',
    [
      { header: 'Bloque', key: 'titulo', width: 50 },
      { header: 'SI', key: 'si', width: 8 },
      { header: 'NO', key: 'no', width: 8 },
      { header: 'N/A', key: 'na', width: 8 },
      { header: 'Cumplimiento inicial', key: 'cumplimientoInicial', width: 14, porcentaje: true },
      { header: 'Cumplimiento actual', key: 'cumplimiento', width: 14, porcentaje: true },
    ],
    reporte.bloques.map((b) => ({ ...b })),
  );
  hoja(
    libro,
    'Por responsable',
    [
      { header: 'Responsable', key: 'responsable', width: 32 },
      { header: 'Acciones asignadas', key: 'asignadas', width: 12 },
      { header: 'Ejecutadas a tiempo', key: 'ejecutadasATiempo', width: 12 },
      { header: 'Ejecutadas tarde', key: 'ejecutadasTarde', width: 12 },
      { header: 'Vencidas sin ejecutar', key: 'vencidas', width: 12 },
      { header: 'A tiempo (%)', key: 'porcentajeATiempo', width: 12, porcentaje: true },
    ],
    reporte.responsables.map((r) => ({ ...r, responsable: r.responsable.nombre })),
  );

  return Buffer.from(await libro.xlsx.writeBuffer());
}
