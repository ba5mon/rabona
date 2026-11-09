"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";
import { TIER_BY_ID, type RarityId } from "@/lib/shared";

interface SQ {
  index: number; id: string; text: string; source: string;
  answers: { display: string; tier: RarityId }[];
  added: string[]; players: number; correct: number;
  wrong: { answer: string; count: number }[]; reports: number;
}
interface Day { date: string; when: "past" | "today" | "ahead"; questions: SQ[] }
interface AiCheck { wrong: { answer: string; reason: string }[]; missing: { answer: string; aliases: string[]; reason: string }[]; summary: string; model: string }

export default function AdminSchedulePage() {
  const list = useApi<{ days: Day[] }>("/api/admin/schedule");
  // One day at a time, oldest to newest; opens on today.
  const days = [...(list.data?.days ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const [picked, setPicked] = useState<string | null>(null);
  const current = days.find((d) => d.date === picked) ?? days.find((d) => d.when === "today") ?? days[days.length - 1];
  const at = current ? days.indexOf(current) : -1;
  if (list.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{list.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{list.error.message}</p>
        <Link href="/login?callbackUrl=/admin/schedule" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Daily schedule</h1>
        <p className="mt-1 text-muted">
          The daily questions of the last week, today and the next days, one day at a time. The most common wrong answers are listed under
          each question: if one of them is actually correct, add it and everyone who gave it gets their goal and points. &ldquo;AI check&rdquo; asks
          Claude to fact-check a question&apos;s answers and find missing ones.
        </p>
        <p className="mt-1 text-sm">
          <Link href="/admin/reports" className="text-cyan underline">Player reports →</Link> · <Link href="/admin/questions" className="text-cyan underline">Question review →</Link> · <Link href="/admin/misses" className="text-cyan underline">Common misses →</Link>
        </p>
      </div>
      {list.loading && !list.data && <div className="card h-40 animate-pulse" />}
      {current && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-ghost !px-3 !py-2" disabled={at <= 0} onClick={() => setPicked(days[at - 1].date)} aria-label="Previous day">←</button>
            <h2 className="pixel min-w-0 flex-1 text-center text-sm uppercase text-gold">
              {current.date} {current.when === "today" ? "· today" : current.when === "ahead" ? "· upcoming" : ""}
            </h2>
            <button className="btn-ghost !px-3 !py-2" disabled={at >= days.length - 1} onClick={() => setPicked(days[at + 1].date)} aria-label="Next day">→</button>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Days">
            {days.map((d) => (
              <button key={d.date} role="tab" aria-selected={d === current} onClick={() => setPicked(d.date)}
                className={`chip !cursor-pointer ${d === current ? "!bg-gold !text-[#07051a]" : d.when === "today" ? "!text-pitch" : ""}`}>
                {d.date.slice(5)}{d.when === "today" ? " today" : ""}
              </button>
            ))}
          </div>
          {current.questions.map((q) => <ScheduleCard key={current.date + q.index} date={current.date} q={q} onDone={list.reload} />)}
        </section>
      )}
    </div>
  );
}

function ScheduleCard({ date, q, onDone }: { date: string; q: SQ; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [check, setCheck] = useState<AiCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [done, setDone] = useState<Set<string>>(new Set());

  async function aiCheck() {
    setChecking(true);
    setErr(null);
    setCheck(null);
    setDone(new Set());
    try {
      setCheck(await api<AiCheck>("/api/admin/ai-check", { method: "POST", json: { id: q.id } }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setChecking(false);
    }
  }

  async function remove(name: string) {
    if (!confirm(`Remove "${name}" from ${date} Q${q.index + 1}? Players who already gave it keep their points.`)) return;
    setBusy(true);
    setErr(null);
    try {
      await api("/api/admin/schedule", { method: "POST", json: { id: q.id, remove: [name] } });
      setDone((s) => new Set(s).add("-" + name));
      setNotice(`"${name}" removed.`);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(lines: string[]) {
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      const r = await api<{ added: number; remarked: number }>("/api/admin/schedule", { method: "POST", json: { id: q.id, answers: lines } });
      setNotice(`${r.added} answer${r.added === 1 ? "" : "s"} added. ${r.remarked} answer${r.remarked === 1 ? "" : "s"} already given re-marked correct.`);
      setDraft("");
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = all ? q.answers : q.answers.slice(0, 30);
  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-dim">
        <span className="scoreboard text-chalk">Q{q.index + 1}</span>
        <span className="chip">{q.source}</span>
        <span className="scoreboard">{q.answers.length} answers</span>
        {q.players > 0 && <span className="scoreboard">{q.correct}/{q.players} correct</span>}
        {q.reports > 0 && <Link href="/admin/reports" className="chip !text-danger">{q.reports} open report{q.reports === 1 ? "" : "s"}</Link>}
        <span className="ml-auto scoreboard">{q.id}</span>
      </div>
      <p className="mt-2 text-lg font-bold">{q.text}</p>

      {q.wrong.length > 0 && (
        <div className="mt-3 text-sm">
          <span className="text-dim">Most common wrong answers (click to accept): </span>
          {q.wrong.map((w) => (
            <button key={w.answer} disabled={busy} onClick={() => { if (confirm(`Accept "${w.answer}" for ${date} Q${q.index + 1}?`)) save([w.answer]); }}
              className="mr-1 mt-1 border-2 border-edge bg-[#0b0822] px-2 py-0.5 text-danger hover:text-chalk">
              {w.answer} <span className="scoreboard text-dim">×{w.count}</span>
            </button>
          ))}
        </div>
      )}

      <p className="mt-3 text-sm leading-relaxed text-muted">
        <span className="text-dim">Accepted: </span>
        {shown.map((a, i) => (
          <span key={i}>{i > 0 && " · "}<span style={{ color: TIER_BY_ID[a.tier]?.color }} title={TIER_BY_ID[a.tier]?.label}>{a.display}</span></span>
        ))}
        {q.answers.length > 30 && <button className="ml-2 underline hover:text-chalk" onClick={() => setAll((v) => !v)}>{all ? "Show less" : `+${q.answers.length - 30} more`}</button>}
      </p>
      {q.added.length > 0 && <p className="mt-1 text-xs text-pitch">Added by admins: {q.added.map((a) => a.split("|")[0]).join(", ")}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-ghost !py-2" onClick={() => setOpen((v) => !v)}>{open ? "Close" : "Add accepted answers"}</button>
        <button className="btn-ghost !py-2" disabled={checking} onClick={aiCheck}>{checking ? "Checking…" : "AI check"}</button>
      </div>
      {checking && <p className="mt-2 text-sm text-muted">Claude is checking every answer and searching for recent transfers. This can take a minute or two.</p>}
      {check && (
        <div className="mt-3 border-4 border-edge bg-[#0b0822] p-3 text-sm">
          <p className="text-muted">{check.summary || "Check finished."}</p>
          <p className="pixel mt-3 text-[10px] uppercase text-danger">Probably wrong ({check.wrong.length})</p>
          {check.wrong.length === 0 && <p className="mt-1 text-dim">Nothing wrong found.</p>}
          {check.wrong.map((w) => (
            <div key={w.answer} className="mt-2 flex flex-wrap items-start gap-2">
              <span className="min-w-0 flex-1"><b className="text-chalk">{w.answer}</b> <span className="text-muted">{w.reason}</span></span>
              <button className="btn-ghost !px-3 !py-1.5" disabled={busy || done.has("-" + w.answer)} onClick={() => remove(w.answer)}>{done.has("-" + w.answer) ? "Removed" : "Remove"}</button>
            </div>
          ))}
          <p className="pixel mt-4 text-[10px] uppercase text-pitch">Missing ({check.missing.length})</p>
          {check.missing.length === 0 && <p className="mt-1 text-dim">Nothing missing found.</p>}
          {check.missing.map((m) => {
            const line = [m.answer, ...m.aliases].join("|");
            return (
              <div key={m.answer} className="mt-2 flex flex-wrap items-start gap-2">
                <span className="min-w-0 flex-1"><b className="text-chalk">{m.answer}</b>{m.aliases.length > 0 && <span className="text-dim"> ({m.aliases.join(", ")})</span>} <span className="text-muted">{m.reason}</span></span>
                <button className="btn-ghost !px-3 !py-1.5" disabled={busy || done.has("+" + m.answer)} onClick={async () => { await save([line]); setDone((s) => new Set(s).add("+" + m.answer)); }}>{done.has("+" + m.answer) ? "Added" : "Add"}</button>
              </div>
            );
          })}
          {check.missing.length > 1 && (
            <button className="btn-primary mt-3 !py-2" disabled={busy || check.missing.every((m) => done.has("+" + m.answer))}
              onClick={async () => { const rest = check.missing.filter((m) => !done.has("+" + m.answer)); await save(rest.map((m) => [m.answer, ...m.aliases].join("|"))); setDone((s) => { const n = new Set(s); rest.forEach((m) => n.add("+" + m.answer)); return n; }); }}>
              Add all missing and re-mark
            </button>
          )}
          <p className="mt-3 text-xs text-dim">Checked by {check.model}. AI can be wrong: read each reason before you tap.</p>
        </div>
      )}
      {open && (
        <div className="mt-3 border-4 border-edge bg-[#0b0822] p-3">
          <p className="text-sm text-muted">
            One answer per line. Aliases go after a bar: <span className="text-chalk">Kevin Phillips|Super Kev</span>. Answers already given to this
            question that match are re-marked correct and get their points.
          </p>
          <textarea className="input-pitch mt-2 h-32 w-full !text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Answers to add" />
          <button className="btn-primary mt-2 !py-2" disabled={busy || !draft.trim()} onClick={() => save(draft.split("\n"))}>Add and re-mark</button>
        </div>
      )}
      {notice && <p className="mt-2 text-sm text-pitch">{notice}</p>}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </article>
  );
}
