/**
 * Wikipedia readership, the familiarity data behind fixed rarity tiers (tiers.ts). Shared by the bank's
 * measuring script (scripts/familiarity.ts) and the Wikidata harvest, which measures new questions itself.
 */

const UA = "RABONA-familiarity/1.0 (https://github.com/ba5mon/rabona; football quiz question bank)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The last 12 complete months, as the pageviews API's yyyymmdd00 bounds. */
export function monthRange(now = new Date()): [string, string] {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)); // last day of the previous month
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const f = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  return [`${f(start)}00`, `${f(end)}00`];
}

const median = (xs: number[]) => {
  const v = [...xs].sort((x, y) => x - y), mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
};

/**
 * Typical yearly views of an English Wikipedia article: the median month × 12. A median ignores one-off spikes
 * (a death, a transfer saga, a viral moment). An article renamed during the year only collects views under its
 * new title from the move on, so the median of the last three months counts too, when higher. 0 = no data.
 */
export async function yearlyViews(title: string, range: [string, string] = monthRange(), tries = 4): Promise<number> {
  const t = encodeURIComponent(title.replace(/ /g, "_"));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/monthly/${range[0]}/${range[1]}`;
  for (let i = 0; ; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (res?.status === 404) return 0;
    if (res?.ok) {
      const months = ((await res.json()) as { items?: { views: number }[] }).items?.map((x) => x.views) ?? [];
      return months.length ? Math.round(Math.max(median(months), median(months.slice(-3))) * 12) : 0;
    }
    if (i >= tries) throw new Error(`Wikipedia pageviews didn't respond for "${title}".`);
    await sleep(1500 * 2 ** i);
  }
}

/** Views for many titles, a few requests at a time. Titles that fail are left out. */
export async function viewsFor(titles: string[], concurrency = 4): Promise<Map<string, number>> {
  const range = monthRange();
  const out = new Map<string, number>();
  const queue = [...new Set(titles)];
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      for (let t = queue.shift(); t !== undefined; t = queue.shift()) {
        const v = await yearlyViews(t, range).catch(() => null);
        if (v !== null) out.set(t, v);
        await sleep(100);
      }
    }),
  );
  return out;
}
