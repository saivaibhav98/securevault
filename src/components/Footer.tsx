import { ShieldCheck } from 'lucide-react';
import { SecureVaultLogo } from './Navbar';
import type { VaultMode } from '../types/vault';

interface FooterProps {
  onNavigate: (mode: VaultMode) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="mt-auto border-t border-slate-800/70 bg-[#040713]/90">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 py-8 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
        <div className="flex items-center gap-3">
          <SecureVaultLogo size={28} />
          <div>
            <div className="text-sm font-semibold text-white">SecureVault</div>
            <div className="text-xs text-slate-400">
              Zero-database client-side encryption powered by Web Crypto API.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-400">
          <button type="button" onClick={() => onNavigate('encrypt')} className="hover:text-cyan-300">
            Encrypt
          </button>
          <button type="button" onClick={() => onNavigate('decrypt')} className="hover:text-cyan-300">
            Decrypt
          </button>
          <button type="button" onClick={() => onNavigate('how-it-works')} className="hover:text-cyan-300">
            How It Works
          </button>
          <button type="button" onClick={() => onNavigate('security')} className="hover:text-cyan-300">
            Security Info
          </button>
          <span className="inline-flex items-center gap-1.5 text-emerald-300/90">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            No servers · No tracking
          </span>
        </div>
      </div>
    </footer>
  );
}
