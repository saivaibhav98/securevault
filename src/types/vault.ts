export type VaultMode = 'home' | 'encrypt' | 'decrypt' | 'how-it-works' | 'security';

export type EncryptionPhase =
  | 'idle'
  | 'reading'
  | 'deriving-key'
  | 'encrypting'
  | 'finalizing'
  | 'complete'
  | 'error';

export type DecryptionPhase =
  | 'idle'
  | 'parsing'
  | 'deriving-key'
  | 'decrypting'
  | 'verifying'
  | 'complete'
  | 'error';

export interface VaultProgress {
  phase: EncryptionPhase | DecryptionPhase;
  percent: number;
  message: string;
  bytesProcessed?: number;
  totalBytes?: number;
  chunkIndex?: number;
  totalChunks?: number;
}

export interface SecureVaultMetadata {
  v: 1;
  name: string;
  size: number;
  type: string;
  ext: string;
  encryptedAt: string;
}

export interface ParsedVaultHeader {
  magic: string;
  version: number;
  algorithmId: number;
  algorithmName: string;
  kdfName: string;
  flags: number;
  saltLength: number;
  baseIvLength: number;
  iterations: number;
  chunkSize: number;
  totalChunks: number;
  salt: Uint8Array<ArrayBuffer>;
  baseIv: Uint8Array<ArrayBuffer>;
  encryptedMetadataLength: number;
  headerBytes: Uint8Array<ArrayBuffer>;
  metadataOffset: number;
  dataOffset: number;
  fileSize: number;
}

export interface EncryptOptions {
  password: string;
  iterations?: number;
  chunkSize?: number;
  onProgress?: (progress: VaultProgress) => void;
  signal?: AbortSignal;
}

export interface EncryptResult {
  blob: Blob;
  encryptedFileName: string;
  originalSize: number;
  encryptedSize: number;
  iterations: number;
  chunkSize: number;
  totalChunks: number;
  durationMs: number;
  originalSha256: string;
}

export interface DecryptOptions {
  password: string;
  onProgress?: (progress: VaultProgress) => void;
  signal?: AbortSignal;
}

export interface DecryptResult {
  blob: Blob;
  metadata: SecureVaultMetadata;
  safeFileName: string;
  safeMimeType: string;
  encryptedSize: number;
  restoredSize: number;
  iterations: number;
  totalChunks: number;
  durationMs: number;
  restoredSha256: string;
}

export interface SessionHistoryEntry {
  id: string;
  action: 'encrypt' | 'decrypt';
  displayName: string;
  sizeBytes: number;
  resultSizeBytes: number;
  timestamp: string;
  iterations: number;
  algorithm: string;
  status: 'success';
}

export interface PasswordStrength {
  score: number; // 0..4
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Fortress';
  entropyBits: number;
  hasLower: boolean;
  hasUpper: boolean;
  hasDigit: boolean;
  hasSymbol: boolean;
  length: number;
  warnings: string[];
}
