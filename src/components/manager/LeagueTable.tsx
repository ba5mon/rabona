"use client";
import { KitAvatar } from "@/components/KitAvatar";
import { T } from "@/components/T";
import { LEAGUE_SIZE, PROMOTED, RELEGATED, type TableRow } from "@/lib/manager";

/** "Division 1", or "Division 2 · League 3" when a tier has several leagues. */
export const leagueName = (tier: number, n: number, tr: (s: string, v?: Record<string, string | number>) => string) =>
  tier === 1 ? tr("Division 1") : `${tr("Division {n}", { n: tier })} · ${tr("League {n}", { n })}`;

/** A league table: promotion places in green (not in Division 1), relegation in red, your team highlighted. */
export function LeagueTable({ rows, tier }: { rows: TableRow[]; tier: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[22rem] text-sm">
        <thead>
          <tr className="pixel text-[8px] uppercase text-dim">
            <th className="px-2 py-2 text-start">#</th><th className="px-2 py-2 text-start"><T>{"Team"}</T></th>
            <th className="px-1 py-2"><T>{"P"}</T></th><th className="px-1 py-2"><T>{"W"}</T></th><th className="px-1 py-2"><T>{"D"}</T></th><th className="px-1 py-2"><T>{"L"}</T></th>
            <th className="hidden px-1 py-2 sm:table-cell"><T>{"GD"}</T></th><th className="px-2 py-2"><T>{"Pts"}</T></th>
            <th className="hidden px-2 py-2 md:table-cell"><T>{"Form"}</T></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const zone = tier > 1 && i < PROMOTED ? "border-s-4 border-s-pitch" : i >= LEAGUE_SIZE - RELEGATED ? "border-s-4 border-s-danger" : "border-s-4 border-s-transparent";
            return (
              <tr key={r.slot} className={`border-t-2 border-edge/50 ${zone} ${r.you ? "bg-pitch/15" : ""}`}>
                <td className="scoreboard px-2 py-1.5 text-dim">{i + 1}</td>
                <td className="px-2 py-1.5">
                  <span className="flex min-w-0 items-center gap-2"><KitAvatar avatar={r.avatar} size={20} />
                    <span className={`truncate ${r.you ? "font-semibold text-pitch" : r.human ? "text-chalk" : "text-muted"}`}>{r.name}</span></span>
                </td>
                <td className="scoreboard px-1 text-center">{r.p}</td><td className="scoreboard px-1 text-center">{r.w}</td>
                <td className="scoreboard px-1 text-center">{r.d}</td><td className="scoreboard px-1 text-center">{r.l}</td>
                <td className="scoreboard hidden px-1 text-center sm:table-cell">{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td>
                <td className="scoreboard px-2 text-center text-gold">{r.pts}</td>
                <td className="hidden px-2 md:table-cell"><span className="flex gap-0.5">{r.form.map((f, k) => (
                  <span key={k} className={`pixel grid size-4 place-items-center text-[7px] text-edge ${f === "W" ? "bg-pitch" : f === "D" ? "bg-muted" : "bg-danger"}`}><T>{f}</T></span>))}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
