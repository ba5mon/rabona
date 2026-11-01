"use client";
import { useMemo } from "react";

/** Burst of confetti; `count` scales with rarity. Pure CSS, no canvas. */
export function Confetti({ count, colors }: { count: number; colors: string[] }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const speed = 90 + Math.random() * 200;
        return {
          dx: Math.cos(angle) * speed,
          dy: Math.sin(angle) * speed - 80,
          r: Math.random() * 720 - 360,
          color: colors[i % colors.length],
          w: 5 + Math.random() * 6,
          delay: Math.random() * 120,
        };
      }),
    [count, colors],
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-20" aria-hidden>
      {bits.map((b, i) => (
        <span key={i} className="confetti" style={{
          ["--dx" as string]: `${b.dx}px`, ["--dy" as string]: `${b.dy}px`, ["--r" as string]: `${b.r}deg`,
          background: b.color, width: b.w, height: b.w * 0.45, animationDelay: `${b.delay}ms`,
        }} />
      ))}
    </div>
  );
}
