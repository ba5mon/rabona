/** A pixel gold coin. */
export function CoinIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden>
      <rect x="2" y="0" width="4" height="1" fill="#8a5a00" /><rect x="1" y="1" width="6" height="6" fill="#ffd23f" />
      <rect x="0" y="2" width="1" height="4" fill="#8a5a00" /><rect x="7" y="2" width="1" height="4" fill="#8a5a00" />
      <rect x="2" y="7" width="4" height="1" fill="#8a5a00" /><rect x="1" y="1" width="1" height="1" fill="#8a5a00" />
      <rect x="6" y="1" width="1" height="1" fill="#8a5a00" /><rect x="1" y="6" width="1" height="1" fill="#8a5a00" />
      <rect x="6" y="6" width="1" height="1" fill="#8a5a00" /><rect x="3" y="2" width="2" height="4" fill="#fff3b0" />
    </svg>
  );
}

/** "🪙 1,250" with the pixel coin. `plus` shows it as a reward ("+50"). */
export function CoinCount({ coins, big = false, plus = false, className = "text-gold" }: { coins: number; big?: boolean; plus?: boolean; className?: string }) {
  return (
    <span className={`scoreboard inline-flex shrink-0 items-center gap-1.5 leading-none ${className} ${big ? "text-3xl" : "text-sm"}`}>
      <CoinIcon size={big ? 22 : 12} />{plus ? "+" : ""}{coins.toLocaleString("en-US")}
    </span>
  );
}
