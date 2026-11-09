"use client";
import Link from "next/link";
import { useApi } from "@/lib/api";
import { ACHIEVEMENTS, DAILY_RANK_COINS, DAILY_TASKS, type EconomyPayload } from "@/lib/economy";
import { CoinCount } from "@/components/Coins";
import { T } from "@/components/T";
import { useLang } from "@/components/I18n";
import { PixelIcon } from "@/components/PixelIcon";

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
const TASK_BY_ID = new Map(DAILY_TASKS.map((t) => [t.id, t]));

export default function AchievementsPage() {
  const { locale } = useLang();
  const { data, loading, error, reload } = useApi<EconomyPayload>("/api/economy");
  if (loading && !data) return <div className="card h-72 animate-pulse" />;
  if (error || !data) return <p className="card p-6 text-danger">{error?.message ?? <T>{"Couldn't load."}</T>} <button className="underline" onClick={reload}><T>{"Retry"}</T></button></p>;
  const unlocked = data.achievements.filter((a) => a.unlockedAt).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl"><T>{"Achievements"}</T></h1>
          <p className="mt-2 text-muted"><T>{"Unlock milestones and finish daily tasks to earn coins. Spend them in the"}</T> <Link href="/store" className="text-cyan underline"><T>{"store"}</T></Link>.</p>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3">
          <CoinCount coins={data.coins} big />
        </div>
      </div>

      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="pixel text-[10px] uppercase text-gold"><T>{"Today's tasks"}</T></p>
          <p className="text-xs text-dim"><T>{"Reset at 00:00 UTC"}</T></p>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {data.tasks.map((t) => {
            const def = TASK_BY_ID.get(t.id)!;
            return (
              <li key={t.id} className={`flex items-center justify-between gap-3 border-4 border-edge px-3 py-2.5 ${t.done ? "bg-pitch/10" : "bg-[#0b0822]"}`}>
                <span className={`flex items-center gap-2 ${t.done ? "text-pitch" : "text-chalk"}`}>
                  <span className="pixel text-[10px]">{t.done ? "✓" : "□"}</span><T>{def.name}</T>
                </span>
                <CoinCount coins={def.coins} plus />
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <div className="flex items-baseline justify-between">
          <p className="pixel text-[10px] uppercase text-gold"><T>{"Milestones"}</T></p>
          <p className="scoreboard text-muted">{unlocked} / {data.achievements.length}</p>
        </div>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.achievements.map((a) => {
            const def = BY_ID.get(a.id)!;
            const done = !!a.unlockedAt;
            const pct = Math.round((a.progress / a.goal) * 100);
            return (
              <li key={a.id} className={`card flex gap-3 p-4 ${done ? "" : "opacity-80"}`}>
                <span className={`grid size-12 shrink-0 place-items-center border-4 border-edge ${done ? "bg-gold/20 text-gold" : "bg-[#0b0822] text-dim"}`}><PixelIcon name={def.icon} size={24} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className={`pixel text-[10px] uppercase leading-relaxed ${done ? "text-gold" : "text-chalk"}`}><T>{def.name}</T></span>
                    <CoinCount coins={def.coins} plus />
                  </span>
                  <span className="block text-sm text-muted"><T>{def.description}</T></span>
                  {done ? (
                    <span className="mt-1 block text-xs text-pitch"><T>{"Unlocked"}</T> {new Date(a.unlockedAt!).toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
                  ) : def.lowerIsBetter ? (
                    <span className="mt-1 block text-xs text-dim"><T>{"Not yet"}</T></span>
                  ) : (
                    <span className="mt-2 block">
                      <span className="block h-2 border-2 border-edge bg-[#0b0822]"><span className="block h-full bg-pitch" style={{ width: `${pct}%` }} /></span>
                      <span className="scoreboard mt-1 block text-xs text-dim">{a.progress} / {a.goal}</span>
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="card min-w-0 p-5">
          <p className="pixel text-[10px] uppercase text-gold"><T>{"More ways to earn"}</T></p>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            <li><T>{"Daily table, when the day ends: 1st"}</T> <b className="text-chalk">{DAILY_RANK_COINS(1)}</b><T>{", 2nd"}</T> <b className="text-chalk">{DAILY_RANK_COINS(2)}</b><T>{", 3rd"}</T> <b className="text-chalk">{DAILY_RANK_COINS(3)}</b><T>{", 4th–10th"}</T> <b className="text-chalk">{DAILY_RANK_COINS(4)}</b><T>{", 11th–50th"}</T> <b className="text-chalk">{DAILY_RANK_COINS(11)}</b></li>
            {data.arcadeOpen && <li><T>{"Keepy-Uppy, when the day ends: 1st"}</T> <b className="text-chalk">60</b><T>{", 2nd"}</T> <b className="text-chalk">45</b><T>{", 3rd"}</T> <b className="text-chalk">30</b><T>{", 4th–10th"}</T> <b className="text-chalk">15</b><T>{", 11th–50th"}</T> <b className="text-chalk">5</b></li>}
            <li><T>{"Trophies: Player of the Week"}</T> <b className="text-chalk">500</b><T>{", Month"}</T> <b className="text-chalk">1,500</b><T>{", Year"}</T> <b className="text-chalk">5,000</b></li>
          </ul>
        </div>
        <div className="card min-w-0 p-5">
          <p className="pixel text-[10px] uppercase text-gold"><T>{"Recent coins"}</T></p>
          {data.log.length ? (
            <ul className="mt-3 space-y-1.5 text-sm">
              {data.log.map((e, i) => (
                <li key={i} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-muted">{e.reason}</span>
                  <span className={`scoreboard shrink-0 ${e.amount > 0 ? "text-pitch" : "text-danger"}`}>{e.amount > 0 ? "+" : ""}{e.amount}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-dim"><T>{"Nothing yet."}</T> <Link href="/play" className="text-pitch underline"><T>{"Play today's game"}</T></Link> <T>{"to earn your first coins."}</T></p>}
        </div>
      </section>
    </div>
  );
}
