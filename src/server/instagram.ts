import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { TIER_BY_ID, type RarityId } from "@/lib/shared";
import { COMPILED, matchAnswer, type CompiledQuestion } from "./kb/matcher";
import { syncGenerated } from "./kb/generated";
import { normalize } from "./kb/normalize";
import { scoreAnswer, simulatedCounts, SIMULATED_SIZE, type Pool } from "./scoring";
import { GameError } from "./service";
import { mutate, read } from "./store";

/**
 * Instagram auto-replies. Comments on a post that's linked to a quiz question (admin page) are checked with
 * the game's own answer matcher and answered with the result and its rarity, plus an invite to play.
 *
 * Works with either Meta setup, picked from the token:
 *   - "API setup with Facebook login" (graph.facebook.com): IG_ACCESS_TOKEN is the long-lived Page access token of
 *     the Facebook Page linked to the Instagram account (doesn't expire); IG_APP_SECRET is the app secret
 *     (App settings → Basic).
 *   - "API setup with Instagram login" (graph.instagram.com): a token starting with "IG", refreshed weekly here;
 *     IG_APP_SECRET is the Instagram app secret.
 *   IG_VERIFY_TOKEN  any random string, typed into Meta's webhook setup too
 * Off until all three are set. Replies are queued and spaced out, at most one per comment.
 */
const ENV_TOKEN = process.env.IG_ACCESS_TOKEN ?? "";
const VIA_FACEBOOK = !ENV_TOKEN.startsWith("IG");
const GRAPH = VIA_FACEBOOK ? "https://graph.facebook.com/v23.0" : "https://graph.instagram.com/v23.0";
const APP_SECRET = process.env.IG_APP_SECRET ?? "";
export const VERIFY_TOKEN = process.env.IG_VERIFY_TOKEN ?? "";
export const IG_ENABLED = !!(ENV_TOKEN && APP_SECRET && VERIFY_TOKEN);

const GAP_MS = 4000; // between replies
const MAX_PER_HOUR = 120;
const MAX_QUEUE = 300;
const REMEMBER = 3000; // handled comment ids kept for de-duplication
const LOG_SIZE = 60;

// ---------------- grading ----------------

/** Everyday comment words: a comment containing one of these is chat, not an answer, so it gets no reply. */
const CHAT = new Set(("nice love great good cool fire wow lol lmao haha hahaha omg bro bruh hard easy this that game app what who "
  + "why how when where yes no yeah nah idk me my you your i im its it's the is are was so very too much best worst goat "
  + "follow followed done entered giveaway win thanks thank please pls when link bio site website subscribe subscribed "
  + "first second third answer answers question quiz guess tag tagged friend friends").split(" "));

export type Outcome = "correct" | "wrong" | "skip";
export interface Grade { outcome: Outcome; reason?: string; display?: string; tier?: RarityId; count?: number; reply?: string }

/** Remove @mentions, links, hashtags and emoji; split "Figo, Laudrup & Eto'o" into separate guesses. */
function guesses(comment: string): string[] {
  const clean = comment
    .replace(/@[\w.]+/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/#\w+/g, " ")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, " ")
    .replace(/\s+/g, " ").trim();
  if (!clean || clean.includes("?")) return [];
  return clean.split(/\s*(?:,|;|\/|&|\+|\band\b|\bor\b|\n)\s*/i).map((s) => s.trim()).filter(Boolean).slice(0, 5);
}

/** A guess that matches nothing is only called "wrong" when it looks like a name, never like chat. */
function looksLikeName(s: string): boolean {
  const n = normalize(s);
  const words = n.split(" ").filter(Boolean);
  return words.length >= 1 && words.length <= 4 && n.length >= 3 && n.length <= 40 && /^[a-z .'-]+$/.test(n) && !words.some((w) => CHAT.has(w));
}

function hash(s: string): number { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
const pick = <T,>(list: T[], seed: string) => list[hash(seed) % list.length];

const CTA = [
  "Play today's 7 questions free: link in bio ⚽",
  "Can you go rarer in today's quiz? Link in bio 🔗",
  "7 new questions every day, free: link in bio ⚽",
  "Try today's RABONA, link in bio 🔥",
];
const TIER_LINES: Record<RarityId, string[]> = {
  common: ["{a} is correct ✅ but COMMON ⚪ Loads of people said it. Can you find a rarer one?", "✅ {a}, correct! Sadly it's a COMMON answer ⚪ The rarer, the better..."],
  unusual: ["✅ {a} is correct, and UNUSUAL 🟢 Not bad at all!", "{a}: correct ✅ That's an UNUSUAL pick 🟢"],
  rare: ["🔵 {a}? Correct, and RARE! Nice one 👏", "✅ {a} is right, and RARE 🔵 Good football brain!"],
  very_rare: ["🟣 {a}?! Correct and VERY RARE! That's elite 🔥", "✅ {a}, VERY RARE 🟣 Hardly anyone thought of that!"],
  legendary: ["🟠 {a}! LEGENDARY answer ✅ Almost nobody gets that one 🤯", "✅ {a} is correct and LEGENDARY 🟠 Respect!"],
  one_in_a_million: ["🌟 {a}! ONE IN A MILLION ✅ Nobody else here said it 🤯", "✅ {a}: nobody else gave that answer. ONE IN A MILLION 🌟"],
};
const WRONG = [
  "Hmm, \"{g}\" isn't one of the answers for this one 🙈 Have another go!",
  "Not quite: \"{g}\" isn't on our list for this question 🙈",
  "Not this time: \"{g}\" doesn't count here ❌ Try again!",
];
const SINGLE = ["✅ {a}, correct! Well played 👏", "{a} is right ✅ Football brain confirmed 🧠"];

function poolFor(mediaId: string, q: CompiledQuestion, counts: Record<string, number>): Pool {
  const real = new Map(Object.entries(counts));
  return { real, realTotal: [...real.values()].reduce((a, b) => a + b, 0), sim: simulatedCounts(`ig:${mediaId}`, q), simTotal: SIMULATED_SIZE, simIncluded: true };
}

/**
 * Grade one comment for a question. `counts` are the answers already given on this post (the comment's own
 * answer is counted in when `record` is set, so the next commenter sees it as less rare).
 */
export function grade(q: CompiledQuestion, comment: string, seed: string, counts: Record<string, number> = {}, mediaId = "preview"): Grade {
  const gs = guesses(comment);
  if (!gs.length) return { outcome: "skip", reason: "no answer in the comment" };
  const hits = gs.map((g) => ({ g, m: matchAnswer(q, g) }));
  const right = hits.filter((h) => h.m);
  const cta = pick(CTA, seed + ":cta");
  if (!right.length) {
    const g = gs.find(looksLikeName);
    if (!g || gs.length > 2) return { outcome: "skip", reason: "doesn't look like an answer" };
    const retry = pick([CTA[0], CTA[2], CTA[3]], seed + ":cta"); // "go rarer" only fits a right answer
    return { outcome: "wrong", reply: `${pick(WRONG, seed).replace("{g}", g.slice(0, 40))} ${retry}` };
  }
  // Several names: answer about the rarest correct one.
  const pool = poolFor(mediaId, q, counts);
  const scored = right.map((h) => {
    const n = (counts[h.m!.key] ?? 0) + 1;
    return { h, s: scoreAnswer({ ...pool, real: new Map(pool.real).set(h.m!.key, n), realTotal: pool.realTotal + 1 }, h.m!.key, true) };
  }).sort((a, b) => TIER_BY_ID[b.s.rarity].points - TIER_BY_ID[a.s.rarity].points);
  const best = scored[0], a = best.h.m!.display;
  const line = q.answers.length === 1 ? pick(SINGLE, seed) : pick(TIER_LINES[best.s.rarity], seed);
  const extra = right.length > 1 ? ` (${right.length} correct answers, that was your rarest)` : "";
  return { outcome: "correct", display: a, tier: best.s.rarity, count: right.length, reply: `${line.replace("{a}", a)}${extra} ${cta}` };
}

// ---------------- webhook ----------------

export function validSignature(raw: string, header: string | null): boolean {
  if (!APP_SECRET || !header?.startsWith("sha256=")) return false;
  const want = createHmac("sha256", APP_SECRET).update(raw, "utf8").digest("hex");
  const got = header.slice(7);
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

interface CommentEvent { id: string; text: string; mediaId: string; fromId: string; username: string; parentId?: string; ownerId: string }

/** Pulls comment events out of a webhook delivery (Instagram API with Instagram Login format). */
export function commentEvents(body: unknown): CommentEvent[] {
  const out: CommentEvent[] = [];
  const entries = (body as { entry?: unknown[] })?.entry ?? [];
  for (const e of entries as { id?: string; changes?: { field?: string; value?: Record<string, unknown> }[] }[]) {
    for (const ch of e.changes ?? []) {
      if (ch.field !== "comments" || !ch.value) continue;
      const v = ch.value as { id?: string; text?: string; media?: { id?: string }; from?: { id?: string; username?: string }; parent_id?: string };
      if (!v.id || !v.text || !v.media?.id) continue;
      out.push({ id: v.id, text: v.text, mediaId: v.media.id, fromId: v.from?.id ?? "", username: v.from?.username ?? "", parentId: v.parent_id, ownerId: e.id ?? "" });
    }
  }
  return out;
}

const queue: { commentId: string; message: string }[] = [];
const sentAt: number[] = [];
let draining = false;

async function token(): Promise<string> {
  return (await read((db) => db.instagram.token?.value)) || ENV_TOKEN;
}

let me: { id: string; username: string; pageId: string } | null = null;
/** Our own Instagram account (id + username), to recognise comments and replies we wrote ourselves. */
async function whoAmI(): Promise<{ id: string; username: string; pageId: string }> {
  if (me) return me;
  const t = encodeURIComponent(await token());
  if (VIA_FACEBOOK) {
    // The token belongs to the Facebook Page; the Instagram account hangs off it.
    const res = await fetch(`${GRAPH}/me?fields=id,instagram_business_account{id,username}&access_token=${t}`, { cache: "no-store" });
    if (!res.ok) throw new GameError(502, `Instagram ${res.status}: check that IG_ACCESS_TOKEN is the Page access token.`);
    const d = (await res.json()) as { id?: string; instagram_business_account?: { id?: string; username?: string } };
    if (!d.instagram_business_account?.id) throw new GameError(502, "This Facebook Page has no Instagram professional account linked to it.");
    me = { id: d.instagram_business_account.id, username: (d.instagram_business_account.username ?? "").toLowerCase(), pageId: d.id ?? "" };
  } else {
    const res = await fetch(`${GRAPH}/me?fields=user_id,username&access_token=${t}`, { cache: "no-store" });
    if (!res.ok) throw new GameError(502, `Instagram ${res.status}: check IG_ACCESS_TOKEN.`);
    const d = (await res.json()) as { user_id?: string | number; username?: string };
    me = { id: String(d.user_id ?? ""), username: (d.username ?? "").toLowerCase(), pageId: "" };
  }
  return me;
}

let subscribed = false;
/** With Facebook login, comment webhooks only arrive once the app is subscribed to the linked Page. */
async function ensurePageSubscribed(): Promise<string | null> {
  if (!VIA_FACEBOOK || subscribed) return null;
  const { pageId } = await whoAmI();
  const body = new URLSearchParams({ subscribed_fields: "feed", access_token: await token() });
  const res = await fetch(`${GRAPH}/${pageId}/subscribed_apps`, { method: "POST", body });
  if (!res.ok) return `Couldn't subscribe the app to your Facebook Page (${res.status}). Webhooks may not arrive.`;
  subscribed = true;
  return null;
}

/** True when our account already replied to this comment (e.g. by hand in the Instagram app). */
async function alreadyAnswered(commentId: string): Promise<boolean> {
  const mine = (await whoAmI()).username;
  const res = await fetch(`${GRAPH}/${commentId}/replies?fields=username,from&access_token=${encodeURIComponent(await token())}`, { cache: "no-store" });
  if (!res.ok) return false;
  const d = (await res.json()) as { data?: { username?: string; from?: { username?: string } }[] };
  return (d.data ?? []).some((r) => (r.username ?? r.from?.username ?? "").toLowerCase() === mine);
}

async function sendReply(commentId: string, message: string) {
  const body = new URLSearchParams({ message, access_token: await token() });
  const res = await fetch(`${GRAPH}/${commentId}/replies`, { method: "POST", body });
  if (!res.ok) throw new Error(`Instagram ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function note(commentId: string, outcome: string) {
  await mutate((db) => { const row = db.instagram.log.find((l) => l.commentId === commentId); if (row) { row.outcome = outcome; row.reply = null; } });
}

async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (queue.length) {
      const hourAgo = Date.now() - 3600_000;
      while (sentAt.length && sentAt[0] < hourAgo) sentAt.shift();
      if (sentAt.length >= MAX_PER_HOUR) { await new Promise((r) => setTimeout(r, 60_000)); continue; }
      const job = queue.shift()!;
      try {
        if (await alreadyAnswered(job.commentId)) { await note(job.commentId, "skip: you already replied"); continue; }
        await sendReply(job.commentId, job.message);
        sentAt.push(Date.now());
      } catch (e) {
        console.error("[rabona] instagram reply failed:", (e as Error).message);
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
  } finally {
    draining = false;
  }
}

/** Handles a verified webhook delivery: grade new top-level comments on linked posts and queue replies. */
export async function handleDelivery(body: unknown): Promise<number> {
  await syncGenerated();
  let queued = 0;
  for (const ev of commentEvents(body)) {
    if (ev.parentId || (ev.fromId && ev.fromId === ev.ownerId)) continue; // replies in threads, and our own comments
    if (await enqueue(ev)) queued++;
  }
  if (queued) void drain();
  return queued;
}

/** Grades one comment, records it, and queues the reply. Returns true when a reply was queued. */
async function enqueue(ev: CommentEvent): Promise<boolean> {
  {
    const job = await mutate((db) => {
      const ig = db.instagram;
      if (ig.paused || ig.replied.includes(ev.id)) return null;
      const post = ig.posts[ev.mediaId];
      const q = post?.enabled ? COMPILED.get(post.questionId) : undefined;
      if (!q) return null;
      ig.replied.push(ev.id);
      if (ig.replied.length > REMEMBER) ig.replied.splice(0, ig.replied.length - REMEMBER);
      const counts = (ig.counts[ev.mediaId] ??= {});
      const gr = grade(q, ev.text, ev.id, counts, ev.mediaId);
      if (gr.outcome === "correct") for (const g of guesses(ev.text)) { const m = matchAnswer(q, g); if (m) counts[m.key] = (counts[m.key] ?? 0) + 1; }
      ig.log.unshift({ at: Date.now(), commentId: ev.id, mediaId: ev.mediaId, username: ev.username, comment: ev.text.slice(0, 120), reply: gr.reply ?? null, outcome: gr.reason ? `skip: ${gr.reason}` : gr.outcome });
      ig.log.length = Math.min(ig.log.length, LOG_SIZE);
      return gr.reply ? { commentId: ev.id, message: ev.username ? `@${ev.username} ${gr.reply}` : gr.reply } : null;
    });
    if (job && queue.length < MAX_QUEUE) { queue.push(job); return true; }
    return false;
  }
}

/**
 * Past comments: Instagram only sends new comments to the webhook, so this goes through a post's existing
 * comments and queues replies for the top-level ones that nobody from our account has answered yet.
 */
export async function replyToPast(mediaId: unknown) {
  if (!IG_ENABLED) throw new GameError(503, "Instagram isn't connected yet.");
  if (typeof mediaId !== "string" || !/^\d{5,30}$/.test(mediaId)) throw new GameError(400, "Unknown post.");
  if (!(await read((db) => db.instagram.posts[mediaId]?.enabled))) throw new GameError(400, "Link this post to a question first.");
  await syncGenerated();
  const ours = await whoAmI();
  type C = { id: string; text?: string; username?: string; from?: { id?: string; username?: string }; replies?: { data?: { username?: string; from?: { username?: string } }[] } };
  let url: string | null = `${GRAPH}/${mediaId}/comments?fields=id,text,username,from,replies{username,from}&limit=50&access_token=${encodeURIComponent(await token())}`;
  let seen = 0, answered = 0, queued = 0;
  for (let page = 0; url && page < 10; page++) {
    const res: Response = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new GameError(502, `Couldn't load comments (${res.status}).`);
    const d = (await res.json()) as { data?: C[]; paging?: { next?: string } };
    for (const c of d.data ?? []) {
      seen++;
      const author = (c.username ?? c.from?.username ?? "").toLowerCase();
      if (!c.text || author === ours.username) continue;
      if ((c.replies?.data ?? []).some((r) => (r.username ?? r.from?.username ?? "").toLowerCase() === ours.username)) { answered++; continue; }
      if (await enqueue({ id: c.id, text: c.text, mediaId, fromId: c.from?.id ?? "", username: c.username ?? c.from?.username ?? "", ownerId: ours.id })) queued++;
    }
    url = d.paging?.next ?? null;
  }
  if (queued) void drain();
  return { seen, alreadyAnswered: answered, queued };
}

// ---------------- admin ----------------

export interface IgMedia { id: string; caption: string; permalink: string; thumbnail: string; timestamp: string }

export async function recentMedia(): Promise<IgMedia[]> {
  if (!IG_ENABLED) return [];
  const owner = VIA_FACEBOOK ? (await whoAmI()).id : "me";
  const url = `${GRAPH}/${owner}/media?fields=id,caption,permalink,media_type,media_url,thumbnail_url,timestamp&limit=30&access_token=${encodeURIComponent(await token())}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new GameError(502, `Couldn't load Instagram posts (${res.status}). Check IG_ACCESS_TOKEN.`);
  const data = (await res.json()) as { data?: { id: string; caption?: string; permalink?: string; media_type?: string; media_url?: string; thumbnail_url?: string; timestamp?: string }[] };
  return (data.data ?? []).map((m) => ({
    id: m.id, caption: (m.caption ?? "").slice(0, 160), permalink: m.permalink ?? "",
    thumbnail: m.media_type === "VIDEO" ? m.thumbnail_url ?? "" : m.media_url ?? "", timestamp: m.timestamp ?? "",
  }));
}

export async function adminState() {
  await syncGenerated();
  const ig = await read((db) => db.instagram);
  let media: IgMedia[] = [];
  let mediaError: string | null = null;
  try { media = await recentMedia(); mediaError = await ensurePageSubscribed(); } catch (e) { mediaError = (e as Error).message; }
  return {
    enabled: IG_ENABLED, paused: ig.paused, media, mediaError,
    posts: ig.posts, log: ig.log, queue: queue.length,
    questions: [...COMPILED.values()].map((q) => ({ id: q.id, text: q.text, answers: q.answers.length })).sort((a, b) => a.text.localeCompare(b.text)),
  };
}

export async function linkPost(mediaId: unknown, questionId: unknown, enabled: unknown, caption: unknown, permalink: unknown) {
  if (typeof mediaId !== "string" || !/^\d{5,30}$/.test(mediaId)) throw new GameError(400, "Unknown post.");
  await syncGenerated();
  return mutate((db) => {
    if (!questionId) { delete db.instagram.posts[mediaId]; return { ok: true }; }
    if (typeof questionId !== "string" || !COMPILED.has(questionId)) throw new GameError(400, "Unknown question.");
    const prev = db.instagram.posts[mediaId];
    db.instagram.posts[mediaId] = {
      questionId, enabled: enabled !== false, caption: String(caption ?? prev?.caption ?? "").slice(0, 160),
      permalink: String(permalink ?? prev?.permalink ?? ""), linkedAt: prev?.linkedAt ?? Date.now(),
    };
    if (prev && prev.questionId !== questionId) delete db.instagram.counts[mediaId];
    return { ok: true };
  });
}

export async function setPaused(paused: unknown) {
  return mutate((db) => { db.instagram.paused = !!paused; return { paused: db.instagram.paused }; });
}

export async function previewReply(questionId: unknown, comment: unknown) {
  await syncGenerated();
  const q = typeof questionId === "string" ? COMPILED.get(questionId) : undefined;
  if (!q) throw new GameError(400, "Pick a question.");
  if (typeof comment !== "string" || !comment.trim()) throw new GameError(400, "Type a comment to test.");
  return grade(q, comment.slice(0, 300), comment);
}

/** Long-lived tokens last 60 days; refresh weekly (called by the server's timer). */
export async function refreshTokenIfDue() {
  if (!IG_ENABLED || VIA_FACEBOOK) return; // Page tokens made from a long-lived user token don't expire
  const last = await read((db) => db.instagram.token?.refreshedAt ?? 0);
  if (Date.now() - last < 7 * 86400_000) return;
  const res = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(await token())}`);
  if (!res.ok) { console.error("[rabona] instagram token refresh failed:", res.status); return; }
  const data = (await res.json()) as { access_token?: string };
  if (data.access_token) await mutate((db) => { db.instagram.token = { value: data.access_token!, refreshedAt: Date.now() }; });
}
