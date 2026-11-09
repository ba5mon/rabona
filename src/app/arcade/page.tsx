"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { VipBadge } from "@/components/VipBadge";
import { TrophyBadges } from "@/components/TrophyBadge";
import type { AwardKind } from "@/lib/shared";
import type { Look } from "@/lib/store-items";
import { PlayerAvatar, PlayerName } from "@/components/PlayerAvatar";
import { KeepyGame } from "@/components/game/KeepyGame";
import { LiveCountdown } from "@/components/Countdown";
import { api, useApi } from "@/lib/api";
import { useArcadeAccess } from "@/lib/arcade";
import type { KeepyState, Tap } from "@/lib/keepy";
import { T } from "@/components/T";
import { PixelIcon } from "@/components/PixelIcon";
import { useT } from "@/components/I18n";

interface Row { rank: number; playerId: string; name: string; avatar: string; score: number; touches: number; vip: boolean; isYou: boolean; holds?: AwardKind[]; look?: Look }
interface Board { period: "daily" | "alltime"; rows: Row[]; you: Row | null; players: number }
interface Result { score: number; touches: number; perfects: number; best: number; newBest: boolean; ranked: boolean; rank: number | null; players: number }

const todayUtc = () => new Date().toISOString().slice(0, 10);

const LOCK = ["..KKKKKK..", ".KK....KK.", ".K......K.", ".K......K.", "KKKKKKKKKK", "KYYYYYYYYK", "KYYYKKYYYK", "KYYYKKYYYK", "KYYYYKYYYK", "KYYYYYYYYK", "KKKKKKKKKK"];

/**
 * Keepy-Uppy is locked for players until it launches: ARCADE_OPEN=on opens it now, ARCADE_OPEN_AT opens it by itself
 * at a date-time, with a countdown here until then. Admins can always play it to test.
 */
export default function ArcadePage() {
  const access = useArcadeAccess();
  if (!access.data) return <div className="card mx-auto h-72 max-w-md animate-pulse" />;
  const a = access.data;
  if (!a.open && !a.admin) return <ComingSoon opensIn={a.opensIn} opensAt={a.opensAt} />;
  return (
    <>
      {!a.open && (
        <p className="mx-auto mb-4 max-w-[440px] border-4 border-gold bg-gold/10 px-3 py-2 text-center text-sm text-gold">
          <PixelIcon name="lock" size={10} /> <T>{"Admin preview: Keepy-Uppy is locked for players (\"Coming soon\")"}</T>
          {a.opensIn != null
            ? <> <T>{"and opens by itself in"}</T> <LiveCountdown ms={a.opensIn} className="text-base" /> ({new Date(a.opensAt!).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}).</>
            : <> <T>{"until you set ARCADE_OPEN=on (now) or ARCADE_OPEN_AT (a date-time) on Render."}</T></>}
        </p>
      )}
      <KeepyArcade />
    </>
  );
}

function ComingSoon({ opensIn, opensAt }: { opensIn: number | null; opensAt: string | null }) {
  return (
    <div className="card mx-auto max-w-md p-8 text-center anim-rise">
      <p className="pixel text-[10px] uppercase text-cyan"><T>{"Arcade"}</T></p>
      <svg width="80" height="88" viewBox="0 0 10 11" shapeRendering="crispEdges" className="mx-auto mt-5" aria-hidden>
        {LOCK.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={c === "K" ? "#07051a" : "#ffd23f"} />)))}
      </svg>
      <h1 className="pixel mt-5 text-xl uppercase leading-relaxed text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Coming soon"}</T></h1>
      {opensIn != null && opensAt ? (
        <div className="mx-auto mt-4 w-fit border-4 border-edge bg-[#0b0822] px-5 py-3">
          <p className="pixel text-[9px] uppercase text-dim"><T>{"Kick-off in"}</T></p>
          <LiveCountdown ms={opensIn} className="block whitespace-nowrap text-4xl leading-tight text-gold" />
          <p className="mt-1 text-xs text-muted">{new Date(opensAt).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
        </div>
      ) : null}
      <p className="mt-3 text-muted"><T>{"A new arcade game is warming up on the touchline. Stay tuned!"}</T></p>
      <Link href="/play" className="btn-primary mt-6"><T>{"Play today's 7 questions ▶"}</T></Link>
    </div>
  );
}

/** The free arcade mode: Keepy-Uppy, with its own Today / All-time tables. */
function KeepyArcade() {
  const tr = useT();
  const [day, setDay] = useState(todayUtc);
  const [runId, setRunId] = useState(0);
  const [phase, setPhase] = useState<"play" | "sending" | "done">("play");
  const [result, setResult] = useState<Result | null>(null);
  const [local, setLocal] = useState<{ touches: number; score: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [period, setPeriod] = useState<"daily" | "alltime">("daily");
  const board = useApi<Board>(`/api/arcade/keepy?period=${period}`);

  const onOver = useCallback(async (taps: Tap[], s: KeepyState) => {
    setLocal({ touches: s.touches, score: s.score });
    setPhase("sending");
    setErr(null);
    try {
      setResult(await api<Result>("/api/arcade/keepy", { method: "POST", json: { day, taps } }));
      board.reload();
    } catch (e) {
      setErr((e as Error).message);
      setResult(null);
    }
    setPhase("done");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  function again() {
    setDay(todayUtc());
    setResult(null); setLocal(null); setErr(null);
    setPhase("play");
    setRunId((r) => r + 1);
  }

  async function share() {
    const n = result?.touches ?? local?.touches ?? 0;
    const text = tr(result?.rank ? "I kept it up {n} times in RABONA Keepy-Uppy (#{rank} today). Beat that! {url}" : "I kept it up {n} times in RABONA Keepy-Uppy. Beat that! {url}", { n, rank: result?.rank ?? "", url: `${location.origin}/arcade` });
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); setErr(tr("Copied! Paste it anywhere.")); } } catch {}
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="pixel text-[10px] uppercase text-cyan"><T>{"Arcade · free"}</T></p>
        <h1 className="pixel mt-2 text-2xl uppercase leading-relaxed text-pitch sm:text-3xl" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Keepy-Uppy"}</T></h1>
        <p className="mt-1 text-muted"><T>{"Tap the ball to keep it up, but only when it's in the player's reach: below head height, over the glowing patch of grass. Tap its centre for a"}</T> <b className="text-gold"><T>{"PERFECT"}</T></b> <T>{"combo. Watch the wind!"}</T></p>
      </div>

      <KeepyGame
        day={day} runId={runId} onOver={onOver}
        overlay={
          phase !== "play" && (
            <div className="absolute inset-0 z-10 grid place-items-center overflow-y-auto bg-[#07051a]/75 p-4">
              <div className="card w-full p-6 text-center anim-pop">
                <p className="pixel text-xs uppercase text-danger"><T>{"Ball down!"}</T></p>
                <p className="scoreboard mt-3 text-7xl text-gold">{result?.touches ?? local?.touches ?? 0}</p>
                <p className="text-sm text-muted"><T>{"touches ·"}</T> {result?.score ?? local?.score ?? 0} <T>{"points"}</T>{result?.perfects ? ` · ${result.perfects} perfect` : ""}</p>
                {phase === "sending" && <p className="mt-3 text-sm text-dim"><T>{"Checking the run…"}</T></p>}
                {result && (
                  <div className="mt-3 space-y-1 text-sm">
                    {result.newBest && <p className="pixel text-[10px] uppercase text-pitch"><T>{"New best today!"}</T></p>}
                    <p className="text-muted"><T>{"Today's best:"}</T> <b className="text-chalk">{result.best}</b>{result.rank ? <> <T>{"· rank"}</T> <b className="text-chalk">#{result.rank}</b> <T>{"of"}</T> {result.players}</> : null}</p>
                    {!result.ranked && <p className="text-xs text-dim"><T>{"That run was too perfect to be human, so it isn't ranked."}</T></p>}
                  </div>
                )}
                {err && <p className="mt-3 text-sm text-danger"><T>{err}</T></p>}
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button className="btn-primary" onClick={again} disabled={phase === "sending"} autoFocus><T>{"Play again ▶"}</T></button>
                  <button className="btn-ghost" onClick={share} disabled={phase === "sending"}><T>{"Share"}</T></button>
                </div>
                <Link href="/play" className="mt-4 block text-sm text-cyan underline"><T>{"Now try today's 7 questions →"}</T></Link>
              </div>
            </div>
          )
        }
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="pixel text-sm uppercase leading-relaxed text-pitch"><T>{"Keepy-Uppy high scores"}</T></h2>
          <div className="flex border-4 border-edge bg-[#0b0822]" role="tablist">
            {(["daily", "alltime"] as const).map((p) => (
              <button key={p} role="tab" aria-selected={period === p} onClick={() => setPeriod(p)}
                className={`pixel px-3 py-2 text-[9px] uppercase ${period === p ? "bg-pitch text-edge" : "text-muted hover:text-chalk"}`}>
                {p === "daily" ? <T>{"Today"}</T> : <T>{"All-time"}</T>}
              </button>
            ))}
          </div>
        </div>
        <div className="card overflow-hidden">
          {board.loading && !board.data && <div className="h-40 animate-pulse" />}
          {board.data && !board.data.rows.length && <p className="p-6 text-center text-muted"><T>{"No scores yet. Be the first!"}</T></p>}
          {board.data?.rows.map((r) => (
            <div key={r.playerId} className={`grid grid-cols-[3rem_1fr_auto] items-center gap-2 border-b border-line px-4 py-2.5 last:border-0 ${r.isYou ? "bg-pitch/10" : ""}`}>
              <span className={`pixel text-[10px] ${r.rank <= 3 ? "text-gold" : "text-dim"}`}>#{r.rank}</span>
              <span className="flex min-w-0 items-center gap-2">
                <PlayerAvatar avatar={r.avatar} look={r.look} size={26} />
                <PlayerName name={r.name} look={r.look} className="font-semibold" /><TrophyBadges holds={r.holds} />{r.vip && <VipBadge />}{r.isYou && <span className="text-xs text-pitch"><T>{"(you)"}</T></span>}
              </span>
              <span className="scoreboard text-right text-gold">{r.score}<span className="block text-[.65rem] text-dim">{r.touches} <T>{"touches"}</T></span></span>
            </div>
          ))}
        </div>
        {board.data?.you && board.data.you.rank > 100 && <p className="text-sm text-muted"><T>{"You: #"}</T>{board.data.you.rank} <T>{"with"}</T> {board.data.you.score}.</p>}
        <p className="text-xs text-dim"><T>{"Everyone gets the same wind each day. Scores are checked by replaying your taps on our server. Points: 1 per touch, plus a bonus for perfect (dead-centre) touches in a row."}</T></p>
      </section>
    </div>
  );
}
