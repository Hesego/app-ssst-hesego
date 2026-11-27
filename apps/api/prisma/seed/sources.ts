import path from 'node:path';
import { buildCatalog } from './build-catalog';
import { parseInspectionChecklist, parseLegalChecklist } from './parse-excel';
import type { BuildResult } from './types';

export const REPO_ROOT = path.resolve(__dirname, '../../../..');
export const SOURCES_DIR = path.join(REPO_ROOT, 'docs', 'fuentes');

export const LEGAL_XLSX = path.join(SOURCES_DIR, 'FO-GH-33_Checklist_Requisitos_Legales_V_1.xlsx');
export const INSPECCION_XLSX = path.join(SOURCES_DIR, '4_-Inspeccion-de-seguridad.xlsx');

/** Parses both Excel sources and builds the catalog. */
export async function loadCatalog(): Promise<BuildResult> {
  const [legal, inspeccion] = await Promise.all([
    parseLegalChecklist(LEGAL_XLSX),
    parseInspectionChecklist(INSPECCION_XLSX),
  ]);
  return buildCatalog(legal, inspeccion);
}
