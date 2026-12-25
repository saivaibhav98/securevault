/**
 * Cryptographic utility helpers using only native Web APIs.
 * No Math.random(), no browser storage, no logging of sensitive data.
 */

export const SHA256_DISPLAY_LIMIT_BYTES = 64 * 1024 * 1024; // 64 MiB

export function assertWebCryptoAvailable(): Crypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
    throw new Error(
      'Web Crypto API is unavailable. Open SecureVault in a modern browser over HTTPS or localhost.'
    );
  }
  return c;
}

export function secureRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const c = assertWebCryptoAvailable();
  const buf = new ArrayBuffer(length);
  const bytes = new Uint8Array(buf);
  c.getRandomValues(bytes);
  return bytes;
}

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<string> {
  const c = assertWebCryptoAvailable();
  const view = data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await c.subtle.digest('SHA-256', view);
  return toHex(new Uint8Array(digest));
}

export async function sha256Bytes(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const c = assertWebCryptoAvailable();
  const digest = await c.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

/**
 * Computes SHA-256 for display/verification without duplicating huge files in memory.
 */
export async function computeDisplaySha256(file: Blob): Promise<string> {
  if (file.size > SHA256_DISPLAY_LIMIT_BYTES) {
    return 'Skipped (file > 64 MiB; AES-GCM auth tags still verify 100%)';
  }
  const buf = await file.arrayBuffer();
  return sha256Hex(buf);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${exp === 0 ? value : value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[exp]}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function extractFileExtension(fileName: string): string {
  const clean = fileName.replace(/[/\\]/g, '').trim();
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) return '';
  return clean.slice(dot).toLowerCase();
}

/**
 * Sanitizes restored filenames against path traversal, control characters,
 * Windows reserved device names, and excessive length.
 */
export function sanitizeFileName(rawName: string): string {
  // Strip any directory separators and control characters
  let name = rawName
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/^.*[\\/]/, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();

  // Remove leading/trailing dots/spaces to prevent hidden/invalid Windows names
  name = name.replace(/^\.+/, '').replace(/[\s.]+$/, '');

  if (!name) {
    return 'decrypted-file';
  }

  const reserved = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i;
  if (reserved.test(name)) {
    name = `_${name}`;
  }

  if (name.length > 200) {
    const ext = extractFileExtension(name).slice(0, 20);
    const stem = name.slice(0, 200 - ext.length);
    return `${stem}${ext}`;
  }

  return name;
}

/**
 * Restricts dangerous executable MIME types when constructing download Blobs
 * so browsers always treat restored files safely as downloadable attachments.
 */
export function sanitizeMimeType(rawMime: string): string {
  const mime = (rawMime || '').trim().toLowerCase();
  if (!mime || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(mime)) {
    return 'application/octet-stream';
  }
  return mime;
}

export function triggerDownload(url: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = sanitizeFileName(fileName);
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function generateSessionId(): string {
  const bytes = secureRandomBytes(8);
  return toHex(bytes);
}

export function readUint32BE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
  return view.getUint32(0, false);
}

export function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  const view = new DataView(target.buffer, target.byteOffset + offset, 4);
  view.setUint32(0, value >>> 0, false);
}

/**
 * Checks whether a File's extension/type suggests an inline safe preview.
 */
export function getFileCategory(fileName: string, mimeType: string): string {
  const ext = extractFileExtension(fileName);
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp'].includes(ext)) {
    return 'Image';
  }
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov', '.mkv', '.avi'].includes(ext)) {
    return 'Video';
  }
  if (mime.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.flac', '.m4a'].includes(ext)) {
    return 'Audio';
  }
  if (mime === 'application/pdf' || ext === '.pdf') {
    return 'PDF Document';
  }
  if (
    ['.doc', '.docx', '.odt', '.rtf', '.xls', '.xlsx', '.ppt', '.pptx'].includes(ext) ||
    mime.includes('wordprocessingml') ||
    mime.includes('spreadsheetml') ||
    mime.includes('presentationml')
  ) {
    return 'Office Document';
  }
  if (['.zip', '.tar', '.gz', '.7z', '.rar', '.bz2'].includes(ext) || mime.includes('zip') || mime.includes('compressed')) {
    return 'Archive';
  }
  if (
    mime.startsWith('text/') ||
    ['.txt', '.md', '.csv', '.json', '.xml', '.yaml', '.yml', '.log', '.js', '.ts', '.py', '.html', '.css'].includes(ext)
  ) {
    return 'Text / Code';
  }
  if (ext === '.svault') {
    return 'SecureVault Archive';
  }
  return 'Binary File';
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Best-effort overwrite of mutable byte buffers once no longer needed.
 */
export function zeroize(buffer: Uint8Array | null | undefined): void {
  if (buffer && buffer.byteLength > 0) {
    buffer.fill(0);
  }
}
