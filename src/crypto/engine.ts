import type {
  DecryptOptions,
  DecryptResult,
  EncryptOptions,
  EncryptResult,
  SecureVaultMetadata,
} from '../types/vault';
import {
  AAD_DOMAIN_CHUNK,
  AAD_DOMAIN_FINAL_CHUNK,
  AAD_DOMAIN_METADATA,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_PBKDF2_ITERATIONS,
  GCM_TAG_LENGTH,
  GENERIC_DECRYPT_ERROR,
  MAX_CHUNK_SIZE,
  MAX_DATA_CHUNKS,
  METADATA_NONCE_COUNTER,
  MIN_PBKDF2_ITERATIONS,
  VAULT_FILE_EXTENSION,
  buildBlockAad,
  deriveDomainIv,
  encodeFixedHeader,
  parseVaultFileHeader,
  validateMetadata,
} from './format';
import {
  assertWebCryptoAvailable,
  computeDisplaySha256,
  extractFileExtension,
  sanitizeFileName,
  sanitizeMimeType,
  secureRandomBytes,
  sha256Bytes,
  writeUint32BE,
  readUint32BE,
  zeroize,
} from './utils';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation cancelled by user.', 'AbortError');
  }
}

/**
 * Derives a non-extractable 256-bit AES-GCM CryptoKey from a password and salt
 * using PBKDF2-HMAC-SHA256.
 */
async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage
): Promise<CryptoKey> {
  const c = assertWebCryptoAvailable();
  const encodedPassword = textEncoder.encode(password);
  try {
    const baseKey = await c.subtle.importKey(
      'raw',
      encodedPassword,
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return await c.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      {
        name: 'AES-GCM',
        length: 256,
      },
      false, // Non-extractable key!
      [usage]
    );
  } finally {
    zeroize(encodedPassword);
  }
}

/**
 * Measures real PBKDF2-SHA256 derivation latency on the user's current device.
 */
export async function benchmarkPbkdf2(iterations: number): Promise<number> {
  const salt = secureRandomBytes(32);
  const start = performance.now();
  await deriveAesKey('benchmark-ephemeral-probe', salt, iterations, 'encrypt');
  return performance.now() - start;
}

/**
 * Yield back to the browser event loop so progress indicators animate smoothly.
 */
function yieldFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Encrypts any File/Blob locally in the browser using chunked AES-256-GCM
 * with a unique random salt, unique base IV, domain-separated chunk IVs,
 * encrypted metadata, and AAD binding across header + chunk indices + finality.
 */
export async function encryptFile(
  file: File,
  options: EncryptOptions
): Promise<EncryptResult> {
  const c = assertWebCryptoAvailable();
  const startedAt = performance.now();
  const { password, onProgress, signal } = options;

  if (!password || password.length === 0) {
    throw new Error('An encryption password is required.');
  }

  const iterations = options.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
  if (iterations < MIN_PBKDF2_ITERATIONS) {
    throw new Error(`PBKDF2 iterations must be at least ${MIN_PBKDF2_ITERATIONS.toLocaleString()}.`);
  }

  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const totalChunks = file.size === 0 ? 1 : Math.ceil(file.size / chunkSize);
  if (totalChunks > MAX_DATA_CHUNKS) {
    throw new Error('File exceeds the maximum supported chunk count.');
  }

  throwIfAborted(signal);
  onProgress?.({
    phase: 'reading',
    percent: 4,
    message: 'Preparing cryptographic parameters…',
    bytesProcessed: 0,
    totalBytes: file.size,
  });

  const originalSha256 = await computeDisplaySha256(file);
  throwIfAborted(signal);

  const salt = secureRandomBytes(32);
  const baseIv = secureRandomBytes(12);

  onProgress?.({
    phase: 'deriving-key',
    percent: 12,
    message: `Deriving 256-bit key with PBKDF2-SHA256 (${iterations.toLocaleString()} rounds)…`,
    bytesProcessed: 0,
    totalBytes: file.size,
  });
  await yieldFrame();

  const key = await deriveAesKey(password, salt, iterations, 'encrypt');
  throwIfAborted(signal);

  // Build metadata JSON and determine exact encrypted length (UTF-8 byte length + 16-byte GCM tag)
  const metadata: SecureVaultMetadata = {
    v: 1,
    name: file.name || 'unnamed-file',
    size: file.size,
    type: file.type || 'application/octet-stream',
    ext: extractFileExtension(file.name || ''),
    encryptedAt: new Date().toISOString(),
  };
  const metadataBytes = textEncoder.encode(JSON.stringify(metadata));
  const encryptedMetadataLength = metadataBytes.byteLength + GCM_TAG_LENGTH;

  // Encode fixed header and compute its SHA-256 hash for AAD binding
  const headerBytes = encodeFixedHeader({
    iterations,
    chunkSize,
    totalChunks,
    salt,
    baseIv,
    encryptedMetadataLength,
  });
  const headerHash = await sha256Bytes(headerBytes);

  // Encrypt metadata with reserved domain-separated nonce & AAD
  const metaIv = deriveDomainIv(baseIv, METADATA_NONCE_COUNTER);
  const metaAad = buildBlockAad(headerHash, METADATA_NONCE_COUNTER, AAD_DOMAIN_METADATA);
  const encryptedMetadataBuffer = await c.subtle.encrypt(
    { name: 'AES-GCM', iv: metaIv, additionalData: metaAad, tagLength: 128 },
    key,
    metadataBytes
  );
  zeroize(metadataBytes);

  const outputParts: BlobPart[] = [headerBytes, encryptedMetadataBuffer];
  let bytesProcessed = 0;

  // Encrypt file sequentially chunk-by-chunk (constant ~1 chunk in RAM per iteration)
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
    throwIfAborted(signal);

    const start = chunkIndex * chunkSize;
    const end = Math.min(start + chunkSize, file.size);
    const plainBuffer = file.size === 0 ? new ArrayBuffer(0) : await file.slice(start, end).arrayBuffer();
    const isFinal = chunkIndex === totalChunks - 1;

    const chunkIv = deriveDomainIv(baseIv, chunkIndex);
    const chunkAad = buildBlockAad(
      headerHash,
      chunkIndex,
      isFinal ? AAD_DOMAIN_FINAL_CHUNK : AAD_DOMAIN_CHUNK
    );

    const cipherBuffer = await c.subtle.encrypt(
      { name: 'AES-GCM', iv: chunkIv, additionalData: chunkAad, tagLength: 128 },
      key,
      plainBuffer
    );

    const frameLenBuf = new ArrayBuffer(4);
    const frameLenBytes = new Uint8Array(frameLenBuf);
    writeUint32BE(frameLenBytes, 0, cipherBuffer.byteLength);

    outputParts.push(frameLenBuf, cipherBuffer);

    bytesProcessed = end;
    const progressRatio = file.size === 0 ? 1 : bytesProcessed / file.size;
    onProgress?.({
      phase: 'encrypting',
      percent: Math.min(96, Math.round(20 + progressRatio * 76)),
      message: `Encrypting chunk ${chunkIndex + 1} of ${totalChunks} with unique AES-256-GCM IV…`,
      bytesProcessed,
      totalBytes: file.size,
      chunkIndex: chunkIndex + 1,
      totalChunks,
    });

    if (chunkIndex % 2 === 1) {
      await yieldFrame();
    }
  }

  onProgress?.({
    phase: 'finalizing',
    percent: 98,
    message: 'Assembling authenticated SecureVault container…',
    bytesProcessed: file.size,
    totalBytes: file.size,
    chunkIndex: totalChunks,
    totalChunks,
  });

  const blob = new Blob(outputParts, { type: 'application/octet-stream' });
  const safeBaseName = sanitizeFileName(file.name || 'encrypted-file');
  const encryptedFileName = `${safeBaseName}${VAULT_FILE_EXTENSION}`;

  const durationMs = performance.now() - startedAt;

  onProgress?.({
    phase: 'complete',
    percent: 100,
    message: 'File encrypted and authenticated locally.',
    bytesProcessed: file.size,
    totalBytes: file.size,
    chunkIndex: totalChunks,
    totalChunks,
  });

  return {
    blob,
    encryptedFileName,
    originalSize: file.size,
    encryptedSize: blob.size,
    iterations,
    chunkSize,
    totalChunks,
    durationMs,
    originalSha256,
  };
}

/**
 * Decrypts a SecureVault (.svault) file locally in the browser, verifying:
 *  - Binary container header & bounds
 *  - Header hash integrity via AAD across metadata and every chunk
 *  - Exact password match via AES-256-GCM tag verification
 *  - Chunk ordering, completeness, finality flag, and exact EOF
 *  - Original plaintext byte size matching encrypted metadata
 */
export async function decryptFile(
  file: File,
  options: DecryptOptions
): Promise<DecryptResult> {
  const c = assertWebCryptoAvailable();
  const startedAt = performance.now();
  const { password, onProgress, signal } = options;

  if (!password) {
    throw new Error('Please enter the decryption password.');
  }

  throwIfAborted(signal);
  onProgress?.({
    phase: 'parsing',
    percent: 5,
    message: 'Validating SecureVault binary container…',
  });

  const header = await parseVaultFileHeader(file);
  throwIfAborted(signal);

  onProgress?.({
    phase: 'deriving-key',
    percent: 14,
    message: `Deriving 256-bit key with PBKDF2-SHA256 (${header.iterations.toLocaleString()} rounds)…`,
  });
  await yieldFrame();

  const key = await deriveAesKey(password, header.salt, header.iterations, 'decrypt');
  throwIfAborted(signal);

  const headerHash = await sha256Bytes(header.headerBytes);

  // Decrypt & authenticate metadata FIRST so wrong password fails immediately
  let metadata: SecureVaultMetadata;
  try {
    const metaEnd = header.metadataOffset + header.encryptedMetadataLength;
    const encMetaBuf = await file.slice(header.metadataOffset, metaEnd).arrayBuffer();
    const metaIv = deriveDomainIv(header.baseIv, METADATA_NONCE_COUNTER);
    const metaAad = buildBlockAad(headerHash, METADATA_NONCE_COUNTER, AAD_DOMAIN_METADATA);
    const plainMetaBuf = await c.subtle.decrypt(
      { name: 'AES-GCM', iv: metaIv, additionalData: metaAad, tagLength: 128 },
      key,
      encMetaBuf
    );
    const decoded = textDecoder.decode(plainMetaBuf);
    metadata = validateMetadata(JSON.parse(decoded));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new Error(GENERIC_DECRYPT_ERROR);
  }

  // Decrypt chunks sequentially with strict length, index, finality, and EOF checks
  const outputParts: BlobPart[] = [];
  let offset = header.dataOffset;
  let totalRestoredBytes = 0;

  for (let chunkIndex = 0; chunkIndex < header.totalChunks; chunkIndex += 1) {
    throwIfAborted(signal);

    if (offset + 4 > file.size) {
      throw new Error(GENERIC_DECRYPT_ERROR);
    }

    const lenBuf = await file.slice(offset, offset + 4).arrayBuffer();
    const frameLen = readUint32BE(new Uint8Array(lenBuf), 0);
    offset += 4;

    if (
      frameLen < GCM_TAG_LENGTH ||
      frameLen > Math.max(header.chunkSize, MAX_CHUNK_SIZE) + GCM_TAG_LENGTH ||
      offset + frameLen > file.size
    ) {
      throw new Error(GENERIC_DECRYPT_ERROR);
    }

    const cipherBuf = await file.slice(offset, offset + frameLen).arrayBuffer();
    offset += frameLen;

    const isFinal = chunkIndex === header.totalChunks - 1;
    const chunkIv = deriveDomainIv(header.baseIv, chunkIndex);
    const chunkAad = buildBlockAad(
      headerHash,
      chunkIndex,
      isFinal ? AAD_DOMAIN_FINAL_CHUNK : AAD_DOMAIN_CHUNK
    );

    let plainChunkBuf: ArrayBuffer;
    try {
      plainChunkBuf = await c.subtle.decrypt(
        { name: 'AES-GCM', iv: chunkIv, additionalData: chunkAad, tagLength: 128 },
        key,
        cipherBuf
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new Error(GENERIC_DECRYPT_ERROR);
    }

    totalRestoredBytes += plainChunkBuf.byteLength;
    outputParts.push(plainChunkBuf);

    const progressRatio = (chunkIndex + 1) / header.totalChunks;
    onProgress?.({
      phase: 'decrypting',
      percent: Math.min(94, Math.round(22 + progressRatio * 72)),
      message: `Decrypting & authenticating chunk ${chunkIndex + 1} of ${header.totalChunks}…`,
      bytesProcessed: totalRestoredBytes,
      totalBytes: metadata.size,
      chunkIndex: chunkIndex + 1,
      totalChunks: header.totalChunks,
    });

    if (chunkIndex % 2 === 1) {
      await yieldFrame();
    }
  }

  onProgress?.({
    phase: 'verifying',
    percent: 97,
    message: 'Verifying container EOF and original file integrity…',
    bytesProcessed: totalRestoredBytes,
    totalBytes: metadata.size,
  });

  // Reject appended trailing garbage or mismatched plaintext length
  if (offset !== file.size || totalRestoredBytes !== metadata.size) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }

  const safeMimeType = sanitizeMimeType(metadata.type);
  const safeFileName = sanitizeFileName(metadata.name);
  const blob = new Blob(outputParts, { type: safeMimeType });
  const restoredSha256 = await computeDisplaySha256(blob);
  const durationMs = performance.now() - startedAt;

  onProgress?.({
    phase: 'complete',
    percent: 100,
    message: 'Decryption verified. Original file restored.',
    bytesProcessed: totalRestoredBytes,
    totalBytes: metadata.size,
    chunkIndex: header.totalChunks,
    totalChunks: header.totalChunks,
  });

  return {
    blob,
    metadata,
    safeFileName,
    safeMimeType,
    encryptedSize: file.size,
    restoredSize: blob.size,
    iterations: header.iterations,
    totalChunks: header.totalChunks,
    durationMs,
    restoredSha256,
  };
}
