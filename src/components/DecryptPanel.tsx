import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileKey2,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import { FileDropzone } from './FileDropzone';
import { ProgressBar } from './ProgressBar';
import { decryptFile } from '../crypto/engine';
import { parseVaultFileHeader } from '../crypto/format';
import {
  copyToClipboard,
  formatBytes,
  formatDuration,
  generateSessionId,
  isAbortError,
  triggerDownload,
} from '../crypto/utils';
import { useObjectUrl } from '../hooks/useObjectUrl';
import type {
  DecryptResult,
  ParsedVaultHeader,
  SessionHistoryEntry,
  VaultProgress,
} from '../types/vault';

interface DecryptPanelProps {
  onHistoryAdd: (entry: SessionHistoryEntry) => void;
}

export function DecryptPanel({ onHistoryAdd }: DecryptPanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [headerInfo, setHeaderInfo] = useState<ParsedVaultHeader | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [progress, setProgress] = useState<VaultProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DecryptResult | null>(null);
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const decryptedUrl = useObjectUrl();

  const handleFileSelect = async (file: File) => {
    setError(null);
    setParseError(null);
    setResult(null);
    setProgress(null);
    setHeaderInfo(null);
    setPassword('');
    setCopiedHash(false);
    decryptedUrl.revoke();
    setSelectedFile(file);

    try {
      const parsed = await parseVaultFileHeader(file);
      setHeaderInfo(parsed);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Unrecognized file format. Please select a valid SecureVault (.svault) file.'
      );
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSelectedFile(null);
    setHeaderInfo(null);
    setParseError(null);
    setPassword('');
    setShowPassword(false);
    setIsDecrypting(false);
    setProgress(null);
    setError(null);
    setResult(null);
    setCopiedHash(false);
    decryptedUrl.revoke();
  };

  const handleDecrypt = async () => {
    if (!selectedFile || !headerInfo) return;
    if (!password) {
      setError('Please enter the original encryption password.');
      return;
    }

    setError(null);
    setResult(null);
    setCopiedHash(false);
    decryptedUrl.revoke();
    setIsDecrypting(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const decResult = await decryptFile(selectedFile, {
        password,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });

      decryptedUrl.create(decResult.blob);
      setResult(decResult);
      // Clear password immediately once decrypted
      setPassword('');
      setShowPassword(false);

      onHistoryAdd({
        id: generateSessionId(),
        action: 'decrypt',
        displayName: decResult.safeFileName,
        sizeBytes: decResult.encryptedSize,
        resultSizeBytes: decResult.restoredSize,
        timestamp: new Date().toLocaleTimeString(),
        iterations: decResult.iterations,
        algorithm: 'AES-256-GCM',
        status: 'success',
      });
    } catch (err) {
      if (isAbortError(err)) {
        setError('Decryption cancelled.');
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Decryption failed. Incorrect password or corrupted encrypted file.'
        );
      }
      setProgress(null);
    } finally {
      setIsDecrypting(false);
      abortRef.current = null;
    }
  };

  const handleDownload = () => {
    if (!result || !decryptedUrl.url) return;
    triggerDownload(decryptedUrl.url, result.safeFileName);
  };

  const handleCopyHash = async () => {
    if (!result) return;
    const ok = await copyToClipboard(result.restoredSha256);
    if (ok) {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2200);
    }
  };

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-red-300">
            <Unlock className="h-3 w-3" aria-hidden="true" />
            Authenticated Decryption
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Decrypt a File
          </h2>
          <p className="mt-1 text-sm text-neutral-400">
            Restore any <span className="font-mono text-red-400">.svault</span> file using the original password. Tampering is automatically detected.
          </p>
        </div>

        {(selectedFile || result || error) && (
          <button
            type="button"
            onClick={handleReset}
            className="btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-neutral-200"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      <div className="glass-panel neon-border rounded-3xl p-5 sm:p-8">
        {!selectedFile ? (
          <FileDropzone
            variant="decrypt"
            accept=".svault,application/octet-stream"
            title="Drag & drop a SecureVault (.svault) file"
            subtitle="SecureVault validates the container header locally and prompts for your password to restore the original file."
            buttonLabel="Browse Files"
            onFileSelect={handleFileSelect}
          />
        ) : (
          <div className="space-y-6">
            {/* Uploaded Encrypted File Info */}
            <div className="flex flex-col gap-4 rounded-2xl border border-neutral-700/70 bg-neutral-950/55 p-4 sm:flex-row sm:items-center">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border ${
                  headerInfo
                    ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                    : 'border-red-400/35 bg-red-500/12 text-red-300'
                }`}
              >
                {headerInfo ? (
                  <FileKey2 className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white sm:text-base" title={selectedFile.name}>
                  {selectedFile.name}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-neutral-400">
                  <span className="text-red-400">{formatBytes(selectedFile.size)}</span>
                  <span>·</span>
                  {headerInfo ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Valid SecureVault v{headerInfo.version} ({headerInfo.magic})
                    </span>
                  ) : (
                    <span className="text-red-300">Invalid Format</span>
                  )}
                </div>
              </div>

              {!isDecrypting && !result && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-secondary shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium text-neutral-300"
                >
                  Change File
                </button>
              )}
            </div>

            {/* Parse Error */}
            {parseError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-500/80 bg-red-600/25 p-4 text-sm text-red-100"
              >
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-white">Invalid Encrypted File</div>
                  <p className="mt-0.5 text-xs text-red-100/90 sm:text-sm">{parseError}</p>
                </div>
              </div>
            )}

            {/* Container Crypto Metadata + Password Entry */}
            {headerInfo && !result && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-neutral-800 bg-neutral-950/45 p-4 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-neutral-400">Algorithm</div>
                    <div className="mt-0.5 font-mono font-semibold text-red-400">
                      {headerInfo.algorithmName}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-400">Key Derivation</div>
                    <div className="mt-0.5 font-mono font-semibold text-neutral-300">
                      {headerInfo.kdfName}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-400">PBKDF2 Rounds</div>
                    <div className="mt-0.5 font-mono font-semibold text-white">
                      {headerInfo.iterations.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-400">Chunks</div>
                    <div className="mt-0.5 font-mono font-semibold text-red-400">
                      {headerInfo.totalChunks} × {formatBytes(headerInfo.chunkSize)}
                    </div>
                  </div>
                  <div className="col-span-2 border-t border-neutral-800/80 pt-2.5 text-[11px] text-neutral-400 sm:col-span-4 flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    Original filename, MIME type, and extension are encrypted inside this container and revealed only with the correct password.
                  </div>
                </div>

                {/* Password Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleDecrypt();
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="decrypt-password-input"
                      className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-300"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                      Original Encryption Password
                    </label>
                    <div className="relative">
                      <input
                        id="decrypt-password-input"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        disabled={isDecrypting}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Paste or type the password used to encrypt this file"
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full rounded-xl border border-neutral-700/80 bg-neutral-900/80 py-3.5 pl-4 pr-12 font-mono text-sm text-white placeholder-neutral-500 transition focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-400/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {progress && <ProgressBar progress={progress} variant="decrypt" />}

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-red-500/80 bg-red-600/25 p-3.5 text-sm font-medium text-red-100"
                    >
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="submit"
                      disabled={isDecrypting || !password}
                      className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white sm:text-base"
                    >
                      {isDecrypting ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Decrypting &amp; Verifying…
                        </>
                      ) : (
                        <>
                          <Unlock className="h-4 w-4" aria-hidden="true" />
                          Decrypt File
                        </>
                      )}
                    </button>

                    {isDecrypting && (
                      <button
                        type="button"
                        onClick={() => abortRef.current?.abort()}
                        className="btn-secondary rounded-xl px-5 py-3.5 text-sm font-medium text-red-300"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* Decryption Success */}
            <AnimatePresence>
              {result && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.35 }}
                  className="space-y-5"
                >
                  <div className="flex flex-col items-center rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-5 py-6 text-center">
                    <motion.div
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                      className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/45 bg-emerald-500/20 text-emerald-300 shadow-[0_0_28px_-4px_rgba(16,185,129,0.55)]"
                    >
                      <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
                    </motion.div>
                    <h3 className="text-lg font-bold text-white sm:text-xl">
                      Decryption Verified — Original File Restored
                    </h3>
                    <p className="mt-1 text-xs text-emerald-200/90 sm:text-sm">
                      All {result.totalChunks} AES-256-GCM authentication {result.totalChunks === 1 ? 'tag' : 'tags'} passed in {formatDuration(result.durationMs)}.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-neutral-800 bg-neutral-950/45 p-4 text-xs sm:grid-cols-4">
                    <div className="col-span-2">
                      <div className="text-neutral-400">Restored Original Filename</div>
                      <div className="mt-0.5 truncate font-mono text-sm font-semibold text-white" title={result.safeFileName}>
                        {result.safeFileName}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-400">Original Size</div>
                      <div className="mt-0.5 font-mono font-semibold text-red-400">
                        {formatBytes(result.restoredSize)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-400">Extension</div>
                      <div className="mt-0.5 font-mono font-semibold text-red-400">
                        {result.metadata.ext || 'none'}
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-2">
                      <div className="text-neutral-400">MIME Type</div>
                      <div className="mt-0.5 truncate font-mono text-neutral-300">
                        {result.safeMimeType}
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-2">
                      <div className="text-neutral-400">Encrypted At (UTC)</div>
                      <div className="mt-0.5 truncate font-mono text-neutral-300">
                        {new Date(result.metadata.encryptedAt).toUTCString()}
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-4 border-t border-neutral-800/80 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-neutral-400">Restored File SHA-256 Digest</span>
                        {result.restoredSha256.length === 64 && (
                          <button
                            type="button"
                            onClick={handleCopyHash}
                            className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300"
                          >
                            {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            {copiedHash ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 break-all font-mono text-[11px] text-emerald-300/90">
                        {result.restoredSha256}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white sm:text-base"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download Original File
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="btn-secondary flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-medium text-neutral-200"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Decrypt Another File
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  );
}
