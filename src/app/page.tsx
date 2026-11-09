"use client";
import Link from "next/link";
import { LiveCountdown, ResetCountdown } from "@/components/Countdown";
import { ArcadeScene } from "@/components/game/ArcadeScene";
import { KitAvatar } from "@/components/KitAvatar";
import { useApi } from "@/lib/api";
import { useArcadeAccess } from "@/lib/arcade";
import { CATEGORY_LABELS, PLANS, RARITY_TIERS, type DailyInfo, type LeaderboardRow } from "@/lib/shared";
import { VipBadge } from "@/components/VipBadge";
import { InstallPrompt } from "@/components/InstallPrompt";
import { T } from "@/components/T";
import { useLang } from "@/components/I18n";
import { PixelIcon } from "@/components/PixelIcon";

function yesterday(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** What each rarity does on the pitch. */
const FINISH: Record<string, string> = {
  common: "Scrappy goal",
  unusual: "Low corner",
  rare: "Rocket",
  very_rare: "Top bins",
  legendary: "Worldie",
  one_in_a_million: "The rabona",
};

const PLACE = ["1ST", "2ND", "3RD", "4TH", "5TH"];

/**
 * The arcade card follows the server's switch: "Coming soon" while Keepy-Uppy is locked, a countdown when it opens
 * on a date (ARCADE_OPEN_AT), and "Play" once it's open. Admins see what players see.
 */
function ArcadeCard() {
  const a = useArcadeAccess().data;
  if (a?.open) {
    return (
      <Link href="/arcade" className="card flex items-center justify-between gap-4 p-5 transition hover:border-pitch">
        <span>
          <span className="pixel text-[10px] uppercase text-cyan"><T>{"New · Arcade · Free"}</T></span>
          <span className="pixel mt-2 block text-lg uppercase leading-relaxed text-pitch"><T>{"Keepy-Uppy"}</T></span>
          <span className="block text-sm text-muted"><T>{"How long can you keep the ball up? Daily high scores."}</T></span>
        </span>
        <span className="btn-primary shrink-0 !px-3 !py-2 !text-[10px]"><T>{"Play ▶"}</T></span>
      </Link>
    );
  }
  return (
    <Link href="/arcade" className="card flex items-center justify-between gap-4 p-5 transition hover:border-pitch">
      <span>
        <span className="pixel text-[10px] uppercase text-cyan">{a?.opensIn != null ? <T>{"Arcade · Opens in"}</T> : <T>{"Arcade · Coming soon"}</T>}</span>
        {a?.opensIn != null
          ? <LiveCountdown ms={a.opensIn} className="mt-2 block text-3xl text-gold" />
          : <span className="pixel mt-2 block text-lg uppercase leading-relaxed text-pitch"><PixelIcon name="lock" size={14} /> <T>{"New game"}</T></span>}
        <span className="block text-sm text-muted"><T>{"A new arcade game is on its way. Stay tuned!"}</T></span>
      </span>
      <span className="btn-ghost shrink-0 !px-3 !py-2 !text-[10px]"><T>{"Soon"}</T></span>
    </Link>
  );
}

export default function Home() {
  const { locale } = useLang();
  const daily = useApi<DailyInfo>("/api/daily");
  const board = useApi<{ rows: LeaderboardRow[] }>("/api/leaderboard?period=daily");
  const d = daily.data;

  const cta = !d ? null : d.status === "completed"
    ? { href: "/results", label: "Match report", vars: undefined }
    : d.status === "in_progress"
      ? { href: "/play", label: "Continue {n}/7", vars: { n: d.answeredCount } }
      : { href: "/play", label: "Press start", vars: undefined };

  return (
    <div className="space-y-12">
      {!!d?.friendRequests && (
        <Link href="/profile#friends" className="card flex items-center justify-between gap-3 px-4 py-3 text-sm hover:text-chalk">
          <span><span className="pixel text-[9px] uppercase text-gold"><T>{"Friend"}</T> {d.friendRequests === 1 ? <T>{"request"}</T> : <T>{"requests"}</T>}</span>{" "}
            <span className="text-muted">{d.friendRequests === 1 ? <T>{"Someone wants"}</T> : `${d.friendRequests} players want`} <T>{"to be friends."}</T></span></span>
          <span className="text-pitch"><T>{"Answer ▶"}</T></span>
        </Link>
      )}

      {/* Title screen */}
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="text-center lg:text-left anim-rise">
          <p className="pixel text-[10px] uppercase text-cyan"><T>{"Daily football quiz · Rare answers win"}</T></p>
          <h1 className="pixel wordmark hero-logo mt-5 text-[34px] leading-tight text-pitch sm:text-[52px]">
            <T>{"RABONA"}</T>
          </h1>
          <p className="display mt-5 text-3xl font-bold uppercase leading-tight sm:text-4xl">
            <T>{"Name the one"}</T> <span className="text-gold"><T>{"nobody else"}</T></span> <T>{"will."}</T>
          </p>
          <p className="mx-auto mt-4 max-w-md text-lg text-muted lg:mx-0">
            <T>{"Seven questions. Same for everyone. Every right answer is a shot on goal, and the rarer your answer, the better the finish. Find the deepest cut of all and you score a"}</T> <span className="text-gold"><T>{"rabona"}</T></span>.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            {cta ? (
              <Link href={cta.href} className="btn-primary !text-sm">
                <span className="blink">▶</span> <T vars={cta.vars}>{cta.label}</T>
              </Link>
            ) : <span className="btn-primary opacity-60"><T>{"Loading"}</T></span>}
            <Link href="/how-to-play" className="btn-ghost"><T>{"How to play"}</T></Link>
          </div>
        </div>

        <div className="anim-rise" style={{ animationDelay: ".1s" }}>
          <div className="relative">
            <span className="pixel absolute -top-3 left-4 z-10 border-4 border-edge bg-pink px-2 py-1 text-[9px] text-edge"><T>{"Demo"}</T></span>
            <ArcadeScene shot={null} demo kit={["#ff4d6d", "#fff6e3"]} className="shadow-[8px_8px_0_#07051a]" />
          </div>
          {!!d?.totalPlayers && (
            <p className="mt-5 text-center">
              <span className="scoreboard text-3xl text-pitch">{d.totalPlayers.toLocaleString("en-US")}</span>
              <span className="pixel ml-3 text-[10px] uppercase text-muted">{d.totalPlayers === 1 ? <T>{"player so far"}</T> : <T>{"players so far"}</T>}</span>
            </p>
          )}
          <p className="pixel mt-4 text-center text-[9px] uppercase leading-relaxed text-muted">
            <T>{"Common answer = scrappy goal · rare = top bins · one in a million ="}</T> <span className="text-gold"><T>{"rabona!"}</T></span>
          </p>
        </div>
      </section>
      <InstallPrompt />
      {/* Free arcade mode */}
      <ArcadeCard />

      {/* Today's fixture */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="pixel text-[10px] uppercase text-cyan"><T>{"Today's fixture"}</T></p>
            <p className="pixel mt-3 text-2xl text-chalk sm:text-3xl"><T>{"Matchday #"}</T>{d?.number ?? "--"}</p>
            <p className="mt-1 text-muted">
              {d ? new Date(`${d.date}T00:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "…"}
            </p>
          </div>
          {/* Phones: the countdown gets a full-width row so "00:00:00" fits; wider screens: three across. */}
          <div className="grid w-full grid-cols-2 gap-2 text-center sm:w-auto sm:grid-cols-3">
            <div className="col-span-2 flex min-w-0 flex-col items-center justify-center border-4 border-edge bg-[#0b0822] px-3 py-2 sm:col-span-1">
              <p className="pixel text-[8px] uppercase text-dim"><T>{"Next in"}</T></p>
              {d ? <ResetCountdown resetAt={d.resetAt} className="block whitespace-nowrap text-3xl leading-tight text-gold" /> : <span className="scoreboard block whitespace-nowrap text-3xl leading-tight text-gold">--:--:--</span>}
            </div>
            <div className="border-4 border-edge bg-[#0b0822] px-3 py-2">
              <p className="pixel text-[8px] uppercase text-dim"><T>{"Players"}</T></p>
              <p className="scoreboard text-3xl text-cyan">{d?.realPlayersToday ?? "-"}</p>
            </div>
            <div className="border-4 border-edge bg-[#0b0822] px-3 py-2">
              <p className="pixel text-[8px] uppercase text-dim"><T>{"Streak"}</T></p>
              <p className="scoreboard text-3xl text-pink">{d?.streak ?? 0}</p>
            </div>
          </div>
        </div>
        <p className="pixel mt-5 text-[9px] uppercase text-dim"><T>{"Line-up"}</T></p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(d?.categories ?? Array(7).fill(null)).map((c, i) => (
            <span key={i} className="chip !text-chalk">{i + 1}. {c ? <T>{CATEGORY_LABELS[c as keyof typeof CATEGORY_LABELS]}</T> : "…"}</span>
          ))}
        </div>
        {daily.error && <p className="mt-4 text-danger">{daily.error.message} <button className="underline" onClick={daily.reload}><T>{"Retry"}</T></button></p>}
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        {/* Points table */}
        <div className="card p-5 sm:p-6">
          <h2 className="pixel text-sm uppercase text-gold"><T>{"Points table"}</T></h2>
          <p className="mt-2 text-muted"><T>{"Rarity = how obscure your answer is. Every answer has a fixed tier."}</T></p>
          <ul className="mt-4 space-y-2">
            {[...RARITY_TIERS].reverse().map((t) => (
              <li key={t.id} className="flex items-center gap-3 border-4 border-edge bg-[#0b0822] px-3 py-2">
                <span className="size-4 shrink-0 border-2 border-edge" style={{ background: t.color }} />
                <span className="flex-1">
                  <span className="pixel text-[10px] uppercase" style={{ color: t.color }}><T>{t.label}</T></span>
                  <span className="block text-sm text-dim"><T>{FINISH[t.id]}</T></span>
                </span>
                <span className="scoreboard text-3xl" style={{ color: t.color }}>{t.points}</span>
              </li>
            ))}
            <li className="flex items-center gap-3 border-4 border-edge bg-[#0b0822] px-3 py-2">
              <span className="size-4 shrink-0 border-2 border-edge bg-danger" />
              <span className="flex-1">
                <span className="pixel text-[10px] uppercase text-danger"><T>{"Wrong"}</T></span>
                <span className="block text-sm text-dim"><T>{"Saved by the keeper"}</T></span>
              </span>
              <span className="scoreboard text-3xl text-danger">0</span>
            </li>
          </ul>
        </div>

        {/* High scores */}
        <div className="card flex flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="pixel text-sm uppercase text-gold"><T>{"High scores"}</T></h2>
            <Link href="/leaderboard" className="pixel text-[9px] uppercase text-cyan hover:underline"><T>{"All ▶"}</T></Link>
          </div>
          <p className="mt-2 text-muted"><T>{"Today · real players only"}</T></p>
          {board.data && board.data.rows.length === 0 && (
            <p className="pixel mt-8 text-center text-[10px] uppercase leading-loose text-dim"><T>{"No scores yet"}</T><br /><span className="blink"><T>{"Be player one"}</T></span></p>
          )}
          <ol className="mt-4 space-y-1.5">
            {board.data?.rows.slice(0, 5).map((r, i) => (
              <li key={r.playerId} className={`flex items-center gap-3 px-2 py-1.5 ${r.isYou ? "bg-card-2" : ""}`}>
                <span className={`pixel w-10 text-[10px] ${i === 0 ? "text-gold" : i === 1 ? "text-chalk" : i === 2 ? "text-[#ff9f1c]" : "text-dim"}`}>{PLACE[i]}</span>
                <KitAvatar avatar={r.avatar} size={28} />
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className={`truncate text-lg ${r.isYou ? "text-pitch" : ""}`}>{r.name}{r.isYou && <T>{" (you)"}</T>}</span>
                  {r.vip && <VipBadge />}
                </span>
                <span className="scoreboard text-3xl text-gold">{String(r.score).padStart(3, "0")}</span>
              </li>
            ))}
          </ol>
          {board.loading && <p className="mt-4 text-muted"><T>{"Loading…"}</T></p>}
          <div className="mt-auto grid gap-3 pt-6 sm:grid-cols-2">
            {d && <Link href={`/results?date=${yesterday(d.date)}`} className="btn-ghost !text-[9px]"><T>{"◄ Yesterday's answers"}</T></Link>}
            <Link href="/unlimited" className="btn-ghost !text-[9px] !text-gold"><T>{"∞ Unlimited from"}</T> {PLANS.yearly.perMonth}<T>{"/mo"}</T></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
