import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const MIN_BCRYPT_ROUNDS = 10;
const MAX_BCRYPT_ROUNDS = 14;
const DEFAULT_BCRYPT_ROUNDS = 12;

export function getBcryptRounds(): number {
  const parsed = Number.parseInt(process.env.BCRYPT_ROUNDS ?? '', 10);
  if (Number.isNaN(parsed)) return DEFAULT_BCRYPT_ROUNDS;
  return Math.min(MAX_BCRYPT_ROUNDS, Math.max(MIN_BCRYPT_ROUNDS, parsed));
}

export async function hashPassword(password: string, rounds = getBcryptRounds()): Promise<string> {
  return bcrypt.hash(password, rounds);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

// Precomputed dummy hash used during login when email is absent to mitigate timing enumeration.
let dummyHashPromise: Promise<string> | null = null;
export function getDummyPasswordHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash(crypto.randomBytes(18).toString('hex'), getBcryptRounds());
  }
  return dummyHashPromise;
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashSecretToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function createId(): string {
  return crypto.randomUUID();
}
