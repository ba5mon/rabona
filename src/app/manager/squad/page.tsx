"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, useApi } from "@/lib/api";
import { KitAvatar } from "@/components/KitAvatar";
import { PixelIcon } from "@/components/PixelIcon";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";
import type { Me } from "../page";
import {
  BUDGET, FORMATIONS, MAX_PER_CLUB, TACTICS, TACTIC_LABEL, TACTIC_LINE, TEAM_NAME_MAX, TRANSFERS_A_DAY,
  fromRow, slotsOf, type Footballer, type Formation, type PoolRow, type Pos, type Tactic,
} from "@/lib/manager";

const POS_LABEL: Record<Pos, string> = { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" };
const fmt = (m: number) => m.toFixed(1);
/** The name on the pitch: the surname ("Van Dijk", "De Bruyne" keep their particle; "Vinícius Júnior" its last two). */
const surname = (n: string) => {
  const p = n.split(" ");
  if (p.length < 2) return n;
  const last = p[p.length - 1], prev = p[p.length - 2];
  return /^(van|von|de|da|di|del|dos|der|el|al|le|la|ter|ten)$/i.test(prev) || /^(jr\.?|júnior|junior|filho|neto|ii|iii)$/i.test(last) ? `${prev} ${last}` : last;
};

/**
 * The squad page: a pitch in your formation with a slot per position. Tap a slot to open the market for that
 * position (search, sort by rating or price; footballers you can't afford, already have, or from a club you already
 * have 3 of are greyed out with the reason). Budget and club limits are shown live; the server checks them again.
 */
export default function SquadPage() {
  const tr = useT();
  const me = useApi<Me>("/api/manager?me=1");
  const market = useApi<{ rows: PoolRow[] }>("/api/manager?market=1");
  const pool = useMemo(() => (market.data?.rows ?? []).map(fromRow), [market.data]);
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);

  const [name, setName] = useState("");
  const [formation, setFormation] = useState<Formation>("4-4-2");
  const [tactic, setTactic] = useState<Tactic>("balanced");
  const [squad, setSquad] = useState<(string | null)[]>(Array(11).fill(null));
  const [picking, setPicking] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const t = me.data?.team;
    if (!t) return;
    setName(t.name); setFormation(t.formation as Formation); setTactic(t.tactic as Tactic); setSquad(t.squad);
  }, [me.data]);

  if (me.error) return <p className="card mx-auto max-w-md p-6 text-center text-danger">{me.error.message}</p>;
  if (!me.data || !market.data) return <div className="card mx-auto h-96 max-w-3xl animate-pulse" />;
  const team = me.data.team;
  if (!team) return <div className="card mx-auto max-w-md p-6 text-center"><Link href="/manager" className="btn-primary"><T>{"Create your team first"}</T></Link></div>;

  const slots = slotsOf(formation);
  const players = squad.map((id) => (id ? byId.get(id) ?? null : null));
  const spent = players.reduce((n, p) => n + (p?.price ?? 0), 0);
  const left = BUDGET - spent;
  const clubs: Record<string, number> = {};
  for (const p of players) if (p) clubs[p.club] = (clubs[p.club] ?? 0) + 1;
  const newIn = team.locked ? squad.filter((id) => id && !team.locked!.includes(id)).length : 0;
  const transfersLeft = team.locked ? TRANSFERS_A_DAY - newIn : null;
  const full = players.every(Boolean);
  const avg = full ? Math.round(players.reduce((n, p) => n + p!.rating, 0) / 11) : null;

  const change = (next: (string | null)[]) => { setSquad(next); setDirty(true); setMsg(null); };
  const changeFormation = (f: Formation) => {
    // keep everyone who still has a place in their position, in order
    const pools: Record<Pos, string[]> = { GK: [], DEF: [], MID: [], FWD: [] };
    players.forEach((p) => p && pools[p.pos].push(p.id));
    const next = slotsOf(f).map((pos) => pools[pos].shift() ?? null);
    setFormation(f); change(next);
  };
  const autofill = () => {
    const next = [...squad], c = { ...clubs };
    let money = left;
    const empty = slots.map((_, i) => i).filter((i) => !next[i]);
    empty.forEach((i, k) => {
      const share = money / (empty.length - k);
      const opts = pool.filter((p) => p.pos === slots[i] && !next.includes(p.id) && (c[p.club] ?? 0) < MAX_PER_CLUB && p.price <= Math.min(money - 4 * (empty.length - k - 1), share * 1.25));
      const best = opts.sort((a, b) => b.rating - a.rating || a.price - b.price)[0];
      if (!best) return;
      next[i] = best.id; money -= best.price; c[best.club] = (c[best.club] ?? 0) + 1;
    });
    change(next);
  };
  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      await api("/api/manager", { method: "POST", json: { action: "save", name, formation, tactic, squad } });
      setDirty(false); setMsg({ ok: true, text: tr("Saved. Your XI plays at the next kick-off.") }); me.reload();
    } catch (x) { setMsg({ ok: false, text: x instanceof ApiError ? x.message : tr("Something went wrong.") }); }
    setBusy(false);
  };

  const rows: Pos[] = ["FWD", "MID", "DEF", "GK"];
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/manager" className="pixel text-[9px] uppercase text-cyan underline">◄ <T>{"RABONA Manager"}</T></Link>
          <input aria-label={tr("Club name")} value={name} maxLength={TEAM_NAME_MAX} onChange={(e) => { setName(e.target.value); setDirty(true); }}
            className="pixel mt-2 block w-full bg-transparent text-lg uppercase text-pitch outline-none focus:underline sm:text-xl" />
        </div>
        <div className="flex gap-2">
          <button onClick={autofill} className="btn-ghost !text-[9px]" disabled={full}><PixelIcon name="wand" size={12} /> <T>{"Auto-fill"}</T></button>
          <button onClick={() => change(Array(11).fill(null))} className="btn-ghost !text-[9px]"><T>{"Clear"}</T></button>
        </div>
      </div>

      {/* budget, clubs, transfers */}
      <div className="card grid grid-cols-3 gap-2 p-3 text-center">
        <div><p className="pixel text-[8px] uppercase text-dim"><T>{"Budget left"}</T></p><p className={`scoreboard text-xl ${left < 0 ? "text-danger" : "text-gold"}`}>{fmt(left)}M</p></div>
        <div><p className="pixel text-[8px] uppercase text-dim"><T>{"Team rating"}</T></p><p className="scoreboard text-xl text-chalk">{avg ?? "–"}</p></div>
        <div><p className="pixel text-[8px] uppercase text-dim"><T>{"New signings"}</T></p><p className={`scoreboard text-xl ${transfersLeft != null && transfersLeft < 0 ? "text-danger" : "text-cyan"}`}>{transfersLeft == null ? <T>{"Free"}</T> : `${Math.max(0, transfersLeft)}/${TRANSFERS_A_DAY}`}</p></div>
      </div>

      {/* formation */}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr("Formation")}>
        {(Object.keys(FORMATIONS) as Formation[]).map((f) => (
          <button key={f} role="radio" aria-checked={f === formation} onClick={() => f !== formation && changeFormation(f)}
            className={`scoreboard border-4 px-2.5 py-1 text-sm ${f === formation ? "border-pitch bg-pitch text-edge" : "border-edge text-muted hover:text-chalk"}`}>{f}</button>
        ))}
      </div>

      {/* the pitch */}
      <div className="relative overflow-hidden border-4 border-edge" style={{ background: "repeating-linear-gradient(180deg,#3aae30 0 40px,#2f9e2a 40px 80px)" }}>
        <div className="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 bg-white/40" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/40" />
        <div className="relative space-y-3 px-1 py-4">
          {rows.map((pos) => (
            <div key={pos} className="flex justify-center gap-1 sm:gap-2">
              {slots.map((s, i) => s !== pos ? null : (
                <button key={i} onClick={() => setPicking(i)}
                  className={`flex w-[4.4rem] flex-col items-center gap-0.5 border-2 px-0.5 py-1 sm:w-24 ${picking === i ? "border-gold bg-edge/60" : "border-transparent hover:border-white/60"}`}>
                  {players[i] ? (
                    <>
                      <span className="relative">
                        <KitAvatar avatar={team.avatar} size={30} />
                        <span className={`scoreboard absolute -end-4 -top-1 border-2 border-edge px-0.5 text-[10px] leading-3 text-edge ${players[i]!.rating >= 88 ? "bg-gold" : players[i]!.rating >= 78 ? "bg-pitch" : "bg-chalk"}`}>{players[i]!.rating}</span>
                      </span>
                      <span className="w-full truncate bg-edge/80 px-1 text-[11px] leading-4 text-chalk">{surname(players[i]!.name)}</span>
                      <span className="scoreboard text-[10px] leading-3 text-edge" dir="ltr">{fmt(players[i]!.price)}M</span>
                    </>
                  ) : (
                    <>
                      <span className="grid size-[30px] place-items-center border-2 border-dashed border-white/70 text-lg leading-none text-white">+</span>
                      <span className="pixel text-[7px] uppercase text-edge"><T>{pos}</T></span>
                    </>
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* tactic */}
      <div className="card p-3">
        <p className="pixel text-[9px] uppercase text-dim"><T>{"Tactic"}</T></p>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {TACTICS.map((x) => (
            <button key={x} onClick={() => { setTactic(x); setDirty(true); setMsg(null); }} aria-pressed={x === tactic}
              className={`border-4 px-3 py-2 text-start ${x === tactic ? "border-gold bg-gold/10" : "border-edge hover:bg-card-2"}`}>
              <span className={`pixel block text-[9px] uppercase ${x === tactic ? "text-gold" : "text-chalk"}`}><T>{TACTIC_LABEL[x]}</T></span>
              <span className="text-sm text-muted"><T>{TACTIC_LINE[x]}</T></span>
            </button>
          ))}
        </div>
      </div>

      {/* save bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-edge bg-[#0b0822]/95 px-4 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <p className={`min-w-0 text-sm ${msg ? (msg.ok ? "text-pitch" : "text-danger") : "text-muted"}`} aria-live="polite">
            {msg?.text ?? (full ? (dirty ? tr("Unsaved changes.") : tr("All saved.")) : tr("{n} of 11 signed.", { n: players.filter(Boolean).length }))}
          </p>
          <button onClick={save} disabled={busy || !dirty} className="btn-primary shrink-0"><T>{"Save XI"}</T></button>
        </div>
      </div>

      {picking != null && (
        <Market pos={slots[picking]} current={players[picking]} squad={squad} clubs={clubs} left={left} pool={pool}
          onPick={(id) => { const n = [...squad]; n[picking] = id; change(n); setPicking(null); }}
          onRemove={() => { const n = [...squad]; n[picking] = null; change(n); setPicking(null); }}
          onClose={() => setPicking(null)} />
      )}
    </div>
  );
}

function Market({ pos, current, squad, clubs, left, pool, onPick, onRemove, onClose }: {
  pos: Pos; current: Footballer | null; squad: (string | null)[]; clubs: Record<string, number>; left: number; pool: Footballer[];
  onPick: (id: string) => void; onRemove: () => void; onClose: () => void;
}) {
  const tr = useT();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"rating" | "price">("rating");
  const [afford, setAfford] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);
  const money = left + (current?.price ?? 0);
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const nq = norm(q.trim());
  const list = pool
    .filter((p) => p.pos === pos && (!nq || norm(`${p.name} ${p.club} ${p.nation}`).includes(nq)) && (!afford || p.price <= money + 1e-9))
    .sort((a, b) => (sort === "rating" ? b.rating - a.rating || a.price - b.price : a.price - b.price || b.rating - a.rating))
    .slice(0, 80);
  const why = (p: Footballer) => {
    if (squad.includes(p.id)) return p.id === current?.id ? tr("In this spot") : tr("Already in your XI");
    if (p.price > money + 1e-9) return tr("Can't afford");
    if ((clubs[p.club] ?? 0) - (current?.club === p.club ? 1 : 0) >= MAX_PER_CLUB) return tr("3 from this club already");
    return null;
  };
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#07051a]" role="dialog" aria-modal="true" aria-label={tr("Transfer market")}>
      <div className="border-b-4 border-edge">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="pixel text-[10px] uppercase text-gold"><T>{POS_LABEL[pos]}</T></p>
            <p className="text-sm text-muted"><T>{"You can spend"}</T> <b className="text-chalk">{fmt(money)}M</b></p>
          </div>
          <button onClick={onClose} aria-label={tr("Close")} className="grid size-10 place-items-center border-4 border-edge bg-card-2 text-chalk"><PixelIcon name="close" size={14} /></button>
        </div>
        <div className="mx-auto flex max-w-3xl flex-wrap gap-2 px-4 pb-3">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search a name, club or country")} className="input-pitch min-w-0 basis-full sm:basis-auto sm:flex-1" />
          <div className="flex gap-1.5">
            {(["rating", "price"] as const).map((s) => (
              <button key={s} onClick={() => setSort(s)} aria-pressed={sort === s} className={`pixel border-4 px-2 text-[8px] uppercase ${sort === s ? "border-pitch text-pitch" : "border-edge text-muted"}`}>{s === "rating" ? <T>{"Best"}</T> : <T>{"Cheapest"}</T>}</button>
            ))}
            <button onClick={() => setAfford(!afford)} aria-pressed={afford} className={`pixel border-4 px-2 text-[8px] uppercase ${afford ? "border-gold text-gold" : "border-edge text-muted"}`}><T>{"Affordable"}</T></button>
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <ul className="mx-auto max-w-3xl divide-y-2 divide-edge/50 px-2">
          {current && (
            <li><button onClick={onRemove} className="w-full px-2 py-3 text-start text-danger hover:bg-card-2"><T>{"Remove"}</T> {current.name}</button></li>
          )}
          {list.map((p) => {
            const no = why(p);
            return (
              <li key={p.id}>
                <button disabled={!!no} onClick={() => onPick(p.id)} className="flex w-full items-center gap-3 px-2 py-2.5 text-start enabled:hover:bg-card-2 disabled:opacity-45">
                  <span className={`scoreboard grid size-10 shrink-0 place-items-center border-4 border-edge text-lg ${p.rating >= 88 ? "bg-gold text-edge" : p.rating >= 78 ? "bg-pitch text-edge" : "bg-card-2 text-chalk"}`}>{p.rating}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-chalk">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{p.club}{p.nation ? ` · ${p.nation}` : ""}{no ? ` · ${no}` : ""}</span>
                  </span>
                  <span className="scoreboard shrink-0 text-gold">{fmt(p.price)}M</span>
                </button>
              </li>
            );
          })}
          {!list.length && <li className="px-2 py-6 text-center text-muted"><T>{"Nobody matches."}</T></li>}
        </ul>
      </div>
    </div>
  );
}
