/** Gold pixel tag for active RABONA Unlimited subscribers; `compact`: the crown only (tight table rows on phones). */
export function VipBadge({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      title="VIP · RABONA Unlimited subscriber"
      className={`pixel inline-flex shrink-0 items-center gap-1 border-2 border-edge bg-gold px-1 py-px align-middle text-[7px] leading-none text-edge shadow-[2px_2px_0_#c98f1a] ${className}`}
    >
      <svg width="8" height="6" viewBox="0 0 8 6" shapeRendering="crispEdges" aria-hidden fill="currentColor">
        <rect x="0" y="1" width="1" height="5" /><rect x="7" y="1" width="1" height="5" /><rect x="3" y="0" width="2" height="5" />
        <rect x="1" y="3" width="6" height="3" />
      </svg>
      {!compact && "VIP"}
    </span>
  );
}
