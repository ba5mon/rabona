// Run: CHECK_DB_URL='postgres://…' npx tsx --conditions=react-server scripts/check-store.ts
//
// Checks row storage (src/server/store.ts) against a Neon BRANCH COPY of production, never production itself:
//  1. converting rabona_parts to rabona_rows keeps every player, game and section exactly as it was;
//  2. a new visitor, a daily answer and an Unlimited answer each write one small row;
//  3. deleting an account deletes its rows and moves its games to an anonymous id;
//  4. a save with no change writes nothing, rabona_parts and rabona_state are never written, and the rows in the
//     database always match the data in memory.
// It writes test rows to the branch it is given, so only point it at a throwaway branch copy.
import postgres from "postgres";

const url = process.env.CHECK_DB_URL;
if (!url) { console.error("Set CHECK_DB_URL to a Neon branch copy's connection string."); process.exit(2); }
process.env.DATABASE_URL = url; // read by store.ts when it is imported below

let failures = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) failures++; };
/** JSON with sorted keys, so Postgres jsonb key order doesn't matter. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x);
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

async function main() {
  const sql = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const [{ exists }] = await sql<{ exists: boolean }[]>`select to_regclass('rabona_rows') is not null as exists`;
  if (exists && (await sql`select 1 from rabona_rows limit 1`).length) {
    console.error("rabona_rows already has data here: use a fresh branch copy, so the conversion is tested too.");
    process.exit(2);
  }
  const fingerprint = async (table: string) => (await sql.unsafe(`select count(*)::int as n, coalesce(md5(string_agg(md5(data::text), '' order by ${table === "rabona_state" ? "id" : "key"})), '') as h, max(updated_at) as t from ${table}`))[0];
  const partsBefore = await fingerprint("rabona_parts");
  const stateBefore = await fingerprint("rabona_state");

  // The old layout, rebuilt here independently of store.ts.
  const parts = await sql<{ key: string; data: Record<string, unknown> }[]>`select key, data from rabona_parts`;
  const expected: Record<string, unknown> & { players: Record<string, unknown>; plays: Record<string, Record<string, unknown>>; arcade: Record<string, Record<string, unknown>> } = { players: {}, plays: {}, arcade: {} };
  for (const { key, data } of parts) {
    if (key.startsWith("plays:")) expected.plays[key.slice(6)] = data;
    else if (key.startsWith("arcade:")) expected.arcade[key.slice(7)] = data;
    else if (key.startsWith("k:")) expected[key.slice(2)] = data;
  }
  const today = new Date().toISOString().slice(0, 10);
  const oldTodayBytes = JSON.stringify(expected.plays[today] ?? {}).length;
  const oldPlayersBytes = JSON.stringify(expected.players).length;

  const { read, mutate, flushNow, lastSaveStats } = await import("../src/server/store");
  const { deleteAccount } = await import("../src/server/service");

  // 1. Conversion.
  const t0 = Date.now();
  const mem = await read((db) => db);
  const conv = lastSaveStats();
  console.log(`  converted in ${Date.now() - t0} ms: ${conv.rows} rows, ${(conv.bytes / 1e6).toFixed(2)} MB`);
  const pick = (db: Record<string, unknown>) => Object.fromEntries(Object.keys(expected).map((k) => [k, db[k] ?? null]));
  check(canon(pick(mem as unknown as Record<string, unknown>)) === canon(expected), "data in memory after conversion matches rabona_parts exactly");

  /** Rebuild the document from rabona_rows (independently of store.ts) and compare it with memory. */
  async function rowsMatchMemory(label: string) {
    const rows = await sql<{ key: string; data: unknown }[]>`select key, data from rabona_rows`;
    const fromRows: Record<string, unknown> & { players: Record<string, unknown>; plays: Record<string, Record<string, unknown>>; arcade: Record<string, Record<string, unknown>> } = { players: {}, plays: {}, arcade: {} };
    const split = (p: string, k: string) => { const i = k.indexOf(":", p.length); return [k.slice(p.length, i), k.slice(i + 1)]; };
    for (const { key, data } of rows) {
      if (key.startsWith("p:")) fromRows.players[key.slice(2)] = data;
      else if (key.startsWith("play:")) { const [d, id] = split("play:", key); (fromRows.plays[d] ??= {})[id] = data; }
      else if (key.startsWith("arc:")) { const [d, id] = split("arc:", key); (fromRows.arcade[d] ??= {})[id] = data; }
      else if (key.startsWith("k:")) fromRows[key.slice(2)] = data;
    }
    const now = await read((db) => JSON.parse(JSON.stringify(db)) as Record<string, unknown> & { plays: Record<string, Record<string, unknown>>; arcade: Record<string, Record<string, unknown>> });
    // Days with no games have no rows; compare only days that have some.
    for (const k of ["plays", "arcade"] as const) for (const d of Object.keys(now[k] ?? {})) if (!Object.keys(now[k][d]).length) delete now[k][d];
    check(canon(fromRows) === canon(now), `rows in the database match memory (${label})`);
  }
  // The first save after start-up also stores sections that load() filled in (collections added in later versions).
  await mutate(() => {});
  await flushNow();
  await rowsMatchMemory("after conversion");

  const ID = "00000000-0000-4000-8000-c0ffee000001";
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);

  // 2a. A new visitor.
  await mutate((db) => { db.players[ID] = { id: ID, name: "Fan TEST", avatar: "0", friendCode: "TEST01", friends: [], createdAt: Date.now() }; });
  await flushNow();
  let st = lastSaveStats();
  check(st.rows === 1 && st.deleted === 0, `new visitor: ${st.rows} row, ${kb(st.bytes)} (old layout re-sent the players section, ${kb(oldPlayersBytes)})`);

  // 2b. A daily answer (a game for today, then one more answer).
  await mutate((db) => {
    (db.plays[today] ??= {})[ID] = { playerId: ID, date: today, answers: [], startedAt: Date.now() } as never;
    (db.plays[yesterday] ??= {})[ID] = { playerId: ID, date: yesterday, answers: [], startedAt: Date.now() - 86400_000 } as never;
  });
  await flushNow();
  await mutate((db) => { (db.plays[today][ID] as unknown as { answers: unknown[] }).answers.push(null); });
  await flushNow();
  st = lastSaveStats();
  check(st.rows === 1 && st.deleted === 0, `daily answer: ${st.rows} row, ${kb(st.bytes)} (old layout re-sent today's games, ${kb(oldTodayBytes)})`);

  // 2c. An Unlimited answer changes the player record.
  await mutate((db) => { db.players[ID].nameChosen = true; });
  await flushNow();
  st = lastSaveStats();
  check(st.rows === 1 && st.deleted === 0, `player change: ${st.rows} row, ${kb(st.bytes)}`);

  // 2d. Changes made while a save is comparing rows (it pauses for other requests) are saved too.
  const ids = await read((db) => Object.keys(db.players).slice(0, 2));
  await mutate((db) => { db.players[ids[0]].name += " "; });
  const saving = flushNow();
  for (let i = 0; i < 5; i++) await new Promise<void>((r) => setImmediate(r)); // the save is now part-way through
  await mutate((db) => { db.players[ids[1]].name += " "; db.players[ids[0]].name += " "; });
  await saving;
  await flushNow();
  await rowsMatchMemory("after changes made during a save");
  await mutate((db) => { for (const id of ids) db.players[id].name = db.players[id].name.trimEnd(); });
  await flushNow();

  // 4. Nothing changed.
  await mutate(() => {});
  await flushNow();
  st = lastSaveStats();
  check(st.rows === 0 && st.deleted === 0, "a save with no change writes nothing");

  // 3. Deleting the account (yesterday's game is a past day, marked by deleteAccount with touchPlayDays).
  await deleteAccount(ID, "DELETE");
  await flushNow();
  st = lastSaveStats();
  const left = await sql`select key from rabona_rows where key like ${"%" + ID}`;
  check(left.length === 0, "deleted account: no rows with its id are left");
  check(st.deleted === 3 && st.rows === 2, `deleted account: ${st.deleted} rows deleted (player, 2 games), ${st.rows} written (its 2 games under an anonymous id)`);
  await rowsMatchMemory("after the test changes");

  const partsAfter = await fingerprint("rabona_parts");
  const stateAfter = await fingerprint("rabona_state");
  check(canon(partsAfter) === canon(partsBefore), "rabona_parts was not written");
  check(canon(stateAfter) === canon(stateBefore), "rabona_state was not written");

  // 5. Restarts. A normal restart loads the rows.
  const { resetMemoryForChecks, loadedFrom } = await import("../src/server/store");
  resetMemoryForChecks();
  await read(() => null);
  check(loadedFrom() === "rabona_rows", `restart: loaded from rabona_rows (got ${loadedFrom()})`);

  // A failed deploy: the old version keeps running and saves to rabona_parts after the conversion. Simulated by
  // writing one part the way the old version did (on this branch copy only).
  const MARK = "__check_store_failed_deploy";
  await sql`update rabona_parts set data = data || ${sql.json({ [MARK]: 1 })}::jsonb, updated_at = now() where key = 'k:tierOverrides'`;
  await sql`insert into rabona_rows (key, data, updated_at) values ('p:00000000-0000-4000-8000-c0ffee0000ff', '{"stale":true}'::jsonb, now() - interval '1 hour')
    on conflict (key) do nothing`; // a row only the failed deploy wrote; it must go
  resetMemoryForChecks();
  const again = await read((db) => db);
  check(loadedFrom() === "rabona_parts (again)", `after a failed deploy: rabona_parts converted again (got ${loadedFrom()})`);
  check((again.tierOverrides as Record<string, unknown>)[MARK] === 1, "after a failed deploy: the old version's newer save is in memory");
  const stale = await sql`select 1 from rabona_rows where key = 'p:00000000-0000-4000-8000-c0ffee0000ff'`;
  check(stale.length === 0, "after a failed deploy: rows that only the failed deploy wrote are removed");
  const st2 = lastSaveStats();
  const partsNow = await sql<{ key: string; data: Record<string, unknown> }[]>`select key, data from rabona_parts`;
  const expected2: Record<string, unknown> & { players: Record<string, unknown>; plays: Record<string, Record<string, unknown>>; arcade: Record<string, Record<string, unknown>> } = { players: {}, plays: {}, arcade: {} };
  for (const { key, data } of partsNow) {
    if (key.startsWith("plays:")) expected2.plays[key.slice(6)] = data;
    else if (key.startsWith("arcade:")) expected2.arcade[key.slice(7)] = data;
    else if (key.startsWith("k:")) expected2[key.slice(2)] = data;
  }
  const pick2 = (db: Record<string, unknown>) => Object.fromEntries(Object.keys(expected2).map((k) => [k, db[k] ?? null]));
  check(canon(pick2(again as unknown as Record<string, unknown>)) === canon(expected2), `after a failed deploy: memory matches rabona_parts exactly (${st2.rows} rows rewritten)`);
  await mutate(() => {});
  await flushNow();
  await rowsMatchMemory("after converting again");

  // And the restart after that loads the rows again (no loop).
  resetMemoryForChecks();
  await read(() => null);
  check(loadedFrom() === "rabona_rows", `restart after converting again: loaded from rabona_rows (got ${loadedFrom()})`);

  await sql.end();
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
