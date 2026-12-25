import { motion } from 'framer-motion';
import {
  Shield,
  KeyRound,
  MonitorSmartphone,
  DatabaseZap,
  CloudOff,
  WifiOff,
} from 'lucide-react';

const INDICATORS = [
  {
    label: 'Encryption',
    value: 'AES-256-GCM',
    detail: '256-bit authenticated cipher',
    icon: Shield,
    accent: 'text-cyan-300 bg-cyan-500/12 border-cyan-400/25',
  },
  {
    label: 'Key Derivation',
    value: 'PBKDF2-SHA256',
    detail: '600,000+ rounds & 256-bit salt',
    icon: KeyRound,
    accent: 'text-blue-300 bg-blue-500/12 border-blue-400/25',
  },
  {
    label: 'Processing',
    value: 'Client-Side',
    detail: 'Native browser Web Crypto API',
    icon: MonitorSmartphone,
    accent: 'text-purple-300 bg-purple-500/12 border-purple-400/25',
  },
  {
    label: 'Database',
    value: 'None',
    detail: 'Zero local or remote storage',
    icon: DatabaseZap,
    accent: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25',
  },
  {
    label: 'Cloud Storage',
    value: 'None',
    detail: 'Files stay on your device',
    icon: CloudOff,
    accent: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25',
  },
  {
    label: 'File Transmission',
    value: 'None',
    detail: 'CSP-enforced connect-src none',
    icon: WifiOff,
    accent: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25',
  },
];

export function SecurityBadges() {
  return (
    <section aria-label="Security architecture summary" className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-400">
          Security Posture
        </h2>
        <span className="font-mono text-[11px] text-emerald-300/90">
          ZERO-KNOWLEDGE · ZERO-DATABASE
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {INDICATORS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35, delay: idx * 0.04 }}
              className="glass-subtle group flex items-start gap-3.5 rounded-xl p-4 transition hover:border-cyan-400/35"
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${item.accent}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  {item.label}
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                  {item.value}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">{item.detail}</div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
