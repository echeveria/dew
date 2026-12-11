import { createHash, randomBytes, randomInt } from 'node:crypto'

export function newToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

/** Links and sessions are stored by the hash of their token: a leaked database opens no account. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url')
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && EMAIL.test(email) ? email : null
}

/** Six digits for the mail, easy to type on a phone. */
export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}
