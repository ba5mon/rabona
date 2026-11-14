"use client";
import Link from "next/link";
import { useState } from "react";
import { api, ApiError, useApi } from "@/lib/api";
import { KitAvatar } from "@/components/KitAvatar";
import { LiveCountdown } from "@/components/Countdown";
import { PixelIcon } from "@/components/PixelIcon";
import { T } from "@/components/T";
import { useLang, useT } from "@/components/I18n";
import { Replay, type MatchData } from "@/components/manager/Replay";
import { LeagueTable, leagueName } from "@/components/manager/LeagueTable";
import { BUDGET, MATCH_COINS, TEAM_NAME_MAX, type TableRow, type TeamTag } from "@/lib/manager";

interface Fixture { md: number; date: string; at: number; home: TeamTag; away: TeamTag; score: [number, number] | null; index: number }
export interface Me {
  access: { open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null };
  now: number; start: string; phase: "preseason" | "season" | "break"; season: number;
  next: { season: number; md: number; date: string; at: number };
  team: { name: string; formation: string; tactic: string; squad: (string | null)[]; complete: boolean; history: { season: number; tier: number; pos: number; league: string }[]; transfersLeft: number | null; playing: boolean; locked: string[] | null; avatar: string } | null;
  league: { id: string; tier: number; n: number; season: number; table: TableRow[]; next: Fixture | null; last: Fixture | null } | null;
}

const LOCK = ["..KKKKKK..", ".KK....KK.", ".K......K.", ".K......K.", "KKKKKKKKKK", "KYYYYYYYYK", "KYYYKKYYYK", "KYYYKKYYYK", "KYYYYKYYYK", "KYYYYYYYYK", "KKKKKKKKKK"];

/**
 * RABONA Manager's home: create a team, then your next match (with the countdown to kick-off, when lineups lock),
 * your last result, your league table and the way to the squad page. Locked for players until it opens (admins can
 * build a team and play friendlies to test).
 */
export default function ManagerPage() {
  const me = useApi<Me>("/api/manager?me=1");
  if (me.error) return <p className="card mx-auto max-w-md p-6 text-center text-danger">{me.error.message}</p>;
  if (!me.data) return <div className="card mx-auto h-72 max-w-md animate-pulse" />;
  const d = me.data;
  if (!d.access.open && !d.access.admin) return <ComingSoon opensIn={d.access.opensIn} opensAt={d.access.opensAt} />;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {!d.access.open && (
        <p className="border-4 border-gold bg-gold/10 px-3 py-2 text-center text-sm text-gold">
          <PixelIcon name="lock" size={10} /> <T>{"Admin preview: RABONA Manager is locked for players and leagues don't play until you set MANAGER_OPEN=on (now) or MANAGER_OPEN_AT (a date-time) on Render. You can build a team and play friendlies."}</T>
        </p>
      )}
      {!d.team ? <CreateTeam onDone={me.reload} /> : <Dashboard d={d} />}
      <HowItWorks />
    </div>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="pixel text-xl uppercase leading-relaxed text-pitch sm:text-2xl" style={{ textShadow: "3px 3px 0 #07051a" }}>{children}</h1>;
}

function CreateTeam({ onDone }: { onDone: () => void }) {
  const tr = useT();
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api("/api/manager", { method: "POST", json: { action: "create", name } }); window.location.href = "/manager/squad"; }
    catch (x) { setErr(x instanceof ApiError ? x.message : tr("Something went wrong.")); setBusy(false); onDone(); }
  };
  return (
    <div className="card p-6 text-center anim-rise">
      <p className="pixel text-[10px] uppercase text-cyan"><T>{"New game"}</T></p>
      <div className="mt-3"><Title><T>{"RABONA Manager"}</T></Title></div>
      <p className="mx-auto mt-3 max-w-md text-muted"><T>{"Sign real footballers on a budget, pick your formation and tactics, and play a league match against other managers every day."}</T></p>
      <form onSubmit={go} className="mx-auto mt-5 flex max-w-sm flex-col gap-3">
        <label className="pixel text-left text-[9px] uppercase text-dim" htmlFor="team-name"><T>{"Name your club"}</T></label>
        <input id="team-name" className="input-pitch" maxLength={TEAM_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("e.g. Rabona Rovers")} autoComplete="off" />
        {err && <p className="text-sm text-danger">{err}</p>}
        <button className="btn-primary" disabled={busy || name.trim().length < 2}><T>{"Found the club ▶"}</T></button>
      </form>
    </div>
  );
}

function Dashboard({ d }: { d: Me }) {
  const tr = useT();
  const { locale } = useLang();
  const t = d.team!, L = d.league;
  const [friendly, setFriendly] = useState<MatchData | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const playFriendly = async () => {
    setBusy(true); setErr(null);
    try { setFriendly(await api<MatchData>("/api/manager", { method: "POST", json: { action: "friendly" } })); }
    catch (x) { setErr(x instanceof ApiError ? x.message : tr("Something went wrong.")); }
    setBusy(false);
  };
  const untilKickoff = d.next.at - d.now;
  const day = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="pixel text-[9px] uppercase text-dim"><T>{"RABONA Manager"}</T>{L ? <> · <T>{"Season"}</T> {L.season}</> : null}</p>
          <Title>{t.name}</Title>
          {L && <p className="mt-1 text-muted">{leagueName(L.tier, L.n, tr)}</p>}
        </div>
        <Link href="/manager/squad" className="btn-primary"><PixelIcon name="board" size={14} /> <T>{"Squad & tactics"}</T></Link>
      </div>

      {!t.complete && (
        <div className="callout border-4 border-gold bg-gold/10 p-4 text-gold">
          <T>{"Your XI isn't finished yet. Sign 11 footballers to start playing."}</T>{" "}
          <Link href="/manager/squad" className="underline"><T>{"Pick your XI"}</T></Link>
        </div>
      )}

      {t.complete && !t.playing && (
        <div className="card p-4">
          <p className="pixel text-[9px] uppercase text-cyan">{d.phase === "preseason" ? <T>{"Pre-season"}</T> : <T>{"Next season"}</T>}</p>
          <p className="mt-2 text-muted">
            {d.phase === "break" || d.next.md === 1
              ? <><T>{"Your XI is ready. Leagues are drawn at the first kick-off of the season:"}</T> <b className="text-chalk">{day(d.next.date)}</b>, 18:00 UTC.</>
              : <T>{"Your XI is ready. You'll join a league at the next kick-off, in place of a computer team."}</T>}
          </p>
          <p className="mt-2 text-muted"><T>{"Kick-off in"}</T> <LiveCountdown ms={untilKickoff} className="text-gold" /></p>
        </div>
      )}

      {L && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FixtureCard title={tr("Next match")} f={L.next} now={d.now} />
          <FixtureCard title={tr("Last result")} f={L.last} now={d.now} league={L.id} />
        </div>
      )}

      {t.transfersLeft != null && (
        <p className="text-sm text-muted"><T>{"New signings left today:"}</T> <b className="text-chalk">{t.transfersLeft}</b> · <T>{"Formation and tactics can change any time before kick-off."}</T></p>
      )}

      {L && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3">
            <p className="pixel text-[9px] uppercase text-dim"><T>{"Table"}</T></p>
            <Link href={`/manager/league?id=${L.id}`} className="pixel text-[9px] uppercase text-cyan underline"><T>{"Fixtures and results"}</T></Link>
          </div>
          <LeagueTable rows={L.table} tier={L.tier} />
        </div>
      )}

      {t.complete && (
        <div className="card p-4">
          <p className="pixel text-[9px] uppercase text-dim"><T>{"Friendly"}</T></p>
          <p className="mt-1 text-sm text-muted"><T>{"Try your XI against a computer team. Friendlies don't count and pay no coins."}</T></p>
          {err && <p className="mt-2 text-sm text-danger">{err}</p>}
          <button onClick={playFriendly} disabled={busy} className="btn-ghost mt-3"><PixelIcon name="ball" size={12} /> <T>{"Play a friendly"}</T></button>
          {friendly && <div className="mt-4"><Replay key={friendly.date + friendly.score.join() + friendly.away.name} m={friendly} /></div>}
        </div>
      )}

      {t.history.length > 0 && (
        <div className="card p-4">
          <p className="pixel text-[9px] uppercase text-dim"><T>{"Your seasons"}</T></p>
          <ul className="mt-2 space-y-1 text-sm">
            {[...t.history].reverse().map((h) => (
              <li key={h.season} className="flex justify-between gap-3"><span><T>{"Season"}</T> {h.season} · {leagueName(h.tier, Number(h.league.split("-").pop()), tr)}</span><b className={h.pos <= 3 ? "text-gold" : "text-chalk"}>#{h.pos}</b></li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function FixtureCard({ title, f, now, league }: { title: string; f: Fixture | null; now: number; league?: string }) {
  const { locale } = useLang();
  if (!f) return <div className="card p-4"><p className="pixel text-[9px] uppercase text-dim">{title}</p><p className="mt-3 text-muted">—</p></div>;
  const body = (
    <>
      <p className="pixel text-[9px] uppercase text-dim">{title} · <T>{"Matchday"}</T> {f.md}</p>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
        <Side t={f.home} />
        <span className="scoreboard text-2xl text-gold">{f.score ? `${f.score[0]}-${f.score[1]}` : "v"}</span>
        <Side t={f.away} />
      </div>
      <p className="mt-3 text-center text-sm text-muted">
        {f.score ? <span className="text-cyan underline"><T>{"Watch the match"}</T> ►</span>
          : <>{new Date(f.at).toLocaleString(locale, { weekday: "short", hour: "2-digit", minute: "2-digit" })} · <LiveCountdown ms={f.at - now} className="text-gold" /></>}
      </p>
    </>
  );
  return f.score && league
    ? <Link href={`/manager/match?l=${league}&md=${f.md}&i=${f.index}`} className="card block p-4 hover:bg-card-2">{body}</Link>
    : <div className="card p-4">{body}</div>;
}

function Side({ t }: { t: TeamTag }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1">
      <KitAvatar avatar={t.avatar} size={36} />
      <span className={`text-sm leading-tight ${t.you ? "font-semibold text-pitch" : "text-chalk"}`}>{t.name}</span>
    </span>
  );
}

function HowItWorks() {
  return (
    <details className="card p-4">
      <summary className="pixel cursor-pointer text-[10px] uppercase text-cyan"><T>{"How it works"}</T></summary>
      <ul className="mt-3 list-disc space-y-1.5 ps-5 text-sm text-muted">
        <li><T vars={{ budget: BUDGET }}>{"Sign 11 real footballers with {budget} million. The more famous, the better and the dearer. No more than 3 from the same club."}</T></li>
        <li><T>{"Pick a formation and a tactic. Counter-attacks punish all-out attack, possession breaks down a side that parks the bus."}</T></li>
        <li><T>{"One league match a day at 18:00 UTC, against another manager or a computer team. Lineups lock at kick-off."}</T></li>
        <li><T>{"Once you've played, you can bring in up to 3 new footballers a day."}</T></li>
        <li><T>{"A season is 19 matchdays in a league of 20. The top 3 go up a division, the bottom 3 go down."}</T></li>
        <li><T vars={{ win: MATCH_COINS.win, draw: MATCH_COINS.draw }}>{"Coins: {win} for a win, {draw} for a draw, and more for finishing near the top (double in Division 1)."}</T></li>
      </ul>
    </details>
  );
}

function ComingSoon({ opensIn, opensAt }: { opensIn: number | null; opensAt: string | null }) {
  return (
    <div className="card mx-auto max-w-md p-8 text-center anim-rise">
      <p className="pixel text-[10px] uppercase text-cyan"><T>{"RABONA Manager"}</T></p>
      <svg width="80" height="88" viewBox="0 0 10 11" shapeRendering="crispEdges" className="mx-auto mt-5" aria-hidden>
        {LOCK.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={c === "K" ? "#07051a" : "#ffd23f"} />)))}
      </svg>
      <h1 className="pixel mt-5 text-xl uppercase leading-relaxed text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Coming soon"}</T></h1>
      {opensIn != null && opensAt && (
        <div className="mx-auto mt-4 w-fit border-4 border-edge bg-[#0b0822] px-5 py-3">
          <p className="pixel text-[9px] uppercase text-dim"><T>{"Kick-off in"}</T></p>
          <LiveCountdown ms={opensIn} className="block whitespace-nowrap text-4xl leading-tight text-gold" />
        </div>
      )}
      <p className="mt-3 text-muted"><T>{"Build your team of real footballers and face other managers every day. The transfer window opens soon."}</T></p>
      <Link href="/play" className="btn-primary mt-6"><T>{"Play today's 7 questions ▶"}</T></Link>
    </div>
  );
}
