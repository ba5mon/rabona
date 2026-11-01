import { KIT_COLORS, decodeAvatar } from "@/lib/shared";
import { useId } from "react";

/** Player avatar: a football shirt in the player's chosen kit colours, pattern and squad number. */
export function KitAvatar({ avatar, size = 40 }: { avatar: string; size?: number }) {
  const a = decodeAvatar(avatar);
  const [primary, secondary] = KIT_COLORS[a.color];
  const id = useId().replace(/:/g, "");
  const shirt = "M18 6l8-3c2 3 10 3 12 0l8 3 14 9-6 11-7-4v36H18V22l-7 4-6-11z";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`Shirt number ${a.number}`}>
      <defs>
        <clipPath id={`c${id}`}><path d={shirt} /></clipPath>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width="64" height="64" fill={primary} />
        {a.pattern === "stripes" && [14, 26, 38, 50].map((x) => <rect key={x} x={x} y="0" width="6" height="64" fill={secondary} opacity=".85" />)}
        {a.pattern === "hoops" && [16, 30, 44].map((y) => <rect key={y} x="0" y={y} width="64" height="7" fill={secondary} opacity=".85" />)}
        {a.pattern === "sash" && <path d="M10 0h12L58 64H46z" fill={secondary} opacity=".85" />}
        {a.pattern === "halves" && <rect x="32" y="0" width="32" height="64" fill={secondary} opacity=".85" />}
      </g>
      <path d={shirt} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="1.5" />
      <text x="32" y="45" textAnchor="middle" fontSize="18" fontWeight="800" fontFamily="var(--font-big-shoulders), sans-serif"
        fill={a.pattern === "plain" ? secondary : "#fff"} stroke={a.pattern === "plain" ? "none" : "rgba(0,0,0,.55)"} strokeWidth=".8">
        {a.number}
      </text>
    </svg>
  );
}
