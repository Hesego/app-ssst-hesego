import ExcelJS from 'exceljs';
import { extractCitations, normalizeList, normalizeSentence, normalizeTitle } from './text';
import type { RawBloque, RawFormato } from './types';

/** Reads a cell as plain text, resolving merged cells to their master and rich text to a string. */
function cellText(sheet: ExcelJS.Worksheet, address: string): string {
  const cell = sheet.getCell(address);
  const value = (cell.isMerged ? cell.master : cell).value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && 'richText' in value) {
    return value.richText.map((part) => part.text).join('');
  }
  if (typeof value === 'object' && 'result' in value) {
    return value.result === undefined || value.result === null ? '' : String(value.result);
  }
  return String(value);
}

async function loadFirstSheet(filePath: string): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error(`No worksheet found in ${filePath}`);
  return sheet;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * FO-GH-33 Checklist de Requisitos Legales.
 * Layout: A = block (merged vertically), B = requirement, I = expected evidence, J = legal framework (merged per block).
 * Blocks are separated by fully merged empty rows.
 */
export async function parseLegalChecklist(filePath: string): Promise<RawFormato> {
  const sheet = await loadFirstSheet(filePath);
  const bloques: RawBloque[] = [];
  let current: RawBloque | undefined;
  let currentTitle = '';

  for (let row = 6; row <= sheet.rowCount; row++) {
    const requirement = cellText(sheet, `B${row}`).trim();
    if (!requirement) continue;

    const title = normalizeTitle(cellText(sheet, `A${row}`));
    if (!current || title !== currentTitle) {
      currentTitle = title;
      current = {
        clave: `LEGAL-B${pad(bloques.length + 1)}`,
        orden: bloques.length + 1,
        titulo: title,
        normas: extractCitations(cellText(sheet, `J${row}`)),
        items: [],
      };
      bloques.push(current);
    }

    const ordenOrigen = current.items.length + 1;
    const evidencias = normalizeList(cellText(sheet, `I${row}`));
    current.items.push({
      clave: `${current.clave}-I${pad(ordenOrigen)}`,
      ordenOrigen,
      filaExcel: row,
      texto: normalizeSentence(requirement),
      evidenciasEsperadas: evidencias || undefined,
    });
  }

  return { bloques };
}

/**
 * Lista de chequeo de Inspecciones de Seguridad.
 * Layout: A = group (merged vertically), B = item number, C = condition to inspect.
 */
export async function parseInspectionChecklist(filePath: string): Promise<RawFormato> {
  const sheet = await loadFirstSheet(filePath);
  const groupKeys: Record<string, string> = {
    LOCATIVA: 'INSP-LOC',
    MECÁNICA: 'INSP-MEC',
    ELÉCTRICA: 'INSP-ELE',
  };
  const bloques: RawBloque[] = [];
  let current: RawBloque | undefined;

  for (let row = 9; row <= sheet.rowCount; row++) {
    const numberText = cellText(sheet, `B${row}`).trim();
    const numero = Number(numberText);
    if (!numberText || !Number.isInteger(numero)) continue;

    const title = normalizeTitle(cellText(sheet, `A${row}`));
    if (!current || title !== current.titulo) {
      const suffix = Object.keys(groupKeys).find((k) => title.toUpperCase().endsWith(k));
      if (!suffix) throw new Error(`Unknown inspection group "${title}" at row ${row}`);
      current = {
        clave: groupKeys[suffix]!,
        orden: bloques.length + 1,
        titulo: title,
        normas: [],
        items: [],
      };
      bloques.push(current);
    }

    current.items.push({
      clave: `INSP-${pad(numero)}`,
      ordenOrigen: current.items.length + 1,
      numeroOrigen: numero,
      filaExcel: row,
      texto: normalizeSentence(cellText(sheet, `C${row}`)),
    });
  }

  return { bloques };
}
