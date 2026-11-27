import type { BuildResult, ReportCategory } from './types';

const CATEGORY_TITLES: Record<ReportCategory, string> = {
  'duplicado-eliminado': 'Duplicados eliminados',
  'correccion-texto': 'Correcciones de texto',
  'actualizacion-normativa': 'Actualizaciones normativas (requieren validación jurídica)',
  'norma-agregada': 'Normas agregadas (requieren validación jurídica)',
  'revision-pendiente': 'Revisiones pendientes',
  borrador: 'Borradores pendientes de aprobación',
  observacion: 'Observaciones sin cambio',
};

/** Renders the seed report as Markdown (docs/seed-report.md). */
export function renderReport({ catalog, report }: BuildResult, generatedAt = new Date()): string {
  const lines: string[] = [];
  lines.push('# Reporte del seed del catálogo');
  lines.push('');
  lines.push(
    `Generado automáticamente por \`pnpm --filter @hesego/api seed:build\` el ${generatedAt.toISOString().slice(0, 10)}. No editar a mano.`,
  );
  lines.push('');
  lines.push('## Resumen');
  lines.push('');
  lines.push('| Formato | Versión | Estado | Bloques | Ítems |');
  lines.push('|---|---|---|---|---|');
  for (const formato of catalog.formatos) {
    for (const version of formato.versiones) {
      const items = version.bloques.reduce((n, b) => n + b.items.length, 0);
      lines.push(
        `| ${formato.codigo} · ${formato.nombre} | ${version.version} | ${version.estado} | ${version.bloques.length} | ${items} |`,
      );
    }
  }
  lines.push('');

  for (const formato of catalog.formatos) {
    const version = formato.versiones[formato.versiones.length - 1]!;
    lines.push(`### Bloques de ${formato.codigo} (versión ${version.version})`);
    lines.push('');
    lines.push('| # | Clave | Bloque | Ítems |');
    lines.push('|---|---|---|---|');
    for (const bloque of version.bloques) {
      lines.push(
        `| ${bloque.orden} | ${bloque.clave} | ${bloque.titulo} | ${bloque.items.length} |`,
      );
    }
    lines.push('');
  }

  for (const [categoria, titulo] of Object.entries(CATEGORY_TITLES) as [ReportCategory, string][]) {
    const entries = report.filter((e) => e.categoria === categoria);
    if (entries.length === 0) continue;
    lines.push(`## ${titulo}`);
    lines.push('');
    for (const entry of entries) {
      const ref = entry.clave ? `\`${entry.clave}\` ` : '';
      lines.push(`- **${entry.formato}** ${ref}${entry.detalle}`);
    }
    lines.push('');
  }

  const flaggedNormas = catalog.normas.filter((n) => n.requiereValidacionJuridica);
  lines.push('## Normas marcadas con `requiereValidacionJuridica = true`');
  lines.push('');
  for (const norma of flaggedNormas) {
    lines.push(`- **${norma.nombre}**: ${norma.notaValidacion ?? ''}`);
  }
  lines.push('');

  const flaggedItems = catalog.formatos.flatMap((f) =>
    f.versiones[0]!.bloques.flatMap((b) =>
      b.items.filter((i) => i.notaValidacion).map((i) => ({ formato: f.codigo, item: i })),
    ),
  );
  lines.push('## Ítems con nota de validación');
  lines.push('');
  for (const { formato, item } of flaggedItems) {
    const flag = item.requiereValidacionJuridica ? 'jurídica' : 'SST';
    lines.push(`- **${formato}** \`${item.clave}\` (validación ${flag}): ${item.notaValidacion}`);
  }
  lines.push('');

  lines.push(`## Todas las normas (${catalog.normas.length})`);
  lines.push('');
  lines.push(catalog.normas.map((n) => n.nombre).join(' · '));
  lines.push('');

  return lines.join('\n');
}
