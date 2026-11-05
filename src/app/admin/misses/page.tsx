"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";

interface Miss { questionId: string; question: string; typed: string; norm: string; count: number; suggestion: string | null; answers: string[] }

/**
 * Common misses: the wrong answers players type most, with the answer they probably meant. "Accept" adds the typed
 * spelling to that answer (everyone who typed it gets their points); "Not a spelling" hides it.
 */
export default function AdminMissesPage() {
  const list = useApi<{ misses: Miss[] }>("/api/admin/misses");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [all, setAll] = useState(false);

  if (list.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{list.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{list.error.message}</p>
        <Link href="/login?callbackUrl=/admin/misses" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }
  // By default only likely misspellings (a close answer exists); "all" also shows plain wrong answers (popular traps).
  const misses = (list.data?.misses ?? []).filter((m) => all || m.suggestion);

  async function act(body: object, ok: (r: { remarked?: number }) => string) {
    setMsg(null);
    try { const r = await api<{ remarked?: number }>("/api/admin/misses", { method: "POST", json: body }); setMsg({ ok: true, text: ok(r) }); list.reload(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Common misses</h1>
        <p className="mt-2 text-muted">
          The wrong answers players type most. When one is just a spelling of a real answer, accept it: it&apos;s added to that answer
          and everyone who typed it gets their points. Otherwise mark it &quot;Not a spelling&quot; to hide it.
        </p>
        <p className="mt-1 text-sm"><Link href="/admin/questions" className="text-cyan underline">← Question review</Link> · <Link href="/admin/schedule" className="text-cyan underline">Daily schedule →</Link></p>
      </div>
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show all wrong answers (not only likely misspellings)
      </label>
      {msg && <p className={`text-sm ${msg.ok ? "text-pitch" : "text-danger"}`}>{msg.text}</p>}
      {list.loading && !list.data && <div className="card h-40 animate-pulse" />}
      {list.data && !misses.length && <p className="card p-6 text-muted">No misses to review right now.</p>}
      <ul className="space-y-3">
        {misses.map((m) => <MissRow key={`${m.questionId}|${m.norm}`} m={m} act={act} />)}
      </ul>
    </div>
  );
}

function MissRow({ m, act }: { m: Miss; act: (body: object, ok: (r: { remarked?: number }) => string) => Promise<void> }) {
  const [answer, setAnswer] = useState(m.suggestion ?? "");
  const [busy, setBusy] = useState(false);
  const run = async (body: object, ok: (r: { remarked?: number }) => string) => { setBusy(true); await act(body, ok); setBusy(false); };
  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg"><b className="text-chalk">&quot;{m.typed}&quot;</b> <span className="text-dim">· typed {m.count}×</span></p>
        {m.suggestion && <p className="text-sm text-muted">Probably: <span className="text-gold">{m.suggestion}</span></p>}
      </div>
      <p className="mt-1 text-sm text-muted">{m.question}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select className="input-pitch !w-auto !py-2 !text-sm" value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label="Answer it's a spelling of">
          <option value="">— pick the answer —</option>
          {m.answers.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <button className="btn-primary !py-2 !text-[10px]" disabled={busy || !answer}
          onClick={() => run({ action: "accept", questionId: m.questionId, typed: m.typed, answer }, (r) => `"${m.typed}" now counts as ${answer}${r.remarked ? `. ${r.remarked} answer${r.remarked === 1 ? "" : "s"} re-marked as correct.` : "."}`)}>
          Accept as spelling
        </button>
        <button className="btn-ghost !py-2 !text-[10px]" disabled={busy}
          onClick={() => run({ action: "dismiss", questionId: m.questionId, norm: m.norm }, () => `"${m.typed}" hidden.`)}>
          Not a spelling
        </button>
      </div>
    </li>
  );
}
