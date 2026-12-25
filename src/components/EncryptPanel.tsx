import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  File as FileIcon,
  FileImage,
  FileArchive,
  FileText,
  FileVideo,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { FileDropzone } from './FileDropzone';
import { ProgressBar } from './ProgressBar';
import { encryptFile } from '../crypto/engine';
import {
  DEFAULT_PBKDF2_ITERATIONS,
  ITERATION_PRESETS,
} from '../crypto/format';
import {
  DEFAULT_GENERATED_LENGTH,
  analyzePasswordStrength,
  generateStrongPassword,
} from '../crypto/password';
import {
  copyToClipboard,
  formatBytes,
  formatDuration,
  generateSessionId,
  getFileCategory,
  isAbortError,
  triggerDownload,
} from '../crypto/utils';
import { useObjectUrl } from '../hooks/useObjectUrl';
import type {
  EncryptResult,
  SessionHistoryEntry,
  VaultProgress,
} from '../types/vault';

interface EncryptPanelProps {
  onHistoryAdd: (entry: SessionHistoryEntry) => void;
}

const MAX_PREVIEW_IMAGE_BYTES = 20 * 1024 * 1024;
const LARGE_FILE_ADVISORY_BYTES = 250 * 1024 * 1024;

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case 'Image':
      return <FileImage className="h-5 w-5 text-red-400" aria-hidden="true" />;
    case 'Video':
      return <FileVideo className="h-5 w-5 text-red-400" aria-hidden="true" />;
    case 'Archive':
      return <FileArchive className="h-5 w-5 text-amber-300" aria-hidden="true" />;
    case 'PDF Document':
    case 'Office Document':
    case 'Text / Code':
      return <FileText className="h-5 w-5 text-neutral-300" aria-hidden="true" />;
    default:
      return <FileIcon className="h-5 w-5 text-neutral-300" aria-hidden="true" />;
  }
}

export function EncryptPanel({ onHistoryAdd }: EncryptPanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [passwordMode, setPasswordMode] = useState<'auto' | 'custom'>('auto');
  const [generatedLength, setGeneratedLength] = useState<number>(DEFAULT_GENERATED_LENGTH);
  const [customPassword, setCustomPassword] = useState<string>('');
  const [showCustomPassword, setShowCustomPassword] = useState<boolean>(false);
  const [iterations, setIterations] = useState<number>(DEFAULT_PBKDF2_ITERATIONS);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);
  const [progress, setProgress] = useState<VaultProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EncryptResult | null>(null);
  const [activePassword, setActivePassword] = useState<string>('');
  const [revealResultPassword, setRevealResultPassword] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const encryptedUrl = useObjectUrl();
  const previewUrl = useObjectUrl();

  const customStrength = useMemo(
    () => analyzePasswordStrength(customPassword),
    [customPassword]
  );

  const fileCategory = useMemo(
    () => (selectedFile ? getFileCategory(selectedFile.name, selectedFile.type) : ''),
    [selectedFile]
  );

  useEffect(() => {
    if (
      selectedFile &&
      selectedFile.type.startsWith('image/') &&
      selectedFile.type !== 'image/svg+xml' &&
      selectedFile.size > 0 &&
      selectedFile.size <= MAX_PREVIEW_IMAGE_BYTES
    ) {
      previewUrl.create(selectedFile);
    } else {
      previewUrl.revoke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFile]);

  const handleFileSelect = (file: File) => {
    setError(null);
    setResult(null);
    setProgress(null);
    setActivePassword('');
    setCopied(false);
    setCopiedHash(false);
    encryptedUrl.revoke();
    setSelectedFile(file);
  };

  const handleReset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSelectedFile(null);
    setCustomPassword('');
    setActivePassword('');
    setShowCustomPassword(false);
    setIsEncrypting(false);
    setProgress(null);
    setError(null);
    setResult(null);
    setCopied(false);
    setCopiedHash(false);
    encryptedUrl.revoke();
    previewUrl.revoke();
  };

  const handleEncrypt = async () => {
    if (!selectedFile) {
      setError('Please select a file to encrypt first.');
      return;
    }

    let chosenPassword = '';
    if (passwordMode === 'auto') {
      chosenPassword = generateStrongPassword(generatedLength);
    } else {
      if (customPassword.length < 8) {
        setError('Please enter a custom password of at least 8 characters (12+ recommended).');
        return;
      }
      chosenPassword = customPassword;
    }

    setError(null);
    setResult(null);
    setCopied(false);
    setCopiedHash(false);
    encryptedUrl.revoke();
    setIsEncrypting(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const encResult = await encryptFile(selectedFile, {
        password: chosenPassword,
        iterations,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });

      encryptedUrl.create(encResult.blob);
      setResult(encResult);
      setActivePassword(chosenPassword);
      setRevealResultPassword(true);

      // Clear custom password field from input after encryption finishes
      if (passwordMode === 'custom') {
        setCustomPassword('');
      }

      onHistoryAdd({
        id: generateSessionId(),
        action: 'encrypt',
        displayName: encResult.encryptedFileName,
        sizeBytes: encResult.originalSize,
        resultSizeBytes: encResult.encryptedSize,
        timestamp: new Date().toLocaleTimeString(),
        iterations: encResult.iterations,
        algorithm: 'AES-256-GCM',
        status: 'success',
      });
    } catch (err) {
      if (isAbortError(err)) {
        setError('Encryption cancelled. No data was saved.');
      } else {
        setError(err instanceof Error ? err.message : 'Encryption failed unexpectedly.');
      }
      setProgress(null);
    } finally {
      setIsEncrypting(false);
      abortRef.current = null;
    }
  };

  const handleDownload = () => {
    if (!result || !encryptedUrl.url) return;
    triggerDownload(encryptedUrl.url, result.encryptedFileName);
  };

  const handleCopyPassword = async () => {
    if (!activePassword) return;
    const ok = await copyToClipboard(activePassword);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    }
  };

  const handleCopyHash = async () => {
    if (!result) return;
    const ok = await copyToClipboard(result.originalSha256);
    if (ok) {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2200);
    }
  };

  const strengthColors = [
    'bg-red-500',
    'bg-orange-500',
    'bg-amber-400',
    'bg-lime-400',
    'bg-emerald-400',
  ];

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-red-300">
            <Lock className="h-3 w-3" aria-hidden="true" />
            AES-256-GCM Encryption
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Encrypt a File
          </h2>
          <p className="mt-1 text-sm text-neutral-400">
            Lock any file inside a tamper-evident <span className="font-mono text-red-400">.svault</span> container directly in your browser.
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
        {/* Step 1: File Dropzone or Selected File Card */}
        {!selectedFile ? (
          <FileDropzone
            variant="encrypt"
            title="Drag & drop any file to encrypt"
            subtitle="Your file stays strictly in browser memory and is encrypted chunk-by-chunk using AES-256-GCM."
            buttonLabel="Browse Files"
            onFileSelect={handleFileSelect}
          />
        ) : (
          <div className="space-y-6">
            {/* Selected File Summary */}
            <div className="flex flex-col gap-4 rounded-2xl border border-neutral-700/70 bg-neutral-950/55 p-4 sm:flex-row sm:items-center">
              {previewUrl.url ? (
                <img
                  src={previewUrl.url}
                  alt="Selected file preview"
                  className="h-16 w-16 shrink-0 rounded-xl border border-neutral-700/80 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-red-400/25 bg-red-500/10">
                  <CategoryIcon category={fileCategory} />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white sm:text-base" title={selectedFile.name}>
                  {selectedFile.name}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-neutral-400">
                  <span className="text-red-400">{formatBytes(selectedFile.size)}</span>
                  <span>·</span>
                  <span>{fileCategory}</span>
                  <span>·</span>
                  <span className="truncate max-w-[200px]">
                    {selectedFile.type || 'application/octet-stream'}
                  </span>
                </div>
              </div>

              {!isEncrypting && !result && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-secondary shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium text-neutral-300"
                >
                  Change File
                </button>
              )}
            </div>

            {selectedFile.size === 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-neutral-400/25 bg-neutral-500/10 p-3 text-xs text-neutral-200">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-neutral-300" aria-hidden="true" />
                <span>
                  This file is 0 bytes (empty). SecureVault still encrypts and authenticates its metadata and an empty AES-256-GCM chunk so tampering is detected.
                </span>
              </div>
            )}

            {selectedFile.size > LARGE_FILE_ADVISORY_BYTES && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  Large file detected ({formatBytes(selectedFile.size)}). Encryption processes 4 MiB chunks sequentially with unique IVs to minimize peak memory usage. Keep this tab open until complete.
                </span>
              </div>
            )}

            {/* Password Mode & Parameters (hidden once complete to keep focus on result) */}
            {!result && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-neutral-700/60 bg-neutral-950/40 p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-300">
                      <KeyRound className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                      Encryption Password
                    </span>

                    <div className="inline-flex rounded-lg border border-neutral-700/80 bg-neutral-900/80 p-0.5">
                      <button
                        type="button"
                        disabled={isEncrypting}
                        onClick={() => setPasswordMode('auto')}
                        className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                          passwordMode === 'auto'
                            ? 'bg-red-500/20 text-red-300'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Auto-Generate
                      </button>
                      <button
                        type="button"
                        disabled={isEncrypting}
                        onClick={() => setPasswordMode('custom')}
                        className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                          passwordMode === 'custom'
                            ? 'bg-red-500/20 text-red-300'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        Custom Password
                      </button>
                    </div>
                  </div>

                  {passwordMode === 'auto' ? (
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <p className="text-xs leading-relaxed text-neutral-400">
                        A cryptographically secure random password will be generated using{' '}
                        <code className="font-mono text-red-400">crypto.getRandomValues()</code>{' '}
                        when you click <strong className="text-neutral-200">Encrypt File</strong>.
                      </p>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-neutral-400">Length:</span>
                        {[20, 24, 32].map((len) => (
                          <button
                            key={len}
                            type="button"
                            disabled={isEncrypting}
                            onClick={() => setGeneratedLength(len)}
                            className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                              generatedLength === len
                                ? 'border-red-400/60 bg-red-500/18 text-red-300'
                                : 'border-neutral-700/80 bg-neutral-900/60 text-neutral-400 hover:text-white'
                            }`}
                          >
                            {len}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="relative">
                        <input
                          type={showCustomPassword ? 'text' : 'password'}
                          value={customPassword}
                          disabled={isEncrypting}
                          onChange={(e) => setCustomPassword(e.target.value)}
                          placeholder="Enter a strong password (min 8 chars, 12+ recommended)"
                          autoComplete="new-password"
                          spellCheck={false}
                          className="w-full rounded-xl border border-neutral-700/80 bg-neutral-900/80 py-3 pl-4 pr-12 font-mono text-sm text-white placeholder-neutral-500 transition focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-400/25"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCustomPassword((v) => !v)}
                          aria-label={showCustomPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
                        >
                          {showCustomPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {/* Strength Meter */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-neutral-400">
                            Strength:{' '}
                            <span className="font-semibold text-neutral-200">
                              {customStrength.label}
                            </span>
                          </span>
                          <span className="font-mono text-neutral-400">
                            ~{customStrength.entropyBits} bits entropy
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[0, 1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`h-1.5 rounded-full transition-colors ${
                                customPassword.length > 0 && step <= customStrength.score
                                  ? strengthColors[customStrength.score]
                                  : 'bg-neutral-800'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Advanced PBKDF2 Parameters */}
                <div className="rounded-2xl border border-neutral-700/60 bg-neutral-950/35">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-neutral-300 transition hover:text-white sm:px-5"
                    aria-expanded={showAdvanced}
                  >
                    <span className="flex items-center gap-2">
                      <Settings2 className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                      Key Derivation Parameters (PBKDF2-SHA256)
                    </span>
                    <span className="font-mono text-[11px] text-red-400">
                      {iterations.toLocaleString()} iterations
                    </span>
                  </button>

                  <AnimatePresence>
                    {showAdvanced && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-1 gap-2.5 border-t border-neutral-800/80 p-4 sm:grid-cols-3 sm:p-5">
                          {ITERATION_PRESETS.map((preset) => {
                            const selected = iterations === preset.value;
                            return (
                              <button
                                key={preset.value}
                                type="button"
                                disabled={isEncrypting}
                                onClick={() => setIterations(preset.value)}
                                className={`rounded-xl border p-3 text-left transition ${
                                  selected
                                    ? 'border-red-400/60 bg-red-500/12'
                                    : 'border-neutral-700/70 bg-neutral-900/50 hover:border-neutral-600'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-sm font-bold text-white">
                                    {preset.label}
                                  </span>
                                  <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-medium text-red-400">
                                    {preset.tag}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] leading-snug text-neutral-400">
                                  {preset.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Progress Bar */}
                {progress && <ProgressBar progress={progress} variant="encrypt" />}

                {/* Error */}
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-500/80 bg-red-600/25 p-3.5 text-sm text-red-100"
                  >
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Action Button */}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    disabled={isEncrypting}
                    onClick={handleEncrypt}
                    className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white sm:text-base"
                  >
                    {isEncrypting ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Encrypting Locally…
                      </>
                    ) : (
                      <>
                        <Lock className="h-4 w-4" aria-hidden="true" />
                        Encrypt File
                      </>
                    )}
                  </button>

                  {isEncrypting && (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="btn-secondary rounded-xl px-5 py-3.5 text-sm font-medium text-red-300"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Encryption Success View */}
            <AnimatePresence>
              {result && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.35 }}
                  className="space-y-5"
                >
                  {/* Success Banner */}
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
                      File Encrypted Successfully
                    </h3>
                    <p className="mt-1 text-xs text-emerald-200/90 sm:text-sm">
                      Secured in {formatDuration(result.durationMs)} with {result.totalChunks}{' '}
                      authenticated {result.totalChunks === 1 ? 'chunk' : 'chunks'} ({result.iterations.toLocaleString()} PBKDF2 rounds).
                    </p>
                  </div>

                  {/* Generated Password Display */}
                  <div className="rounded-2xl border border-red-400/35 bg-neutral-950/75 p-4 sm:p-5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        {passwordMode === 'auto' ? 'Generated Encryption Password' : 'Your Encryption Password'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevealResultPassword((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs text-neutral-400 transition hover:text-white"
                      >
                        {revealResultPassword ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Show
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <div className="flex-1 overflow-x-auto rounded-xl border border-neutral-700/80 bg-[#080606] px-4 py-3 font-mono text-sm font-semibold tracking-wider text-red-300 select-all sm:text-base">
                        {revealResultPassword
                          ? activePassword
                          : '•'.repeat(Math.min(activePassword.length, 32))}
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="btn-secondary inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
                      >
                        {copied ? (
                          <>
                            <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4 text-red-400" aria-hidden="true" />
                            Copy Password
                          </>
                        )}
                      </button>
                    </div>

                    {/* Mandatory Warning */}
                    <div
                      role="alert"
                      className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/12 p-3 text-xs font-medium text-amber-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                      <span>
                        Keep your password safe. If you lose it, your original file cannot be recovered.
                      </span>
                    </div>
                  </div>

                  {/* Output Summary & Hash */}
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-neutral-800 bg-neutral-950/45 p-4 text-xs sm:grid-cols-4">
                    <div>
                      <div className="text-neutral-400">Encrypted File</div>
                      <div className="mt-0.5 truncate font-mono font-medium text-white" title={result.encryptedFileName}>
                        {result.encryptedFileName}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-400">Original Size</div>
                      <div className="mt-0.5 font-mono font-medium text-neutral-200">
                        {formatBytes(result.originalSize)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-400">Encrypted Size</div>
                      <div className="mt-0.5 font-mono font-medium text-red-400">
                        {formatBytes(result.encryptedSize)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-400">Algorithm</div>
                      <div className="mt-0.5 font-mono font-medium text-red-400">
                        AES-256-GCM
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-4 border-t border-neutral-800/80 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-neutral-400">Original File SHA-256 (for verification after decrypting)</span>
                        {result.originalSha256.length === 64 && (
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
                      <div className="mt-1 break-all font-mono text-[11px] text-neutral-300">
                        {result.originalSha256}
                      </div>
                    </div>
                  </div>

                  {/* Download & New File */}
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white sm:text-base"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download Encrypted File
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="btn-secondary flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-medium text-neutral-200"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Encrypt Another File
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
