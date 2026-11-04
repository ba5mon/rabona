"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";

interface Voucher {
  code: string; days: number; createdAt: number; createdBy: string; note: string;
  expiresAt: number | null; revokedAt: number | null; redeemedBy: string | null; redeemedAt: number | null; redeemedByName: string | null;
}

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const LENGTHS = [[7, "1 week"], [30, "1 month"], [90, "3 months"], [182, "6 months"], [365, "1 year"]] as const;

function status(v: Voucher): { text: string; cls: string } {
  if (v.redeemedBy) return { text: `Used by ${v.redeemedByName} on ${date(v.redeemedAt!)}`, cls: "text-muted" };
  if (v.revokedAt) return { text: "Revoked", cls: "text-danger" };
  if (v.expiresAt !== null && v.expiresAt < Date.now()) return { text: "Expired unused", cls: "text-dim" };
  return { text: v.expiresAt ? `Unused · redeem by ${date(v.expiresAt)}` : "Unused", cls: "text-pitch" };
}

export default function AdminVouchersPage() {
  const list = useApi<{ vouchers: Voucher[] }>("/api/admin/vouchers");
  const [count, setCount] = useState(1);
  const [days, setDays] = useState(30);
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  if (list.error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="pixel text-sm uppercase text-danger">{list.error.status === 403 ? "Admins only" : "Sign in first"}</p>
        <p className="mt-2 text-muted">{list.error.message}</p>
        <Link href="/login?callbackUrl=/admin/vouchers" className="btn-primary mt-5">Sign in</Link>
      </div>
    );
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ created: Voucher[] }>("/api/admin/vouchers", {
        method: "POST", json: { count, days, note, expiresAt: expires ? `${expires}T23:59:59Z` : null },
      });
      setFresh(r.created.map((v) => v.code));
      list.reload();
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke(code: string) {
    if (!confirm(`Revoke ${code}? It can't be redeemed after this.`)) return;
    await api("/api/admin/vouchers", { method: "DELETE", json: { code } }).catch((e2) => setErr((e2 as Error).message));
    list.reload();
  }
  async function copy(text: string) {
    await navigator.clipboard.writeText(text).catch(() => null);
    setCopied(text);
    setTimeout(() => setCopied(null), 1500);
  }

  const vs = list.data?.vouchers ?? [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="pixel text-xl uppercase leading-relaxed text-pitch">Vouchers</h1>
        <p className="mt-1 text-muted">
          Codes for free RABONA Unlimited, no payment. A player redeems one on the Unlimited page and has Unlimited (with the VIP badge)
          until the end date, then it simply stops. <b className="text-chalk">Each code works once</b>, for one player.
        </p>
      </div>

      <form onSubmit={create} className="card grid gap-4 p-5 sm:grid-cols-2">
        <label className="text-sm text-muted">How many codes
          <input type="number" min={1} max={200} value={count} onChange={(e) => setCount(Number(e.target.value))} className="input-pitch mt-1 !py-2 !text-base" />
        </label>
        <label className="text-sm text-muted">Unlimited for
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="input-pitch mt-1 !py-2 !text-base">
            {LENGTHS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
          </select>
        </label>
        <label className="text-sm text-muted">Redeem by (optional)
          <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className="input-pitch mt-1 !py-2 !text-base" />
        </label>
        <label className="text-sm text-muted">Note (optional)
          <input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Giveaway runner-up" className="input-pitch mt-1 !py-2 !text-base" />
        </label>
        <div className="sm:col-span-2">
          <button className="btn-primary" disabled={busy}>{busy ? "Creating…" : `Create ${count} code${count === 1 ? "" : "s"}`}</button>
          {err && <p className="mt-2 text-sm text-danger">{err}</p>}
        </div>
      </form>

      {fresh.length > 0 && (
        <div className="card p-5">
          <p className="pixel text-[10px] uppercase text-gold">New codes</p>
          <p className="scoreboard mt-2 select-all whitespace-pre-wrap break-all text-sm text-chalk">{fresh.join("\n")}</p>
          <button className="btn-ghost mt-3 !py-2 text-sm" onClick={() => copy(fresh.join("\n"))}>{copied === fresh.join("\n") ? "Copied ✓" : "Copy all"}</button>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-xs uppercase tracking-[.16em] text-dim">
            <tr><th className="p-3">Code</th><th>Gives</th><th>Status</th><th>Note</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {vs.length === 0 && <tr><td colSpan={5} className="p-4 text-muted">No vouchers yet.</td></tr>}
            {vs.map((v) => {
              const st = status(v);
              const usable = !v.redeemedBy && !v.revokedAt && (v.expiresAt === null || v.expiresAt > Date.now());
              return (
                <tr key={v.code}>
                  <td className="p-3"><button className="scoreboard text-chalk hover:text-pitch" onClick={() => copy(v.code)} title="Copy">{copied === v.code ? "Copied ✓" : v.code}</button></td>
                  <td>{LENGTHS.find(([d]) => d === v.days)?.[1] ?? `${v.days} days`}</td>
                  <td className={st.cls}>{st.text}</td>
                  <td className="text-muted">{v.note}</td>
                  <td className="pr-3 text-right">{usable && <button className="text-xs text-muted hover:text-danger" onClick={() => revoke(v.code)}>Revoke</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
