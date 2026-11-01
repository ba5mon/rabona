"use client";
import { useEffect, useRef, useState } from "react";
import { MAX_SCORE, TIER_BY_ID, type RarityId } from "@/lib/shared";

/**
 * The game world: a long night-time pitch. Your ball starts on your own goal line and every
 * correct answer kicks it upfield by its points — rarer answer, longer ball. 700 = top bins.
 */

export interface WorldEvent {
  id: number;
  kind: "kick" | "intercept" | "whistle" | "place";
  from: number;
  to: number;
  duration: number;
  rarity: RarityId | null;
  points: number;
}

const PX = 4.5; // pixels per point
const TOP = 300; // stands + goal above the 700 line
const BOTTOM = 260;
const WORLD_H = TOP + MAX_SCORE * PX + BOTTOM;
const yOf = (pts: number) => TOP + (MAX_SCORE - pts) * PX;

const LABELS: { at: number; text: string; big?: boolean }[] = [
  { at: 18, text: "your own goal line. Every matchday starts here" },
  { at: 60, text: "goalkeepers' distribution zone" },
  { at: 110, text: "edge of your own box", big: true },
  { at: 170, text: "hoofed clearances land about here" },
  { at: 233, text: "the holding midfielder's patch" },
  { at: 290, text: "the regista dictates from here" },
  { at: 350, text: "THE HALFWAY LINE", big: true },
  { at: 400, text: "counter-attacks start to smell blood" },
  { at: 467, text: "THE FINAL THIRD", big: true },
  { at: 505, text: "trequartista territory" },
  { at: 545, text: "30-yard screamer range" },
  { at: 590, text: "THE EDGE OF THE BOX", big: true },
  { at: 627, text: "the penalty spot: 11 metres out" },
  { at: 663, text: "the six-yard box: poacher's paradise" },
  { at: 700, text: "TOP BINS. A perfect matchday.", big: true },
];

function ballX(id: number) {
  return ((id * 47) % 90) - 45; // deterministic lateral drift per kick
}

export function PitchWorld({ event, anchor = 0.74 }: { event: WorldEvent; anchor?: number }) {
  const world = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const pos = useRef({ pts: event.from, x: 0 });
  const [effect, setEffect] = useState<{ id: number; kind: WorldEvent["kind"]; rarity: RarityId | null; points: number } | null>(null);
  const [flood, setFlood] = useState(event.to / MAX_SCORE);

  useEffect(() => {
    const place = (pts: number, x: number, lift: number, spin: number) => {
      // Sit just in front of your own goal at 0; finish inside the opposition net at 700.
      const y = yOf(pts) - 30 - (pts / MAX_SCORE) * 22;
      const vh = window.innerHeight;
      const a = window.innerWidth < 640 ? 0.84 : anchor; // phones: keep the ball below the card
      const cam = Math.min(0, Math.max(vh - WORLD_H, vh * a - y));
      if (world.current) world.current.style.transform = `translate3d(0, ${cam}px, 0)`;
      if (ball.current) ball.current.style.transform = `translate3d(calc(-50% + ${x}px), ${y - 14 - lift * 70}px, 0) scale(${1 + lift * 0.55}) rotate(${spin}deg)`;
      if (shadow.current) {
        shadow.current.style.transform = `translate3d(calc(-50% + ${x}px), ${y + 6}px, 0) scale(${1 - lift * 0.45})`;
        shadow.current.style.opacity = String(0.55 - lift * 0.3);
      }
      labels.current.forEach((el, i) => el?.classList.toggle("lit", pts >= LABELS[i].at - 0.5));
    };

    const startX = pos.current.x;
    const endX = event.kind === "kick" ? ballX(event.id) : startX;
    if (event.kind !== "kick" || event.duration <= 0) {
      pos.current = { pts: event.to, x: endX };
      place(event.to, endX, 0, 0);
      if (event.kind !== "place") setEffect({ id: event.id, kind: event.kind, rarity: event.rarity, points: event.points });
      const onResize = () => place(pos.current.pts, pos.current.x, 0, 0);
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    setEffect(null);
    const dist = event.to - event.from;
    const arc = Math.min(1, dist / 90);
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / event.duration);
      const e = 1 - Math.pow(1 - p, 3);
      const pts = event.from + dist * e;
      const x = startX + (endX - startX) * e;
      place(pts, x, Math.sin(Math.PI * p) * arc, p * (360 + dist * 6));
      pos.current = { pts, x };
      if (p < 1) raf = requestAnimationFrame(step);
      else {
        setEffect({ id: event.id, kind: "kick", rarity: event.rarity, points: event.points });
        setFlood(event.to / MAX_SCORE);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [event, anchor]);

  const tier = effect?.rarity ? TIER_BY_ID[effect.rarity] : null;
  const big = effect?.rarity === "legendary" || effect?.rarity === "one_in_a_million";

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {/* Floodlights get brighter the further upfield you get */}
      <div className="absolute inset-0 transition-opacity duration-1000" style={{
        opacity: 0.35 + flood * 0.65,
        background: "radial-gradient(40rem 22rem at 8% -4%, rgba(235,255,240,.16), transparent 65%), radial-gradient(40rem 22rem at 92% -4%, rgba(235,255,240,.16), transparent 65%)",
      }} />
      <div ref={world} className="absolute inset-x-0 top-0 will-change-transform" style={{ height: WORLD_H }}>
        {/* Stands */}
        <div className={`crowd absolute inset-0 ${big && effect?.kind === "kick" ? "crowd-roar" : ""}`} />
        {/* Pitch */}
        <div className="pitch absolute left-1/2 -translate-x-1/2" style={{ top: yOf(MAX_SCORE), height: MAX_SCORE * PX, width: "min(560px, calc(100vw - 28px))" }}>
          <div className="absolute inset-0 border-2 border-white/25" />
          {/* halfway + centre circle */}
          <div className="absolute inset-x-0 border-t-2 border-white/25" style={{ top: (MAX_SCORE - 350) * PX }} />
          <div className="absolute left-1/2 size-[150px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/25" style={{ top: (MAX_SCORE - 350) * PX }} />
          <div className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40" style={{ top: (MAX_SCORE - 350) * PX }} />
          {/* opposition box (top) */}
          <div className="absolute left-1/2 w-[62%] -translate-x-1/2 border-2 border-t-0 border-white/25" style={{ top: 0, height: 110 * PX }} />
          <div className="absolute left-1/2 w-[30%] -translate-x-1/2 border-2 border-t-0 border-white/25" style={{ top: 0, height: 37 * PX }} />
          <div className="absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-white/40" style={{ top: 73 * PX }} />
          <div className="absolute left-1/2 h-[46px] w-[120px] -translate-x-1/2 rounded-b-full border-2 border-t-0 border-white/25" style={{ top: 110 * PX }} />
          {/* own box (bottom) */}
          <div className="absolute bottom-0 left-1/2 w-[62%] -translate-x-1/2 border-2 border-b-0 border-white/25" style={{ height: 110 * PX }} />
          <div className="absolute bottom-0 left-1/2 w-[30%] -translate-x-1/2 border-2 border-b-0 border-white/25" style={{ height: 37 * PX }} />
          <div className="absolute left-1/2 h-[46px] w-[120px] -translate-x-1/2 rounded-t-full border-2 border-b-0 border-white/25" style={{ bottom: 110 * PX }} />
          {/* goals */}
          <div className="net absolute left-1/2 h-11 w-[22%] -translate-x-1/2 border-2 border-b-0 border-white/70" style={{ top: -44 }} />
          <div className="net absolute left-1/2 h-11 w-[22%] -translate-x-1/2 border-2 border-t-0 border-white/40" style={{ bottom: -44 }} />
          {/* distance labels */}
          {LABELS.map((l, i) => (
            <div key={l.at} ref={(el) => { labels.current[i] = el; }}
              className={`pitch-label absolute whitespace-nowrap ${i % 2 ? "right-2 text-right" : "left-2"} ${l.big ? "big" : ""}`}
              style={{ top: (MAX_SCORE - l.at) * PX - 8 }}>
              {i % 2 ? `${l.text} ──` : `── ${l.text}`}
            </div>
          ))}
        </div>

        {/* Ball, shadow and per-answer effects */}
        <div ref={shadow} className="absolute left-1/2 top-0 h-2.5 w-7 rounded-full bg-black/70 blur-[2px]" />
        <div ref={ball} className="absolute left-1/2 top-0 size-7">
          <svg viewBox="0 0 28 28" className="size-7 drop-shadow-[0_0_10px_rgba(255,255,255,.35)]">
            <circle cx="14" cy="14" r="13" fill="#f6f8f7" stroke="#0b1510" strokeWidth="1.2" />
            <path d="M14 8l5 3.6-1.9 5.9h-6.2L9 11.6z" fill="#0b1510" />
            <path d="M14 1.5V8M19 11.6l5.7-2.4M17.1 17.5l3.6 5.4M10.9 17.5l-3.6 5.4M9 11.6L3.3 9.2" stroke="#0b1510" strokeWidth="1.2" />
          </svg>
          {effect && (
            <div key={effect.id} className="absolute left-1/2 top-1/2">
              {effect.kind === "kick" && tier && (
                <>
                  <span className="landing-ring" style={{ ["--c" as string]: tier.color }} />
                  {big && <span className="landing-ring delay" style={{ ["--c" as string]: tier.color }} />}
                  <span className="ball-bubble" style={{ color: tier.color }}>+{effect.points} {tier.label}</span>
                </>
              )}
              {effect.kind === "intercept" && (
                <>
                  <svg viewBox="0 0 30 40" className="defender absolute size-10">
                    <circle cx="15" cy="7" r="6" fill="#e8c9a8" />
                    <rect x="5" y="14" width="20" height="17" rx="5" fill="#dc2626" />
                    <rect x="8" y="30" width="5" height="9" rx="2" fill="#111" /><rect x="17" y="30" width="5" height="9" rx="2" fill="#111" />
                  </svg>
                  <span className="ball-bubble" style={{ color: "var(--danger)" }}>Intercepted!</span>
                </>
              )}
              {effect.kind === "whistle" && <span className="ball-bubble" style={{ color: "var(--gold)" }}>Whistle! Time's up</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
