// One-time keys that are emailed and typed back: activation keys (accounts.ts)
// and password reset codes (passwordReset.ts). Only their SHA-256 is stored.

// 32 letters and digits without the look-alikes 0/O and 1/I. 32 divides 256, so
// each random byte picks a character with no bias.
const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_LENGTH = 8;

/** A new key, e.g. "K7RM-4QXP". */
export function generateKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(KEY_LENGTH));
  const chars = Array.from(bytes, (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** The key as typed, ignoring case, spaces and dashes. */
export function normalizeKey(key: string): string {
  return key.toUpperCase().replace(/[\s-]/g, "");
}

/** The SHA-256 of a key, as stored. */
export async function hashKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizeKey(key)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
