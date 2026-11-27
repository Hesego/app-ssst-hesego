import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Load the monorepo root .env first, then an optional app-level one.
config({ path: ['../../.env', '.env'], quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed/index.ts',
  },
  datasource: {
    // Not needed for `generate` / `migrate diff --from-empty`; required for migrate deploy/dev and seed.
    url: process.env.DATABASE_URL ?? '',
  },
});
