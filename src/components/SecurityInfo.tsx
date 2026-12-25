import { useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Gauge,
  CheckCircle2,
  XCircle,
  Lock,
  Cpu,
  AlertTriangle,
} from 'lucide-react';
import { benchmarkPbkdf2 } from '../crypto/engine';
import { ITERATION_PRESETS } from '../crypto/format';
import { formatDuration } from '../crypto/utils';

interface BenchRow {
  iterations: number;
  label: string;
  durationMs: number;
}

const GUARANTEES = [
  { ok: true, text: 'AES-256-GCM authenticated encryption (128-bit GHASH integrity tag per block).' },
  { ok: true, text: 'PBKDF2-HMAC-SHA256 key derivation with minimum 600,000 iterations.' },
  { ok: true, text: 'Non-extractable CryptoKey objects inside the native Web Crypto API.' },
  { ok: true, text: 'Unique 256-bit salt and 96-bit base IV generated via crypto.getRandomValues().' },
  { ok: true, text: 'Unique 96-bit IV per chunk (bijective counter XOR) preventing GCM nonce reuse.' },
  { ok: true, text: 'Encrypted metadata (filename, MIME type, extension, size) to prevent metadata leakage.' },
  { ok: true, text: 'Additional Authenticated Data (AAD) binds header hash, chunk order, and EOF finality.' },
  { ok: true, text: 'Production Content-Security-Policy sets connect-src none to block all network calls.' },
];

const NON_GUARANTEES = [
  { ok: false, text: 'No Math.random(), Base64 "encryption", or homemade ciphers.' },
  { ok: false, text: 'No localStorage, sessionStorage, IndexedDB, cookies, or database writes.' },
  { ok: false, text: 'No password recovery — losing your password permanently locks the file.' },
  { ok: false, text: 'No protection against keyloggers or malware already compromising your device.' },
];

export function SecurityInfo() {
  const [running, setRunning] = useState(false);
  const [benchResults, setBenchResults] = useState<BenchRow[]>([]);
  const [benchError, setBenchError] = useState<string | null>(null);

  const runBenchmark = async () => {
    setRunning(true);
    setBenchError(null);
    setBenchResults([]);
    const collected: BenchRow[] = [];
    try {
      for (const preset of ITERATION_PRESETS) {
        const ms = await benchmarkPbkdf2(preset.value);
        collected.push({
          iterations: preset.value,
          label: preset.tag,
          durationMs: ms,
        });
        setBenchResults([...collected]);
      }
    } catch (err) {
      setBenchError(err instanceof Error ? err.message : 'Benchmark failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-10 text-center">
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Cryptographic Specification
        </div>
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Security Information
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
          Transparent engineering standards. Zero obscure claims. Inspect every safeguard and benchmark key derivation speed directly on your own CPU.
        </p>
      </div>

      {/* Spec Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="glass-subtle rounded-2xl p-5">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/12 text-cyan-300">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-white">Authenticated Cipher</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            Uses <code className="font-mono text-cyan-300">AES-256-GCM</code> with 128-bit authentication tags. Both confidentiality and tamper-detection are mathematically enforced on every metadata block and file chunk.
          </p>
        </div>

        <div className="glass-subtle rounded-2xl p-5">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/12 text-blue-300">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-white">Hardened Key Derivation</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            Uses <code className="font-mono text-blue-300">PBKDF2-HMAC-SHA256</code> with a fresh 256-bit salt and 600,000+ rounds (OWASP recommended minimum), configurable up to 1,200,000 rounds in the Encrypt panel.
          </p>
        </div>

        <div className="glass-subtle rounded-2xl p-5">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/12 text-purple-300">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-white">Browser-Enforced Isolation</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            Production builds inject a strict Content-Security-Policy with <code className="font-mono text-purple-300">connect-src &apos;none&apos;</code> so the browser refuses all outbound API, WebSocket, or upload requests.
          </p>
        </div>
      </div>

      {/* Live PBKDF2 Benchmark */}
      <div className="glass-panel mt-8 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
              <Gauge className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              Live PBKDF2-SHA256 Performance Test
            </div>
            <p className="text-xs text-slate-400">
              Measure how fast this device derives a 256-bit key across SecureVault&apos;s iteration presets using an ephemeral dummy salt.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={runBenchmark}
            className="btn-primary shrink-0 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
          >
            {running ? 'Running Benchmark…' : 'Run Local Benchmark'}
          </button>
        </div>

        {benchError && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/12 p-3 text-xs text-rose-200">
            {benchError}
          </div>
        )}

        {benchResults.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {benchResults.map((row) => (
              <div
                key={row.iterations}
                className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-white">
                    {row.iterations.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-cyan-300">
                    {row.label}
                  </span>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-emerald-300">
                  {formatDuration(row.durationMs)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  per key derivation on this device
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security Guarantees & Limits */}
      <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-subtle rounded-2xl p-6">
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-emerald-300">
            Enforced Security Properties
          </h3>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            {GUARANTEES.map((item) => (
              <li key={item.text} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-subtle rounded-2xl p-6">
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-amber-300">
            Explicitly Excluded &amp; Honest Limits
          </h3>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            {NON_GUARANTEES.map((item) => (
              <li key={item.text} className="flex items-start gap-2.5">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{item.text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              Tip: Always test decrypting critical backups once before deleting the original plaintext file, and keep passwords in a trusted password manager.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
