"use client";
import { useEffect, useState } from "react";

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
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
