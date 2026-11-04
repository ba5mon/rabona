import "server-only";
import { createHash } from "crypto";
import webpush from "web-push";
import { dateKey } from "./daily";
import { completedDates, GameError, streaks } from "./service";
import { mutate, read, type PushSubRec } from "./store";

/**
 * Daily reminders over Web Push (Android, desktop, and iPhone once RABONA is on the home screen).
 * Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (`npx web-push generate-vapid-keys`); off without them.
 * A timer in the server process (src/instrumentation.ts) calls sendDueReminders() every few minutes;
 * each subscription gets at most one reminder per local day, at its chosen local hour, and only when
 * that player hasn't finished today's seven yet.
 */
const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY ?? "";
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY ?? "";
const SUBJECT = process.env.VAPID_SUBJECT || `mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@playrabona.app"}`;
export const PUSH_ENABLED = !!(PUBLIC_KEY && PRIVATE_KEY);
export const PUSH_PUBLIC_KEY = PUBLIC_KEY;
export const REMINDER_HOURS = [8, 12, 18, 21] as const;
const DEFAULT_HOUR = 18;
const MAX_FAILURES = 3;

if (PUSH_ENABLED) webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);

const keyOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 32);

function validZone(tz: unknown): string {
  if (typeof tz !== "string" || tz.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** Local date ("2026-11-04") and hour in a time zone. */
function localNow(timeZone: string, now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

type IncomingSub = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

export async function pushStatus(playerId: string, endpoint?: string | null) {
  const mine = await read((db) => Object.values(db.pushSubs).filter((s) => s.playerId === playerId));
  const here = endpoint ? mine.find((s) => s.endpoint === endpoint) : undefined;
  return { enabled: PUSH_ENABLED, publicKey: PUSH_PUBLIC_KEY, hours: REMINDER_HOURS, subscribed: !!here, hour: here?.hour ?? DEFAULT_HOUR };
}

export async function subscribe(playerId: string, sub: IncomingSub, timeZone: unknown, hour: unknown) {
  if (!PUSH_ENABLED) throw new GameError(503, "Reminders aren't switched on yet.");
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth) throw new GameError(400, "That notification subscription looks invalid.");
  const h = Number(hour);
  const chosen = (REMINDER_HOURS as readonly number[]).includes(h) ? h : DEFAULT_HOUR;
  return mutate((db) => {
    const k = keyOf(endpoint);
    const prev = db.pushSubs[k];
    const rec: PushSubRec = {
      playerId, endpoint, keys: { p256dh, auth }, timeZone: validZone(timeZone), hour: chosen,
      createdAt: prev?.createdAt ?? Date.now(),
      // Don't fire straight away for a time that has already passed today.
      lastSentDate: prev?.lastSentDate ?? (localNow(validZone(timeZone)).hour >= chosen ? localNow(validZone(timeZone)).date : null),
      failures: 0,
    };
    db.pushSubs[k] = rec;
    return { subscribed: true, hour: chosen };
  });
}

export async function unsubscribe(playerId: string, endpoint: unknown) {
  if (typeof endpoint !== "string") return { subscribed: false };
  return mutate((db) => {
    const k = keyOf(endpoint);
    if (db.pushSubs[k]?.playerId === playerId) delete db.pushSubs[k];
    return { subscribed: false };
  });
}

/** Sends one notification; drops subscriptions the browser has revoked (404/410) or that keep failing. */
async function deliver(k: string, sub: PushSubRec, payload: object): Promise<boolean> {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "normal" });
    if (sub.failures) await mutate((db) => { if (db.pushSubs[k]) db.pushSubs[k].failures = 0; });
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    await mutate((db) => {
      const cur = db.pushSubs[k];
      if (!cur) return;
      cur.failures += 1;
      if (status === 404 || status === 410 || cur.failures >= MAX_FAILURES) delete db.pushSubs[k];
    });
    if (status !== 404 && status !== 410) console.error("[rabona] push failed:", status, (e as Error).message);
    return false;
  }
}

/** "Send a test" from the Player page: every device of this player that opted in. */
export async function sendTest(playerId: string) {
  if (!PUSH_ENABLED) throw new GameError(503, "Reminders aren't switched on yet.");
  const subs = await read((db) => Object.entries(db.pushSubs).filter(([, s]) => s.playerId === playerId));
  if (!subs.length) throw new GameError(404, "Turn on reminders on this device first.");
  let sent = 0;
  for (const [k, s] of subs) if (await deliver(k, s, { title: "RABONA", body: "Reminders are on ⚽ See you at kick-off.", url: "/", tag: "rabona-test" })) sent++;
  return { sent };
}

let running = false;

/** Called every few minutes by the server. Returns how many reminders went out. */
export async function sendDueReminders(now = Date.now()): Promise<number> {
  if (!PUSH_ENABLED || running) return 0;
  running = true;
  try {
    const today = dateKey(now);
    // Look first without changing anything, so an idle check doesn't trigger a database write.
    const anyDue = await read((db) => Object.values(db.pushSubs).some((sub) => {
      const local = localNow(sub.timeZone, now);
      return local.hour >= sub.hour && sub.lastSentDate !== local.date;
    }));
    if (!anyDue) return 0;
    // Pick the due ones and mark them sent in one step, so a slow send can't cause a second reminder.
    const due = await mutate((db) => {
      const out: { k: string; sub: PushSubRec; streak: number }[] = [];
      for (const [k, sub] of Object.entries(db.pushSubs)) {
        const local = localNow(sub.timeZone, now);
        if (local.hour < sub.hour || sub.lastSentDate === local.date) continue;
        sub.lastSentDate = local.date;
        if (!db.players[sub.playerId]) { delete db.pushSubs[k]; continue; }
        if (db.plays[today]?.[sub.playerId]?.finishedAt) continue; // already played today's seven
        const streak = streaks(completedDates(db, sub.playerId), today).current;
        out.push({ k, sub: { ...sub }, streak });
      }
      return out;
    });
    let sent = 0;
    for (const { k, sub, streak } of due) {
      const body = streak >= 2
        ? `🔥 Your ${streak}-day streak is on the line. Today's seven are waiting.`
        : "Today's seven are live ⚽ Can you name the one nobody else will?";
      if (await deliver(k, sub, { title: "RABONA", body, url: "/play", tag: "rabona-daily" })) sent++;
    }
    if (sent) console.log(`[rabona] sent ${sent} daily reminder(s)`);
    return sent;
  } finally {
    running = false;
  }
}
