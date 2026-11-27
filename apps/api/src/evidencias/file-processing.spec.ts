import sharp from 'sharp';
import {
  detectFileType,
  MAX_IMAGE_SIDE,
  processFile,
  readExifCaptureDate,
} from './file-processing';

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 0, g: 120, b: 130, alpha: 1 } } })
    .png()
    .toBuffer();

describe('detectFileType (by content, not by the declared name or MIME)', () => {
  it('recognizes JPEG, PNG, WEBP, HEIC and PDF', async () => {
    expect(
      detectFileType(
        await sharp(await png(4, 4))
          .jpeg()
          .toBuffer(),
        'x',
      )?.mime,
    ).toBe('image/jpeg');
    expect(detectFileType(await png(4, 4), 'x')?.mime).toBe('image/png');
    expect(
      detectFileType(
        await sharp(await png(4, 4))
          .webp()
          .toBuffer(),
        'x',
      )?.mime,
    ).toBe('image/webp');
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from('ftypheic'),
      Buffer.alloc(16),
    ]);
    expect(detectFileType(heic, 'IMG_0001.HEIC')?.mime).toBe('image/heic');
    expect(detectFileType(Buffer.from('%PDF-1.7\n...'), 'acta.pdf')).toEqual({
      mime: 'application/pdf',
      ext: 'pdf',
      kind: 'document',
    });
  });

  it('accepts .docx / .xlsx only when the ZIP contains their parts', () => {
    const docx = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('....word/document.xml'),
    ]);
    const xlsx = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('....xl/workbook.xml'),
    ]);
    expect(detectFileType(docx, 'Procedimiento.docx')?.ext).toBe('docx');
    expect(detectFileType(xlsx, 'Matriz.xlsx')?.ext).toBe('xlsx');
    expect(detectFileType(docx, 'renombrado.zip')).toBeNull();
    expect(
      detectFileType(
        Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('x')]),
        'falso.docx',
      ),
    ).toBeNull();
  });

  it('rejects executables and files disguised with an image name', () => {
    expect(detectFileType(Buffer.from('MZ\x90\x00'), 'foto.jpg')).toBeNull();
    expect(detectFileType(Buffer.from('<script>alert(1)</script>'), 'foto.png')).toBeNull();
  });
});

describe('processFile', () => {
  it('resizes large photos to fit 2048 px and re-encodes them as JPEG', async () => {
    const original = await png(4000, 3000);
    const result = await processFile(original, { mime: 'image/png', ext: 'png', kind: 'image' });

    expect(result).toEqual(
      expect.objectContaining({ mime: 'image/jpeg', ext: 'jpg', compressed: true }),
    );
    const meta = await sharp(result.content).metadata();
    expect(meta.format).toBe('jpeg');
    expect(Math.max(meta.width!, meta.height!)).toBe(MAX_IMAGE_SIDE);
  });

  it('does not enlarge small photos', async () => {
    const result = await processFile(await png(800, 600), {
      mime: 'image/png',
      ext: 'png',
      kind: 'image',
    });
    expect((await sharp(result.content).metadata()).width).toBe(800);
  });

  it('keeps the capture date and strips every metadata block (no GPS location is stored)', async () => {
    const withExif = await sharp(await png(100, 100))
      .jpeg()
      .withExif({ IFD0: { DateTime: '2026:11:20 08:30:00', Make: 'Cámara de prueba' } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const result = await processFile(withExif, { mime: 'image/jpeg', ext: 'jpg', kind: 'image' });

    // 08:30 Colombia time = 13:30 UTC
    expect(result.capturedAt?.toISOString()).toBe('2026-11-20T13:30:00.000Z');
    expect((await sharp(result.content).metadata()).exif).toBeUndefined();
  });

  it('stores documents unchanged', async () => {
    const pdf = Buffer.from('%PDF-1.7 contenido');
    const result = await processFile(pdf, {
      mime: 'application/pdf',
      ext: 'pdf',
      kind: 'document',
    });
    expect(result).toEqual({
      content: pdf,
      mime: 'application/pdf',
      ext: 'pdf',
      capturedAt: null,
      compressed: false,
    });
  });

  it('fails on corrupt images so the user can retake the photo', async () => {
    const corrupt = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50, 1)]);
    await expect(
      processFile(corrupt, { mime: 'image/jpeg', ext: 'jpg', kind: 'image' }),
    ).rejects.toThrow();
  });
});

describe('readExifCaptureDate', () => {
  it('returns null without EXIF or with garbage', () => {
    expect(readExifCaptureDate(undefined)).toBeNull();
    expect(readExifCaptureDate(Buffer.from('not exif'))).toBeNull();
  });
});
