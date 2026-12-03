import "server-only";
import { randomInt } from "crypto";
import { auth } from "@/auth";
import { PACK, tierOf, type PackView, type Tier } from "@/lib/pack";
import POOL from "./pack-pool.json";
import { GameError } from "./service";
import { mutate, read, type PackRec, type PlayerRec } from "./store";

/**
 * The pack giveaway (src/lib/pack.ts, page /pack). The cards are drawn here, on the server, the first time a signed-in
 * player opens the pack, and stored on their player record (PlayerRec.packs): opening again (another tab, a reload,
 * a private window on the same account) only shows the same pack. Every pack has a short code printed on the reveal,
 * so a screenshot in the comments can be checked against what we stored (/admin/packs).
 * The pool is every footballer in the question bank, rated 60–99 by fame (scripts/pack-pool.ts); each card is an
 * even draw from it, three different players.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
const newCode = () => `PK-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
const IG = /^[a-z0-9._]{1,30}$/;

function draw(): PackRec["cards"] {
  const picked = new Set<number>();
  while (picked.size < 3) picked.add(randomInt(POOL.length));
  return [...picked].map((i) => ({ n: POOL[i].n, r: POOL[i].r })).sort((a, b) => a.r - b.r); // best card last: the big reveal
}

/** The real odds, from the pool itself: the chance each card is of a tier, and of a pack holding at least one Icon. */
const ODDS: PackView["odds"] = (() => {
  const n = POOL.length, count: Record<Tier, number> = { icon: 0, gold: 0, silver: 0, bronze: 0 };
  for (const p of POOL) count[tierOf(p.r)]++;
  const pct = (x: number) => Math.round(x * 1000) / 10;
  const noIcon = ((n - count.icon) / n) * ((n - count.icon - 1) / (n - 1)) * ((n - count.icon - 2) / (n - 2));
  return {
    tiers: { icon: pct(count.icon / n), gold: pct(count.gold / n), silver: pct(count.silver / n), bronze: pct(count.bronze / n) },
    anyIcon: pct(1 - noIcon), best: POOL.slice(0, 5).map((p) => ({ n: p.n, r: p.r })),
  };
})();

const viewOf = (rec: PackRec | undefined): PackView["pack"] =>
  rec ? { cards: rec.cards, total: rec.total, code: rec.code, at: rec.at, ig: rec.ig ?? null } : null;
const countOpened = (players: Record<string, PlayerRec>) => Object.values(players).filter((p) => p.packs?.[PACK.id]).length;

export async function packState(): Promise<PackView> {
  const session = await auth();
  const id = session?.playerId;
  return read((db) => ({
    open: Date.now() <= PACK.closesAt, closesAt: PACK.closesAt, signedIn: !!(id && db.players[id]?.account), // same test as openPack
    pack: viewOf(id ? db.players[id]?.packs?.[PACK.id] : undefined), opened: countOpened(db.players), odds: ODDS,
  }));
}

/** Open this account's pack ({ ig?: "instagram_handle" }). Already opened: the same pack again, never a new one. */
export async function openPack(playerId: string, body: { ig?: unknown }): Promise<PackView> {
  const ig = String(body.ig ?? "").trim().replace(/^@+/, "").toLowerCase();
  if (ig && !IG.test(ig)) throw new GameError(400, "That doesn't look like an Instagram username.");
  return mutate((db) => {
    const p = db.players[playerId];
    if (!p?.account) throw new GameError(401, "Sign in to continue.");
    let rec = p.packs?.[PACK.id];
    if (!rec) {
      if (Date.now() > PACK.closesAt) throw new GameError(400, "This pack giveaway has closed.");
      const used = new Set(Object.values(db.players).map((x) => x.packs?.[PACK.id]?.code).filter(Boolean));
      let code = newCode();
      while (used.has(code)) code = newCode();
      const cards = draw();
      rec = { cards, total: cards.reduce((s, c) => s + c.r, 0), code, at: Date.now(), ...(ig ? { ig } : {}) };
      (p.packs ??= {})[PACK.id] = rec;
    }
    return { open: Date.now() <= PACK.closesAt, closesAt: PACK.closesAt, signedIn: true, pack: viewOf(rec), opened: countOpened(db.players), odds: ODDS };
  });
}

/** Admin: the best packs (highest total, then who opened first), or the pack with a code (?code=PK-…). */
export async function packBoard(code: string | null) {
  const want = String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^PK/, "");
  return read((db) => {
    const all = Object.values(db.players).flatMap((p) => {
      const rec = p.packs?.[PACK.id];
      return rec ? [{ ...viewOf(rec)!, playerId: p.id, name: p.name, email: p.account?.email ?? null }] : [];
    }).sort((a, b) => b.total - a.total || a.at - b.at);
    const rows = want ? all.filter((x) => x.code === `PK-${want}`) : all.slice(0, 50);
    return { pack: PACK.id, closesAt: PACK.closesAt, opened: all.length, rows: rows.map((x) => ({ ...x, rank: all.indexOf(x) + 1 })) };
  });
}
