import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { PLAYER_COOKIE, setPlayerCookie } from "./accounts";
import { GameError } from "./service";
import { read } from "./store";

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

export async function handle<T>(fn: () => Promise<T>) {
  try {
    return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong on our side." }, { status: 500 });
  }
}
