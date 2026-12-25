import type { ParsedVaultHeader, SecureVaultMetadata } from '../types/vault';
import { readUint32BE, writeUint32BE } from './utils';

/**
 * SecureVault Binary Container Specification (v1 — "SVAULT01")
 *
 * Fixed Header (73 bytes, big-endian integers):
 *   [0..7]   Magic Identifier: ASCII "SVAULT01" (8 bytes)
 *   [8]      Format Version: 0x01 (1 byte)
 *   [9]      Algorithm ID: 0x01 (AES-256-GCM + PBKDF2-HMAC-SHA256) (1 byte)
 *   [10]     Flags: 0x00 reserved (1 byte)
 *   [11]     Salt Length: 32 bytes (1 byte)
 *   [12]     Base IV Length: 12 bytes (1 byte)
 *   [13..16] PBKDF2 Iteration Count: uint32 BE (4 bytes)
 *   [17..20] Chunk Plaintext Size: uint32 BE (4 bytes)
 *   [21..24] Total Data Chunks: uint32 BE (4 bytes, >= 1; empty file has 1 zero-length chunk)
 *   [25..56] Random Salt (32 bytes)
 *   [57..68] Random Base IV / Nonce (12 bytes)
 *   [69..72] Encrypted Metadata Length: uint32 BE (4 bytes, includes 16-byte GCM tag)
 *
 * Encrypted Metadata Block:
 *   [73 .. 73 + encMetaLen - 1]
 *   AES-256-GCM encrypted UTF-8 JSON SecureVaultMetadata (protects filename, MIME, ext, size)
 *   IV:  deriveDomainIv(baseIv, 0xFFFFFFFF)
 *   AAD: SHA-256(fixedHeader) || 0xFFFFFFFF || 0x02 (metadata domain tag)
 *
 * Authenticated Chunk Stream (totalChunks frames):
 *   Each frame:
 *     [0..3] frameLen (uint32 BE) = plaintextLen + 16
 *     [4 .. 4 + frameLen - 1] AES-256-GCM ciphertext || 16-byte auth tag
 *   IV:  deriveDomainIv(baseIv, chunkIndex)  // Unique 96-bit IV per chunk!
 *   AAD: SHA-256(fixedHeader) || chunkIndex (uint32 BE) || isFinalChunk (0x01 | 0x00)
 */

export const VAULT_MAGIC = 'SVAULT01';
export const VAULT_MAGIC_BYTES = new Uint8Array([0x53, 0x56, 0x41, 0x55, 0x4c, 0x54, 0x30, 0x31]);
export const VAULT_VERSION = 0x01;
export const VAULT_ALGORITHM_AES256_GCM_PBKDF2_SHA256 = 0x01;
export const VAULT_FLAGS_DEFAULT = 0x00;

export const SALT_LENGTH = 32;
export const BASE_IV_LENGTH = 12;
export const GCM_TAG_LENGTH = 16;
export const FIXED_HEADER_LENGTH = 73;

export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
export const MIN_PBKDF2_ITERATIONS = 600_000;
export const MAX_PBKDF2_ITERATIONS = 5_000_000;

export const DEFAULT_CHUNK_SIZE = 4 * 1024 * 1024; // 4 MiB
export const MIN_CHUNK_SIZE = 1024; // 1 KiB
export const MAX_CHUNK_SIZE = 64 * 1024 * 1024; // 64 MiB

export const MAX_METADATA_BYTES = 16 * 1024; // 16 KiB safety bound
export const METADATA_NONCE_COUNTER = 0xffffffff;
export const MAX_DATA_CHUNKS = 0xfffffffe;

export const AAD_DOMAIN_CHUNK = 0x00;
export const AAD_DOMAIN_FINAL_CHUNK = 0x01;
export const AAD_DOMAIN_METADATA = 0x02;

export const VAULT_FILE_EXTENSION = '.svault';

export const ITERATION_PRESETS = [
  { value: 600_000, label: '600,000', tag: 'OWASP Standard', description: 'Recommended balance of speed and brute-force resistance.' },
  { value: 900_000, label: '900,000', tag: 'High Security', description: '50% stronger key derivation cost against offline attacks.' },
  { value: 1_200_000, label: '1,200,000', tag: 'Maximum', description: '2x cost for sensitive long-term archives.' },
] as const;

export const GENERIC_DECRYPT_ERROR = 'Decryption failed. Incorrect password or corrupted encrypted file.';

/**
 * Derives a unique 96-bit AES-GCM IV by XORing the counter into the final 4 bytes
 * of the 12-byte random base IV. Bijective on uint32 -> zero IV collisions for up
 * to 2^32 - 1 chunks plus the reserved metadata nonce (0xFFFFFFFF).
 */
export function deriveDomainIv(
  baseIv: Uint8Array<ArrayBuffer>,
  counter: number
): Uint8Array<ArrayBuffer> {
  if (baseIv.byteLength !== BASE_IV_LENGTH) {
    throw new Error('Invalid base IV length.');
  }
  const buf = new ArrayBuffer(BASE_IV_LENGTH);
  const iv = new Uint8Array(buf);
  iv.set(baseIv);
  const tail = readUint32BE(baseIv, 8);
  writeUint32BE(iv, 8, (tail ^ (counter >>> 0)) >>> 0);
  return iv;
}

/**
 * Constructs Additional Authenticated Data binding every ciphertext block to:
 *  - SHA-256 hash of the entire fixed header (magic, version, alg, salt, baseIv, iterations, chunkSize, totalChunks)
 *  - Block counter / index
 *  - Domain byte (0x00 intermediate chunk, 0x01 final chunk, 0x02 encrypted metadata)
 */
export function buildBlockAad(
  headerHash: Uint8Array<ArrayBuffer>,
  counter: number,
  domain: number
): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(32 + 4 + 1);
  const aad = new Uint8Array(buf);
  aad.set(headerHash, 0);
  writeUint32BE(aad, 32, counter >>> 0);
  aad[36] = domain & 0xff;
  return aad;
}

export interface HeaderBuildInput {
  iterations: number;
  chunkSize: number;
  totalChunks: number;
  salt: Uint8Array<ArrayBuffer>;
  baseIv: Uint8Array<ArrayBuffer>;
  encryptedMetadataLength: number;
}

export function encodeFixedHeader(input: HeaderBuildInput): Uint8Array<ArrayBuffer> {
  if (input.salt.byteLength !== SALT_LENGTH) {
    throw new Error(`Salt must be ${SALT_LENGTH} bytes.`);
  }
  if (input.baseIv.byteLength !== BASE_IV_LENGTH) {
    throw new Error(`Base IV must be ${BASE_IV_LENGTH} bytes.`);
  }
  if (input.totalChunks < 1 || input.totalChunks > MAX_DATA_CHUNKS) {
    throw new Error('Chunk count is out of supported range.');
  }
  if (input.iterations < MIN_PBKDF2_ITERATIONS || input.iterations > MAX_PBKDF2_ITERATIONS) {
    throw new Error(`PBKDF2 iterations must be between ${MIN_PBKDF2_ITERATIONS.toLocaleString()} and ${MAX_PBKDF2_ITERATIONS.toLocaleString()}.`);
  }
  if (input.chunkSize < MIN_CHUNK_SIZE || input.chunkSize > MAX_CHUNK_SIZE) {
    throw new Error('Chunk size is out of supported range.');
  }
  if (input.encryptedMetadataLength <= GCM_TAG_LENGTH || input.encryptedMetadataLength > MAX_METADATA_BYTES + GCM_TAG_LENGTH) {
    throw new Error('Encrypted metadata size is out of supported range.');
  }

  const buf = new ArrayBuffer(FIXED_HEADER_LENGTH);
  const header = new Uint8Array(buf);
  header.set(VAULT_MAGIC_BYTES, 0);
  header[8] = VAULT_VERSION;
  header[9] = VAULT_ALGORITHM_AES256_GCM_PBKDF2_SHA256;
  header[10] = VAULT_FLAGS_DEFAULT;
  header[11] = SALT_LENGTH;
  header[12] = BASE_IV_LENGTH;
  writeUint32BE(header, 13, input.iterations);
  writeUint32BE(header, 17, input.chunkSize);
  writeUint32BE(header, 21, input.totalChunks);
  header.set(input.salt, 25);
  header.set(input.baseIv, 57);
  writeUint32BE(header, 69, input.encryptedMetadataLength);
  return header;
}

export function isVaultMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < VAULT_MAGIC_BYTES.byteLength) return false;
  for (let i = 0; i < VAULT_MAGIC_BYTES.byteLength; i += 1) {
    if (bytes[i] !== VAULT_MAGIC_BYTES[i]) return false;
  }
  return true;
}

/**
 * Parses and strictly validates the fixed header of a SecureVault file
 * without loading the entire file into memory.
 */
export async function parseVaultFileHeader(file: Blob): Promise<ParsedVaultHeader> {
  if (file.size < FIXED_HEADER_LENGTH + GCM_TAG_LENGTH + 4) {
    throw new Error('Not a valid SecureVault encrypted file (file is too small or truncated).');
  }

  const rawBuffer = await file.slice(0, FIXED_HEADER_LENGTH).arrayBuffer();
  const headerBytes = new Uint8Array(rawBuffer);

  if (!isVaultMagic(headerBytes)) {
    throw new Error('Unrecognized file format. Please select a valid SecureVault (.svault) encrypted file.');
  }

  const version = headerBytes[8];
  if (version !== VAULT_VERSION) {
    throw new Error(`Unsupported SecureVault format version (${version}).`);
  }

  const algorithmId = headerBytes[9];
  if (algorithmId !== VAULT_ALGORITHM_AES256_GCM_PBKDF2_SHA256) {
    throw new Error(`Unsupported encryption algorithm identifier (${algorithmId}).`);
  }

  const flags = headerBytes[10];
  if (flags !== VAULT_FLAGS_DEFAULT) {
    throw new Error('Corrupted or unsupported SecureVault header flags.');
  }

  const saltLength = headerBytes[11];
  const baseIvLength = headerBytes[12];
  if (saltLength !== SALT_LENGTH || baseIvLength !== BASE_IV_LENGTH) {
    throw new Error('Invalid cryptographic parameter lengths in file header.');
  }

  const iterations = readUint32BE(headerBytes, 13);
  if (iterations < MIN_PBKDF2_ITERATIONS || iterations > MAX_PBKDF2_ITERATIONS) {
    throw new Error('Invalid or unsafe PBKDF2 iteration count in file header.');
  }

  const chunkSize = readUint32BE(headerBytes, 17);
  if (chunkSize < MIN_CHUNK_SIZE || chunkSize > MAX_CHUNK_SIZE) {
    throw new Error('Invalid chunk size parameter in file header.');
  }

  const totalChunks = readUint32BE(headerBytes, 21);
  if (totalChunks < 1 || totalChunks > MAX_DATA_CHUNKS) {
    throw new Error('Invalid chunk count in file header.');
  }

  const saltBuf = new ArrayBuffer(SALT_LENGTH);
  const salt = new Uint8Array(saltBuf);
  salt.set(headerBytes.subarray(25, 57));

  const ivBuf = new ArrayBuffer(BASE_IV_LENGTH);
  const baseIv = new Uint8Array(ivBuf);
  baseIv.set(headerBytes.subarray(57, 69));

  const encryptedMetadataLength = readUint32BE(headerBytes, 69);
  if (
    encryptedMetadataLength <= GCM_TAG_LENGTH ||
    encryptedMetadataLength > MAX_METADATA_BYTES + GCM_TAG_LENGTH
  ) {
    throw new Error('Invalid encrypted metadata length in file header.');
  }

  const metadataOffset = FIXED_HEADER_LENGTH;
  const dataOffset = metadataOffset + encryptedMetadataLength;
  const minimumExpectedSize = dataOffset + totalChunks * (4 + GCM_TAG_LENGTH);

  if (file.size < minimumExpectedSize) {
    throw new Error('Encrypted file appears truncated or corrupted.');
  }

  return {
    magic: VAULT_MAGIC,
    version,
    algorithmId,
    algorithmName: 'AES-256-GCM',
    kdfName: 'PBKDF2-SHA256',
    flags,
    saltLength,
    baseIvLength,
    iterations,
    chunkSize,
    totalChunks,
    salt,
    baseIv,
    encryptedMetadataLength,
    headerBytes,
    metadataOffset,
    dataOffset,
    fileSize: file.size,
  };
}

/**
 * Validates decrypted metadata JSON structure safely.
 */
export function validateMetadata(raw: unknown): SecureVaultMetadata {
  if (!raw || typeof raw !== 'object') {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  const obj = raw as Record<string, unknown>;
  if (obj.v !== 1) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  if (typeof obj.name !== 'string' || obj.name.length === 0 || obj.name.length > 1024) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  if (typeof obj.size !== 'number' || !Number.isSafeInteger(obj.size) || obj.size < 0) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  if (typeof obj.type !== 'string' || obj.type.length > 255) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  if (typeof obj.ext !== 'string' || obj.ext.length > 64) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  if (typeof obj.encryptedAt !== 'string' || obj.encryptedAt.length > 64) {
    throw new Error(GENERIC_DECRYPT_ERROR);
  }
  return {
    v: 1,
    name: obj.name,
    size: obj.size,
    type: obj.type,
    ext: obj.ext,
    encryptedAt: obj.encryptedAt,
  };
}
