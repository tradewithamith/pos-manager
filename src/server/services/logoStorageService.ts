import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { AppError } from '../utils/errors.ts';

const LOGO_DIR = path.resolve(process.cwd(), 'storage', 'client-logos');
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB strict ceiling

const SAFE_FILE_KEY_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

function ensureLogoDirExists(): void {
  if (!fs.existsSync(LOGO_DIR)) {
    fs.mkdirSync(LOGO_DIR, { recursive: true, mode: 0o750 });
  }
}

function detectMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function resolveConfinedPath(fileKey: string): string {
  if (!SAFE_FILE_KEY_REGEX.test(fileKey)) {
    throw new AppError(400, 'Invalid logo file reference.');
  }
  const resolved = path.resolve(LOGO_DIR, fileKey);
  if (!resolved.startsWith(LOGO_DIR + path.sep)) {
    throw new AppError(400, 'Invalid logo storage path.');
  }
  return resolved;
}

export function saveClientLogoBase64(input: {
  filename: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataBase64: string;
}): { fileKey: string; mimeType: string; byteLength: number } {
  const cleanedBase64 = input.dataBase64
    .replace(/^data:[^;]+;base64,/, '')
    .replace(/\s+/g, '');

  const buffer = Buffer.from(cleanedBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_LOGO_BYTES) {
    throw new AppError(
      400,
      'Logo image must be between 1 byte and 2 MB after decoding.',
    );
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || detectedMime !== input.mimeType) {
    throw new AppError(
      400,
      'Invalid image file signature. Only verified PNG, JPEG, or WebP raster logos are allowed.',
    );
  }

  const ext = MIME_TO_EXT[detectedMime];
  if (!ext) {
    throw new AppError(400, 'Unsupported logo image format.');
  }

  ensureLogoDirExists();
  const fileKey = `${crypto.randomUUID()}${ext}`;
  const destination = resolveConfinedPath(fileKey);

  fs.writeFileSync(destination, buffer, { mode: 0o640 });

  return {
    fileKey,
    mimeType: detectedMime,
    byteLength: buffer.length,
  };
}

export function readClientLogoFile(fileKey: string): {
  buffer: Buffer;
  mimeType: string;
} {
  const fullPath = resolveConfinedPath(fileKey);
  if (!fs.existsSync(fullPath)) {
    throw new AppError(404, 'Client logo file not found.');
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mimeType = EXT_TO_MIME[ext] ?? 'application/octet-stream';
  const buffer = fs.readFileSync(fullPath);
  return { buffer, mimeType };
}

export function deleteClientLogoFile(fileKey: string | null | undefined): void {
  if (!fileKey || !SAFE_FILE_KEY_REGEX.test(fileKey)) return;
  try {
    const fullPath = resolveConfinedPath(fileKey);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    console.warn('Could not clean up previous logo file:', err);
  }
}
