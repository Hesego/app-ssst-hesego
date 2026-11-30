import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { LocalStorageService } from './local-storage.service';
import { StorageNotFoundError } from './storage.service';

describe('LocalStorageService', () => {
  let dir: string;
  let storage: LocalStorageService;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'sst-storage-'));
    storage = new LocalStorageService(dir);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('stores and reads a file under nested folders', async () => {
    await storage.put('2026/11/abc.jpg', Buffer.from('foto'), 'image/jpeg');
    expect(await readFile(path.join(dir, '2026', '11', 'abc.jpg'), 'utf8')).toBe('foto');
    expect(await text(await storage.read('2026/11/abc.jpg'))).toBe('foto');
    expect(await storage.exists('2026/11/abc.jpg')).toBe(true);
  });

  it('never overwrites an existing evidence file', async () => {
    await storage.put('2026/11/abc.jpg', Buffer.from('original'), 'image/jpeg');
    await expect(
      storage.put('2026/11/abc.jpg', Buffer.from('otra'), 'image/jpeg'),
    ).rejects.toThrow();
    expect(await text(await storage.read('2026/11/abc.jpg'))).toBe('original');
  });

  it('reports missing files', async () => {
    await expect(storage.read('2026/11/missing.jpg')).rejects.toBeInstanceOf(StorageNotFoundError);
  });

  it.each(['../fuera.jpg', '2026/../../x', '/etc/passwd', 'a//b', 'C:\\x', ''])(
    'rejects the unsafe key %p',
    async (key) => {
      await expect(storage.put(key, Buffer.from('x'), 'image/jpeg')).rejects.toThrow(
        /Unsafe storage key/,
      );
    },
  );
});
