"use client";
import { T } from "@/components/T";
import { useEffect, useState } from "react";
import { RARITY_TIERS, type RarityId } from "@/lib/shared";
import { sfx } from "@/lib/sfx";

const ROW = 64;
const LAPS = 3;

/** Slot-machine reel that spins through the tiers and decelerates onto the earned one. */
export function RarityReel({ result, duration }: { result: RarityId; duration: number }) {
  const targetIndex = LAPS * RARITY_TIERS.length + RARITY_TIERS.findIndex((t) => t.id === result);
  const rows = Array.from({ length: targetIndex + 2 }, (_, i) => RARITY_TIERS[i % RARITY_TIERS.length]);
  const [go, setGo] = useState(false);

  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)));
    // easeOutQuart: row k is crossed at t = 1 - (1 - k/N)^(1/4)
    const offsets = Array.from({ length: targetIndex }, (_, k) => (1 - Math.pow(1 - (k + 1) / targetIndex, 0.25)) * (duration / 1000));
    sfx.ticksAt(offsets);
    return () => cancelAnimationFrame(r);
  }, [targetIndex, duration]);

  return (
    <div className="reel relative mx-auto overflow-hidden border-4 border-edge bg-[#0b0822]" style={{ height: ROW, width: "min(100%, 22rem)" }}>
      <div style={{
        transform: `translateY(${go ? -targetIndex * ROW : 0}px)`,
        transition: `transform ${duration}ms cubic-bezier(0.25, 1, 0.5, 1)`,
      }}>
        {rows.map((t, i) => (
          <div key={i} className="pixel grid place-items-center text-sm uppercase" style={{ height: ROW, color: t.color }}>
            <T>{t.label}</T>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,8,34,.9), transparent 30%, transparent 70%, rgba(11,8,34,.9))" }} />
    </div>
  );
}
