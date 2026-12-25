# SecureVault — Zero-Database File Encryption & Decryption Platform

**SecureVault** is a 100% client-side, zero-database file encryption and decryption web application built with **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Lucide React**, **Vite**, and the browser's native **Web Crypto API**.

No files, passwords, or keys ever leave the user's device. There is no backend, no database, no cloud storage, and no user account system.

---

## Security Architecture

- **Cipher:** `AES-256-GCM` authenticated encryption (128-bit GHASH authentication tags)
- **Key Derivation:** `PBKDF2-HMAC-SHA256` with configurable iterations (`600,000` default OWASP standard, `900,000`, `1,200,000`)
- **Randomness:** Strictly `crypto.getRandomValues()` (CSPRNG) — never `Math.random()`
- **Password Generation:** Rejection-sampled uniform random selection guaranteeing uppercase, lowercase, digits, and symbols
- **Salt & Nonces:** Fresh 256-bit random salt and 96-bit base IV generated on every encryption
- **Chunked Large-File Encryption:** 4 MiB authenticated chunks, each with a mathematically unique 96-bit IV (`baseIV[0..7] || (baseIV[8..11] XOR counter)`)
- **Encrypted Metadata:** Original filename, size, MIME type, extension, and timestamp are encrypted inside the `.svault` file (no metadata leakage without the password)
- **AAD Binding:** Every metadata block and chunk authenticates `SHA-256(fixedHeader) || counter || domainByte`, preventing header tampering, chunk reordering, duplication, truncation, and appended garbage bytes
- **Non-Extractable Keys:** `CryptoKey` objects are created with `extractable: false`
- **Browser Isolation:** Production builds inject a strict Content-Security-Policy with `connect-src 'none'`
- **Zero Persistence:** No `localStorage`, `sessionStorage`, `IndexedDB`, cookies, or server logging

---

## SVAULT01 Binary File Format

| Byte Range | Size | Field | Description |
| --- | --- | --- | --- |
| `0..7` | 8 B | Magic Identifier | ASCII `SVAULT01` |
| `8` | 1 B | Version | `0x01` |
| `9` | 1 B | Algorithm ID | `0x01` (`AES-256-GCM` + `PBKDF2-SHA256`) |
| `10` | 1 B | Flags | `0x00` (reserved) |
| `11` | 1 B | Salt Length | `32` bytes |
| `12` | 1 B | Base IV Length | `12` bytes |
| `13..16` | 4 B | PBKDF2 Iterations | `uint32` big-endian (`600,000`–`5,000,000`) |
| `17..20` | 4 B | Chunk Size | `uint32` big-endian (default `4,194,304` bytes) |
| `21..24` | 4 B | Total Chunks | `uint32` big-endian (`>= 1`) |
| `25..56` | 32 B | Salt | Cryptographically random bytes |
| `57..68` | 12 B | Base IV | Cryptographically random 96-bit base nonce |
| `69..72` | 4 B | Enc. Metadata Len | `uint32` big-endian |
| `73..M` | var | Encrypted Metadata | AES-256-GCM JSON (`v`, `name`, `size`, `type`, `ext`, `encryptedAt`) |
| `M..EOF` | var | Chunk Frames | `[uint32 len][ciphertext + 16 B GCM tag]` repeated `totalChunks` times |

---

## Project Structure

```text
securevault/
├── index.html
├── package.json
├── vite.config.ts              # Relative base + production CSP plugin
├── tsconfig.json
├── src/
│   ├── main.tsx
│   ├── index.css
│   ├── App.tsx
│   ├── types/vault.ts
│   ├── crypto/
│   │   ├── format.ts           # SVAULT01 binary header encoder/parser/validation
│   │   ├── password.ts         # CSPRNG password generator & entropy estimator
│   │   ├── engine.ts           # AES-256-GCM chunked encrypt/decrypt + PBKDF2 benchmark
│   │   └── utils.ts            # SHA-256, formatting, filename sanitization, downloads
│   ├── hooks/
│   │   └── useObjectUrl.ts     # Automatic object URL revocation
│   └── components/
│       ├── Navbar.tsx
│       ├── Hero.tsx
│       ├── SecurityBadges.tsx
│       ├── FileDropzone.tsx
│       ├── ProgressBar.tsx
│       ├── EncryptPanel.tsx
│       ├── DecryptPanel.tsx
│       ├── HowItWorks.tsx
│       ├── SecurityInfo.tsx
│       ├── SessionHistory.tsx
│       └── Footer.tsx
└── tests/
    └── crypto.test.mjs         # Automated Web Crypto & tamper-detection tests
```

---

## Installation & Commands

> **Note:** On Windows PowerShell where script execution policy restricts `npm.ps1`, use `npm.cmd`.

```bash
# 1. Install dependencies
npm install

# 2. Start local development server
npm run dev

# 3. Run automated cryptography & integrity tests
npm run test:crypto

# 4. Type-check and build static production bundle
npm run build

# 5. Preview the production build locally
npm run preview
```

---

## Static Deployment

Because SecureVault builds to pure static files in `dist/` with `base: './'`, it requires no server or environment variables:

- **GitHub Pages:** Upload/publish the `dist/` directory via GitHub Actions (`actions/upload-pages-artifact` + `actions/deploy-pages`).
- **Netlify:** Connect the repository with build command `npm run build` and publish directory `dist`.
- **Vercel:** Import the project; Vite is auto-detected with build command `npm run build` and output directory `dist`.

Always deploy over **HTTPS** because browsers restrict the Web Crypto API (`crypto.subtle`) to secure contexts (`https://` or `localhost`).
