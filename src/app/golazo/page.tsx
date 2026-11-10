"use client";
import Link from "next/link";
import { useGolazoAccess } from "@/lib/golazo";
import { PixelIcon } from "@/components/PixelIcon";
import { T } from "@/components/T";
import { LiveCountdown } from "@/components/Countdown";

const LOCK = ["..KKKKKK..", ".KK....KK.", ".K......K.", ".K......K.", "KKKKKKKKKK", "KYYYYYYYYK", "KYYYKKYYYK", "KYYYKKYYYK", "KYYYYKYYYK", "KYYYYYYYYK", "KKKKKKKKKK"];

/**
 * DAILY GOLAZO's page on the site. Locked ("coming soon") for players until GOLAZO_OPEN=on; admins see a preview
 * notice and can play it to test. The game itself opens full screen at /golazo/play.
 */
export default function GolazoPage() {
  const access = useGolazoAccess();
  if (!access.data) return <div className="card mx-auto h-72 max-w-md animate-pulse" />;
  const a = access.data;
  if (!a.open && !a.admin) return <ComingSoon opensIn={a.opensIn} opensAt={a.opensAt} />;
  return (
    <div className="mx-auto max-w-md">
      {!a.open && (
        <p className="mb-4 border-4 border-gold bg-gold/10 px-3 py-2 text-center text-sm text-gold">
          <PixelIcon name="lock" size={10} /> {a.opensIn != null
            ? <><T>{"Admin preview: DAILY GOLAZO is locked for players and opens by itself in"}</T> <LiveCountdown ms={a.opensIn} className="text-base" /> ({new Date(a.opensAt!).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}).</>
            : <T>{"Admin preview: DAILY GOLAZO is locked for players until you set GOLAZO_OPEN=on (now) or GOLAZO_OPEN_AT (a date-time) on Render."}</T>}
        </p>
      )}
      <div className="card p-8 text-center anim-rise">
        <p className="pixel text-[10px] uppercase text-cyan"><T>{"New game"}</T></p>
        <h1 className="pixel mt-3 text-xl uppercase leading-relaxed text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Daily GOLAZO"}</T></h1>
        <p className="mt-3 text-muted"><T>{"Five questions, five defenders. Every right answer dribbles you past one; beat them all and shoot. Three runs a day."}</T></p>
        <Link href="/golazo/play" className="btn-primary mt-6 !bg-gold !text-edge"><T>{"Kick off ▶"}</T></Link>
      </div>
    </div>
  );
}

function ComingSoon({ opensIn, opensAt }: { opensIn: number | null; opensAt: string | null }) {
  return (
    <div className="card mx-auto max-w-md p-8 text-center anim-rise">
      <p className="pixel text-[10px] uppercase text-cyan"><T>{"Daily GOLAZO"}</T></p>
      <svg width="80" height="88" viewBox="0 0 10 11" shapeRendering="crispEdges" className="mx-auto mt-5" aria-hidden>
        {LOCK.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={c === "K" ? "#07051a" : "#ffd23f"} />)))}
      </svg>
      <h1 className="pixel mt-5 text-xl uppercase leading-relaxed text-gold" style={{ textShadow: "3px 3px 0 #07051a" }}><T>{"Coming soon"}</T></h1>
      {opensIn != null && opensAt && (
        <div className="mx-auto mt-4 w-fit border-4 border-edge bg-[#0b0822] px-5 py-3">
          <p className="pixel text-[9px] uppercase text-dim"><T>{"Kick-off in"}</T></p>
          <LiveCountdown ms={opensIn} className="block whitespace-nowrap text-4xl leading-tight text-gold" />
          <p className="mt-1 text-xs text-muted">{new Date(opensAt).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
        </div>
      )}
      <p className="mt-3 text-muted"><T>{"Five questions, five defenders, one shot at goal. A new daily game is warming up on the touchline. Stay tuned!"}</T></p>
      <Link href="/play" className="btn-primary mt-6"><T>{"Play today's 7 questions ▶"}</T></Link>
    </div>
  );
}
