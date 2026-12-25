import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Unlock, Menu, X, ShieldCheck, BookOpen, Home } from 'lucide-react';
import type { VaultMode } from '../types/vault';

interface NavbarProps {
  activeMode: VaultMode;
  onNavigate: (mode: VaultMode) => void;
}

const NAV_ITEMS: { id: VaultMode; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'encrypt', label: 'Encrypt File', icon: Lock },
  { id: 'decrypt', label: 'Decrypt File', icon: Unlock },
  { id: 'how-it-works', label: 'How It Works', icon: BookOpen },
  { id: 'security', label: 'Security Information', icon: ShieldCheck },
];

export function SecureVaultLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="sv-logo-grad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f87171" />
          <stop offset="50%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="9.5" fill="#0d0808" stroke="url(#sv-logo-grad)" strokeWidth="1.5" strokeOpacity="0.6" />
      <path
        d="M18 6.5L8.5 10.6v7.1c0 5.9 4.1 11.4 9.5 12.8 5.4-1.4 9.5-6.9 9.5-12.8v-7.1L18 6.5z"
        stroke="url(#sv-logo-grad)"
        strokeWidth="2"
        strokeLinejoin="round"
        fill="rgba(239,68,68,0.08)"
      />
      <rect x="13.8" y="17.2" width="8.4" height="6.8" rx="1.8" fill="url(#sv-logo-grad)" />
      <path
        d="M15.4 17.2v-2a2.6 2.6 0 0 1 5.2 0v2"
        stroke="#fee2e2"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="18" cy="20.6" r="1.05" fill="#080606" />
    </svg>
  );
}

export function Navbar({ activeMode, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (mode: VaultMode) => {
    onNavigate(mode);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-neutral-800/70 bg-[#080606]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="group flex items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
        >
          <SecureVaultLogo size={34} />
          <div className="text-left leading-none">
            <div className="text-base font-bold tracking-tight text-white">
              Secure<span className="gradient-text">Vault</span>
            </div>
            <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-red-400/75">
              Zero-DB Crypto
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeMode === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 ${
                  isActive ? 'text-red-300' : 'text-neutral-300 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sv-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg border border-red-400/35 bg-red-500/12 shadow-[0_0_20px_-6px_rgba(239,68,68,0.45)]"
                  />
                )}
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-full border border-neutral-500/40 bg-neutral-500/10 px-3 py-1 text-xs font-medium text-neutral-200 sm:flex">
            <span className="pulse-dot h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Offline Ready
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-700/70 bg-neutral-900/70 text-neutral-200 transition hover:border-red-400/50 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 lg:hidden"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            aria-label="Mobile"
            className="overflow-hidden border-t border-neutral-800/80 bg-[#0d0808]/95 backdrop-blur-xl lg:hidden"
          >
            <div className="space-y-1 px-4 py-3">
              {NAV_ITEMS.map((item) => {
                const isActive = activeMode === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'border border-red-400/35 bg-red-500/12 text-red-300'
                        : 'text-neutral-300 hover:bg-neutral-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
