// Encrypts a secret (a team's Anthropic API key) for storing in the database,
// so it can't be read from the dashboard, a backup or an export. AES-256-GCM
// with a key derived from the TEAM_API_KEY_SECRET environment variable; the
// owner (e.g. the team's id) is bound in as associated data, so a sealed value
// copied onto another team doesn't open.
export type Sealed = { ciphertext: string; iv: string };

const encoder = new TextEncoder();

async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function toBase64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

export async function seal(secret: string, plaintext: string, owner: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(owner) },
    await aesKey(secret),
    encoder.encode(plaintext),
  );
  return { ciphertext: toBase64(new Uint8Array(ciphertext)), iv: toBase64(iv) };
}

/** The plaintext, or null when it doesn't open (another secret, another owner, or tampered). */
export async function open(secret: string, sealed: Sealed, owner: string): Promise<string | null> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(sealed.iv), additionalData: encoder.encode(owner) },
      await aesKey(secret),
      fromBase64(sealed.ciphertext),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    return null;
  }
}
