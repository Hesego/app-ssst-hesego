/**
 * Explicit, reviewable adjustments applied to the Excel sources when building the initial catalog.
 * Source of every change: PROMPT_CLAUDE_CODE_APP_SST_HESEGO.md, section 3.
 * Do NOT add norms, articles or figures that are not in the sources or the specification.
 */

const VALIDACION = 'Requiere validación jurídica.';

// ---------------------------------------------------------------------------
// Formats
// ---------------------------------------------------------------------------

export const LEGAL_FORMATO = {
  codigo: 'FO-GH-33',
  nombre: 'Checklist de Requisitos Legales',
  etiqueta: '01',
} as const;

export const INSPECCION_FORMATO = {
  // The source Excel has an empty "Código" cell: provisional code, pending confirmation by SST.
  codigo: 'INSP-SEG',
  nombre: 'Lista de chequeo para inspecciones de seguridad locativas, mecánicas y eléctricas',
} as const;

// ---------------------------------------------------------------------------
// Duplicates: `remove` is dropped, `keep` stays (and inherits norms/evidence of the removed item).
// ---------------------------------------------------------------------------

export interface DuplicateRule {
  remove: string;
  keep: string;
  motivo: string;
}

export const LEGAL_DUPLICATES: DuplicateRule[] = [
  {
    remove: 'LEGAL-B01-I05',
    keep: 'LEGAL-B03-I06',
    motivo:
      'Plan anual de trabajo repetido en los bloques 1 y 3. Se conserva el del bloque 3 (Gestión integral), que tiene las evidencias más completas.',
  },
  {
    remove: 'LEGAL-B11-I08',
    keep: 'LEGAL-B13-I01',
    motivo:
      'Política de acoso laboral repetida entre el bloque Ley 2466 y el de Derechos Humanos. Se conserva en Derechos Humanos y hereda la Ley 2466 de 2025 como norma asociada.',
  },
  {
    remove: 'LEGAL-B11-I10',
    keep: 'LEGAL-B13-I02',
    motivo:
      'Política de prevención de acoso sexual repetida entre el bloque Ley 2466 y el de Derechos Humanos. Se conserva en Derechos Humanos y hereda la Ley 2466 de 2025 como norma asociada.',
  },
];

export const INSPECTION_DUPLICATES: DuplicateRule[] = [
  {
    remove: 'INSP-24',
    keep: 'INSP-12',
    motivo: 'Pasillos y zonas de tránsito sin obstáculos (ítems 12 y 24).',
  },
  { remove: 'INSP-23', keep: 'INSP-13', motivo: 'Demarcación de pasillos y vías (ítems 13 y 23).' },
  { remove: 'INSP-33', keep: 'INSP-16', motivo: 'Iluminación adecuada (ítems 16 y 33).' },
];

// ---------------------------------------------------------------------------
// Text corrections (exact substring replacements on item text and expected evidence)
// ---------------------------------------------------------------------------

export interface TextCorrection {
  find: string;
  replace: string;
}

export const TEXT_CORRECTIONS: TextCorrection[] = [
  { find: 'EPS y+I40/o ARL', replace: 'EPS y/o ARL' },
  { find: 'inst , itución', replace: 'institución' },
  { find: 'POLITICA D E ACOSO', replace: 'POLITICA DE ACOSO' },
  { find: 'Poltica', replace: 'Política' },
];

/** Whole-text replacements for specific items, with the reason shown in the report. */
export interface ItemOverride {
  clave: string;
  texto?: string;
  /** Exact substring replacements on the expected evidence of this item. */
  evidencias?: TextCorrection[];
  agregarNormas?: string[];
  requiereValidacionJuridica?: boolean;
  notaValidacion?: string;
  categoria: 'correccion-texto' | 'actualizacion-normativa';
  detalle: string;
}

export const LEGAL_ITEM_OVERRIDES: ItemOverride[] = [
  {
    clave: 'LEGAL-B08-I05',
    texto:
      'Se suministran a los trabajadores los Elementos de Protección Personal (EPP) que se requieren',
    requiereValidacionJuridica: false,
    notaValidacion:
      'La frase estaba truncada en el Excel ("...(EPP) que se"). Se completó con "que se requieren"; SST debe validar la redacción.',
    categoria: 'correccion-texto',
    detalle:
      'Frase truncada sobre EPP completada como "...(EPP) que se requieren". Pendiente de validar la redacción con SST.',
  },
  {
    clave: 'LEGAL-B11-I01',
    texto: 'Se está respetando el límite de 42 horas semanales desde el 15 de julio de 2026',
    agregarNormas: ['Ley 2101 de 2021'],
    requiereValidacionJuridica: true,
    notaValidacion: `Jornada de 42 horas desde el 15 de julio de 2026 (Ley 2101 de 2021 y Ley 2466 de 2025). El Excel decía "a partir de julio de 2026". ${VALIDACION}`,
    categoria: 'actualizacion-normativa',
    detalle: 'Jornada de 42 horas desde el 15 de julio de 2026; se agrega la Ley 2101 de 2021.',
  },
  {
    clave: 'LEGAL-B11-I02',
    texto:
      'Se está aplicando el recargo del 90 % por trabajo dominical y festivo desde julio de 2026 (100 % desde julio de 2027)',
    requiereValidacionJuridica: true,
    notaValidacion: `El Excel decía "recargo del 80 % ... con un aumento gradual al 100 % en 2027". Actualizado a 90 % desde julio de 2026 y 100 % desde julio de 2027. ${VALIDACION}`,
    categoria: 'actualizacion-normativa',
    detalle:
      'Recargo dominical y festivo: 80 % → 90 % desde julio de 2026 (100 % desde julio de 2027).',
  },
  {
    clave: 'LEGAL-B03-I08',
    evidencias: [
      { find: 'Resolución 4502 de 2012.', replace: 'Resolución 908 de 2025.' },
      { find: 'Resolución 2346 de 2007.', replace: 'Resolución 1843 de 2025.' },
      { find: 'Resolución 1409 de 2012.', replace: 'Resolución 4272 de 2021.' },
    ],
    requiereValidacionJuridica: true,
    notaValidacion: `En la lista de normas de la matriz legal se actualizaron las resoluciones 4502 de 2012 → 908 de 2025, 2346 de 2007 → 1843 de 2025 y 1409 de 2012 → 4272 de 2021. Revisar la Resolución 652 de 2012 frente a la Resolución 3461 de 2025. ${VALIDACION}`,
    categoria: 'actualizacion-normativa',
    detalle:
      'Evidencias de la matriz legal: normas reemplazadas actualizadas; Resolución 652 de 2012 marcada para revisar frente a la 3461 de 2025.',
  },
];

// ---------------------------------------------------------------------------
// Norm replacements and flags (applied to the block "MARCO LEGAL" citations)
// ---------------------------------------------------------------------------

export const NORMA_REPLACEMENTS: Record<string, { nueva: string; tema: string }> = {
  'Resolución 2346 de 2007': {
    nueva: 'Resolución 1843 de 2025',
    tema: 'evaluaciones médicas ocupacionales',
  },
  'Resolución 1918 de 2009': {
    nueva: 'Resolución 1843 de 2025',
    tema: 'evaluaciones médicas ocupacionales',
  },
  'Resolución 4502 de 2012': { nueva: 'Resolución 908 de 2025', tema: 'licencia SST' },
  'Resolución 1409 de 2012': { nueva: 'Resolución 4272 de 2021', tema: 'trabajo en alturas' },
};

/** Norms kept as they are but flagged for legal review. */
export const NORMA_REVIEW_FLAGS: Record<string, string> = {
  'Ley 1233 de 2008': `Revisar su pertinencia en el bloque 1 (recursos del SG-SST). ${VALIDACION}`,
  'Ley 2101 de 2021': `Agregada para la jornada de 42 horas desde el 15 de julio de 2026. ${VALIDACION}`,
};

/** Resolución 0312 de 2019 is added as framework of the SG-SST blocks. */
export const RES_0312 = 'Resolución 0312 de 2019';
export const SG_SST_BLOQUES = [
  'LEGAL-B01',
  'LEGAL-B03',
  'LEGAL-B04',
  'LEGAL-B05',
  'LEGAL-B06',
  'LEGAL-B07',
  'LEGAL-B08',
  'LEGAL-B09',
  'LEGAL-B10',
];

// ---------------------------------------------------------------------------
// New inspection group (draft, pending SST approval). No norms are associated on purpose.
// ---------------------------------------------------------------------------

export const EMERGENCY_GROUP = {
  clave: 'INSP-EME',
  titulo: 'EQUIPOS DE EMERGENCIA',
  items: [
    {
      clave: 'INSP-E01',
      texto:
        'Los extintores están disponibles, señalizados, sin obstrucciones y con la carga vigente',
    },
    {
      clave: 'INSP-E02',
      texto: 'El botiquín de primeros auxilios está disponible, señalizado y dotado',
    },
    { clave: 'INSP-E03', texto: 'La camilla está disponible, accesible y en buen estado' },
    {
      clave: 'INSP-E04',
      texto: 'Las alarmas de emergencia funcionan y se escuchan en toda el área',
    },
    { clave: 'INSP-E05', texto: '(Otros)' },
  ],
} as const;

/** Text observed in the sources that looks wrong but is outside the requested corrections. */
export const OBSERVATIONS: { formato: string; clave: string; detalle: string }[] = [
  {
    formato: LEGAL_FORMATO.codigo,
    clave: 'LEGAL-B03-I08',
    detalle:
      'En las evidencias de la matriz legal aparece "Decreto 1295 de 1994. Profesionales." (texto suelto). Se dejó sin cambios.',
  },
];
