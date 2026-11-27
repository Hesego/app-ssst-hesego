/** Text normalization helpers for Excel content. They never change wording, only whitespace and casing. */

/** Collapses tabs/newlines/multiple spaces into one space, trims and upper-cases the first letter. */
export function normalizeSentence(value: string): string {
  const collapsed = value
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
  return capitalizeFirst(collapsed);
}

/** Keeps one entry per line: strips bullets and stray leading dots, drops empty lines. */
export function normalizeList(value: string): string {
  return value
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/\t+/g, ' ')
        .replace(/^[\s•\-.]+/, '')
        .replace(/ {2,}/g, ' ')
        .trim(),
    )
    .filter((line) => line.length > 0)
    .map(capitalizeFirst)
    .join('\n');
}

/** Block titles: single line, no trailing punctuation. */
export function normalizeTitle(value: string): string {
  return value
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .replace(/[,;.]+$/, '')
    .trim();
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toLocaleUpperCase('es-CO') + value.slice(1);
}

const CITATION = /(ley|decreto|resoluci[oó]n)\s+(\d+)\s+(?:de\s+)?(\d{4})/gi;

/**
 * Extracts legal citations ("Ley 1010 de 2006", "Resolución 2346 2007", "LEY 2466 DE 2025")
 * and returns them normalized as "<Tipo> <número> de <año>", in order of appearance.
 */
export function extractCitations(value: string): string[] {
  const result: string[] = [];
  for (const match of value.matchAll(CITATION)) {
    const [, tipo = '', numero = '', anio = ''] = match;
    const lower = tipo.toLocaleLowerCase('es-CO');
    const tipoNorm = lower.startsWith('resoluc')
      ? 'Resolución'
      : lower === 'ley'
        ? 'Ley'
        : 'Decreto';
    result.push(`${tipoNorm} ${numero} de ${anio}`);
  }
  return result;
}
