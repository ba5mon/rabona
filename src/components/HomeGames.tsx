"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LiveCountdown } from "@/components/Countdown";
import { T } from "@/components/T";
import { useArcadeAccess } from "@/lib/arcade";
import { useGolazoAccess } from "@/lib/golazo";

/**
 * The two extra games on the home page, side by side. Each card plays a tiny loop of its own game in pixels and has a
 * button that looks like the game: DAILY GOLAZO's is a goal with its net (the ball flies in on hover), Keepy-Uppy's
 * has a ball juggled on it. Both follow their game's switch (open, opening on a date, or coming soon).
 */
export function HomeGames() {
  return (
    <section className="grid grid-cols-2 gap-3 sm:gap-5" aria-label="More games">
      <GolazoCard />
      <KeepyCard />
    </section>
  );
}

// ---------- shared pixel bits ----------
const px = { shapeRendering: "crispEdges" as const };
/** A pitch of mown stripes, w×h in pixels. */
function Pitch({ w, h, y = 0 }: { w: number; h: number; y?: number }) {
  return <>{Array.from({ length: Math.ceil(w / 8) }, (_, i) => <rect key={i} x={i * 8} y={y} width="8" height={h} fill={i % 2 ? "#2f9e2a" : "#38b231"} />)}</>;
}
const Ball = () => (<g><rect x="0" y="1" width="4" height="2" fill="#fff6e3" /><rect x="1" y="0" width="2" height="4" fill="#fff6e3" /><rect x="1" y="1" width="1" height="1" fill="#07051a" /><rect x="2" y="2" width="1" height="1" fill="#07051a" /></g>);
/** A footballer facing us, 5×9 pixels. */
const Man = ({ shirt, x, y }: { shirt: string; x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="1" y="0" width="3" height="2" fill="#e0a879" /><rect x="1" y="0" width="3" height="1" fill="#07051a" />
    <rect x="0" y="2" width="5" height="3" fill={shirt} /><rect x="1" y="5" width="3" height="2" fill="#07051a" />
    <rect x="1" y="7" width="1" height="2" fill="#e0a879" /><rect x="3" y="7" width="1" height="2" fill="#e0a879" />
  </g>
);

// ---------- DAILY GOLAZO ----------
function GolazoCard() {
  const a = useGolazoAccess().data;
  const open = !!a && (a.open || a.admin);
  return (
    <Link href="/golazo" className={`home-game home-golazo card group flex flex-col p-3 sm:p-4 ${a && !open ? "is-soon" : ""}`}>
      <div className="home-scene relative border-4 border-edge">
        <svg viewBox="0 0 64 40" className="block w-full" {...px} aria-hidden>
          <Pitch w={64} h={40} />
          <rect x="0" y="19" width="64" height="1" fill="#fff6e3" opacity=".35" />
          {/* the goal, with its net */}
          <g className="golazo-net">
            {Array.from({ length: 6 }, (_, i) => <rect key={`h${i}`} x="57" y={12 + i * 3} width="5" height="1" fill="#fff6e3" opacity=".35" />)}
            {Array.from({ length: 3 }, (_, i) => <rect key={`v${i}`} x={57 + i * 2} y="12" width="1" height="16" fill="#fff6e3" opacity=".35" />)}
          </g>
          <rect x="56" y="11" width="7" height="1" fill="#fff6e3" /><rect x="56" y="11" width="1" height="18" fill="#fff6e3" />
          {/* five defenders, each beaten in turn */}
          {[[13, 21], [21, 10], [29, 21], [37, 10], [45, 21]].map(([x, y], i) => (
            <g key={i} className="golazo-def" style={{ animationDelay: `${0.35 + i * 0.42}s` }}><Man shirt="#ff4d6d" x={x} y={y} /></g>
          ))}
          {/* the ball dribbles past them and into the net */}
          <g className="golazo-ball"><Ball /></g>
        </svg>
        <span className="golazo-flash pixel pointer-events-none absolute inset-0 flex items-center justify-center text-[clamp(10px,3.4vw,18px)] text-gold">GOLAZO!</span>
      </div>
      <h3 className="pixel mt-3 flex flex-1 items-center justify-center text-center text-[11px] uppercase leading-relaxed text-gold sm:text-base" style={{ textShadow: "2px 2px 0 #07051a" }}><T>{"Daily GOLAZO"}</T></h3>
      {a && !open && a.opensIn != null
        ? <p className="pixel mt-3 text-[8px] uppercase text-dim"><T>{"Kick-off in"}</T> <LiveCountdown ms={a.opensIn} className="text-gold" /></p>
        : (
          <span className="goal-btn pixel mt-3 flex items-center justify-center gap-2 text-[8px] uppercase sm:text-[10px]">
            <T>{a && !open ? "Soon" : "Go for goal"}</T>
            <svg viewBox="0 0 4 4" width="10" height="10" className="goal-btn-ball" {...px} aria-hidden><Ball /></svg>
          </span>
        )}
    </Link>
  );
}

// ---------- Keepy-Uppy ----------
function KeepyCard() {
  const a = useArcadeAccess().data;
  const open = !!a?.open;
  // the touch counter goes up with every kick of the loop below (one bounce = 1.1 s)
  const [touches, setTouches] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setTouches((n) => (n >= 99 ? 0 : n + 1)), 1100);
    return () => clearInterval(id);
  }, []);
  return (
    <Link href="/arcade" className={`home-game home-keepy card group flex flex-col p-3 sm:p-4 ${a && !open ? "is-soon" : ""}`}>
      <div className="home-scene relative border-4 border-edge">
        <svg viewBox="0 0 64 40" className="block w-full" {...px} aria-hidden>
          <rect width="64" height="31" fill="#141a44" />
          {[[6, 4], [19, 9], [50, 5], [58, 13], [33, 3]].map(([x, y], i) => <rect key={i} x={x} y={y} width="1" height="1" fill="#fff6e3" opacity=".6" />)}
          {/* the wind */}
          {[[8, 0], [15, 1.2], [24, 0.6]].map(([y, d], i) => (
            <rect key={i} className="keepy-wind" style={{ animationDelay: `${d}s` }} x="-14" y={y} width={8 + i * 2} height="1" fill="#3ee6ff" opacity=".5" />
          ))}
          <Pitch w={64} h={9} y={31} />
          <ellipse className="keepy-shadow" cx="33" cy="35" rx="3" ry="1" fill="#07051a" opacity=".45" />
          {/* the juggler: standing leg, kicking leg, body */}
          <g transform="translate(27 15)">
            <rect x="2" y="0" width="4" height="3" fill="#e0a879" /><rect x="2" y="0" width="4" height="1" fill="#07051a" />
            <rect x="1" y="3" width="6" height="6" fill="#3ee6ff" /><rect x="0" y="4" width="1" height="4" fill="#e0a879" /><rect x="7" y="4" width="1" height="4" fill="#e0a879" />
            <rect x="2" y="9" width="4" height="2" fill="#07051a" />
            <rect x="2" y="11" width="1" height="6" fill="#e0a879" /><rect x="1" y="17" width="3" height="1" fill="#07051a" />
            <g className="keepy-leg"><rect x="5" y="11" width="1" height="5" fill="#e0a879" /><rect x="5" y="16" width="3" height="1" fill="#07051a" /></g>
          </g>
          <g className="keepy-ball"><Ball /></g>
        </svg>
        <span className="pointer-events-none absolute right-1.5 top-1 flex items-center gap-1" aria-hidden>
          <svg viewBox="0 0 4 4" width="8" height="8" {...px}><Ball /></svg>
          <span className="scoreboard text-[13px] leading-none text-cyan sm:text-lg">{touches}</span>
        </span>
      </div>
      <h3 className="pixel mt-3 flex flex-1 items-center justify-center text-center text-[11px] uppercase leading-relaxed text-pitch sm:text-base" style={{ textShadow: "2px 2px 0 #07051a" }}><T>{"Keepy-Uppy"}</T></h3>
      {a && !open && a.opensIn != null
        ? <p className="pixel mt-3 text-[8px] uppercase text-dim"><T>{"Kick-off in"}</T> <LiveCountdown ms={a.opensIn} className="text-gold" /></p>
        : (
          <span className="juggle-btn pixel mt-3 flex items-center justify-center gap-2 text-[8px] uppercase sm:text-[10px]">
            <svg viewBox="0 0 4 4" width="10" height="10" className="juggle-btn-ball" {...px} aria-hidden><Ball /></svg>
            <T>{a && !open ? "Soon" : "Keep it up"}</T>
          </span>
        )}
    </Link>
  );
}
