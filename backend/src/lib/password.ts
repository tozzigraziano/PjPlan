import bcrypt from 'bcrypt';
import { z } from 'zod';

export const MIN_BCRYPT_COST = 12;

// bcrypt considera solo i primi 72 byte della password
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 bytes');

export function hashPassword(password: string, cost: number): Promise<string> {
  return bcrypt.hash(password, Math.max(cost, MIN_BCRYPT_COST));
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
