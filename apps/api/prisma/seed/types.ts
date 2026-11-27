/** Shapes used by the catalog seed. Kept free of Prisma types so the builder is pure and testable. */

export interface RawItem {
  /** Stable key, e.g. "LEGAL-B01-I03" or "INSP-12". */
  clave: string;
  /** Position inside the raw block (1-based). */
  ordenOrigen: number;
  /** Item number printed in the Excel (inspection only). */
  numeroOrigen?: number;
  /** Excel row, for traceability in the report. */
  filaExcel: number;
  texto: string;
  evidenciasEsperadas?: string;
}

export interface RawBloque {
  clave: string;
  orden: number;
  titulo: string;
  /** Citations found in the block's "MARCO LEGAL" cell, normalized, in order (may contain duplicates). */
  normas: string[];
  items: RawItem[];
}

export interface RawFormato {
  bloques: RawBloque[];
}

export interface CatalogNorma {
  nombre: string;
  requiereValidacionJuridica: boolean;
  notaValidacion?: string;
}

export interface CatalogItem {
  clave: string;
  orden: number;
  numeroOrigen?: number;
  texto: string;
  evidenciasEsperadas?: string;
  esAbierto: boolean;
  requiereValidacionJuridica: boolean;
  notaValidacion?: string;
  normas: string[];
}

export interface CatalogBloque {
  clave: string;
  orden: number;
  titulo: string;
  items: CatalogItem[];
}

export type VersionEstado = 'BORRADOR' | 'VIGENTE';

export interface CatalogVersion {
  version: number;
  estado: VersionEstado;
  etiqueta?: string;
  notas?: string;
  bloques: CatalogBloque[];
}

export interface CatalogFormato {
  codigo: string;
  nombre: string;
  tipo: 'AUDITORIA_LEGAL' | 'INSPECCION';
  versiones: CatalogVersion[];
}

export interface Catalog {
  formatos: CatalogFormato[];
  normas: CatalogNorma[];
}

export type ReportCategory =
  | 'duplicado-eliminado'
  | 'correccion-texto'
  | 'actualizacion-normativa'
  | 'norma-agregada'
  | 'revision-pendiente'
  | 'borrador'
  | 'observacion';

export interface ReportEntry {
  categoria: ReportCategory;
  formato: string;
  clave?: string;
  detalle: string;
}

export interface BuildResult {
  catalog: Catalog;
  report: ReportEntry[];
}
