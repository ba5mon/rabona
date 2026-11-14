"use client";
import Link from "next/link";
import { useState } from "react";
import { RarityChip } from "@/components/Rarity";
import { api, useApi } from "@/lib/api";
import { CATEGORY_LABELS, RARITY_TIERS, type Category, type RarityId } from "@/lib/shared";

interface TierQuestion { index: number; id: string; text: string; category: Category; answers: number; corrected: number }
interface TierDay { date: string; number: number; when: "past" | "today" | "ahead"; prev: string | null; next: string | null; questions: TierQuestion[] }
interface TierAnswer { key: string; display: string; views: number | null; source: "familiarity" | "list" | "review"; computed: RarityId; override: RarityId | null }
interface Detail { id: string; text: string; answers: TierAnswer[] }

const SOURCE: Record<TierAnswer["source"], string> = {
  familiarity: "Wikipedia readership",
  list: "list order (no article)",
  review: "editorial review",
};

const views = (v: number | null) =>
  v === null ? "—" : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(v);

/** "Tomorrow · Fri 7 Nov" from a UTC date key. */
function dayLabel(d: TierDay): string {
  const nice = new Date(`${d.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  return d.date === today ? `Today · ${nice}` : d.date === tomorrow ? `Tomorrow · ${nice}` : nice;
}

export default function AdminTiersPage() {
  // One day at a time: tomorrow first (the server picks it when no date is set), then back or forward.
  const [date, setDate] = useState<string | null>(null);
  const list = useApi<TierDay>(`/api/admin/tiers${date ? `?date=${date}` : ""}`);
  const [open, setOpen] = useState<string | null>(null);
  const detail = useApi<Detail>(open ? `/api/admin/tiers/${encodeURIComponent(open)}` : null);
  const [saved, setSaved] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const day = list.data;
  const shown = day?.questions ?? [];
  const go = (d: string | null) => { if (d) { setDate(d); setOpen(null); setSaved(null); } };

  if (list.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{list.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{list.error.message}</p>
        <Link href="/login?callbackUrl=/admin/tiers" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }

  const d = saved?.id === open ? saved : detail.data;

  async function change(a: TierAnswer, value: string) {
    setErr(null);
    try {
      const tier = value === "" ? null : (value as RarityId);
      setSaved(await api<Detail>(`/api/admin/tiers/${encodeURIComponent(open!)}`, { method: "POST", json: { key: a.key, tier } }));
      list.reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Rarity tiers</h1>
        <p className="mt-1 text-muted">
          Each day's seven questions, starting with tomorrow. Every accepted answer has a fixed tier, worked out from Wikipedia readership and the order of the answer list.
          Correct any that feel wrong. A correction also re-scores the answers already given with that answer, up or down, and the tables follow at once.
        </p>
        <p className="mt-1 text-sm"><Link href="/admin/questions" className="text-cyan underline">← Question review</Link></p>
      </div>

      <div className="card flex items-center justify-between gap-3 p-3">
        <button className="btn-ghost !px-3 !py-2 !text-[10px]" disabled={!day?.prev || list.loading} onClick={() => go(day?.prev ?? null)}>◀ Previous day</button>
        <div className="min-w-0 text-center">
          <p className="pixel text-xs uppercase leading-relaxed text-gold">{day ? dayLabel(day) : "…"}</p>
          {day && <p className="text-xs text-dim">Matchday #{day.number}{day.when === "ahead" ? " · not played yet" : day.when === "today" ? " · live now" : ""}</p>}
        </div>
        <button className="btn-ghost !px-3 !py-2 !text-[10px]" disabled={!day?.next || list.loading} onClick={() => go(day?.next ?? null)}>Next day ▶</button>
      </div>
      {list.loading && !day && <div className="card h-40 animate-pulse" />}

      <ul className="space-y-2">
        {shown.map((q) => (
          <li key={q.id} className="card">
            <button className="flex w-full items-start justify-between gap-3 p-4 text-left" onClick={() => { setOpen(open === q.id ? null : q.id); setSaved(null); }}>
              <span className="min-w-0">
                <span className="block text-xs uppercase tracking-[.16em] text-dim">Q{q.index + 1} · {CATEGORY_LABELS[q.category]} · {q.answers} answers</span>
                <span className="block font-semibold">{q.text}</span>
              </span>
              {q.corrected > 0 && <span className="chip shrink-0 text-gold">{q.corrected} corrected</span>}
            </button>
            {open === q.id && (
              <div className="border-t border-line p-4">
                {!d && <div className="h-24 animate-pulse" />}
                {err && <p className="mb-2 text-danger">{err}</p>}
                {d && (
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-[.16em] text-dim">
                      <tr><th className="py-1">Answer</th><th className="text-right">Views/yr</th><th className="hidden pl-3 sm:table-cell">Computed</th><th className="pl-3">Tier</th></tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {d.answers.map((a) => (
                        <tr key={a.key}>
                          <td className="py-2">{a.display}</td>
                          <td className="scoreboard text-right text-xs text-muted" title={SOURCE[a.source]}>{views(a.views)}</td>
                          <td className="hidden pl-3 sm:table-cell" title={SOURCE[a.source]}><RarityChip rarity={a.computed} small /></td>
                          <td className="pl-3">
                            <select className="border-2 border-edge bg-[#0b0822] px-1 py-1" value={a.override ?? ""} onChange={(e) => change(a, e.target.value)}>
                              <option value="">{`Computed (${RARITY_TIERS.find((t) => t.id === a.computed)!.label})`}</option>
                              {RARITY_TIERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
