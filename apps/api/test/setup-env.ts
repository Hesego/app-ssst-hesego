import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Runs before each e2e file is loaded, so ConfigModule validation sees these values.

/**
 * Loads the root .env (dev values such as DATABASE_URL_TEST) without overriding variables
 * already set. Parsed by hand: Jest's sandboxed `process` has no `loadEnvFile`.
 */
const envFile = resolve(__dirname, '../../../.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || process.env[match[1]!] !== undefined) continue;
    process.env[match[1]!] = match[2]!.replace(/^(['"])(.*)\1$/, '$2');
  }
}

process.env.NODE_ENV = 'test';
// Never send real email from tests; invitations then return their link instead.
process.env.MAIL_ENABLED = 'false';
process.env.JWT_ACCESS_SECRET ??= 'e2e-access-secret';
process.env.JWT_REFRESH_SECRET ??= 'e2e-refresh-secret';
process.env.STORAGE_LOCAL_DIR = mkdtempSync(join(tmpdir(), 'sst-e2e-'));
if (process.env.DATABASE_URL_TEST) process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
