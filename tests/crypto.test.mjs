/**
 * Automated Cryptographic & Container Integrity Test Suite for SecureVault
 *
 * Tests the ACTUAL TypeScript modules in src/crypto/ bundled via esbuild
 * and executed against the standard Web Crypto API (globalThis.crypto.subtle).
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

async function loadCryptoModules() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'securevault-test-'));
  const entry = path.join(tmpDir, 'entry.ts');
  const outFile = path.join(tmpDir, 'bundle.mjs');
  const projectRoot = process.cwd();

  await fs.writeFile(
    entry,
    [
      `export * from ${JSON.stringify(path.join(projectRoot, 'src/crypto/engine.ts'))};`,
      `export * from ${JSON.stringify(path.join(projectRoot, 'src/crypto/format.ts'))};`,
      `export * from ${JSON.stringify(path.join(projectRoot, 'src/crypto/password.ts'))};`,
      `export * from ${JSON.stringify(path.join(projectRoot, 'src/crypto/utils.ts'))};`,
    ].join('\n'),
    'utf8'
  );

  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    outfile: outFile,
  });

  const mod = await import(pathToFileURL(outFile).href);
  return { mod, cleanup: () => fs.rm(tmpDir, { recursive: true, force: true }) };
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function makeFile(bytes, name, type) {
  return new File([bytes], name, { type });
}

async function runTests() {
  const { mod, cleanup } = await loadCryptoModules();
  const {
    encryptFile,
    decryptFile,
    parseVaultFileHeader,
    generateStrongPassword,
    analyzePasswordStrength,
    deriveDomainIv,
    FIXED_HEADER_LENGTH,
    DEFAULT_PBKDF2_ITERATIONS,
    GENERIC_DECRYPT_ERROR,
    sanitizeFileName,
  } = mod;

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed += 1;
      console.log(`PASS  ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL  ${name}`);
      console.error(`      ${err && err.stack ? err.stack : err}`);
    }
  }

  try {
    // 1. Password generator strength & character class guarantees
    await test('Password generator enforces all character classes and uniqueness', async () => {
      const seen = new Set();
      for (let i = 0; i < 50; i += 1) {
        const pw = generateStrongPassword(24);
        assert.equal(pw.length, 24);
        assert.match(pw, /[a-z]/);
        assert.match(pw, /[A-Z]/);
        assert.match(pw, /[0-9]/);
        assert.match(pw, /[^a-zA-Z0-9]/);
        assert.equal(seen.has(pw), false);
        seen.add(pw);
        const strength = analyzePasswordStrength(pw);
        assert.equal(strength.score >= 3, true);
      }
    });

    // 2. Domain IV derivation guarantees uniqueness across indices + metadata
    await test('deriveDomainIv produces distinct 96-bit IVs for chunks and metadata', async () => {
      const baseIv = new Uint8Array(crypto.randomBytes(12));
      const seen = new Set();
      for (let i = 0; i < 200; i += 1) {
        const hex = Buffer.from(deriveDomainIv(baseIv, i)).toString('hex');
        assert.equal(seen.has(hex), false);
        seen.add(hex);
      }
      const metaHex = Buffer.from(deriveDomainIv(baseIv, 0xffffffff)).toString('hex');
      assert.equal(seen.has(metaHex), false);
    });

    // 3. Round-trip tests across diverse file types
    const fixtures = [
      {
        name: 'report-2026.pdf',
        type: 'application/pdf',
        bytes: Buffer.concat([Buffer.from('%PDF-1.7\n'), crypto.randomBytes(32 * 1024)]),
      },
      {
        name: 'contract.docx',
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        bytes: Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), crypto.randomBytes(18 * 1024)]),
      },
      {
        name: 'secret-notes.txt',
        type: 'text/plain',
        bytes: Buffer.from('Hello SecureVault! UTF-8 symbols: 🔒 🛡️ αβγ 你好\n'.repeat(120), 'utf8'),
      },
      {
        name: 'photo.png',
        type: 'image/png',
        bytes: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(45 * 1024)]),
      },
      {
        name: 'archive.zip',
        type: 'application/zip',
        bytes: Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), crypto.randomBytes(64 * 1024)]),
      },
      {
        name: 'clip.mp4',
        type: 'video/mp4',
        bytes: Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]), crypto.randomBytes(128 * 1024)]),
      },
      {
        name: 'empty.bin',
        type: 'application/octet-stream',
        bytes: Buffer.alloc(0),
      },
    ];

    for (const fx of fixtures) {
      await test(`Round-trip encrypt/decrypt SHA-256 parity: ${fx.name} (${fx.bytes.length} B)`, async () => {
        const originalFile = makeFile(fx.bytes, fx.name, fx.type);
        const password = generateStrongPassword(24);

        const enc = await encryptFile(originalFile, {
          password,
          iterations: DEFAULT_PBKDF2_ITERATIONS,
        });

        assert.equal(enc.encryptedFileName, `${fx.name}.svault`);
        assert.equal(enc.originalSha256, sha256(fx.bytes));

        // Simulate loading on another device (brand new File instance from raw bytes)
        const rawEncBytes = new Uint8Array(await enc.blob.arrayBuffer());
        const header = await parseVaultFileHeader(new File([rawEncBytes], enc.encryptedFileName));
        assert.equal(header.magic, 'SVAULT01');
        assert.equal(header.iterations, DEFAULT_PBKDF2_ITERATIONS);
        assert.equal(header.algorithmName, 'AES-256-GCM');

        // Confirm original filename is NOT leaked in plaintext inside the encrypted container
        if (fx.name.length >= 6) {
          assert.equal(
            Buffer.from(rawEncBytes).includes(Buffer.from(fx.name, 'utf8')),
            false,
            'Original filename must be encrypted inside metadata, not plaintext!'
          );
        }

        const transferredFile = makeFile(rawEncBytes, enc.encryptedFileName, 'application/octet-stream');
        const dec = await decryptFile(transferredFile, { password });

        const restoredBytes = Buffer.from(await dec.blob.arrayBuffer());
        assert.equal(sha256(restoredBytes), sha256(fx.bytes));
        assert.equal(dec.restoredSha256, enc.originalSha256);
        assert.equal(dec.safeFileName, fx.name);
        assert.equal(dec.safeMimeType, fx.type);
      });
    }

    // 4. Multi-chunk large file test (> 4 MiB default chunk size — test 9.5 MiB = 3 chunks)
    await test('Multi-chunk large file (9.5 MiB, 3 chunks) SHA-256 parity', async () => {
      const size = Math.floor(9.5 * 1024 * 1024);
      // Fill quickly with pseudo-random deterministic pattern
      const bigBytes = new Uint8Array(size);
      for (let i = 0; i < size; i += 65536) {
        const chunk = crypto.randomBytes(Math.min(65536, size - i));
        bigBytes.set(chunk, i);
      }

      const password = 'CorrectHorse!Battery99#Staple';
      const originalFile = makeFile(bigBytes, 'large-dataset.zip', 'application/zip');
      const enc = await encryptFile(originalFile, { password });
      assert.equal(enc.totalChunks, 3);

      const encFile = makeFile(new Uint8Array(await enc.blob.arrayBuffer()), enc.encryptedFileName, 'application/octet-stream');
      const dec = await decryptFile(encFile, { password });
      const restored = new Uint8Array(await dec.blob.arrayBuffer());
      assert.equal(sha256(restored), sha256(bigBytes));
      assert.equal(dec.safeFileName, 'large-dataset.zip');
    });

    // 5. Same file encrypted twice yields completely different ciphertexts (unique salt + base IV)
    await test('Encrypting identical file twice produces distinct salt, IV, and ciphertext', async () => {
      const bytes = Buffer.from('Identical content for semantic security test.');
      const password = generateStrongPassword(24);
      const enc1 = await encryptFile(makeFile(bytes, 'same.txt', 'text/plain'), { password });
      const enc2 = await encryptFile(makeFile(bytes, 'same.txt', 'text/plain'), { password });
      const b1 = Buffer.from(await enc1.blob.arrayBuffer());
      const b2 = Buffer.from(await enc2.blob.arrayBuffer());
      assert.equal(b1.equals(b2), false);
    });

    // 6. Wrong password must fail with generic error message
    await test('Wrong password is rejected with exact generic error', async () => {
      const bytes = Buffer.from('Top secret blueprint data.');
      const enc = await encryptFile(makeFile(bytes, 'secret.txt', 'text/plain'), {
        password: 'RightPassword!2026#A',
      });
      const encFile = makeFile(new Uint8Array(await enc.blob.arrayBuffer()), 'secret.txt.svault', 'application/octet-stream');
      await assert.rejects(
        () => decryptFile(encFile, { password: 'WrongPassword!2026#B' }),
        (err) => err instanceof Error && err.message === GENERIC_DECRYPT_ERROR
      );
    });

    // 7. Single-bit tampering in header, metadata, and ciphertext MUST be rejected
    await test('Tampering with header, metadata, or ciphertext fails authentication', async () => {
      const bytes = crypto.randomBytes(8192);
      const password = generateStrongPassword(24);
      const enc = await encryptFile(makeFile(bytes, 'tamper.bin', 'application/octet-stream'), { password });
      const orig = new Uint8Array(await enc.blob.arrayBuffer());

      // Flip a bit in header flags/salt
      const hdrTampered = new Uint8Array(orig);
      hdrTampered[30] ^= 0x01;
      await assert.rejects(
        () => decryptFile(makeFile(hdrTampered, 't.svault', 'application/octet-stream'), { password }),
        (err) => err instanceof Error && err.message === GENERIC_DECRYPT_ERROR
      );

      // Flip a bit in encrypted metadata
      const metaTampered = new Uint8Array(orig);
      metaTampered[FIXED_HEADER_LENGTH + 4] ^= 0x80;
      await assert.rejects(
        () => decryptFile(makeFile(metaTampered, 't.svault', 'application/octet-stream'), { password }),
        (err) => err instanceof Error && err.message === GENERIC_DECRYPT_ERROR
      );

      // Flip a bit in final ciphertext byte (auth tag)
      const bodyTampered = new Uint8Array(orig);
      bodyTampered[bodyTampered.length - 1] ^= 0x01;
      await assert.rejects(
        () => decryptFile(makeFile(bodyTampered, 't.svault', 'application/octet-stream'), { password }),
        (err) => err instanceof Error && err.message === GENERIC_DECRYPT_ERROR
      );

      // Append trailing forged byte
      const appended = new Uint8Array(orig.length + 1);
      appended.set(orig);
      appended[orig.length] = 0x42;
      await assert.rejects(
        () => decryptFile(makeFile(appended, 't.svault', 'application/octet-stream'), { password }),
        (err) => err instanceof Error && err.message === GENERIC_DECRYPT_ERROR
      );

      // Truncate encrypted file
      const truncated = orig.slice(0, orig.length - 10);
      await assert.rejects(
        () => decryptFile(makeFile(truncated, 't.svault', 'application/octet-stream'), { password })
      );
    });

    // 8. Chunk reordering attack detection
    await test('Reordering chunks is detected and rejected via AAD index binding', async () => {
      const password = generateStrongPassword(24);
      const data = crypto.randomBytes(4000); // 4 chunks of 1024 B
      const enc = await encryptFile(makeFile(data, 'reorder.bin', 'application/octet-stream'), {
        password,
        chunkSize: 1024,
      });
      assert.equal(enc.totalChunks, 4);

      const raw = new Uint8Array(await enc.blob.arrayBuffer());
      const header = await parseVaultFileHeader(new File([raw], 'reorder.bin.svault'));

      // Extract frames
      const frames = [];
      let off = header.dataOffset;
      for (let i = 0; i < header.totalChunks; i += 1) {
        const len = new DataView(raw.buffer, raw.byteOffset + off, 4).getUint32(0, false);
        frames.push(raw.slice(off, off + 4 + len));
        off += 4 + len;
      }

      // Swap chunk 0 and chunk 1
      const swapped = new Uint8Array(raw.length);
      swapped.set(raw.slice(0, header.dataOffset), 0);
      let writeOff = header.dataOffset;
      for (const frame of [frames[1], frames[0], frames[2], frames[3]]) {
        swapped.set(frame, writeOff);
        writeOff += frame.length;
      }

      await assert.rejects(
        () => decryptFile(makeFile(swapped, 'reorder.bin.svault', 'application/octet-stream'), { password }),
        (err) => err instanceof Error && err.message === GENERIC_DECRYPT_ERROR
      );
    });

    // 9. Unsupported / invalid format rejection
    await test('Rejects non-SecureVault and malformed files gracefully', async () => {
      const bogus = makeFile(Buffer.from('This is not an encrypted file'), 'fake.svault', 'application/octet-stream');
      await assert.rejects(() => parseVaultFileHeader(bogus));

      const tiny = makeFile(Buffer.from('SVAULT01'), 'tiny.svault', 'application/octet-stream');
      await assert.rejects(() => parseVaultFileHeader(tiny));
    });

    // 10. Filename sanitization against path traversal & Windows reserved names
    await test('sanitizeFileName neutralizes path traversal and reserved names', async () => {
      assert.equal(sanitizeFileName('../../etc/passwd'), 'passwd');
      assert.equal(sanitizeFileName('..\\..\\Windows\\cmd.exe'), 'cmd.exe');
      assert.equal(sanitizeFileName('CON.txt'), '_CON.txt');
      assert.equal(sanitizeFileName('normal_file-2026.pdf'), 'normal_file-2026.pdf');
    });

    console.log(`\nSummary: ${passed} passed, ${failed} failed`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await cleanup();
  }
}

runTests();
