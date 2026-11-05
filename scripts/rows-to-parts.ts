// Rollback helper: rebuilds the previous storage layout (table rabona_parts: "k:<section>", "plays:<date>",
// "arcade:<date>") from the current one (rabona_rows), so code from before row storage can run on today's data.
//
// Run:  ROWS_DB_URL='postgres://…' npx tsx scripts/rows-to-parts.ts           (dry run: prints what it would write)
//       ROWS_DB_URL='postgres://…' npx tsx scripts/rows-to-parts.ts --write   (writes rabona_parts)
//
// Stop the app first (or scale it to zero) so nothing is written while you switch. The connection string is
// passed in the environment only; never put it in a file. rabona_rows and rabona_state are only read.
import postgres from "postgres";

const url = process.env.ROWS_DB_URL;
if (!url) { console.error("Set ROWS_DB_URL to the database's connection string."); process.exit(2); }
const write = process.argv.includes("--write");

async function main() {
  const sql = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const rows = await sql<{ key: string; data: unknown }[]>`select key, data from rabona_rows`;
  if (!rows.length) { console.error("rabona_rows is empty: nothing to rebuild."); await sql.end(); process.exit(1); }

  const parts = new Map<string, Record<string, unknown> | unknown>();
  const bucket = (key: string) => { if (!parts.has(key)) parts.set(key, {}); return parts.get(key) as Record<string, unknown>; };
  const day = (prefix: string, key: string) => { const i = key.indexOf(":", prefix.length); return [key.slice(prefix.length, i), key.slice(i + 1)]; };
  bucket("k:players");
  for (const { key, data } of rows) {
    if (key.startsWith("p:")) bucket("k:players")[key.slice(2)] = data;
    else if (key.startsWith("play:")) { const [d, id] = day("play:", key); bucket(`plays:${d}`)[id] = data; }
    else if (key.startsWith("arc:")) { const [d, id] = day("arc:", key); bucket(`arcade:${d}`)[id] = data; }
    else if (key.startsWith("k:")) parts.set(key, data);
  }

  let bytes = 0;
  for (const [key, data] of parts) bytes += JSON.stringify(data).length + key.length;
  console.log(`${rows.length} rows → ${parts.size} parts (${(bytes / 1e6).toFixed(2)} MB)`);
  if (!write) { console.log("Dry run. Add --write to save them to rabona_parts."); await sql.end(); return; }

  await sql.begin(async (tx) => {
    for (const [key, data] of parts) {
      await tx`insert into rabona_parts (key, data, updated_at) values (${key}, (${JSON.stringify(data)}::text)::jsonb, now())
        on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at`;
    }
  });
  console.log(`Wrote ${parts.size} parts to rabona_parts. Parts that exist only in rabona_parts were left as they were.`);
  await sql.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
