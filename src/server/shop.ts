import "server-only";
import { FREE_COLORS, FREE_PATTERNS, PATTERNS, decodeAvatar } from "@/lib/shared";
import { ITEM_BY_ID, STORE_ITEMS, lookFrom, type Slot } from "@/lib/store-items";
import { debit, syncAfterPlay } from "./economy";
import { GameError, ensurePlayer } from "./service";
import { mutate, read, type PlayerRec } from "./store";

/** The store (src/lib/store-items.ts): buy with coins, then equip. Nothing here can cost real money. */

export const owns = (p: PlayerRec, id: string) => !!p.inventory?.includes(id);

/** Can this player wear this kit? Free patterns and colourways always; store ones once bought. */
export function kitAllowed(p: PlayerRec, avatar: string): boolean {
  const a = decodeAvatar(avatar);
  const pi = PATTERNS.indexOf(a.pattern);
  if (pi >= FREE_PATTERNS && !owns(p, `pattern:${a.pattern}`)) return false;
  if (a.color >= FREE_COLORS && !owns(p, `color:${a.color}`)) return false;
  return true;
}

function state(p: PlayerRec) {
  return {
    coins: p.coins ?? 0,
    owned: p.inventory ?? [],
    equipped: p.equipped ?? {},
    look: lookFrom(p.equipped),
    avatar: p.avatar,
  };
}

export async function storeState(playerId: string) {
  await ensurePlayer(playerId);
  return read((db) => ({ ...state(db.players[playerId]), items: STORE_ITEMS }));
}

export async function buy(playerId: string, id: unknown) {
  await ensurePlayer(playerId);
  const item = typeof id === "string" ? ITEM_BY_ID.get(id) : undefined;
  if (!item) throw new GameError(400, "That item isn't in the store.");
  const out = await mutate((db) => {
    const p = db.players[playerId];
    if (owns(p, item.id)) throw new GameError(409, "You already own it.");
    if (!debit(p, item.price, `Bought: ${item.name}`)) throw new GameError(402, `You need ${item.price - (p.coins ?? 0)} more coins.`);
    (p.inventory ??= []).push(item.id);
    // wear it straight away (kit patterns and colours are picked on the profile)
    if (item.slot !== "pattern" && item.slot !== "color") (p.equipped ??= {})[item.slot] = item.id;
    return state(p);
  });
  await syncAfterPlay(playerId).catch(() => {}); // "First signing"
  return out;
}

export async function equip(playerId: string, slot: unknown, id: unknown) {
  await ensurePlayer(playerId);
  const s = slot as Slot;
  if (!["bg", "frame", "name", "flair"].includes(s)) throw new GameError(400, "Kit patterns and colours are chosen on your profile.");
  return mutate((db) => {
    const p = db.players[playerId];
    if (id === null || id === undefined || id === "") { if (p.equipped) delete p.equipped[s]; return state(p); }
    const item = typeof id === "string" ? ITEM_BY_ID.get(id) : undefined;
    if (!item || item.slot !== s) throw new GameError(400, "That item doesn't go there.");
    if (!owns(p, item.id)) throw new GameError(403, "Buy it in the store first.");
    (p.equipped ??= {})[s] = item.id;
    return state(p);
  });
}
