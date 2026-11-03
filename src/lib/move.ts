/**
 * Moving visitors from the old Render address (*.onrender.com) to the site's own domain.
 * Guests are only known by a cookie, and cookies don't cross domains, so the redirect carries the
 * player id in a short-lived signed token that /api/move turns back into a cookie on the new domain.
 * Uses Web Crypto only, so it runs in the middleware as well as in route handlers.
 */

const TOKEN_TTL_MS = 2 * 60 * 1000;

/** The site's own address, e.g. https://playrabona.app. Null while AUTH_URL is unset or still the Render address. */
export function canonicalOrigin(): string | null {
  const raw = process.env.CANONICAL_URL || process.env.AUTH_URL || "";
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname.endsWith(".onrender.com")) return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** Only same-site paths, never "//evil.com" or a full URL. */
export function safePath(p: string | null): string {
  return p && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? p : "/";
}

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sign(data: string): Promise<string | null> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const key = await crypto.subtle.importKey("raw", enc.encode(`rabona-move:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export async function moveToken(playerId: string): Promise<string | null> {
  const body = `${playerId}.${Date.now() + TOKEN_TTL_MS}`;
  const sig = await sign(body);
  return sig ? `${body}.${sig}` : null;
}

/** The player id inside a valid, unexpired token, else null. */
export async function readMoveToken(token: string | null): Promise<string | null> {
  const m = token?.match(/^([0-9a-f-]{36})\.(\d+)\.([\w-]+)$/i);
  if (!m || Number(m[2]) < Date.now()) return null;
  const expected = await sign(`${m[1]}.${m[2]}`);
  if (!expected || expected.length !== m[3].length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff === 0 ? m[1] : null;
}
