const BALL = [
  "..WWWW..",
  ".WWBBWW.",
  "WWBBBBWW",
  "WBBWWBBW",
  "WWWWWWWW",
  "WBWWWWBW",
  ".WBWWBW.",
  "..WWWW..",
];

/** Pixel football. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-1 -1 10 10" shapeRendering="crispEdges" aria-hidden>
      {BALL.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={c === "W" ? "#fff6e3" : "#07051a"} />,
        ),
      )}
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={compact ? 26 : 32} />
      <span className="pixel leading-none text-pitch" style={{ fontSize: compact ? 17 : 22, textShadow: "3px 3px 0 #07051a, 5px 5px 0 #2f9e2a" }}>
        RABONA
      </span>
    </span>
  );
}
