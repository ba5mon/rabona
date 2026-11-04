import "server-only";
import { createHash } from "crypto";
import type { FriendCandidate, FriendRequests } from "@/lib/shared";
import { isActive } from "./access";
import { normalize } from "./kb/normalize";
import { GameError, ensurePlayer, needsName } from "./service";
import { mutate, read, type PlayerRec } from "./store";

/**
 * Finding players by name, and friend requests. Adding by friend code stays instant (sharing a code is consent);
 * a player found by name has to accept. Results never include friend codes: a code adds instantly, so showing
 * it would skip the request. Players still on an automatic "Fan 9AA8" name aren't listed.
 */

const RESULTS = 10;
const MAX_OUTGOING = 30; // pending requests a player can have open
const SEARCHES_PER_MINUTE = 20;

/** Short public tag that tells apart players with the same name ("Ilyas #K3QD"). Not the friend code. */
export function playerTag(id: string): string {
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const h = createHash("sha1").update(`tag:${id}`).digest();
  return Array.from(h.subarray(0, 4), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

const lite = (p: PlayerRec, status: FriendCandidate["status"]): FriendCandidate => ({
  id: p.id, name: p.name, avatar: p.avatar, tag: playerTag(p.id), vip: isActive(p.subscription), status,
});

function statusFor(me: PlayerRec, other: PlayerRec): FriendCandidate["status"] {
  if (me.friends.includes(other.id)) return "friend";
  if (me.friendRequestsOut?.[other.id]) return "requested";
  if (me.friendRequestsIn?.[other.id]) return "incoming";
  return "none";
}

// Searches per player in the last minute (in memory, shared by every copy of this module).
const RECENT = ((globalThis as { __rabonaSearches?: Map<string, number[]> }).__rabonaSearches ??= new Map());

export async function searchPlayers(playerId: string, query: unknown): Promise<FriendCandidate[]> {
  await ensurePlayer(playerId);
  const q = normalize(typeof query === "string" ? query.slice(0, 40) : "");
  if (q.length < 2) return [];
  const now = Date.now();
  const recent = (RECENT.get(playerId) ?? []).filter((t: number) => now - t < 60_000);
  if (recent.length >= SEARCHES_PER_MINUTE) throw new GameError(429, "Slow down a little: try again in a minute.");
  recent.push(now);
  RECENT.set(playerId, recent);

  return read((db) => {
    const me = db.players[playerId];
    const hits: { p: PlayerRec; rank: number }[] = [];
    for (const p of Object.values(db.players)) {
      if (p.id === playerId || needsName(p)) continue;
      const n = normalize(p.name);
      // Name starts with it, then a word in the name starts with it, then anywhere in the name.
      const rank = n.startsWith(q) ? 0 : n.split(" ").some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : -1;
      if (rank >= 0) hits.push({ p, rank });
    }
    return hits
      .sort((a, b) => a.rank - b.rank || a.p.name.length - b.p.name.length || a.p.name.localeCompare(b.p.name))
      .slice(0, RESULTS)
      .map(({ p }) => lite(p, statusFor(me, p)));
  });
}

function befriend(a: PlayerRec, b: PlayerRec) {
  if (!a.friends.includes(b.id)) a.friends.push(b.id);
  if (!b.friends.includes(a.id)) b.friends.push(a.id);
  clearRequests(a, b);
}

/** Drop any pending request between two players, in either direction. */
export function clearRequests(a: PlayerRec, b: PlayerRec) {
  delete a.friendRequestsOut?.[b.id];
  delete a.friendRequestsIn?.[b.id];
  delete b.friendRequestsOut?.[a.id];
  delete b.friendRequestsIn?.[a.id];
}

/** Ask a player found by name to be friends. If they already asked you, you're friends straight away. */
export async function requestFriend(playerId: string, targetId: unknown) {
  await ensurePlayer(playerId);
  return mutate((db) => {
    const me = db.players[playerId];
    const them = typeof targetId === "string" ? db.players[targetId] : undefined;
    if (!them || them.id === playerId || needsName(them)) throw new GameError(404, "Player not found.");
    if (needsName(me)) throw new GameError(400, "Pick your player name first, so they know who's asking.");
    if (me.friends.includes(them.id)) throw new GameError(409, `You and ${them.name} are already friends.`);
    if (me.friendRequestsIn?.[them.id]) {
      befriend(me, them);
      return lite(them, "friend");
    }
    if (!me.friendRequestsOut?.[them.id] && Object.keys(me.friendRequestsOut ?? {}).length >= MAX_OUTGOING) {
      throw new GameError(429, "You have a lot of requests waiting. Cancel some, or wait for answers.");
    }
    const at = Date.now();
    (me.friendRequestsOut ??= {})[them.id] = at;
    (them.friendRequestsIn ??= {})[me.id] = at;
    return lite(them, "requested");
  });
}

/** Accept or decline a request you received. */
export async function respondToRequest(playerId: string, fromId: unknown, accept: unknown) {
  await ensurePlayer(playerId);
  return mutate((db) => {
    const me = db.players[playerId];
    const them = typeof fromId === "string" ? db.players[fromId] : undefined;
    if (!them || !me.friendRequestsIn?.[them.id]) throw new GameError(404, "That request is no longer open.");
    if (accept === true) befriend(me, them);
    else clearRequests(me, them);
    return lite(them, accept === true ? "friend" : "none");
  });
}

/** Withdraw a request you sent. */
export async function cancelRequest(playerId: string, targetId: unknown) {
  await ensurePlayer(playerId);
  return mutate((db) => {
    const me = db.players[playerId];
    const them = typeof targetId === "string" ? db.players[targetId] : undefined;
    if (them) clearRequests(me, them);
    return { ok: true };
  });
}

/** Pending requests for the Player page, newest first. */
export function requestsFor(db: { players: Record<string, PlayerRec> }, me: PlayerRec): FriendRequests {
  const list = (m: Record<string, number> | undefined, status: FriendCandidate["status"]) =>
    Object.entries(m ?? {})
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => db.players[id])
      .filter(Boolean)
      .map((p) => lite(p, status));
  return { incoming: list(me.friendRequestsIn, "incoming"), outgoing: list(me.friendRequestsOut, "requested") };
}
