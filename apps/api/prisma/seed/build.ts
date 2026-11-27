/**
 * Builds the catalog from the Excel sources (no database needed) and writes:
 *  - apps/api/prisma/seed/catalog.json  (committed; the DB seed reads it, so Excel is not needed at runtime)
 *  - docs/seed-report.md                (human-readable report of every adjustment)
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { renderReport } from './report';
import { loadCatalog, REPO_ROOT } from './sources';

export const CATALOG_JSON = path.join(__dirname, 'catalog.json');

async function main() {
  const result = await loadCatalog();
  await writeFile(CATALOG_JSON, `${JSON.stringify(result.catalog, null, 2)}\n`, 'utf8');
  const reportPath = path.join(REPO_ROOT, 'docs', 'seed-report.md');
  await writeFile(reportPath, renderReport(result), 'utf8');
  console.log(`Catalog written to ${path.relative(REPO_ROOT, CATALOG_JSON)}`);
  console.log(`Report written to ${path.relative(REPO_ROOT, reportPath)}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
