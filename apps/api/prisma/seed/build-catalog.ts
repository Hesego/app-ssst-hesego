import {
  EMERGENCY_GROUP,
  INSPECCION_FORMATO,
  INSPECTION_DUPLICATES,
  LEGAL_DUPLICATES,
  LEGAL_FORMATO,
  LEGAL_ITEM_OVERRIDES,
  NORMA_REPLACEMENTS,
  NORMA_REVIEW_FLAGS,
  OBSERVATIONS,
  RES_0312,
  SG_SST_BLOQUES,
  TEXT_CORRECTIONS,
  type DuplicateRule,
} from './adjustments';
import type {
  BuildResult,
  CatalogBloque,
  CatalogItem,
  CatalogNorma,
  RawFormato,
  ReportEntry,
} from './types';

const OPEN_ITEM_TEXT = '(Otros)';
const unique = <T>(values: T[]) => [...new Set(values)];

/** Builds the initial catalog from the parsed Excel sources plus the explicit adjustments. */
export function buildCatalog(legal: RawFormato, inspeccion: RawFormato): BuildResult {
  const report: ReportEntry[] = [];
  const normas = new Map<string, CatalogNorma>();

  const registerNorma = (nombre: string) => {
    if (normas.has(nombre)) return;
    const replacedBy = Object.entries(NORMA_REPLACEMENTS)
      .filter(([, r]) => r.nueva === nombre)
      .map(([old, r]) => ({ old, tema: r.tema }));
    if (replacedBy.length > 0) {
      const olds = replacedBy.map((r) => r.old).join(' y ');
      normas.set(nombre, {
        nombre,
        requiereValidacionJuridica: true,
        notaValidacion: `Reemplaza a ${olds} (${replacedBy[0]!.tema}). Requiere validación jurídica.`,
      });
    } else if (nombre === RES_0312) {
      normas.set(nombre, {
        nombre,
        requiereValidacionJuridica: true,
        notaValidacion:
          'Agregada como marco de los bloques del SG-SST. Requiere validación jurídica.',
      });
    } else if (NORMA_REVIEW_FLAGS[nombre]) {
      normas.set(nombre, {
        nombre,
        requiereValidacionJuridica: true,
        notaValidacion: NORMA_REVIEW_FLAGS[nombre],
      });
    } else {
      normas.set(nombre, { nombre, requiereValidacionJuridica: false });
    }
  };

  // ------------------------------------------------------------------ legal
  const legalBloques: CatalogBloque[] = legal.bloques.map((bloque) => {
    const seen = new Set<string>();
    const blockNormas: string[] = [];
    for (const citation of bloque.normas) {
      if (seen.has(citation)) {
        report.push({
          categoria: 'duplicado-eliminado',
          formato: LEGAL_FORMATO.codigo,
          clave: bloque.clave,
          detalle: `Norma repetida en el marco legal del bloque: ${citation}.`,
        });
        continue;
      }
      seen.add(citation);
      const replacement = NORMA_REPLACEMENTS[citation];
      if (replacement) {
        report.push({
          categoria: 'actualizacion-normativa',
          formato: LEGAL_FORMATO.codigo,
          clave: bloque.clave,
          detalle: `${citation} → ${replacement.nueva} (${replacement.tema}).`,
        });
        blockNormas.push(replacement.nueva);
      } else {
        blockNormas.push(citation);
      }
    }
    if (SG_SST_BLOQUES.includes(bloque.clave)) {
      blockNormas.push(RES_0312);
      report.push({
        categoria: 'norma-agregada',
        formato: LEGAL_FORMATO.codigo,
        clave: bloque.clave,
        detalle: `${RES_0312} agregada como marco del bloque del SG-SST.`,
      });
    }
    for (const nombre of blockNormas) {
      if (NORMA_REVIEW_FLAGS[nombre] && nombre !== 'Ley 2101 de 2021') {
        report.push({
          categoria: 'revision-pendiente',
          formato: LEGAL_FORMATO.codigo,
          clave: bloque.clave,
          detalle: `${nombre}: ${NORMA_REVIEW_FLAGS[nombre]}`,
        });
      }
    }

    return {
      clave: bloque.clave,
      orden: bloque.orden,
      titulo: bloque.titulo,
      items: bloque.items.map<CatalogItem>((item) => ({
        clave: item.clave,
        orden: item.ordenOrigen,
        texto: applyCorrections(item.texto, LEGAL_FORMATO.codigo, item.clave, report),
        evidenciasEsperadas: item.evidenciasEsperadas
          ? applyCorrections(item.evidenciasEsperadas, LEGAL_FORMATO.codigo, item.clave, report)
          : undefined,
        esAbierto: false,
        requiereValidacionJuridica: false,
        normas: unique(blockNormas),
      })),
    };
  });

  applyItemOverrides(legalBloques, report);
  const legalFinal = removeDuplicates(legalBloques, LEGAL_DUPLICATES, LEGAL_FORMATO.codigo, report);

  // ------------------------------------------------------------- inspection
  const inspeccionBloques: CatalogBloque[] = inspeccion.bloques.map((bloque) => ({
    clave: bloque.clave,
    orden: bloque.orden,
    titulo: bloque.titulo,
    items: bloque.items.map<CatalogItem>((item) => ({
      clave: item.clave,
      orden: item.ordenOrigen,
      numeroOrigen: item.numeroOrigen,
      texto: applyCorrections(item.texto, INSPECCION_FORMATO.codigo, item.clave, report),
      esAbierto: item.texto === OPEN_ITEM_TEXT,
      requiereValidacionJuridica: false,
      normas: [],
    })),
  }));
  const inspeccionV1 = removeDuplicates(
    inspeccionBloques,
    INSPECTION_DUPLICATES,
    INSPECCION_FORMATO.codigo,
    report,
  );

  const emergencyBlock: CatalogBloque = {
    clave: EMERGENCY_GROUP.clave,
    orden: inspeccionV1.length + 1,
    titulo: EMERGENCY_GROUP.titulo,
    items: EMERGENCY_GROUP.items.map((item, index) => ({
      clave: item.clave,
      orden: index + 1,
      texto: item.texto,
      esAbierto: item.texto === OPEN_ITEM_TEXT,
      requiereValidacionJuridica: false,
      normas: [],
    })),
  };
  report.push({
    categoria: 'borrador',
    formato: INSPECCION_FORMATO.codigo,
    clave: EMERGENCY_GROUP.clave,
    detalle: `Grupo nuevo "${EMERGENCY_GROUP.titulo}" (${EMERGENCY_GROUP.items.length} ítems) en la versión 2 en BORRADOR. SST debe aprobar los textos antes de publicarla. Sin normas asociadas.`,
  });
  report.push({
    categoria: 'revision-pendiente',
    formato: INSPECCION_FORMATO.codigo,
    detalle: `El Excel no trae código de formato. Se usa "${INSPECCION_FORMATO.codigo}" como código provisional; SST debe confirmar el código oficial.`,
  });

  for (const obs of OBSERVATIONS) {
    report.push({ categoria: 'observacion', ...obs });
  }

  // Register every norm referenced by the final items.
  for (const bloque of [...legalFinal, ...inspeccionV1, emergencyBlock]) {
    for (const item of bloque.items) item.normas.forEach(registerNorma);
  }

  return {
    catalog: {
      formatos: [
        {
          codigo: LEGAL_FORMATO.codigo,
          nombre: LEGAL_FORMATO.nombre,
          tipo: 'AUDITORIA_LEGAL',
          versiones: [
            {
              version: 1,
              estado: 'VIGENTE',
              etiqueta: LEGAL_FORMATO.etiqueta,
              notas: 'Versión inicial generada desde FO-GH-33 V.1 con los ajustes del seed.',
              bloques: legalFinal,
            },
          ],
        },
        {
          codigo: INSPECCION_FORMATO.codigo,
          nombre: INSPECCION_FORMATO.nombre,
          tipo: 'INSPECCION',
          versiones: [
            {
              version: 1,
              estado: 'VIGENTE',
              notas:
                'Versión inicial generada desde la lista de chequeo de inspecciones de seguridad.',
              bloques: inspeccionV1,
            },
            {
              version: 2,
              estado: 'BORRADOR',
              notas:
                'Borrador: agrega el grupo de equipos de emergencia, pendiente de aprobación de SST.',
              bloques: [...inspeccionV1.map(cloneBloque), emergencyBlock],
            },
          ],
        },
      ],
      normas: [...normas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    },
    report,
  };
}

function applyCorrections(
  value: string,
  formato: string,
  clave: string,
  report: ReportEntry[],
): string {
  let result = value;
  for (const { find, replace } of TEXT_CORRECTIONS) {
    if (result.includes(find)) {
      result = result.split(find).join(replace);
      report.push({
        categoria: 'correccion-texto',
        formato,
        clave,
        detalle: `"${find}" → "${replace}".`,
      });
    }
  }
  return result;
}

function findItem(bloques: CatalogBloque[], clave: string): CatalogItem {
  for (const bloque of bloques) {
    const item = bloque.items.find((i) => i.clave === clave);
    if (item) return item;
  }
  throw new Error(`Adjustment references unknown item ${clave}`);
}

function applyItemOverrides(bloques: CatalogBloque[], report: ReportEntry[]): void {
  for (const override of LEGAL_ITEM_OVERRIDES) {
    const item = findItem(bloques, override.clave);
    if (override.texto) item.texto = override.texto;
    for (const { find, replace } of override.evidencias ?? []) {
      if (!item.evidenciasEsperadas?.includes(find)) {
        throw new Error(`Evidence text "${find}" not found in ${override.clave}`);
      }
      item.evidenciasEsperadas = item.evidenciasEsperadas.split(find).join(replace);
    }
    if (override.agregarNormas) item.normas = unique([...item.normas, ...override.agregarNormas]);
    if (override.requiereValidacionJuridica !== undefined) {
      item.requiereValidacionJuridica = override.requiereValidacionJuridica;
    }
    if (override.notaValidacion) item.notaValidacion = override.notaValidacion;
    report.push({
      categoria: override.categoria,
      formato: LEGAL_FORMATO.codigo,
      clave: override.clave,
      detalle: override.detalle,
    });
  }
}

function removeDuplicates(
  bloques: CatalogBloque[],
  rules: DuplicateRule[],
  formato: string,
  report: ReportEntry[],
): CatalogBloque[] {
  for (const rule of rules) {
    const removed = findItem(bloques, rule.remove);
    const kept = findItem(bloques, rule.keep);
    kept.normas = unique([...kept.normas, ...removed.normas]);
    if (removed.evidenciasEsperadas && removed.evidenciasEsperadas !== kept.evidenciasEsperadas) {
      const lines = unique([
        ...(kept.evidenciasEsperadas?.split('\n') ?? []),
        ...removed.evidenciasEsperadas.split('\n'),
      ]);
      kept.evidenciasEsperadas = lines.join('\n');
    }
    report.push({
      categoria: 'duplicado-eliminado',
      formato,
      clave: rule.remove,
      detalle: `Se elimina "${removed.texto}" y se conserva ${rule.keep}. ${rule.motivo}`,
    });
  }

  const removedKeys = new Set(rules.map((r) => r.remove));
  return bloques.map((bloque) => ({
    ...bloque,
    items: bloque.items
      .filter((item) => !removedKeys.has(item.clave))
      .map((item, index) => ({ ...item, orden: index + 1 })),
  }));
}

function cloneBloque(bloque: CatalogBloque): CatalogBloque {
  return { ...bloque, items: bloque.items.map((item) => ({ ...item, normas: [...item.normas] })) };
}
