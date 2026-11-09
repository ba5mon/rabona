import "server-only";
import * as Sentry from "@sentry/nextjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { PLAYER_COOKIE, setPlayerCookie } from "./accounts";
import { GameError } from "./service";
import { read } from "./store";
import { translate } from "@/lib/i18n";
import { dictFor } from "@/i18n";
import { requestLang } from "./question-i18n";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Who is playing: the signed-in account's player if there's a session, otherwise this browser's
 * anonymous player. An anonymous cookie that points at an account-owned player (e.g. after
 * signing out) is replaced with a fresh one, so nobody can play as an account without its session.
 */
export async function playerId(): Promise<string> {
  const session = await auth();
  if (session?.playerId) return session.playerId;
  const id = (await cookies()).get(PLAYER_COOKIE)?.value;
  if (!id || !UUID.test(id)) throw new GameError(401, "Missing player cookie — refresh the page.");
  const owned = await read((db) => !!db.players[id]?.account);
  if (!owned) return id;
  const fresh = crypto.randomUUID();
  await setPlayerCookie(fresh);
  return fresh;
}

export async function signedInPlayerId(): Promise<string> {
  const session = await auth();
  if (!session?.playerId) throw new GameError(401, "Sign in to continue.");
  return session.playerId;
}

/**
 * Admin-only actions (question review). Admins are the signed-in accounts whose email is listed in
 * ADMIN_EMAILS (comma-separated). In local development with no list set, any signed-in player is admin.
 */
/** Is the visitor a signed-in admin? Same rule as requireAdmin, without throwing. */
export async function isAdmin(): Promise<boolean> {
  try { await requireAdmin(); return true; } catch { return false; }
}

export async function requireAdmin(): Promise<{ playerId: string; email: string }> {
  const id = await signedInPlayerId();
  const email = (await read((db) => db.players[id]?.account?.email)) ?? "";
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  const devOpen = !list.length && process.env.NODE_ENV !== "production";
  if (!devOpen && !list.includes(email.toLowerCase())) throw new GameError(403, "Admins only.");
  return { playerId: id, email: email || id };
}

/**
 * The site's public address for links we hand to Google/Paddle. Uses AUTH_URL when set (production);
 * otherwise the address the browser used, including behind a proxy or tunnel (X-Forwarded-*).
 */
export function publicOrigin(req: Request): string {
  if (process.env.AUTH_URL) return new URL(process.env.AUTH_URL).origin;
  const h = req.headers;
  const host = (h.get("x-forwarded-host") ?? h.get("host"))?.split(",")[0].trim();
  const proto = (h.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")).split(",")[0].trim();
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

export async function handle<T>(fn: () => Promise<T>) {
  try {
    return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: await inLang(e.message) }, { status: e.status });
    console.error(e);
    Sentry.captureException(e);
    return NextResponse.json({ error: await inLang("Something went wrong on our side.") }, { status: 500 });
  }
}

/** An error message in the player's language (rb_lang cookie), from the same dictionaries as the pages; English when missing. */
async function inLang(message: string): Promise<string> {
  try {
    return translate(dictFor(await requestLang()), message);
  } catch {
    return message;
  }
}

