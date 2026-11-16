"use client";
import { T } from "./T";
import { useT } from "@/components/I18n";

/** Club crest: a pitch-green shield with a pixel "R". Also drawn as src/app/icon.svg and apple-icon.png. */
export const CREST = [
  "GGGGGGGGGGGG",
  "GKKKKKKKKKKG",
  "GKKWWWWWKKKG",
  "GKKWWKKWWKKG",
  "GKKWWKKWWKKG",
  "GKKWWWWWKKKG",
  "GKKWWKWWKKKG",
  "GKKWWKKWWKKG",
  ".GKWWKKWWKG.",
  "..GKKKKKKG..",
  "...GKKKKG...",
  "....GGGG....",
];
export const CREST_COLORS: Record<string, string> = { G: "#7cf03d", K: "#07051a", W: "#fff6e3" };

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-0.5 -0.5 13 13" shapeRendering="crispEdges" aria-hidden>
      {CREST.flatMap((row, y) =>
        [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={CREST_COLORS[c]} />)),
      )}
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  const tr = useT();
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={compact ? 26 : 32} />
      <span className="pixel wordmark leading-none text-pitch" style={{ fontSize: compact ? 17 : 22, textShadow: "3px 3px 0 #07051a, 5px 5px 0 #2f9e2a" }}>
        <T>{"RABONA"}</T>
      </span>
      <span className="beta-tag pixel self-start border-2 border-edge bg-gold px-1 py-0.5 text-[7px] uppercase leading-none text-edge" title={tr("RABONA is still in testing: things may change")}>
        <T>{"Beta"}</T>
      </span>
    </span>
  );
}
