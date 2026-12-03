"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";
import { CATEGORY_LABELS, RARITY_TIERS, TIER_BY_ID, type Category, type RarityId } from "@/lib/shared";

interface GenQ {
  id: string;
  template: string;
  category: Category;
  difficulty: 1 | 2 | 3;
  text: string;
  answers: string[];
  status: "pending" | "approved" | "rejected";
  fetchedAt: number;
  reviewedBy: string | null;
  pendingUpdate: { answers: string[]; added: string[]; removed: string[] } | null;
  tiers: RarityId[]; // fixed tier each answer would get, in list order
  measured: number; // answers with Wikipedia readership data
}
interface Report { created: string[]; updated: string[]; unchanged: number; skipped: { id: string; reason: string }[]; failed: { id: string; error: string }[] }

const TABS = [
  { id: "review", label: "Needs review" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
] as const;

export default function AdminQuestionsPage() {
  const list = useApi<{ questions: GenQ[]; stock: { unused: number; days: number; low: boolean }; openReports?: number }>("/api/admin/questions");
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("review");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (list.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{list.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{list.error.message}</p>
        <Link href="/login?callbackUrl=/admin/questions" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }
  const qs = list.data?.questions ?? [];
  const needs = qs.filter((q) => q.status === "pending" || (q.status === "approved" && q.pendingUpdate));
  const shown = tab === "review" ? needs : qs.filter((q) => q.status === tab);

  async function harvest() {
    setBusy(true);
    setErr(null);
    setReport(null);
    try {
      setReport(await api<Report>("/api/admin/harvest", { method: "POST" }));
      list.reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Question review</h1>
          <p className="mt-1 text-muted">Questions built from Wikidata. &quot;Played for both&quot; and competition-winner questions that pass the checks are approved automatically; award and head-coach questions wait for your review, since Wikidata often misses some of their answers.</p>
          <p className="mt-1 text-sm"><Link href="/admin/tiers" className="text-cyan underline">Rarity tiers of every answer →</Link> · <Link href="/admin/vouchers" className="text-cyan underline">Vouchers →</Link> · <Link href="/admin/streaks" className="text-cyan underline">Restore a streak →</Link> · <Link href="/admin/packs" className="text-cyan underline">Pack giveaway →</Link> · <Link href="/admin/partners" className="text-cyan underline">Partners →</Link> · <Link href="/admin/schedule" className="text-cyan underline">Daily schedule →</Link> · <Link href="/admin/misses" className="text-cyan underline">Common misses →</Link> · <Link href="/admin/reports" className="text-cyan underline">Player reports{list.data?.openReports ? ` (${list.data.openReports} open)` : ""} →</Link></p>
        </div>
        <button className="btn-primary" onClick={harvest} disabled={busy}>{busy ? "Fetching from Wikidata…" : "Fetch new questions now"}</button>
      </div>
      {list.data?.stock && (
        <p className={`card px-4 py-3 text-sm ${list.data.stock.low ? "text-danger" : "text-muted"}`}>
          {list.data.stock.low ? "⚠️ Running low: " : ""}
          <span className="scoreboard text-chalk">{list.data.stock.unused}</span> never-used daily questions left, about{" "}
          <span className="scoreboard text-chalk">{list.data.stock.days}</span> days. Daily questions are never repeated
          {list.data.stock.low ? ": refill the reserve (npm run kb:unlimited, or the weekly GitHub job) or approve more questions." : "."}
        </p>
      )}
      {busy && <p className="text-sm text-dim">This takes up to a minute: Wikidata is queried slowly to respect its limits.</p>}
      {err && <p className="text-danger">{err}</p>}
      {report && (
        <p className="card p-4 text-sm text-muted">
          {report.created.length} new to review · {report.updated.length} with changed answers · {report.unchanged} unchanged ·{" "}
          {report.skipped.length} skipped (too few or too many answers){report.failed.length ? ` · ${report.failed.length} failed: ${report.failed.map((f) => f.error).join("; ")}` : ""}
        </p>
      )}

      <div className="flex border-4 border-edge bg-[#0b0822] w-fit" role="tablist">
        {TABS.map((t) => {
          const n = t.id === "review" ? needs.length : qs.filter((q) => q.status === t.id).length;
          return (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={`pixel px-3 py-2 text-[9px] uppercase ${tab === t.id ? "bg-pitch text-edge" : "text-muted hover:text-chalk"}`}>
              {t.label} ({n})
            </button>
          );
        })}
      </div>

      {list.loading && !list.data && <div className="card h-40 animate-pulse" />}
      {shown.length === 0 && list.data && (
        <p className="card p-6 text-center text-muted">{tab === "review" ? "Nothing to review. Fetch new questions to get more." : "None yet."}</p>
      )}
      <div className="space-y-4">
        {shown.map((q) => <QuestionCard key={q.id} q={q} onDone={list.reload} />)}
      </div>
    </div>
  );
}

function QuestionCard({ q, onDone }: { q: GenQ; onDone: () => void }) {
  const [text, setText] = useState(q.text);
  const [difficulty, setDifficulty] = useState(q.difficulty);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const names = q.answers.map((a) => a.split("|"));

  async function saveAnswers() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ remarked: number }>(`/api/admin/questions/${encodeURIComponent(q.id)}`, {
        method: "POST", json: { action: "edit-answers", answers: draft.split("\n") },
      });
      setNotice(`Saved. ${r.remarked} answer${r.remarked === 1 ? "" : "s"} already given ${r.remarked === 1 ? "was" : "were"} re-marked correct.`);
      setEditing(false);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function act(action: string) {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/admin/questions/${encodeURIComponent(q.id)}`, { method: "POST", json: { action, text, difficulty } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-dim">
        <span className="chip">{CATEGORY_LABELS[q.category] ?? q.category}</span>
        <span className="chip">{q.template}</span>
        <span className="scoreboard">{q.answers.length} answers</span>
        <span className="ml-auto scoreboard">{q.id}</span>
      </div>
      <input className="input-pitch mt-3 !text-lg" value={text} onChange={(e) => setText(e.target.value)} aria-label="Question text" />
      <div className="mt-3 flex items-center gap-2 text-sm text-muted">
        Difficulty
        {([1, 2, 3] as const).map((d) => (
          <button key={d} onClick={() => setDifficulty(d)} className={`pixel border-2 border-edge px-2 py-1 text-[9px] ${difficulty === d ? "bg-gold text-edge" : "bg-[#0b0822]"}`}>{d}</button>
        ))}
        <span className="text-dim">1 = easy (many answers), 3 = hard</span>
      </div>

      {q.pendingUpdate && (
        <div className="mt-4 border-4 border-edge bg-[#0b0822] p-3 text-sm">
          <p className="pixel text-[9px] uppercase text-cyan">Wikidata changed since approval</p>
          {q.pendingUpdate.added.length > 0 && <p className="mt-2 text-pitch">+ {q.pendingUpdate.added.join(", ")}</p>}
          {q.pendingUpdate.removed.length > 0 && <p className="mt-1 text-danger">− {q.pendingUpdate.removed.join(", ")}</p>}
        </div>
      )}

      <p className="mt-4 text-sm leading-relaxed text-muted">
        <span className="text-dim">Accepted answers, most famous first, coloured by rarity tier: </span>
        {(all ? names : names.slice(0, 25)).map(([name, ...aliases], i) => (
          <span key={i}>
            {i > 0 && " · "}
            <span style={{ color: TIER_BY_ID[q.tiers[i]]?.color }} title={TIER_BY_ID[q.tiers[i]]?.label}>{name}</span>
            {all && aliases.length > 0 && <span className="text-dim"> ({aliases.join(", ")})</span>}
          </span>
        ))}
        {names.length > 25 && !all && <span className="text-dim"> … +{names.length - 25} more</span>}
        <button className="ml-2 underline hover:text-chalk" onClick={() => setAll((v) => !v)}>{all ? "Show less" : "Show all with aliases"}</button>
      </p>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-dim">
        {RARITY_TIERS.map((t) => {
          const n = q.tiers.filter((x) => x === t.id).length;
          return n ? <span key={t.id} style={{ color: t.color }}>{t.label} <span className="scoreboard">{n}</span></span> : null;
        })}
        <span>
          · Wikipedia readership for <span className="scoreboard">{q.measured}</span>/<span className="scoreboard">{q.answers.length}</span>
          {q.measured < q.answers.length && " (the rest go by list order)"}. Adjust tiers after approval at <Link href="/admin/tiers" className="underline">Rarity tiers</Link>.
        </span>
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {q.status === "pending" && <>
          <button className="btn-primary !py-2" disabled={busy} onClick={() => act("approve")}>Approve</button>
          <button className="btn-ghost !py-2" disabled={busy} onClick={() => act("reject")}>Reject</button>
        </>}
        {q.status === "approved" && q.pendingUpdate && <>
          <button className="btn-primary !py-2" disabled={busy} onClick={() => act("approve-update")}>Apply new answers</button>
          <button className="btn-ghost !py-2" disabled={busy} onClick={() => act("reject-update")}>Ignore update</button>
        </>}
        {q.status === "approved" && !q.pendingUpdate && <button className="btn-ghost !py-2" disabled={busy} onClick={() => act("approve")}>Save text and difficulty</button>}
        {q.status === "approved" && <button className="btn-ghost !py-2" disabled={busy} onClick={() => { setEditing((v) => !v); setDraft(q.answers.join("\n")); setNotice(null); }}>
          {editing ? "Close answer editor" : "Edit accepted answers"}
        </button>}
        {q.status === "rejected" && <button className="btn-ghost !py-2" disabled={busy} onClick={() => act("approve")}>Approve anyway</button>}
      </div>
      {editing && (
        <div className="mt-3 border-4 border-edge bg-[#0b0822] p-3">
          <p className="text-sm text-muted">
            One accepted answer per line, most famous first. Aliases go after a bar: <span className="text-chalk">Kevin Phillips|Super Kev</span>.
            Saving re-marks answers already given to this question: any that were marked wrong but are accepted now get their goal and
            points. Nothing is taken away from answers already marked right.
          </p>
          <textarea className="input-pitch mt-2 h-64 w-full !text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Accepted answers" />
          <button className="btn-primary mt-2 !py-2" disabled={busy} onClick={saveAnswers}>Save answers and re-mark</button>
        </div>
      )}
      {notice && <p className="mt-2 text-sm text-pitch">{notice}</p>}
      {q.reviewedBy && <p className="mt-2 text-xs text-dim">Last reviewed by {q.reviewedBy}</p>}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </article>
  );
}
