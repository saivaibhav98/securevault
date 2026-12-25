import { motion } from 'framer-motion';
import type { VaultProgress } from '../types/vault';
import { formatBytes } from '../crypto/utils';

interface ProgressBarProps {
  progress: VaultProgress;
  variant?: 'encrypt' | 'decrypt';
}

export function ProgressBar({ progress, variant = 'encrypt' }: ProgressBarProps) {
  const barGradient =
    variant === 'encrypt'
      ? 'from-cyan-400 via-blue-500 to-purple-500'
      : 'from-purple-400 via-blue-500 to-cyan-400';

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-4"
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="truncate text-xs font-medium text-slate-200 sm:text-sm">
          {progress.message}
        </span>
        <span className="shrink-0 font-mono text-xs font-semibold text-cyan-300">
          {progress.percent}%
        </span>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(2, Math.min(100, progress.percent))}%` }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className={`h-full rounded-full bg-gradient-to-r ${barGradient}`}
        />
      </div>

      {(progress.totalBytes !== undefined || progress.totalChunks !== undefined) && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
          <span>
            {progress.totalBytes !== undefined
              ? `${formatBytes(progress.bytesProcessed ?? 0)} / ${formatBytes(progress.totalBytes)}`
              : ''}
          </span>
          <span>
            {progress.totalChunks !== undefined
              ? `Chunk ${progress.chunkIndex ?? 0} / ${progress.totalChunks}`
              : ''}
          </span>
        </div>
      )}
    </div>
  );
}
