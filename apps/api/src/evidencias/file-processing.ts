import exifReader from 'exif-reader';
import sharp from 'sharp';

export type EvidenciaKind = 'image' | 'document';

export interface DetectedType {
  mime: string;
  ext: string;
  kind: EvidenciaKind;
}

export const MAX_IMAGE_SIDE = 2048;
export const JPEG_QUALITY = 80;

export const TIPOS_PERMITIDOS_TEXTO =
  'fotos (JPG, PNG, WEBP, HEIC), PDF, Word (.docx) o Excel (.xlsx)';

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b);
const ascii = (buf: Buffer, start: number, end: number) =>
  buf.subarray(start, end).toString('latin1');

/**
 * Detects the real file type from its first bytes (the browser-declared MIME is not trusted).
 * Returns null for anything outside the allowed list.
 */
export function detectFileType(buf: Buffer, originalName: string): DetectedType | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg', kind: 'image' };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mime: 'image/png', ext: 'png', kind: 'image' };
  }
  if (ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp', kind: 'image' };
  }
  if (
    ascii(buf, 4, 8) === 'ftyp' &&
    ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].includes(ascii(buf, 8, 12))
  ) {
    return { mime: 'image/heic', ext: 'heic', kind: 'image' };
  }
  if (ascii(buf, 0, 5) === '%PDF-')
    return { mime: 'application/pdf', ext: 'pdf', kind: 'document' };
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) {
    // Office Open XML files are ZIP archives; accept only .docx / .xlsx that contain their marker part.
    const name = originalName.toLowerCase();
    const content = buf.toString('latin1');
    if (name.endsWith('.docx') && content.includes('word/')) {
      return {
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ext: 'docx',
        kind: 'document',
      };
    }
    if (name.endsWith('.xlsx') && content.includes('xl/')) {
      return {
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ext: 'xlsx',
        kind: 'document',
      };
    }
  }
  return null;
}

/** Colombia is UTC-5 all year (no DST). EXIF dates carry no zone: they are the camera's local time. */
const COLOMBIA_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Reads the capture date (DateTimeOriginal) from the EXIF block of a photo, if present. */
export function readExifCaptureDate(exif: Buffer | undefined): Date | null {
  if (!exif) return null;
  try {
    const data = exifReader(exif);
    const original = data.Photo?.DateTimeOriginal ?? data.Image?.DateTime;
    if (!(original instanceof Date) || Number.isNaN(original.getTime())) return null;
    // exif-reader builds the Date as if the local time were UTC; shift it to Colombia time.
    return new Date(original.getTime() + COLOMBIA_OFFSET_MS);
  } catch {
    return null;
  }
}

export interface ProcessedFile {
  content: Buffer;
  mime: string;
  ext: string;
  /** Capture date found in the photo's EXIF, before metadata is stripped. */
  capturedAt: Date | null;
  compressed: boolean;
}

/**
 * Photos: auto-rotated, resized to fit MAX_IMAGE_SIDE, re-encoded as JPEG and stripped of
 * metadata (no GPS location is kept). Documents are stored unchanged.
 * HEIC that the image library cannot decode is stored unchanged.
 */
export async function processFile(content: Buffer, type: DetectedType): Promise<ProcessedFile> {
  if (type.kind !== 'image') {
    return { content, mime: type.mime, ext: type.ext, capturedAt: null, compressed: false };
  }
  let capturedAt: Date | null = null;
  try {
    const image = sharp(content, { failOn: 'error' });
    const metadata = await image.metadata();
    capturedAt = readExifCaptureDate(metadata.exif);
    const output = await image
      .rotate()
      .resize({
        width: MAX_IMAGE_SIDE,
        height: MAX_IMAGE_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
    return { content: output, mime: 'image/jpeg', ext: 'jpg', capturedAt, compressed: true };
  } catch (error) {
    if (type.mime === 'image/heic') {
      return { content, mime: type.mime, ext: type.ext, capturedAt, compressed: false };
    }
    throw error;
  }
}
