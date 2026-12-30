import { PortalCredential, PortalId } from '../types/admission';

const PBKDF2_ITERATIONS = 100000;
const KEY_LENGTH_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Redacts a username for safe UI display without exposing plaintext credentials.
 * Example: "admission_admin" -> "ad***in", "ec_admin" -> "ec***in"
 */
export function maskUsername(rawUsername: string): string {
  const trimmed = rawUsername.trim();
  if (trimmed.length <= 2) return '***';
  if (trimmed.length <= 4) return `${trimmed[0]}***${trimmed[trimmed.length - 1]}`;
  return `${trimmed.slice(0, 2)}***${trimmed.slice(-2)}`;
}

/**
 * Hashes a secret value using PBKDF2-HMAC-SHA256 with a unique per-credential random salt.
 */
export async function hashSecretPBKDF2(rawValue: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt || generateSalt(16);
  const encoder = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(rawValue),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(hexToBytes(salt)),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    KEY_LENGTH_BITS
  );

  return {
    hash: bytesToHex(new Uint8Array(derivedBits)),
    salt,
  };
}

/**
 * Verifies a plaintext username or password against its stored salted PBKDF2-SHA256 hash.
 */
export async function verifySecretPBKDF2(
  rawValue: string,
  storedHash: string,
  storedSalt: string
): Promise<boolean> {
  if (!rawValue || !storedHash || !storedSalt) return false;
  const { hash } = await hashSecretPBKDF2(rawValue, storedSalt);
  return constantTimeEqualHex(hash, storedHash);
}

/**
 * Creates a fully hashed PortalCredential record with separate random salts for username and password.
 * No plaintext username or password is kept on the returned object.
 */
export async function createPortalCredential(
  portalId: PortalId,
  rawUsername: string,
  rawPassword: string
): Promise<PortalCredential> {
  const normalizedUsername = rawUsername.trim().toLowerCase();
  const normalizedPassword = rawPassword.trim();

  const [userRes, passRes] = await Promise.all([
    hashSecretPBKDF2(normalizedUsername),
    hashSecretPBKDF2(normalizedPassword),
  ]);

  return {
    portalId,
    usernameHash: userRes.hash,
    usernameSalt: userRes.salt,
    usernameMask: maskUsername(rawUsername),
    passwordHash: passRes.hash,
    passwordSalt: passRes.salt,
    algorithm: 'PBKDF2-SHA256',
    lastChangedAt: new Date().toISOString(),
  };
}

/**
 * Verifies both username (case-insensitive) and password against a stored PortalCredential.
 */
export async function verifyPortalLogin(
  credential: PortalCredential,
  rawUsername: string,
  rawPassword: string
): Promise<boolean> {
  const [userOk, passOk] = await Promise.all([
    verifySecretPBKDF2(rawUsername.trim().toLowerCase(), credential.usernameHash, credential.usernameSalt),
    verifySecretPBKDF2(rawPassword.trim(), credential.passwordHash, credential.passwordSalt),
  ]);
  return userOk && passOk;
}

/**
 * Verifies the previous password and returns a freshly salted PBKDF2-SHA256 credential record.
 */
export async function rotatePortalPassword(
  credential: PortalCredential,
  oldPassword: string,
  newPassword: string
): Promise<{ ok: true; updated: PortalCredential } | { ok: false; error: string }> {
  const trimmedOld = oldPassword.trim();
  const trimmedNew = newPassword.trim();

  if (!trimmedOld) {
    return { ok: false, error: 'Current (previous) password is required.' };
  }
  if (trimmedNew.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters long.' };
  }

  const oldValid = await verifySecretPBKDF2(trimmedOld, credential.passwordHash, credential.passwordSalt);
  if (!oldValid) {
    return { ok: false, error: 'Current password verification failed. Please enter your exact previous password.' };
  }

  if (trimmedOld === trimmedNew) {
    return { ok: false, error: 'New password must be different from your current password.' };
  }

  const nextPass = await hashSecretPBKDF2(trimmedNew);
  return {
    ok: true,
    updated: {
      ...credential,
      passwordHash: nextPass.hash,
      passwordSalt: nextPass.salt,
      lastChangedAt: new Date().toISOString(),
    },
  };
}
