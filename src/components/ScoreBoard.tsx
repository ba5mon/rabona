"use client";
import type { ReactNode } from "react";
import { PlayerAvatar, PlayerName } from "@/components/PlayerAvatar";
import { TrophyBadges } from "@/components/TrophyBadge";
import { VipBadge } from "@/components/VipBadge";
import { T } from "@/components/T";
import type { Look } from "@/lib/store-items";
import type { LeaderboardRow } from "@/lib/shared";
type AwardKind = NonNullable<LeaderboardRow["holds"]>[number];

/**
 * One look for every high-score table, laid out like a football league table: a header row, then one slim line per
 * player on a fixed grid (pos · player · extra columns · points), so every column lines up top to bottom. The top
 * three get a gold, silver and bronze bar on the left (like the Champions League places), with a line under them.
 */
export interface BoardEntry {
  rank: number; playerId: string; name: string; avatar: string; look?: Look; holds?: AwardKind[]; vip?: boolean; isYou?: boolean;
  score: number;
  /** values for the extra columns, in the order of `cols` */
  cells?: ReactNode[];
}
/** `short`: what the header shows on phones when the label is too long for the narrow column (an icon). */
export interface BoardCol { label: string; title?: string; short?: ReactNode }

const MEDAL: Record<number, string> = { 1: "#ffd23f", 2: "#c9c4e8", 3: "#ff9f1c" };
const fmt = (n: number) => String(n);
// column widths live in globals.css (.lt-g0 … .lt-g2): narrower number columns on phones so names get the room
// phones keep only the last extra column; the others show from 640 px up
const grid = (n: number) => `lt-p${Math.min(n, 1)} lt-g${Math.min(n, 2)}`;
const cellClass = (i: number, n: number) => (i < n - 1 ? "hidden sm:block" : "");

function Row({ e, n }: { e: BoardEntry; n: number }) {
  const medal = MEDAL[e.rank];
  return (
    <li className={`lt-row ${grid(n)} grid items-center gap-1.5 py-2 pe-2.5 ps-2 sm:gap-2 sm:pe-4 ${e.isYou ? "is-you" : ""}`} style={{ boxShadow: medal ? `inset 4px 0 0 ${medal}` : undefined }}>
      <span className={`scoreboard text-right text-lg leading-none ${e.rank <= 3 ? "text-chalk" : "text-dim"}`}>{e.rank}</span>
      <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span className="grid size-7 shrink-0 place-items-center"><PlayerAvatar avatar={e.avatar} look={e.look} size={22} /></span>
        {/* phones: the name keeps the whole width and the badges sit under it; wider screens: badges after the name */}
        <span className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-1.5">
          <PlayerName name={e.name} look={e.look} className={`min-w-0 font-semibold ${e.isYou ? "text-pitch" : "text-chalk"}`} />
          {(!!e.holds?.length || e.vip) && (
            <span className="mt-0.5 flex shrink-0 items-center gap-1 sm:mt-0"><TrophyBadges holds={e.holds} />{e.vip && <VipBadge />}</span>
          )}
        </span>
      </span>
      {(e.cells ?? []).map((c, i) => <span key={i} className={`scoreboard text-center text-base leading-none text-muted ${cellClass(i, n)}`}>{c}</span>)}
      <span className="scoreboard text-right text-xl leading-none text-gold">{fmt(e.score)}</span>
    </li>
  );
}

/** The table. `you` (outside the list) is shown under it after a gap, so players always see where they stand. */
export function ScoreBoard({ rows, you, cols = [], unit = "Pts", empty, flat = false }: {
  rows: BoardEntry[]; you?: BoardEntry | null; cols?: BoardCol[]; unit?: string; empty?: ReactNode;
  /** no frame of its own: for a table inside another card (the home page's top five) */
  flat?: boolean;
}) {
  const n = cols.length;
  if (!rows.length) return <div className={`${flat ? "" : "board"} p-8 text-center`}>{empty}</div>;
  // the points column fits the biggest score shown (about 0.6rem per character of the LED digits, at least 3 digits)
  const longest = Math.max(3, ...[...rows, ...(you ? [you] : [])].map((r) => fmt(r.score).length));
  return (
    <div className={`${flat ? "border-4 border-edge" : "board"} overflow-hidden`} style={{ ["--pts" as string]: `${(longest * 0.62 + 0.5).toFixed(2)}rem` }}>
      <div className={`lt-head ${grid(n)} grid items-center gap-1.5 py-2 pe-2.5 ps-2 sm:gap-2 sm:pe-4`}>
        <span className="text-right">#</span>
        <span className="ps-[2.1rem] sm:ps-9"><T>{"Player"}</T></span>
        {cols.map((c, i) => (
          <span key={c.label} className={`text-center ${cellClass(i, n)}`} title={c.title ?? c.label}>
            {c.short ? <><span className="sm:hidden">{c.short}</span><span className="hidden sm:inline"><T>{c.label}</T></span></> : <T>{c.label}</T>}
          </span>
        ))}
        <span className="text-right"><T>{unit}</T></span>
      </div>
      <ol className="lt-body">
        {rows.map((e) => (
          <Row key={e.playerId} e={e} n={n} />
        )).flatMap((el, i) => (i > 0 && rows[i - 1].rank <= 3 && rows[i].rank > 3 ? [<li key={`cut${i}`} className="lt-cut" aria-hidden />, el] : [el]))}
      </ol>
      {you && !rows.some((r) => r.isYou) && (
        <div className="border-t-4 border-edge">
          <p className="lt-head py-1.5 ps-3"><T>{"Your position"}</T></p>
          <ol className="lt-body"><Row e={you} n={n} /></ol>
        </div>
      )}
    </div>
  );
}

/** The period / everyone-or-friends switches: equal segments that always fit on one line. */
const TONE = { pitch: "bg-pitch", cyan: "bg-cyan", gold: "bg-gold" } as const;
export function Segments<K extends string>({ items, value, onChange, tone = "pitch" }: {
  items: readonly { id: K; label: string }[]; value: K; onChange: (k: K) => void; tone?: "pitch" | "cyan" | "gold";
}) {
  return (
    <div className="board-tabs grid border-4 border-edge bg-[#0b0822]" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} role="tablist">
      {items.map((p) => (
        <button key={p.id} role="tab" aria-selected={value === p.id} onClick={() => onChange(p.id)}
          className={`pixel truncate px-1 py-2.5 text-[8px] uppercase sm:text-[9px] ${value === p.id ? `${TONE[tone]} text-edge` : "text-muted hover:text-chalk"}`}>
          <T>{p.label}</T>
        </button>
      ))}
    </div>
  );
}
