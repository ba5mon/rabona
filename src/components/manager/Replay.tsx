"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { KitAvatar } from "@/components/KitAvatar";
import { PixelIcon } from "@/components/PixelIcon";
import { T } from "@/components/T";
import { useT } from "@/components/I18n";
import { TACTIC_LABEL, type MatchEvent, type Pos, type TeamTag, isTactic } from "@/lib/manager";

export interface MatchData {
  home: TeamTag; away: TeamTag; score: [number, number]; md: number; date: string; league: { id: string; tier: number; n: number };
  lineups: { formation: string; tactic: string; players: string[] }[];
  events: MatchEvent[]; names: Record<string, { name: string; pos: Pos }>; friendly?: boolean;
}

const SPEED = 3; // match minutes per second of replay (90 minutes in 30 s)

/**
 * A match as it happened, replayed: the clock runs from kick-off to full time in 30 seconds and the events
 * (chances, saves, cards, goals) drop into the feed as it passes them; goals flash and update the scoreboard.
 * "Skip" jumps to full time. A match already seen (or `instant`) opens at full time.
 */
export function Replay({ m, instant = false }: { m: MatchData; instant?: boolean }) {
  const tr = useT();
  const [minute, setMinute] = useState(instant ? 90 : 0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    if (instant) return;
    let raf = 0;
    const tick = (t: number) => {
      start.current ??= t;
      const min = Math.min(90, ((t - start.current) / 1000) * SPEED);
      setMinute(min);
      if (min < 90) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [instant]);
  const shown = useMemo(() => m.events.filter((e) => e[0] <= minute), [m.events, minute]);
  const goals = [0, 1].map((s) => shown.filter((e) => e[2] === "goal" && e[1] === s).length);
  const lastGoal = [...shown].reverse().find((e) => e[2] === "goal");
  const flash = lastGoal && minute - lastGoal[0] < 4 && minute < 90 ? lastGoal : null;
  const done = minute >= 90;
  const who = (id?: string) => (id ? m.names[id]?.name ?? "?" : "");
  const side = [m.home, m.away];

  return (
    <div className="space-y-4">
      <div className="card relative overflow-hidden p-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {[0, 1].map((s) => (
            <div key={s} className={`flex min-w-0 flex-col items-center gap-1.5 text-center ${s === 1 ? "order-3" : ""}`}>
              <KitAvatar avatar={side[s].avatar} size={44} />
              <span className={`text-sm font-semibold leading-tight ${side[s].you ? "text-pitch" : "text-chalk"}`}>{side[s].name}</span>
            </div>
          ))}
          <div className="order-2 text-center">
            <p className="scoreboard text-4xl text-gold">{goals[0]}<span className="mx-1 text-dim">-</span>{goals[1]}</p>
            <p className={`pixel mt-1 text-[9px] uppercase ${done ? "text-pitch" : "text-cyan"}`}>{done ? <T>{"Full time"}</T> : `${Math.floor(minute)}'`}</p>
          </div>
        </div>
        {flash && (
          <div key={`${flash[0]}-${flash[3]}`} className="anim-pop absolute inset-0 grid place-items-center bg-[#07051a]/80">
            <div className="text-center">
              <p className="pixel text-3xl uppercase text-gold" style={{ textShadow: "4px 4px 0 #07051a" }}><T>{"Goal!"}</T></p>
              <p className="mt-2 font-semibold text-chalk">{who(flash[3])} <span className="text-dim">{flash[0]}&apos;</span></p>
              <p className="text-sm text-muted">{side[flash[1]].name}</p>
            </div>
          </div>
        )}
        {!done && (
          <button onClick={() => setMinute(90)} className="btn-ghost absolute right-2 top-2 !px-2 !py-1 !text-[8px]"><T>{"Skip"}</T> ►</button>
        )}
      </div>

      <ol className="card divide-y-2 divide-edge/60" aria-live="polite">
        <li className="px-4 py-2 text-sm text-dim">0&apos; <T>{"Kick-off"}</T></li>
        {shown.map((e, k) => (
          <li key={k} className={`flex items-start gap-3 px-4 py-2 ${e[2] === "goal" ? "bg-gold/10" : ""} ${e[1] === 1 ? "flex-row-reverse text-right" : ""}`}>
            <span className="scoreboard w-8 shrink-0 text-dim">{e[0]}&apos;</span>
            <span className={`shrink-0 ${e[2] === "goal" ? "text-gold" : e[2] === "card" ? "text-[#ffd23f]" : e[2] === "save" ? "text-cyan" : "text-muted"}`}>
              {e[2] === "card" ? <span className="inline-block h-[14px] w-[10px] bg-[#ffd23f] align-middle" /> : <PixelIcon name={e[2] === "save" ? "glove" : e[2] === "goal" ? "ball" : "target"} size={14} />}
            </span>
            <span className="min-w-0 text-sm">
              {e[2] === "goal" && <><b className="text-chalk">{tr("{name} scores!", { name: who(e[3]) })}</b>{e[4] && <span className="text-muted"> {tr("Assist: {name}", { name: who(e[4]) })}</span>}</>}
              {e[2] === "chance" && <span className="text-muted">{tr("{name} shoots wide.", { name: who(e[3]) })}</span>}
              {e[2] === "save" && <span className="text-muted">{tr("Great save by {name}.", { name: who(e[3]) })}</span>}
              {e[2] === "card" && <span className="text-muted">{tr("Yellow card for {name}.", { name: who(e[3]) })}</span>}
            </span>
          </li>
        ))}
        {done && <li className="px-4 py-2 text-sm text-dim">90&apos; <T>{"Full time"}</T> · {m.score[0]}-{m.score[1]}</li>}
      </ol>

      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((s) => (
          <div key={s} className="card p-4">
            <p className="pixel text-[9px] uppercase text-dim">{side[s].name}</p>
            <p className="mt-1 text-sm text-muted">{m.lineups[s].formation} · {isTactic(m.lineups[s].tactic) ? tr(TACTIC_LABEL[m.lineups[s].tactic]) : ""}</p>
            <ul className="mt-2 space-y-0.5 text-sm">
              {m.lineups[s].players.map((id) => (
                <li key={id} className="flex gap-2"><span className="pixel w-8 text-[8px] leading-5 text-dim">{tr(m.names[id]?.pos ?? "")}</span><span>{who(id)}</span>
                  {m.events.filter((e) => e[2] === "goal" && e[3] === id).map((e, k) => <PixelIcon key={k} name="ball" size={12} className="mt-1 text-gold" />)}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
