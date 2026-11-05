"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";

interface Report {
  id: string; playerName: string; date: string; index: number | null; questionId: string | null; questionText: string | null;
  submitted: string | null; markedCorrect: boolean | null; message: string; createdAt: number;
  status: "open" | "resolved"; resolvedAt: number | null; resolvedBy: string | null;
}

export default function AdminReportsPage() {
  const list = useApi<{ reports: Report[] }>("/api/admin/reports");
  const [showResolved, setShowResolved] = useState(false);
  if (list.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{list.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{list.error.message}</p>
        <Link href="/login?callbackUrl=/admin/reports" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }
  const all = list.data?.reports ?? [];
  const open = all.filter((r) => r.status === "open");
  const shown = showResolved ? all : open;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Player reports</h1>
          <p className="mt-1 text-muted">Questions players reported. To accept a missing answer, add it on the <Link href="/admin/schedule" className="text-cyan underline">schedule page</Link>: everyone who gave it gets their points.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show resolved ({all.length - open.length})
        </label>
      </div>
      {list.loading && !list.data && <div className="card h-40 animate-pulse" />}
      {list.data && shown.length === 0 && <p className="card p-6 text-center text-muted">{showResolved ? "No reports yet." : "No open reports."}</p>}
      <div className="space-y-4">{shown.map((r) => <ReportCard key={r.id} r={r} onDone={list.reload} />)}</div>
    </div>
  );
}

function ReportCard({ r, onDone }: { r: Report; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function toggle() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/admin/reports", { method: "PATCH", json: { id: r.id, resolved: r.status === "open" } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={`card p-5 ${r.status === "resolved" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-dim">
        <span className="scoreboard text-chalk">{r.date}{r.index !== null ? ` · Q${r.index + 1}` : " · general"}</span>
        <span className={`chip ${r.status === "open" ? "!text-danger" : "!text-pitch"}`}>{r.status}</span>
        <span>from {r.playerName}</span>
        <span className="ml-auto scoreboard">{new Date(r.createdAt).toLocaleString()}</span>
      </div>
      {r.questionText && <p className="mt-2 text-lg font-bold">{r.questionText}</p>}
      {r.index !== null && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Their answer: </span>
          <span className={r.markedCorrect ? "text-pitch" : "text-danger"}>{r.submitted || "—"}</span>
          {r.markedCorrect !== null && <span className="text-dim"> (marked {r.markedCorrect ? "right" : "wrong"})</span>}
        </p>
      )}
      <p className="mt-3 whitespace-pre-wrap border-l-4 border-edge pl-3 text-sm text-chalk">{r.message}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className={r.status === "open" ? "btn-primary !py-2" : "btn-ghost !py-2"} disabled={busy} onClick={toggle}>{r.status === "open" ? "Mark resolved" : "Reopen"}</button>
        <Link href="/admin/schedule" className="btn-ghost !py-2">Fix on schedule page</Link>
        {r.resolvedBy && <span className="text-xs text-dim">Resolved by {r.resolvedBy}</span>}
      </div>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </article>
  );
}
