import "server-only";
import { cookies } from "next/headers";
import { ensurePlayer } from "./service";
import { mutate } from "./store";

export const PLAYER_COOKIE = "rb_pid";
const COOKIE_OPTS = {
  httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 365 * 5,
  secure: process.env.NODE_ENV === "production",
};

export async function setPlayerCookie(id: string) {
  try {
    (await cookies()).set(PLAYER_COOKIE, id, COOKIE_OPTS);
  } catch {
    // Not in a context that can set cookies; the session still carries the player id.
  }
}

/**
 * Called once per OAuth sign-in. Returns the player id this account plays as.
 * - Known account: its existing player (stats follow you across devices).
 * - New account: adopts this browser's anonymous player, keeping today's game and history,
 *   unless that player already belongs to another account; then a fresh player is created.
 */
export async function linkAccount(a: {
  provider: string; providerAccountId: string; name?: string | null; email?: string | null; image?: string | null;
}): Promise<string> {
  const key = `${a.provider}:${a.providerAccountId}`;
  const cookieId = (await cookies()).get(PLAYER_COOKIE)?.value ?? null;
  const candidate = cookieId && /^[0-9a-f-]{36}$/i.test(cookieId) ? cookieId : crypto.randomUUID();
  await ensurePlayer(candidate);

  const playerId = await mutate((db) => {
    const existing = db.accounts[key];
    if (existing && db.players[existing]) return existing;
    let id = candidate;
    if (db.players[id]?.account) id = crypto.randomUUID(); // anonymous player already belongs to someone else
    return id;
  });
  await ensurePlayer(playerId);

  await mutate((db) => {
    const p = db.players[playerId];
    db.accounts[key] = playerId;
    const isDefaultName = /^Fan [0-9A-F]{4}$/.test(p.name);
    p.account = {
      key, provider: a.provider, email: a.email ?? null, name: a.name ?? null, image: a.image ?? null,
      linkedAt: p.account?.linkedAt ?? Date.now(),
    };
    if (isDefaultName && a.name) {
      const clean = a.name.replace(/[^\p{L}\p{N} _.\-']/gu, "").trim().slice(0, 20);
      if (clean.length >= 2) p.name = clean;
    }
  });
  await setPlayerCookie(playerId);
  return playerId;
}
