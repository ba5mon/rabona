"use client";
import { useEffect, useState } from "react";
import { KitAvatar } from "@/components/KitAvatar";
import { VipBadge } from "@/components/VipBadge";
import { api } from "@/lib/api";
import type { FriendCandidate, FriendRequests } from "@/lib/shared";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";

/** Small pixel button that leaves room for the player's name on phones. */
const SMALL = "pixel shrink-0 border-4 border-edge bg-pitch px-2 py-1.5 text-[8px] uppercase text-edge hover:brightness-110";

function Who({ p }: { p: FriendCandidate }) {
  return (
    <>
      <KitAvatar avatar={p.avatar} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{p.name}</span>
        <span className="flex items-center gap-1.5"><span className="scoreboard text-xs text-dim">#{p.tag}</span>{p.vip && <VipBadge />}</span>
      </span>
    </>
  );
}

/** Friend requests waiting for you, and requests you sent. Shown on the Player page. */
export function FriendRequestsList({ requests, onChange }: { requests: FriendRequests; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  async function act(method: "PATCH" | "DELETE", id: string, accept?: boolean) {
    setErr(null);
    try {
      await api("/api/friends/requests", { method, json: { id, accept } });
      onChange();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  if (!requests.incoming.length && !requests.outgoing.length) return null;
  return (
    <div className="mt-4 space-y-3">
      {requests.incoming.length > 0 && (
        <div className="border-4 border-edge bg-[#0b0822] p-3">
          <p className="pixel text-[9px] uppercase text-gold"><T>{"Friend requests"}</T></p>
          <ul className="mt-2 divide-y divide-line">
            {requests.incoming.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Who p={p} />
                <button className={SMALL} onClick={() => act("PATCH", p.id, true)}><T>{"Accept"}</T></button>
                <button className="shrink-0 text-xs text-muted hover:text-danger" onClick={() => act("PATCH", p.id, false)}><T>{"Decline"}</T></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {requests.outgoing.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-[.16em] text-dim"><T>{"Waiting for an answer"}</T></p>
          <ul className="mt-1 divide-y divide-line">
            {requests.outgoing.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Who p={p} />
                <button className="shrink-0 text-xs text-muted hover:text-danger" onClick={() => act("DELETE", p.id)}><T>{"Cancel"}</T></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  );
}

/** Search players by name and send friend requests. */
export function FriendSearch({ onChange }: { onChange: () => void }) {
  const tr = useT();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FriendCandidate[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults(null); return; }
    const t = setTimeout(async () => {
      try {
        setErr(null);
        setResults((await api<{ players: FriendCandidate[] }>(`/api/friends/search?q=${encodeURIComponent(term)}`)).players);
      } catch (e) {
        setErr((e as Error).message);
      }
    }, 350); // wait until typing pauses
    return () => clearTimeout(t);
  }, [q]);

  async function act(p: FriendCandidate) {
    setErr(null);
    try {
      const updated = p.status === "requested"
        ? (await api("/api/friends/requests", { method: "DELETE", json: { id: p.id } }), { ...p, status: "none" as const })
        : p.status === "incoming"
          ? await api<FriendCandidate>("/api/friends/requests", { method: "PATCH", json: { id: p.id, accept: true } })
          : await api<FriendCandidate>("/api/friends/requests", { method: "POST", json: { id: p.id } });
      setResults((rs) => rs?.map((r) => (r.id === p.id ? { ...r, status: updated.status } : r)) ?? rs);
      onChange();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const LABEL: Record<FriendCandidate["status"], string> = { none: "Add", requested: "Requested · cancel", incoming: "Accept", friend: "Friends ✓" };
  return (
    <div className="mt-4">
      <input className="input-pitch !py-2 !text-base" placeholder={tr("Find players by name")} value={q} maxLength={40}
        onChange={(e) => setQ(e.target.value)} aria-label={tr("Find players by name")} />
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
      {results && (
        <ul className="mt-2 divide-y divide-line">
          {results.length === 0 && <li className="py-2 text-sm text-muted"><T>{"No players with that name."}</T></li>}
          {results.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2">
              <Who p={p} />
              <button disabled={p.status === "friend"} onClick={() => act(p)}
                className={p.status === "none" || p.status === "incoming" ? SMALL : "shrink-0 text-xs text-muted hover:text-chalk disabled:hover:text-muted"}>
                {LABEL[p.status]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
