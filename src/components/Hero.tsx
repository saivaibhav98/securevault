import { motion } from 'framer-motion';
import { Lock, Unlock, ShieldCheck, Cpu, ArrowRight, FileKey2 } from 'lucide-react';
import type { VaultMode } from '../types/vault';

interface HeroProps {
  onNavigate: (mode: VaultMode) => void;
}

export function Hero({ onNavigate }: HeroProps) {
  return (
    <section className="relative overflow-hidden py-14 sm:py-20 lg:py-24">
      <div className="cyber-grid pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
        {/* Security Badge */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-red-400/35 bg-red-500/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-red-300 shadow-[0_0_24px_-8px_rgba(239,68,68,0.6)] sm:text-sm"
        >
          <ShieldCheck className="h-4 w-4 text-red-400" aria-hidden="true" />
          100% Client-Side Processing
        </motion.div>

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.06 }}
          className="text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl"
        >
          Your Files. Your Privacy.{' '}
          <span className="gradient-text">Your Control.</span>
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.14 }}
          className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-neutral-300 sm:text-lg"
        >
          Encrypt your files securely. Decrypt them whenever you need. No accounts. No databases. No cloud storage.
        </motion.p>

        {/* Action Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.22 }}
          className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row"
        >
          <button
            type="button"
            onClick={() => onNavigate('encrypt')}
            className="btn-primary group inline-flex w-full items-center justify-center gap-2.5 rounded-xl px-7 py-3.5 text-sm font-semibold text-white sm:w-auto sm:text-base"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            Encrypt a File
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('decrypt')}
            className="btn-secondary inline-flex w-full items-center justify-center gap-2.5 rounded-xl px-7 py-3.5 text-sm font-semibold text-neutral-100 sm:w-auto sm:text-base"
          >
            <Unlock className="h-4 w-4 text-red-400" aria-hidden="true" />
            Decrypt a File
          </button>
        </motion.div>

        {/* Subtle visual pipeline indicator */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <div className="glass-subtle flex items-center gap-3 rounded-xl px-4 py-3 text-left">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-400">
              <FileKey2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-semibold text-white">Self-Contained .svault</div>
              <div className="text-[11px] text-neutral-400">Encrypted metadata &amp; header</div>
            </div>
          </div>

          <div className="glass-subtle flex items-center gap-3 rounded-xl px-4 py-3 text-left">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-500/15 text-neutral-300">
              <Cpu className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-semibold text-white">Native Web Crypto API</div>
              <div className="text-[11px] text-neutral-400">Hardware-accelerated AES-GCM</div>
            </div>
          </div>

          <div className="glass-subtle flex items-center gap-3 rounded-xl px-4 py-3 text-left">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-400">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-semibold text-white">Tamper-Evident Chunks</div>
              <div className="text-[11px] text-neutral-400">Unique 96-bit IV per chunk</div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
