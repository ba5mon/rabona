// Run: npx tsx --conditions=react-server scripts/check-r2.ts   (with .env.local loaded: DATABASE_URL = the Neon dev branch)
//
// Checks R2 storage (src/server/r2.ts) against an in-memory fake R2 (scripts/fake-r2.ts): copying from Postgres on
// the first start (Postgres is only read), reloading from R2, one write per save, a failed save, deletes, snapshots.
import "./shim-next";
import { start, objects, counts, setFailPuts, failsLeft } from "./fake-r2";
let failures = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) failures++; };
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x);
const logs = () => [...objects.keys()].filter((k) => k.startsWith("log/")).length;

async function main() {
  const url = await start();
  Object.assign(process.env, { R2_ENDPOINT: url, R2_BUCKET: "rabona-test", R2_ACCESS_KEY_ID: "test", R2_SECRET_ACCESS_KEY: "test" });
  const store = await import("../src/server/store");
  check(store.STORAGE === "r2", `storage is r2 (got ${store.STORAGE})`);

  // Reference: what Postgres holds, loaded the old way in a separate client.
  const postgres = (await import("postgres")).default;
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
  const pgRows = await sql<{ key: string; data: unknown }[]>`select key, data from rabona_rows`;
  const pgBefore = (await sql`select count(*)::int n, max(updated_at) t from rabona_rows`)[0];

  const t0 = Date.now();
  const first = await store.read((db) => canon(db));
  check(store.loadedFrom() === "rabona_rows → r2", `first start copies from Postgres (got ${store.loadedFrom()}, ${Date.now() - t0} ms)`);
  const man = JSON.parse(objects.get("manifest.json")!.toString());
  check(man.rows === pgRows.length, `snapshot has every row: ${man.rows} of ${pgRows.length} (${man.parts} parts)`);

  store.resetMemoryForChecks();
  const second = await store.read((db) => canon(db));
  check(store.loadedFrom() === "r2", `restart loads from R2 (got ${store.loadedFrom()})`);
  check(second === first, `data after reload from R2 is identical (${(first.length / 1e6).toFixed(1)} MB of JSON)`);

  // A change: one log object, and it survives a restart.
  const pid = "r2-check-player";
  const putsBefore = counts.put;
  await store.mutate((db) => { db.players[pid] = { ...(Object.values(db.players)[0] as object), id: pid, name: "R2 Check" } as never; });
  await store.flushNow();
  check(counts.put - putsBefore === 1 && logs() === 1, `a save is one write (writes: ${counts.put - putsBefore}, logs: ${logs()})`);
  await store.flushNow();
  check(counts.put - putsBefore === 1, "a save with no change writes nothing");
  store.resetMemoryForChecks();
  check(await store.read((db) => db.players[pid]?.name === "R2 Check"), "the change is there after a restart");

  // A failed write is retried and nothing is half-saved.
  setFailPuts(3); // every attempt of this save fails
  await store.mutate((db) => { (db.players[pid] as { name: string }).name = "R2 Check 2"; });
  await store.flushNow();
  check(logs() === 1, `a save whose writes all fail leaves nothing behind (logs ${logs()}, fails left ${failsLeft()})`);
  await store.flushNow();
  store.resetMemoryForChecks();
  check(await store.read((db) => db.players[pid]?.name === "R2 Check 2"), "the change from the failed save is written on retry");

  // A deletion survives a restart.
  await store.mutate((db) => { delete db.players[pid]; });
  await store.flushNow();
  store.resetMemoryForChecks();
  check(await store.read((db) => !(pid in db.players)), "a deleted player stays deleted after a restart");
  check(await store.read((db) => canon(db)) === first, "after add + delete the data equals the original");

  // A snapshot replaces the logs.
  (globalThis as { __rabonaR2State?: { lastSnapshotAt: number } }).__rabonaR2State!.lastSnapshotAt = 0;
  await store.mutate((db) => { db.players[pid] = { ...(Object.values(db.players)[0] as object), id: pid, name: "After snap" } as never; });
  await store.flushNow();
  const snaps = new Set([...objects.keys()].filter((k) => k.startsWith("snap/")).map((k) => k.split("/")[1]));
  check(logs() === 0 && snaps.size === 1, `snapshot replaced the logs and the old snapshot (logs ${logs()}, snapshots ${snaps.size})`);
  await store.mutate((db) => { delete db.players[pid]; });
  await store.flushNow();
  store.resetMemoryForChecks();
  check(await store.read((db) => canon(db)) === first, "reload after snapshot + later save is correct");

  check(await store.storageWritable(), "health check passes");
  const pgAfter = (await sql`select count(*)::int n, max(updated_at) t from rabona_rows`)[0];
  check(pgAfter.n === pgBefore.n && +pgAfter.t === +pgBefore.t, "Postgres was not written");
  const bytes = [...objects.values()].reduce((n, b) => n + b.length, 0);
  console.log(`bucket: ${objects.size} objects, ${(bytes / 1e6).toFixed(2)} MB; requests: ${JSON.stringify(counts)}`);
  await sql.end();
  console.log(failures ? `${failures} FAILED` : "all passed");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
