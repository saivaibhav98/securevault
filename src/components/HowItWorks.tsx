import { motion } from 'framer-motion';
import {
  FileUp,
  KeyRound,
  Lock,
  Download,
  Unlock,
  ShieldCheck,
  Binary,
  ArrowRight,
} from 'lucide-react';
import type { VaultMode } from '../types/vault';

interface HowItWorksProps {
  onNavigate: (mode: VaultMode) => void;
}

const ENCRYPT_STEPS = [
  {
    step: '01',
    title: 'Select Any File',
    desc: 'Drag & drop a PDF, DOCX, ZIP, image, video, or empty file. It is read via browser File slicing — never uploaded.',
    icon: FileUp,
  },
  {
    step: '02',
    title: 'Generate Password & Salt',
    desc: 'A high-entropy password (or your custom password), 256-bit salt, and 96-bit base IV are generated using crypto.getRandomValues().',
    icon: KeyRound,
  },
  {
    step: '03',
    title: 'Derive Key & Encrypt Chunks',
    desc: 'PBKDF2-SHA256 (600,000+ rounds) derives a non-extractable AES-256-GCM key. Metadata and every 4 MiB chunk receive a unique IV and AAD tag.',
    icon: Lock,
  },
  {
    step: '04',
    title: 'Download & Save Password',
    desc: 'Download the self-contained .svault file to any device and store the generated password separately.',
    icon: Download,
  },
];

const FORMAT_FIELDS = [
  { bytes: '0–7', len: '8 B', name: 'Magic Identifier', desc: 'ASCII "SVAULT01" header signature', color: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200' },
  { bytes: '8–12', len: '5 B', name: 'Version & Alg', desc: 'Format v1, AES-256-GCM, flags, lengths', color: 'border-blue-400/35 bg-blue-500/10 text-blue-200' },
  { bytes: '13–24', len: '12 B', name: 'KDF & Chunking', desc: 'Iterations, chunk size, total chunk count', color: 'border-indigo-400/35 bg-indigo-500/10 text-indigo-200' },
  { bytes: '25–56', len: '32 B', name: 'Random Salt', desc: 'Unique 256-bit CSPRNG PBKDF2 salt', color: 'border-purple-400/35 bg-purple-500/10 text-purple-200' },
  { bytes: '57–68', len: '12 B', name: 'Base IV (Nonce)', desc: '96-bit base nonce XORed per block index', color: 'border-fuchsia-400/35 bg-fuchsia-500/10 text-fuchsia-200' },
  { bytes: '69–72', len: '4 B', name: 'Metadata Length', desc: 'uint32 length of encrypted metadata block', color: 'border-slate-500/40 bg-slate-800/50 text-slate-200' },
  { bytes: '73..M', len: 'var', name: 'Encrypted Metadata', desc: 'AES-GCM JSON (name, size, MIME, ext, UTC)', color: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200' },
  { bytes: 'M..EOF', len: 'var', name: 'Chunk Frames', desc: '[len][ciphertext + 16B tag] bound via AAD', color: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200' },
];

export function HowItWorks({ onNavigate }: HowItWorksProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-10 text-center">
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-200">
          <Binary className="h-3.5 w-3.5" aria-hidden="true" />
          Zero-Database Architecture
        </div>
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          How SecureVault Works
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
          Every encrypted <span className="font-mono text-cyan-300">.svault</span> file carries its own non-secret parameters, making it portable across any browser and any device without a server.
        </p>
      </div>

      {/* Encryption Flow */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ENCRYPT_STEPS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
              className="glass-subtle relative flex flex-col rounded-2xl p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/12 text-cyan-300">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="font-mono text-xs font-bold text-slate-500">{item.step}</span>
              </div>
              <h3 className="text-base font-semibold text-white">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Decryption Flow Summary */}
      <div className="glass-panel mt-8 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-purple-300">
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              Cross-Device Decryption
            </div>
            <h3 className="text-xl font-bold text-white">
              Verified Before a Single Byte Is Restored
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              When you upload a <code className="font-mono text-purple-300">.svault</code> file and enter the password, SecureVault reads the embedded salt and PBKDF2 rounds, derives the 256-bit key, and immediately authenticates the encrypted metadata block. If the password is wrong or even 1 bit of the header, metadata, or ciphertext was altered, GCM verification fails immediately.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('encrypt')}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white"
            >
              Encrypt a File
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('decrypt')}
              className="btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-slate-200"
            >
              Decrypt a File
            </button>
          </div>
        </div>
      </div>

      {/* Binary Format Anatomy */}
      <div className="mt-10">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-300" aria-hidden="true" />
          <h3 className="text-lg font-bold text-white">
            SVAULT01 Binary Container Format
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FORMAT_FIELDS.map((f) => (
            <div
              key={f.bytes}
              className={`rounded-xl border p-3.5 ${f.color}`}
            >
              <div className="flex items-center justify-between font-mono text-[10px] opacity-80">
                <span>bytes {f.bytes}</span>
                <span>{f.len}</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-white">{f.name}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-slate-300/90">{f.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
