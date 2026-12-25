import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Unlock, ArrowRight } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { SecurityBadges } from './components/SecurityBadges';
import { EncryptPanel } from './components/EncryptPanel';
import { DecryptPanel } from './components/DecryptPanel';
import { HowItWorks } from './components/HowItWorks';
import { SecurityInfo } from './components/SecurityInfo';
import { SessionHistory } from './components/SessionHistory';
import { Footer } from './components/Footer';
import type { SessionHistoryEntry, VaultMode } from './types/vault';

export default function App() {
  const [activeMode, setActiveMode] = useState<VaultMode>('home');
  const [history, setHistory] = useState<SessionHistoryEntry[]>([]);

  const handleNavigate = useCallback((mode: VaultMode) => {
    setActiveMode(mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleHistoryAdd = useCallback((entry: SessionHistoryEntry) => {
    setHistory((prev) => [entry, ...prev].slice(0, 15));
  }, []);

  const handleHistoryClear = useCallback(() => {
    setHistory([]);
  }, []);

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <Navbar activeMode={activeMode} onNavigate={handleNavigate} />

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeMode}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
          >
            {activeMode === 'home' && (
              <>
                <Hero onNavigate={handleNavigate} />
                <SecurityBadges />

                {/* Quick Action Split Cards */}
                <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => handleNavigate('encrypt')}
                      className="glass-panel group rounded-3xl p-7 text-left transition hover:border-cyan-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                    >
                      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/12 text-cyan-300 transition group-hover:scale-105">
                        <Lock className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <h3 className="text-xl font-bold text-white">Encrypt Dashboard</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">
                        Upload any file type, auto-generate a high-entropy password (or pick your own), and download a tamper-evident <span className="font-mono text-cyan-300">.svault</span> file.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-300">
                        Open Encryptor
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleNavigate('decrypt')}
                      className="glass-panel group rounded-3xl p-7 text-left transition hover:border-purple-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                    >
                      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-400/35 bg-purple-500/12 text-purple-300 transition group-hover:scale-105">
                        <Unlock className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <h3 className="text-xl font-bold text-white">Decrypt Dashboard</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">
                        Drop in a <span className="font-mono text-purple-300">.svault</span> file from any device, enter the original password, verify authenticity, and restore the original file with its exact extension.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-purple-300">
                        Open Decryptor
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                      </span>
                    </button>
                  </div>
                </section>

                <SessionHistory entries={history} onClear={handleHistoryClear} />
              </>
            )}

            {activeMode === 'encrypt' && (
              <>
                <EncryptPanel onHistoryAdd={handleHistoryAdd} />
                <SessionHistory entries={history} onClear={handleHistoryClear} />
                <SecurityBadges />
              </>
            )}

            {activeMode === 'decrypt' && (
              <>
                <DecryptPanel onHistoryAdd={handleHistoryAdd} />
                <SessionHistory entries={history} onClear={handleHistoryClear} />
                <SecurityBadges />
              </>
            )}

            {activeMode === 'how-it-works' && (
              <>
                <HowItWorks onNavigate={handleNavigate} />
                <SecurityBadges />
              </>
            )}

            {activeMode === 'security' && <SecurityInfo />}
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer onNavigate={handleNavigate} />
    </div>
  );
}
