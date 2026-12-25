import { History, Lock, Unlock, Trash2 } from 'lucide-react';
import type { SessionHistoryEntry } from '../types/vault';
import { formatBytes } from '../crypto/utils';

interface SessionHistoryProps {
  entries: SessionHistoryEntry[];
  onClear: () => void;
}

export function SessionHistory({ entries, onClear }: SessionHistoryProps) {
  if (entries.length === 0) return null;

  return (
    <section
      aria-label="Session activity history"
      className="mx-auto max-w-4xl px-4 pb-12 sm:px-6 lg:px-8"
    >
      <div className="glass-subtle rounded-2xl p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-red-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-white">
              Current Session Activity
            </h3>
            <span className="rounded-full bg-neutral-800 px-2 py-0.5 font-mono text-[10px] text-neutral-400">
              In-Memory Only
            </span>
          </div>

          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-neutral-400 transition hover:bg-neutral-800/80 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>

        <p className="mb-3 text-[11px] text-neutral-400">
          No passwords, keys, or file contents are recorded. This list vanishes immediately when you refresh or close the tab.
        </p>

        <div className="divide-y divide-neutral-800/80">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                    entry.action === 'encrypt'
                      ? 'border-red-400/30 bg-red-500/12 text-red-400'
                      : 'border-neutral-500/40 bg-neutral-500/12 text-neutral-200'
                  }`}
                >
                  {entry.action === 'encrypt' ? (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-mono font-medium text-neutral-200 max-w-[260px] sm:max-w-md" title={entry.displayName}>
                    {entry.displayName}
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    {entry.action === 'encrypt' ? 'Encrypted' : 'Decrypted'} ·{' '}
                    {formatBytes(entry.sizeBytes)} → {formatBytes(entry.resultSizeBytes)} ·{' '}
                    {entry.iterations.toLocaleString()} rounds
                  </div>
                </div>
              </div>

              <span className="shrink-0 font-mono text-[11px] text-neutral-500">
                {entry.timestamp}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
