import "server-only";
import { randomInt } from "crypto";
import type { VoucherInfo } from "@/lib/shared";
import { isActive, voucherActive } from "./access";
import { GameError } from "./service";
import { mutate, read, type VoucherRec } from "./store";

/**
 * Voucher codes for free RABONA Unlimited time, with no billing: an admin creates codes at /admin/vouchers, a
 * signed-in player redeems one on the Unlimited page and has Unlimited (and the VIP badge) until the end date,
 * when it simply stops. Each code works once, for one player, ever.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I: easy to read out and type
const DAY = 86_400_000;
const MAX_ATTEMPTS = 8; // wrong codes per player per window, so codes can't be guessed
const WINDOW_MS = 15 * 60_000;

const newCode = () => `RAB-${Array.from({ length: 8 }, (_, i) => (i === 4 ? "-" : "") + ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
/** "rab 7k2q m9xd" → "RAB-7K2Q-M9XD", so codes work however they're typed. */
export function normalizeCode(raw: unknown): string {
  const s = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = s.startsWith("RAB") ? s.slice(3) : s;
  return body.length === 8 ? `RAB-${body.slice(0, 4)}-${body.slice(4)}` : s;
}

export async function createVouchers(by: string, opts: { count?: unknown; days?: unknown; expiresAt?: unknown; note?: unknown }) {
  const count = Math.floor(Number(opts.count ?? 1));
  const days = Math.floor(Number(opts.days ?? 30));
  if (!(count >= 1 && count <= 200)) throw new GameError(400, "Create between 1 and 200 codes at a time.");
  if (!(days >= 1 && days <= 730)) throw new GameError(400, "A voucher gives between 1 and 730 days.");
  const expiresAt = opts.expiresAt ? Date.parse(String(opts.expiresAt)) : null;
  if (expiresAt !== null && !(expiresAt > Date.now())) throw new GameError(400, "The expiry date must be in the future.");
  const note = typeof opts.note === "string" ? opts.note.trim().slice(0, 80) : "";
  return mutate((db) => {
    const made: VoucherRec[] = [];
    while (made.length < count) {
      const code = newCode();
      if (db.vouchers[code]) continue;
      const rec: VoucherRec = { code, days, createdAt: Date.now(), createdBy: by, note, expiresAt, revokedAt: null, redeemedBy: null, redeemedAt: null };
      db.vouchers[code] = rec;
      made.push(rec);
    }
    return made;
  });
}

export async function listVouchers() {
  return read((db) =>
    Object.values(db.vouchers)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((v) => ({ ...v, redeemedByName: v.redeemedBy ? db.players[v.redeemedBy]?.name ?? "(deleted player)" : null })),
  );
}

/** Revoke an unused code, so it can no longer be redeemed. Time already granted by a redeemed code is kept. */
export async function revokeVoucher(code: unknown) {
  const c = normalizeCode(code);
  return mutate((db) => {
    const v = db.vouchers[c];
    if (!v) throw new GameError(404, "No such code.");
    if (v.redeemedBy) throw new GameError(409, "This code has already been used, so it can't be revoked.");
    v.revokedAt ??= Date.now();
    return v;
  });
}

const attempts = ((globalThis as { __rabonaVoucherTries?: Map<string, number[]> }).__rabonaVoucherTries ??= new Map());

/** Redeem a code for this (signed-in) player. Each code works once, ever. Extra vouchers add to the time left. */
export async function redeemVoucher(playerId: string, raw: unknown): Promise<VoucherInfo> {
  const now = Date.now();
  const recent = (attempts.get(playerId) ?? []).filter((t: number) => now - t < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) throw new GameError(429, "Too many wrong codes. Try again in 15 minutes.");
  const code = normalizeCode(raw);
  const fail = (status: number, msg: string): never => {
    recent.push(now);
    attempts.set(playerId, recent);
    throw new GameError(status, msg);
  };
  return mutate((db) => {
    const p = db.players[playerId];
    const v = db.vouchers[code];
    if (!p) throw new GameError(404, "Player not found.");
    if (!v) return fail(404, "That code doesn't exist. Check it and try again.");
    if (v.redeemedBy) return fail(409, v.redeemedBy === playerId ? "You've already used this code." : "This code has already been used.");
    if (v.revokedAt) return fail(410, "This code is no longer valid.");
    if (v.expiresAt !== null && v.expiresAt < now) return fail(410, "This code has expired.");
    if (p.lifetime) throw new GameError(409, "You already have lifetime Unlimited with your Founder's Pass. Give this code to a friend!");
    if (isActive(p.subscription) && !p.subscription!.test) {
      // Paid Unlimited already: keep the code unused, for later or for a friend.
      throw new GameError(409, "You already have Unlimited through your subscription. Keep this code for later or give it to a friend.");
    }
    // A second voucher adds to the time that's left.
    const from = voucherActive(p.voucher) ? p.voucher!.until : now;
    p.voucher = { code, until: from + v.days * DAY, redeemedAt: now };
    v.redeemedBy = playerId;
    v.redeemedAt = now;
    return { until: new Date(p.voucher.until).toISOString(), days: v.days };
  });
}
