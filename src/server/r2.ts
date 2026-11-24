import "server-only";
import { AwsClient } from "aws4fetch";
import { gzip, gunzip } from "node:zlib";
import { promisify } from "node:util";
import { randomBytes } from "node:crypto";
import { makeInterner } from "./intern";

/**
 * Rabona's data in a Cloudflare R2 bucket (through R2's S3 API), laid out so it stays inside R2's free monthly
 * allowance (1 million writes, 10 million reads, 10 GB):
 *
 *   manifest.json            which snapshot is current: { snapshot, parts, after }
 *   snap/<id>/<n>.json.gz    a full copy of every row, in parts of a few MB ({ key: data, ... })
 *   log/<seq>.json.gz        one per save, after that snapshot: { set: { key: data }, del: [key] }
 *
 * A save is a single PUT of one log object, so it either lands whole or not at all. Every 6 hours (or once the
 * log has grown) a new snapshot is written (only every few hours: a snapshot is ~10 MB gzipped, and Render counts the
 * bytes the server sends out), the manifest is switched to it in one PUT, and the old snapshot
 * and log objects are deleted (deletes are free). Loading reads the manifest, the snapshot parts and the log
 * objects written after it, in order. Log names sort by time, so later saves win.
 */

const gz = promisify(gzip), gunz = promisify(gunzip);

export const R2_CONFIGURED = !!(process.env.R2_BUCKET && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY &&
  (process.env.R2_ACCOUNT_ID || process.env.R2_ENDPOINT));

type R2 = { aws: AwsClient; base: string };
const G = globalThis as { __rabonaR2?: R2 };
function r2(): R2 {
  if (!G.__rabonaR2) {
    // Buckets created in a jurisdiction (R2_JURISDICTION=eu) have their own address: <account>.eu.r2.cloudflarestorage.com.
    const jur = process.env.R2_JURISDICTION ? `.${process.env.R2_JURISDICTION}` : "";
    const endpoint = (process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}${jur}.r2.cloudflarestorage.com`).replace(/\/+$/, "");
    G.__rabonaR2 = {
      aws: new AwsClient({ accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto", retries: 0 }) /* call() retries */,
      base: `${endpoint}/${process.env.R2_BUCKET}`,
    };
  }
  return G.__rabonaR2;
}

const enc = (key: string) => key.split("/").map(encodeURIComponent).join("/");

async function call(method: string, key: string, body?: Uint8Array, query = ""): Promise<Response> {
  const { aws, base } = r2();
  const url = `${base}/${enc(key)}${query}`;
  for (let attempt = 0; ; attempt++) {
    // Content-Length is set explicitly: inside Next.js, fetch is wrapped and would otherwise send the body chunked,
    // which R2 refuses (411 MissingContentLength). no-store keeps Next's fetch cache out of it.
    const res = await aws.fetch(url, {
      method, body: body as BodyInit | undefined, cache: "no-store",
      headers: body ? { "content-type": "application/octet-stream", "content-length": String(body.byteLength) } : undefined,
    });
    if (res.status < 500 || attempt >= 2) return res;
    await res.arrayBuffer().catch(() => {});
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
}

async function ok(res: Response, what: string) {
  if (res.ok) return res;
  const text = await res.text().catch(() => "");
  throw new Error(`R2 ${what} failed: ${res.status} ${text.slice(0, 200)}`);
}

async function putJson(key: string, value: unknown) {
  const body = key.endsWith(".gz") ? new Uint8Array(await gz(Buffer.from(typeof value === "string" ? value : JSON.stringify(value)))) : Buffer.from(JSON.stringify(value));
  await ok(await call("PUT", key, body), `write ${key}`);
}

/** `intern`: from makeInterner(), to share repeated strings across everything one load reads. */
async function getJson<T>(key: string, intern?: <V>(v: V) => V): Promise<T | null> {
  const res = await call("GET", key);
  if (res.status === 404) { await res.arrayBuffer().catch(() => {}); return null; }
  await ok(res, `read ${key}`);
  let buf = Buffer.from(await res.arrayBuffer());
  if (key.endsWith(".gz")) buf = await gunz(buf);
  const value = JSON.parse(buf.toString("utf8")) as T;
  return intern ? intern(value) : value;
}

async function list(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token = "";
  for (;;) {
    const q = `?list-type=2&prefix=${encodeURIComponent(prefix)}${token ? `&continuation-token=${encodeURIComponent(token)}` : ""}`;
    const res = await ok(await call("GET", "", undefined, q), `list ${prefix}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(unxml(m[1]));
    const next = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml) || !next) break;
    token = unxml(next[1]);
  }
  return keys.sort();
}
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

async function remove(keys: string[]) {
  // One DELETE per object: deletes are free on R2, and this avoids the batch API's Content-MD5 requirement.
  for (let i = 0; i < keys.length; i += 16) {
    await Promise.all(keys.slice(i, i + 16).map(async (k) => {
      const res = await call("DELETE", k);
      await res.arrayBuffer().catch(() => {});
      if (!res.ok && res.status !== 404) throw new Error(`R2 delete ${k} failed: ${res.status}`);
    }));
  }
}

type Manifest = { snapshot: string; parts: number; after: string; rows: number; at: string };
type LogEntry = { set: Record<string, unknown>; del: string[] };

/** Snapshot, then log names, each sortable by time: 2026-11-22T10-31-05.123Z-<random>. */
const stamp = () => `${new Date().toISOString().replace(/:/g, "-")}-${randomBytes(3).toString("hex")}`;

/** Every row in the bucket (snapshot plus later saves), or null when the bucket has no data yet. */
export async function r2LoadRows(): Promise<Map<string, unknown> | null> {
  const man = await getJson<Manifest>("manifest.json");
  if (!man) return null;
  const rows = new Map<string, unknown>();
  // One part at a time, with repeated strings shared: memory is tight (512 MB), and holding every part's text and
  // parsed copy at once on top of the rows made start-up the most memory-hungry moment.
  const intern = makeInterner();
  for (let n = 0; n < man.parts; n++) {
    const p = await getJson<Record<string, unknown>>(`snap/${man.snapshot}/${n}.json.gz`, intern);
    if (!p) throw new Error(`R2 snapshot ${man.snapshot} is missing part ${n}`);
    for (const [k, v] of Object.entries(p)) rows.set(k, v);
  }
  // Log objects are small: fetched 32 at a time, applied in order (later saves win).
  const logs = (await list("log/")).filter((k) => k.slice(4) > man.after);
  for (let i = 0; i < logs.length; i += 32) {
    const entries = await Promise.all(logs.slice(i, i + 32).map((k) => getJson<LogEntry>(k, intern)));
    for (const e of entries) {
      if (!e) continue;
      for (const [k, v] of Object.entries(e.set)) rows.set(k, v);
      for (const k of e.del) rows.delete(k);
    }
  }
  R2S.logsSinceSnapshot = logs.length;
  R2S.logBytes = 0;
  R2S.lastSnapshotAt = Date.parse(man.at) || Date.now();
  return rows;
}

const R2S = ((globalThis as { __rabonaR2State?: { logsSinceSnapshot: number; logBytes: number; lastSnapshotAt: number } }).__rabonaR2State ??=
  { logsSinceSnapshot: 0, logBytes: 0, lastSnapshotAt: Date.now() });

/** Save one batch of changes (rows given as JSON text) as a single log object. */
export async function r2WriteLog(changed: { key: string; json: string }[], gone: string[]) {
  if (!changed.length && !gone.length) return;
  const body = `{"set":{${changed.map((c) => `${JSON.stringify(c.key)}:${c.json}`).join(",")}},"del":${JSON.stringify(gone)}}`;
  await putJson(`log/${stamp()}.json.gz`, body);
  R2S.logsSinceSnapshot++;
  R2S.logBytes += body.length;
}

/** True when it's time for a fresh snapshot: every 6 hours, or sooner once many or large saves have piled up. */
export function r2SnapshotDue(): boolean {
  return R2S.logsSinceSnapshot >= 1500 || R2S.logBytes >= 60e6 || (R2S.logsSinceSnapshot > 0 && Date.now() - R2S.lastSnapshotAt >= 6 * 3600_000);
}

const PART_BYTES = 2e6; // JSON per snapshot part before gzip (small parts keep the snapshot's memory peak low)

/**
 * Write a full snapshot of `rows` (key → JSON text, produced by the caller in slices so requests aren't held up),
 * switch the manifest to it, then delete the previous snapshot and the log objects it replaces.
 * `after` is taken before the rows are read: a save that lands while the snapshot is written sorts after it and
 * is kept (applying it again on load is harmless).
 */
export async function r2WriteSnapshot(rows: AsyncIterable<[string, string]>): Promise<{ rows: number; parts: number }> {
  const after = stamp();
  const id = after;
  let part: string[] = [], size = 0, n = 0, count = 0;
  const flushPart = async () => {
    await putJson(`snap/${id}/${n}.json.gz`, `{${part.join(",")}}`);
    n++; part = []; size = 0;
  };
  for await (const [key, json] of rows) {
    const entry = `${JSON.stringify(key)}:${json}`;
    part.push(entry); size += entry.length; count++;
    if (size >= PART_BYTES) await flushPart();
  }
  if (part.length || n === 0) await flushPart();
  await putJson("manifest.json", { snapshot: id, parts: n, after, rows: count, at: new Date().toISOString() } satisfies Manifest);
  R2S.logsSinceSnapshot = 0; R2S.logBytes = 0; R2S.lastSnapshotAt = Date.now();
  // Clean up: logs from before this snapshot started, and every other snapshot. A failure here only leaves
  // extra objects behind; the next snapshot removes them.
  try {
    const stale = [...(await list("log/")).filter((k) => k.slice(4) < after), ...(await list("snap/")).filter((k) => !k.startsWith(`snap/${id}/`))];
    await remove(stale);
  } catch (e) {
    console.warn("[rabona] R2 clean-up after snapshot failed (will retry next time):", (e as Error).message);
  }
  return { rows: count, parts: n };
}

/** For the health check: one cheap read (a HEAD counts as a read, not a write). */
export async function r2Reachable(): Promise<boolean> {
  const res = await call("HEAD", "manifest.json");
  return res.ok || res.status === 404;
}
