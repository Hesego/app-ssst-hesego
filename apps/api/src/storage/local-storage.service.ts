import { createReadStream } from 'node:fs';
import { access, mkdir, open } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { assertSafeKey, StorageNotFoundError, type StorageService } from './storage.service';

/** Stores evidence on the local filesystem (the `evidencias` Docker volume in production). */
export class LocalStorageService implements StorageService {
  private readonly root: string;

  constructor(rootDir: string) {
    this.root = path.resolve(rootDir);
  }

  private resolve(key: string): string {
    assertSafeKey(key);
    const full = path.resolve(this.root, ...key.split('/'));
    if (!full.startsWith(this.root + path.sep)) throw new Error(`Unsafe storage key: ${key}`);
    return full;
  }

  async put(key: string, content: Buffer, _contentType?: string): Promise<void> {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    // 'wx' fails if the file exists: stored evidence is never overwritten.
    const handle = await open(full, 'wx', 0o640);
    try {
      await handle.writeFile(content);
    } finally {
      await handle.close();
    }
  }

  async read(key: string): Promise<Readable> {
    const full = this.resolve(key);
    if (!(await this.exists(key))) throw new StorageNotFoundError(key);
    return createReadStream(full);
  }

  async exists(key: string): Promise<boolean> {
    try {
      await access(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }
}
