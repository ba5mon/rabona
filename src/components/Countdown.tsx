"use client";
import { useEffect, useState } from "react";

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const hms = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return d ? `${d}D ${hms}` : hms; // a day or more away: "2D 05:12:09"
}

/**
 * Counts down `ms` milliseconds from when it first renders (a server-measured time left, so a visitor's wrong clock
 * doesn't matter), then reloads the page shortly after zero so it shows what has just opened.
 */
export function LiveCountdown({ ms, className = "" }: { ms: number; className?: string }) {
  const [target, setTarget] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const t0 = Date.now(), end = t0 + ms;
    setTarget(end); setNow(t0);
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= end) { clearInterval(t); setTimeout(() => window.location.reload(), 2000); }
    }, 1000);
    return () => clearInterval(t);
  }, [ms]);
  return <span className={`scoreboard ${className}`}>{target === null || now === null ? "--:--:--" : fmt(target - now)}</span>;
}

/** Counts down to the next global reset (00:00 UTC); reloads the page when it hits zero. */
export function ResetCountdown({ resetAt, className = "" }: { resetAt: string; className?: string }) {
  const target = Date.parse(resetAt);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= target) {
        clearInterval(t);
        setTimeout(() => window.location.reload(), 1500);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [target]);
  return <span className={`scoreboard ${className}`}>{now === null ? "--:--:--" : fmt(target - now)}</span>;
}
