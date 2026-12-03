"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useApi } from "@/lib/api";
import { PACK } from "@/lib/pack";

/** The pack giveaway (/pack): the best packs so far, and a code check for screenshots in the comments. See server/pack.ts. */
interface Row { rank: number; code: string; total: number; at: number; ig: string | null; cards: { n: string; r: number }[]; playerId: string; name: string; email: string | null }
interface Board { pack: string; closesAt: number; opened: number; rows: Row[] }

const when = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";

function Table({ rows }: { rows: Row[] }) {
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-dim"><tr><th className="p-2">#</th><th className="p-2">Total</th><th className="p-2">Cards</th><th className="p-2">Player</th><th className="p-2">Code · opened</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className="border-t border-line align-top">
              <td className="p-2 pixel text-[10px]">{r.rank}</td>
              <td className="p-2 pixel text-gold">{r.total}</td>
              <td className="p-2">{r.cards.map((c) => `${c.n} ${c.r}`).join(" · ")}</td>
              <td className="p-2">{r.name}{r.ig ? <span className="block text-cyan">@{r.ig}</span> : null}<span className="block text-xs text-dim">{r.email ?? r.playerId}</span></td>
              <td className="p-2 whitespace-nowrap"><span className="pixel text-[10px] text-cyan">{r.code}</span><span className="block text-xs text-dim">{when(r.at)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminPacksPage() {
  const board = useApi<Board>("/api/admin/packs");
  const [code, setCode] = useState("");
  const [found, setFound] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function check(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    try { setFound((await api<Board>(`/api/admin/packs?code=${encodeURIComponent(code)}`)).rows); }
    catch (e2) { setErr((e2 as Error).message); }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="pixel text-lg uppercase">Pack giveaway</h1>
        <p className="mt-1 text-sm text-muted">
          Pack “{PACK.id}”, closes {PACK.closesLabel}. Best total wins {PACK.prize}; a tie goes to whoever opened first. Make the prize at
          {" "}<Link href="/admin/vouchers" className="text-cyan underline">Vouchers</Link> (90 days). {board.data ? `${board.data.opened} packs opened.` : ""}
          {" "}<Link href="/pack" className="text-cyan underline">/pack</Link> · <Link href="/admin/questions" className="text-cyan underline">Admin →</Link>
        </p>
      </div>
      <form onSubmit={check} className="card flex gap-2 p-4">
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code from a screenshot, e.g. PK-7K3Q2M" className="input-pitch flex-1 !py-2 !text-base" aria-label="Pack code" />
        <button className="btn-primary" disabled={code.trim().length < 4}>Check</button>
      </form>
      {err && <p className="text-danger">{err}</p>}
      {found && (found.length ? <Table rows={found} /> : <p className="text-danger">No pack has that code. The screenshot isn&apos;t a real pack.</p>)}
      <h2 className="pixel text-sm uppercase">Best 50 packs</h2>
      {board.error && <p className="text-danger">{board.error.message}</p>}
      {board.data && (board.data.rows.length ? <Table rows={board.data.rows} /> : <p className="text-muted">No packs opened yet.</p>)}
    </div>
  );
}
