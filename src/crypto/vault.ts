const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export const PBKDF2_ITERATIONS = 600_000;

const SALT_BYTES = 16;
const IV_BYTES = 12;
const DEK_BYTES = 32;
const RECEIPT_MAGIC = textEncoder.encode('STASHENC1');
const RECEIPT_HEADER_BYTES = RECEIPT_MAGIC.length + IV_BYTES;

const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_GROUPS = 8;
const RECOVERY_GROUP_SIZE = 4;
const RECOVERY_RAW_LENGTH = RECOVERY_GROUPS * RECOVERY_GROUP_SIZE;

export interface VaultRecord {
  kdfAlgorithm: 'PBKDF2-SHA256';
  kdfIterations: number;
  passphraseSalt: string;
  passphraseIv: string;
  passphraseWrappedDek: string;
  recoveryIterations: number;
  recoverySalt: string;
  recoveryIv: string;
  recoveryWrappedDek: string;
}

export interface WrappedKeyData {
  iterations: number;
  salt: string;
  iv: string;
  wrappedDek: string;
}

interface EncryptedJsonEnvelope {
  v: 1;
  iv: string;
  ct: string;
}

function bufferSource(bytes: Uint8Array): BufferSource {
  return bytes as unknown as BufferSource;
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

export function isEncryptedReceiptBytes(bytes: Uint8Array): boolean {
  if (bytes.length < RECEIPT_MAGIC.length) return false;
  for (let i = 0; i < RECEIPT_MAGIC.length; i += 1) {
    if (bytes[i] !== RECEIPT_MAGIC[i]) return false;
  }
  return true;
}

function assertValidPassword(password: string): void {
  if (password.length === 0) {
    throw new Error('Enter your password.');
  }
}

export function generateDek(): Uint8Array {
  return randomBytes(DEK_BYTES);
}

export function clearBytes(bytes: Uint8Array | null): void {
  if (bytes) bytes.fill(0);
}

export function encodeDek(dek: Uint8Array): string {
  return bytesToBase64(dek);
}

export function decodeDek(value: string): Uint8Array {
  const bytes = base64ToBytes(value);
  if (bytes.length !== DEK_BYTES) {
    clearBytes(bytes);
    throw new Error('Could not unlock your vault.');
  }
  return bytes;
}

export function formatRecoveryKey(rawKey: string): string {
  const normalized = normalizeRecoveryKey(rawKey);
  const groups: string[] = [];
  for (let i = 0; i < normalized.length; i += RECOVERY_GROUP_SIZE) {
    groups.push(normalized.slice(i, i + RECOVERY_GROUP_SIZE));
  }
  return groups.join('-');
}

export function normalizeRecoveryKey(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/U/g, 'V');
}

function generateRecoveryKey(): string {
  const bytes = randomBytes(RECOVERY_RAW_LENGTH);
  let raw = '';
  for (let i = 0; i < RECOVERY_RAW_LENGTH; i += 1) {
    raw += RECOVERY_ALPHABET[bytes[i] & 31];
  }
  return formatRecoveryKey(raw);
}

async function deriveWrappingKey(
  secret: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    bufferSource(textEncoder.encode(secret)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: bufferSource(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

async function wrapDekWithSecret(
  dek: Uint8Array,
  secret: string,
  iterations = PBKDF2_ITERATIONS
): Promise<WrappedKeyData> {
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const wrappingKey = await deriveWrappingKey(secret, salt, iterations);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: bufferSource(iv) },
    wrappingKey,
    bufferSource(dek)
  );
  return {
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    wrappedDek: bytesToBase64(new Uint8Array(encrypted)),
  };
}

async function unwrapDekWithSecret(
  wrapped: WrappedKeyData,
  secret: string
): Promise<Uint8Array> {
  const salt = base64ToBytes(wrapped.salt);
  const iv = base64ToBytes(wrapped.iv);
  const combined = base64ToBytes(wrapped.wrappedDek);
  const wrappingKey = await deriveWrappingKey(secret, salt, wrapped.iterations);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bufferSource(iv) },
    wrappingKey,
    bufferSource(combined)
  );
  const dek = new Uint8Array(decrypted);
  if (dek.length !== DEK_BYTES) {
    clearBytes(dek);
    throw new Error('Could not unlock your vault.');
  }
  return dek;
}

export async function createVault(password: string): Promise<{
  dek: Uint8Array;
  record: VaultRecord;
  recoveryKey: string;
}> {
  assertValidPassword(password);
  const dek = generateDek();
  try {
    const recoveryKey = generateRecoveryKey();
    const normalizedRecovery = normalizeRecoveryKey(recoveryKey);

    const passwordWrap = await wrapDekWithSecret(dek, password);
    const recoveryWrap = await wrapDekWithSecret(dek, normalizedRecovery);

    return {
      dek,
      recoveryKey,
      record: {
        kdfAlgorithm: 'PBKDF2-SHA256',
        kdfIterations: passwordWrap.iterations,
        passphraseSalt: passwordWrap.salt,
        passphraseIv: passwordWrap.iv,
        passphraseWrappedDek: passwordWrap.wrappedDek,
        recoveryIterations: recoveryWrap.iterations,
        recoverySalt: recoveryWrap.salt,
        recoveryIv: recoveryWrap.iv,
        recoveryWrappedDek: recoveryWrap.wrappedDek,
      },
    };
  } catch (err) {
    clearBytes(dek);
    throw err;
  }
}

export async function unlockVaultWithPassword(
  record: VaultRecord,
  password: string
): Promise<Uint8Array> {
  try {
    return await unwrapDekWithSecret(
      {
        iterations: record.kdfIterations,
        salt: record.passphraseSalt,
        iv: record.passphraseIv,
        wrappedDek: record.passphraseWrappedDek,
      },
      password
    );
  } catch {
    throw new Error('Incorrect account password.');
  }
}

export async function unlockVaultWithRecoveryKey(
  record: VaultRecord,
  recoveryKeyInput: string
): Promise<Uint8Array> {
  const normalized = normalizeRecoveryKey(recoveryKeyInput);
  if (normalized.length !== RECOVERY_RAW_LENGTH) {
    throw new Error('Incorrect Recovery Key or previous password.');
  }
  try {
    return await unwrapDekWithSecret(
      {
        iterations: record.recoveryIterations,
        salt: record.recoverySalt,
        iv: record.recoveryIv,
        wrappedDek: record.recoveryWrappedDek,
      },
      normalized
    );
  } catch {
    throw new Error('Incorrect Recovery Key or previous password.');
  }
}

export async function unlockVaultWithRecoveryOrPassword(
  record: VaultRecord,
  secret: string
): Promise<Uint8Array> {
  const normalized = normalizeRecoveryKey(secret);
  if (normalized.length === RECOVERY_RAW_LENGTH) {
    try {
      return await unwrapDekWithSecret(
        {
          iterations: record.recoveryIterations,
          salt: record.recoverySalt,
          iv: record.recoveryIv,
          wrappedDek: record.recoveryWrappedDek,
        },
        normalized
      );
    } catch {
      // Fall through to treat the input as the previous login password.
    }
  }

  if (secret.length > 0) {
    try {
      return await unwrapDekWithSecret(
        {
          iterations: record.kdfIterations,
          salt: record.passphraseSalt,
          iv: record.passphraseIv,
          wrappedDek: record.passphraseWrappedDek,
        },
        secret
      );
    } catch {
      // Fall through to the generic recovery error.
    }
  }

  throw new Error('Incorrect Recovery Key or previous password.');
}

export async function rewrapDekForPassword(
  dek: Uint8Array,
  newPassword: string
): Promise<WrappedKeyData> {
  assertValidPassword(newPassword);
  return wrapDekWithSecret(dek, newPassword);
}

async function importDek(dek: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    bufferSource(dek),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJson<T>(value: T, dek: Uint8Array): Promise<string> {
  const key = await importDek(dek);
  const iv = randomBytes(IV_BYTES);
  const plaintext = textEncoder.encode(JSON.stringify(value));
  try {
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: bufferSource(iv) },
      key,
      bufferSource(plaintext)
    );
    const envelope: EncryptedJsonEnvelope = {
      v: 1,
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(encrypted)),
    };
    return JSON.stringify(envelope);
  } finally {
    plaintext.fill(0);
  }
}

export async function decryptJson<T>(payload: string, dek: Uint8Array): Promise<T> {
  let envelope: EncryptedJsonEnvelope;
  try {
    envelope = JSON.parse(payload) as EncryptedJsonEnvelope;
  } catch {
    throw new Error('Could not read this saved data.');
  }
  if (envelope?.v !== 1 || typeof envelope.iv !== 'string' || typeof envelope.ct !== 'string') {
    throw new Error('Could not read this saved data.');
  }

  try {
    const key = await importDek(dek);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ct);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bufferSource(iv) },
      key,
      bufferSource(ciphertext)
    );
    return JSON.parse(textDecoder.decode(decrypted)) as T;
  } catch {
    throw new Error('Could not read this saved data.');
  }
}

export async function encryptReceiptBytes(
  bytes: Uint8Array,
  dek: Uint8Array
): Promise<Uint8Array> {
  const key = await importDek(dek);
  const iv = randomBytes(IV_BYTES);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: bufferSource(iv) },
    key,
    bufferSource(bytes)
  );
  return concatBytes(RECEIPT_MAGIC, iv, new Uint8Array(encrypted));
}

export async function decryptReceiptBytes(
  bytes: Uint8Array,
  dek: Uint8Array
): Promise<Uint8Array> {
  if (!isEncryptedReceiptBytes(bytes)) {
    return bytes;
  }
  if (bytes.length < RECEIPT_HEADER_BYTES) {
    throw new Error('Could not read this receipt.');
  }
  const iv = bytes.slice(RECEIPT_MAGIC.length, RECEIPT_HEADER_BYTES);
  const ciphertext = bytes.slice(RECEIPT_HEADER_BYTES);
  try {
    const key = await importDek(dek);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bufferSource(iv) },
      key,
      bufferSource(ciphertext)
    );
    return new Uint8Array(decrypted);
  } catch {
    throw new Error('Could not read this receipt.');
  }
}
