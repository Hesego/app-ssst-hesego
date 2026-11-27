import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Runs before each e2e file is loaded, so ConfigModule validation sees these values.
try {
  // Root .env (dev values such as DATABASE_URL_TEST); never overrides variables already set.
  process.loadEnvFile(resolve(__dirname, '../../../.env'));
} catch {
  // No .env: CI passes the variables directly.
}
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ??= 'e2e-access-secret';
process.env.JWT_REFRESH_SECRET ??= 'e2e-refresh-secret';
process.env.STORAGE_LOCAL_DIR = mkdtempSync(join(tmpdir(), 'sst-e2e-'));
if (process.env.DATABASE_URL_TEST) process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
